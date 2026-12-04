'use server'

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { PACKAGES } from '@/lib/packages'
import { getCairoDateAndHour } from '@/lib/egyptTime'
import nodemailer from 'nodemailer'
import { render } from '@react-email/render'
import WelcomeEmail from '@/emails/WelcomeEmail'
import PointsEmail from '@/emails/PointsEmail'
import VerseEmail from '@/emails/VerseEmail'
import BirthdayEmail from '@/emails/BirthdayEmail'
import ScheduleEmail from '@/emails/ScheduleEmail'
import LeaderboardEmail from '@/emails/LeaderboardEmail'
import GiftEmail from '@/emails/GiftEmail'
import ResetPasswordEmail from '@/emails/ResetPasswordEmail'
import DailyPuzzleEmail from '@/emails/DailyPuzzleEmail'
import SecretSantaEmail from '@/emails/SecretSantaEmail'
import { DEFAULT_SECRET_SANTA_USERS, DEFAULT_SECRET_SANTA_GUESTS, generateSecretSantaPairs } from '@/lib/secretSanta'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import versesData from '@/data/verses.json'
import React from 'react'

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'))

/**
 * Send a broadcast email via BCC in batches of up to 95 recipients.
 * Gmail SMTP caps total recipients per message at 100 (To + BCC), so 95 keeps
 * our ~80 members in 1 single email while protecting against future growth.
 */
async function sendBccBroadcast({
  emails,
  subject,
  html,
  headers,
  context,
}: {
  emails: string[]
  subject: string
  html: string
  headers?: Record<string, string>
  context: string
}) {
  const BATCH_SIZE = 95
  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const batch = emails.slice(i, i + BATCH_SIZE)
    try {
      await transporter.sendMail({
        from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
        to: process.env.GMAIL_USER,
        bcc: batch,
        subject,
        html,
        ...(headers ? { headers } : {}),
      })
    } catch (e) {
      console.error(`${context} BCC email failed for batch starting at ${i}:`, e)
      throw e
    }
  }
}

// LOGIN
export async function login(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const rawNext = (formData.get('next') as string) || ''
  const safeNext = rawNext.startsWith('/wallet') && !rawNext.includes('//') ? rawNext : ''
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    console.error(error.message)
    const nextParam = safeNext ? `&next=${encodeURIComponent(safeNext)}` : ''
    redirect(`/?error=${encodeURIComponent(error.message)}${nextParam}`)
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
  
  if (profile?.role === 'admin') {
     redirect('/admin')
  } else {
     redirect(safeNext || '/wallet')
  }
}

// LOGOUT
export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}

// REGISTER MEMBER
export async function registerMember(formData: FormData) {
  const email = formData.get('email') as string
  const fullName = formData.get('fullName') as string
  const major = formData.get('major') as string
  
  const dob_month = formData.get('dob_month') as string;
  const dob_day = formData.get('dob_day') as string;
  const dob_year = formData.get('dob_year') as string;
  
  let dob = null;
  if (dob_month && dob_day) {
    dob = dob_year ? `${dob_year}-${dob_month}-${dob_day}` : `XXXX-${dob_month}-${dob_day}`;
  }
  
  if (!email || !fullName || !major) {
    redirect('/admin?error=Missing required fields');
  }

  const adminClient = createAdminClient()
  
  const firstName = fullName.split(' ')[0].replace(/[^a-zA-Z]/g, '');
  const cleanFirstName = firstName ? firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase() : 'Member';
  const randomDigits = Math.floor(1000 + Math.random() * 9000); 
  const password = `${cleanFirstName}@UR${randomDigits}!`;

  const { data, error } = await adminClient.auth.admin.createUser({
    email: email,
    password: password,
    email_confirm: true,
    user_metadata: { full_name: fullName }
  })

  if (error) {
    console.error('Supabase User Creation Error:', error.message)
    redirect(`/admin?error=${encodeURIComponent(error.message)}`);
  }

  if (data?.user) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    const { error: updateError } = await adminClient.from('profiles').upsert({ 
      id: data.user.id,
      email: email,
      full_name: fullName,
      major: major, 
      date_of_birth: dob ? dob : null 
    }, { onConflict: 'id' });
    
    if (updateError) {
      console.error('Failed to update profile with major/dob:', updateError);
      redirect(`/admin?error=${encodeURIComponent(updateError.message)}`);
    }
  }

  try {
    const htmlStr = await render(WelcomeEmail({ email: email, password: password, loginUrl: `${siteUrl}/` }) as React.ReactElement)
    await transporter.sendMail({
      from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'Welcome to The Upper Room Family! ✨',
      html: htmlStr,
    })
  } catch (e: any) {
    console.error('Email failed to send:', e)
    redirect(`/admin?error=${encodeURIComponent('Email failed to send: ' + e.message)}`)
  }

  revalidatePath('/admin')
}

// AWARD UR-COINS
export async function awardCoins(formData: FormData) {
  const userIds = formData.getAll('userIds') as string[]
  const packageId = formData.get('packageId') as string
  
  if (!userIds || userIds.length === 0 || !packageId) return

  let pkg: { id: string, name: string, reason: string, points: number }

  if (packageId === 'other') {
    const customReason = formData.get('customReason') as string
    const customPoints = parseInt(formData.get('customPoints') as string || '0', 10)
    if (!customReason || customPoints <= 0) return
    
    pkg = {
      id: 'other',
      name: 'Custom Points',
      reason: customReason,
      points: customPoints
    }
  } else {
    const foundPkg = PACKAGES[packageId as keyof typeof PACKAGES]
    if (!foundPkg) return
    pkg = foundPkg
  }

  const adminClient = createAdminClient()
  
  for (const userId of userIds) {
    const { error } = await adminClient.from('transactions').insert({
      user_id: userId,
      points_added: pkg.points,
      event_name: pkg.name
    })

    if (error) {
      console.error(`Failed to award coins to ${userId}:`, error.message)
      continue
    }

    // Fetch the user's email to notify them
    const { data: profile } = await adminClient.from('profiles').select('email').eq('id', userId).single()

    if (profile?.email) {
      try {
        const htmlStr = await render(PointsEmail({ 
          packageId: pkg.id,
          packageName: pkg.name,
          reason: pkg.reason,
          pointsAdded: pkg.points, 
          walletUrl: `${siteUrl}/wallet`,
          siteUrl: siteUrl
        }) as React.ReactElement)
        
        await transporter.sendMail({
          from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
          to: profile.email,
          subject: pkg.id === 'other' ? `You received ${pkg.points} UR-Coins!` : `You received the ${pkg.name}!`,
          html: htmlStr,
        })
      } catch (err) {
        console.error('Failed to send coins email:', err)
      }
    }
  }

  try {
    const cookieStore = await cookies()
    cookieStore.delete('ur_arrows_settled_at')
  } catch (e) {}

  revalidatePath('/admin')
  revalidatePath('/wallet')
}

// DISTRIBUTE VERSES
export async function distributeVerses(formData?: FormData) {
  const adminClient = createAdminClient()
  
  const targetUserId = formData?.get('userId') as string;
  
  // Pick 10 random verses from the full list to serve as today's pool
  const selectedVerses = [...versesData].sort(() => 0.5 - Math.random()).slice(0, 10)
  if (selectedVerses.length === 0) return
  
  let targetUsers: any[] = [];
  
  if (targetUserId && targetUserId !== 'all') {
    const { data } = await adminClient.from('profiles').select('id, email').eq('role', 'user').eq('id', targetUserId);
    targetUsers = data || [];
  } else {
    // BATCHING MODE: Get users who haven't received a verse today (limit 20)
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    
    // Find who already got a verse today
    const { data: versesToday } = await adminClient
      .from('verses')
      .select('user_id')
      .gte('created_at', startOfToday.toISOString());
      
    const usersWithVerseToday = new Set(versesToday?.map(v => v.user_id) || []);
    
    // Get all users and filter out those who already got one today
    const { data: allUsers } = await adminClient.from('profiles').select('id, email').eq('role', 'user');
    if (allUsers) {
      targetUsers = allUsers.filter(u => !usersWithVerseToday.has(u.id)).slice(0, 20);
    }
  }
  
  if (targetUsers.length === 0) return;
  
  const delay = (ms: number) => new Promise(res => setTimeout(res, ms));
  
  for (const user of targetUsers) {
     // Pick a random verse from today's pool of 10 for THIS specific user
     const randomVerse = selectedVerses[Math.floor(Math.random() * selectedVerses.length)];
     
     // Check if this specific user already has this verse in their dashboard
     const { data: existingVerse } = await adminClient
       .from('verses')
       .select('id')
       .eq('user_id', user.id)
       .eq('verse_text', randomVerse.text)
       .maybeSingle()
     
     // Only add it to their dashboard if they don't already have it
     if (!existingVerse) {
       await adminClient.from('verses').insert({
         user_id: user.id,
         verse_text: randomVerse.text,
         reference: randomVerse.reference
       })
     } else {
       // CRITICAL FIX: If they already had this verse, we MUST update its timestamp to right now.
       // Otherwise, the batching script won't know they received an email today, and will send them 
       // another email every hour!
       await adminClient.from('verses').update({ 
         created_at: new Date().toISOString() 
       }).eq('id', existingVerse.id)
     }
     
     // Always send the email, even if they already have it in the dashboard
     try {
       const htmlStr = await render(VerseEmail({ 
        verseText: randomVerse.text, 
        verseReference: randomVerse.reference,
        englishVerseText: randomVerse.english_text,
        englishVerseReference: randomVerse.english_reference,
        walletUrl: `${siteUrl}/wallet` 
      }) as React.ReactElement)
       await transporter.sendMail({
         from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
         to: user.email,
         subject: 'Echoes from the Upper Room',
         html: htmlStr,
       })
     } catch(e) {
       console.error('Email failed to send:', e)
     }
     
     // Add a 1.5 second delay between emails to prevent Gmail spam blocking
     await delay(1500);
  }
  
  revalidatePath('/admin')
  revalidatePath('/wallet')
}

export async function updateMyProfile(formData: FormData) {
  const adminClient = createAdminClient()
  const { data: authData } = await adminClient.auth.getUser()
  if (!authData?.user) return
  
  const fullName = formData.get('fullName') as string
  const major = formData.get('major') as string
  const dob = formData.get('dob') as string

  if (fullName) {
    await adminClient.auth.admin.updateUserById(authData.user.id, {
      user_metadata: { full_name: fullName }
    })
  }

  await adminClient.from('profiles').upsert({
    id: authData.user.id,
    email: authData.user.email,
    full_name: fullName || undefined,
    major: major || undefined,
    date_of_birth: dob ? dob : null
  }, { onConflict: 'id' })

  revalidatePath('/wallet')
}


export async function saveEvent(formData: FormData) {
  const adminClient = createAdminClient()
  
  const id = formData.get('id') as string;
  const title = formData.get('title') as string;
  const location = formData.get('location') as string;
  const type = formData.get('type') as string; // 'recurring' or 'one-time'
  
  const start_time = formData.get('start_time') as string;
  const end_time = formData.get('end_time') as string || null;
  const icon = formData.get('icon') as string || 'default';
  
  let day_of_week = 0;
  let event_date = null;
  let valid_until = null;
  let is_recurring = false;

  if (type === 'one-time') {
    event_date = formData.get('event_date') as string;
  } else {
    is_recurring = true;
    day_of_week = parseInt(formData.get('day_of_week') as string);
    valid_until = formData.get('valid_until') as string || null;
  }

  const eventData = {
    title, location, day_of_week, start_time, end_time, valid_until, is_recurring, event_date, icon
  };

  if (id) {
    await adminClient.from('events').update(eventData).eq('id', id);
  } else {
    await adminClient.from('events').insert(eventData);
  }

  revalidatePath('/admin');
  revalidatePath('/wallet');
}

export async function deleteEvent(formData: FormData) {
  const adminClient = createAdminClient()
  const id = formData.get('id') as string;
  if (id) {
    await adminClient.from('events').delete().eq('id', id);
  }
  revalidatePath('/admin');
  revalidatePath('/wallet');
}


export async function sendBirthdayAction(formData: FormData) {
  const adminClient = createAdminClient()
  const userId = formData.get('userId') as string;
  if (!userId) return;

  const { data: user } = await adminClient.from('profiles').select('email, full_name').eq('id', userId).single();
  if (!user) return;

  try {
    const htmlStr = await render(BirthdayEmail({ 
      userName: user.full_name?.split(' ')[0] || 'there'
    }) as React.ReactElement)
    await transporter.sendMail({
      from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
      to: user.email,
      subject: 'Happy Birthday from The Upper Room! 🎉',
      html: htmlStr,
    })
  } catch(e) {
    console.error('Email failed to send:', e)
  }
}
// DISTRIBUTE SCHEDULE
export async function distributeSchedule(formData: FormData) {
  const adminClient = createAdminClient()
  const eventIds = formData.getAll('eventIds') as string[];

  if (eventIds.length === 0) return;

  const { data: events } = await adminClient.from('events').select('*').in('id', eventIds);
  if (!events || events.length === 0) return;

  const daysMap = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  events.sort((a, b) => {
    if (a.day_of_week !== b.day_of_week) return a.day_of_week - b.day_of_week;
    return a.start_time.localeCompare(b.start_time);
  });

  const formattedEvents = events.map(e => ({
    id: e.id,
    title: e.title,
    location: e.location,
    day: daysMap[e.day_of_week] || 'Unknown',
    time: e.end_time ? `${e.start_time} - ${e.end_time}` : e.start_time,
  }));

  // BCC MODE: Get all members who haven't received a schedule in the last 6 days
  const sixDaysAgo = new Date();
  sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);
  sixDaysAgo.setUTCHours(0, 0, 0, 0);

  const { data: recentLogs } = await adminClient
    .from('schedule_logs')
    .select('user_id')
    .gte('created_at', sixDaysAgo.toISOString());

  const usersWithSchedule = new Set(recentLogs?.map(v => v.user_id) || []);

  const { data: allUsers } = await adminClient
    .from('profiles')
    .select('id, email, full_name')
    .eq('role', 'user');

  const targetUsers = (allUsers || []).filter(u => !usersWithSchedule.has(u.id));
  if (targetUsers.length === 0) { revalidatePath('/admin'); return; }

  // Render one HTML for everyone (no personalization)
  const htmlStr = await render(ScheduleEmail({ events: formattedEvents }) as React.ReactElement);

  // Bulk-insert schedule_logs for all recipients
  await adminClient.from('schedule_logs').insert(targetUsers.map(u => ({ user_id: u.id })));

  // Send BCC broadcast (1 email when <= 95 members)
  const emails = targetUsers.map(u => u.email).filter(Boolean);
  try {
    await sendBccBroadcast({
      emails,
      subject: 'Weekly Schedule from The Upper Room',
      html: htmlStr,
      context: 'Schedule',
    });
  } catch {
    // Error already logged in sendBccBroadcast
  }

  revalidatePath('/admin');
}

// DISTRIBUTE TOP 5 LEADERBOARD
export async function distributeLeaderboard(formData: FormData) {
  const adminClient = createAdminClient();
  const customNote = (formData.get('customNote') as string)?.trim() || undefined;

  // 1. Calculate live top 5 from DB
  const { data: allUsers } = await adminClient
    .from('profiles')
    .select('id, email, full_name')
    .eq('role', 'user');

  const { data: allTransactions } = await adminClient
    .from('transactions')
    .select('user_id, points_added');

  if (!allUsers || allUsers.length === 0) return;

  const pointsMap = new Map<string, number>();
  allUsers.forEach(u => pointsMap.set(u.id, 0));
  allTransactions?.forEach(tx => {
    if (pointsMap.has(tx.user_id)) {
      pointsMap.set(tx.user_id, pointsMap.get(tx.user_id)! + tx.points_added);
    }
  });

  const sortedLeaders = allUsers
    .map(u => ({
      id: u.id,
      name: u.full_name || u.email.split('@')[0],
      points: pointsMap.get(u.id) || 0,
    }))
    .sort((a, b) => b.points - a.points);

  const top5 = sortedLeaders.slice(0, 5).map((u, idx) => ({
    rank: idx + 1,
    name: u.name,
    points: u.points,
  }));

  // 2. BCC MODE: Get all members who haven't received leaderboard in the last 6 days
  const sixDaysAgo = new Date();
  sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);
  sixDaysAgo.setUTCHours(0, 0, 0, 0);

  let recentUserIds = new Set<string>();
  try {
    const { data: recentLogs } = await adminClient
      .from('leaderboard_logs')
      .select('user_id')
      .gte('created_at', sixDaysAgo.toISOString());
    recentUserIds = new Set(recentLogs?.map(v => v.user_id) || []);
  } catch (e) {
    console.warn('leaderboard_logs query failed (table may not exist yet):', e);
  }

  const targetUsers = allUsers.filter(u => !recentUserIds.has(u.id));
  if (targetUsers.length === 0) { revalidatePath('/admin'); return; }

  // 3. Render one HTML for everyone (no personalization)
  const sendId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const htmlStr = await render(LeaderboardEmail({
    leaders: top5,
    customNote,
    walletUrl: `${siteUrl}/wallet`,
    sendId,
  }) as React.ReactElement);

  // 4. Bulk-insert leaderboard_logs for all recipients
  try {
    await adminClient.from('leaderboard_logs').insert(targetUsers.map(u => ({ user_id: u.id })));
  } catch (e) {
    console.warn('Failed to bulk insert leaderboard_logs:', e);
  }

  // 5. Send BCC broadcast (1 email when <= 95 members)
  const emails = targetUsers.map(u => u.email).filter(Boolean);
  try {
    await sendBccBroadcast({
      emails,
      subject: `Celebrating Our Top 5! 🏆 (${dateStr}) | The Upper Room`,
      html: htmlStr,
      headers: {
        'X-Entity-Ref-ID': sendId,
      },
      context: 'Leaderboard',
    });
  } catch {
    // Error already logged in sendBccBroadcast
  }

  revalidatePath('/admin');
}

// SUBMIT DAILY CHALLENGE ANSWER
export async function submitChallengeAnswer({
  challengeId,
  userId,
  guess,
  cluesRevealed = 1,
}: {
  challengeId: string
  userId: string
  guess: string
  cluesRevealed?: number
}): Promise<{ success: boolean; correct: boolean; coinsAwarded?: number; rank?: number; error?: string }> {
  const adminClient = createAdminClient()

  // Get the challenge to find character_id
  const { data: challenge } = await adminClient
    .from('daily_challenges')
    .select('character_id')
    .eq('id', challengeId)
    .single()

  if (!challenge) return { success: false, correct: false, error: 'Challenge not found' }

  // Check if already submitted
  const { data: existing } = await adminClient
    .from('challenge_submissions')
    .select('id')
    .eq('challenge_id', challengeId)
    .eq('user_id', userId)
    .maybeSingle()

  if (existing) return { success: false, correct: false, error: 'Already submitted' }

  // Load character from data file and check answer
  const { BIBLE_CHARACTERS } = await import('@/data/bible-characters')
  const character = BIBLE_CHARACTERS.find(c => c.id === challenge.character_id)
  if (!character) return { success: false, correct: false, error: 'Character not found' }

  const normalizedGuess = guess.trim().toLowerCase()
  const isCorrect =
    normalizedGuess === character.name_en.toLowerCase() ||
    normalizedGuess === character.name_ar.toLowerCase() ||
    character.name_en.toLowerCase().includes(normalizedGuess) ||
    character.name_ar.includes(guess.trim())

  if (!isCorrect) return { success: true, correct: false }

  // Count how many have already solved it correctly (to determine rank)
  const { count } = await adminClient
    .from('challenge_submissions')
    .select('*', { count: 'exact', head: true })
    .eq('challenge_id', challengeId)

  const rank = (count || 0) + 1

  // 1st solver gets 10 points, 2nd gets 8 points, everyone else gets 5 points
  const coinsAwarded = rank === 1 ? 10 : rank === 2 ? 8 : 5

  // Insert submission
  await adminClient.from('challenge_submissions').insert({
    challenge_id: challengeId,
    user_id: userId,
    coins_awarded: coinsAwarded,
  })

  // Insert transaction (adds coins to wallet)
  await adminClient.from('transactions').insert({
    user_id: userId,
    points_added: coinsAwarded,
    event_name: `Daily Mystery: ${character.name_en} (${character.name_ar})`,
  })

  revalidatePath('/wallet')

  return { success: true, correct: true, coinsAwarded, rank }
}

// ADMIN: RESET SPECIFIC CHALLENGE BY ID OR CHARACTER ID
export async function resetDailyChallenge(formData: FormData) {
  const challengeId = formData.get('challengeId') as string
  const characterId = formData.get('characterId') as string
  const adminClient = createAdminClient()

  if (challengeId) {
    await adminClient.from('daily_challenges').delete().eq('id', challengeId)
  } else if (characterId) {
    await adminClient.from('daily_challenges').delete().eq('character_id', characterId)
  }

  revalidatePath('/admin')
  revalidatePath('/wallet')
}

// ADMIN: RESET TEST CHARACTERS (MARTHA AND VIRGIN MARY)
export async function resetTestCharacters() {
  const adminClient = createAdminClient()
  await adminClient
    .from('daily_challenges')
    .delete()
    .in('character_id', ['martha', 'mary-mother-of-jesus'])

  revalidatePath('/admin')
  revalidatePath('/wallet')
}

// ADMIN: SET TODAY'S CHALLENGE
export async function setDailyChallenge(formData: FormData) {
  const characterId = formData.get('characterId') as string
  const sendAlert = formData.get('sendAlert') === 'on'
  if (!characterId) return

  const adminClient = createAdminClient()

  // Get today's date in Egypt timezone (Africa/Cairo)
  const { dateStr: todayEgypt } = getCairoDateAndHour()

  // Block re-use of characters already used on PRIOR days
  const { data: existingPast } = await adminClient
    .from('daily_challenges')
    .select('id')
    .eq('character_id', characterId)
    .neq('active_date', todayEgypt)
    .limit(1)
    .maybeSingle()

  if (existingPast) {
    // Character was already used on a previous day
    return
  }

  // Delete today's existing challenge if admin is changing it.
  await adminClient
    .from('daily_challenges')
    .delete()
    .eq('active_date', todayEgypt)

  // Insert the new active challenge
  const { data: insertedChallenge, error: insertError } = await adminClient
    .from('daily_challenges')
    .insert({
      character_id: characterId,
      active_date: todayEgypt,
    })
    .select('id')
    .single()

  if (insertError) {
    console.error('Failed to set daily challenge:', insertError)
  } else if (sendAlert) {
    await sendDailyPuzzleAlert(insertedChallenge?.id)
  }

  revalidatePath('/admin')
  revalidatePath('/wallet')
}

// ADMIN: FINALIZE RANK ARROWS NOW
export async function finalizeRankArrowsNow() {
  try {
    const cookieStore = await cookies()
    cookieStore.set('ur_arrows_settled_at', Date.now().toString(), {
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: '/',
      httpOnly: true,
    })
  } catch (e) {
    console.error('Failed to set settled cookie:', e)
  }

  revalidatePath('/admin')
  revalidatePath('/wallet')
}

// SEND GIFT
export async function sendGift(formData: FormData): Promise<{ error?: string } | undefined> {
  const supabase = await createClient()
  const { data: authData } = await supabase.auth.getUser()
  if (!authData.user) return { error: 'Not authenticated' }

  const senderId = authData.user.id
  const recipientId = formData.get('recipientId') as string
  const coinsAmount = parseInt(formData.get('coinsAmount') as string || '0', 10)
  const verseText = (formData.get('verseText') as string) || null
  const verseReference = (formData.get('verseReference') as string) || null
  const personalNote = (formData.get('personalNote') as string) || null

  if (!recipientId || recipientId === senderId) return { error: 'Invalid recipient.' }
  if (!coinsAmount || coinsAmount < 1) return { error: 'Amount must be at least 1.' }

  const adminClient = createAdminClient()

  // Current month key: 'YYYY-MM'
  const now = new Date()
  const monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  // Get or create gift budget for this user+month
  const existingBudget = await adminClient
    .from('gift_budgets')
    .select('id, budget_remaining')
    .eq('user_id', senderId)
    .eq('month_year', monthYear)
    .maybeSingle()

  let budgetId: string
  let budgetRemaining: number

  if (!existingBudget.data) {
    // Insert a fresh 30-coin budget for this month
    const { data: newBudget } = await adminClient
      .from('gift_budgets')
      .insert({ user_id: senderId, month_year: monthYear, budget_remaining: 30, budget_total: 30 })
      .select('id, budget_remaining')
      .single()
    if (!newBudget) return { error: 'Failed to initialise gift budget.' }
    budgetId = newBudget.id
    budgetRemaining = newBudget.budget_remaining
  } else {
    budgetId = existingBudget.data.id
    budgetRemaining = existingBudget.data.budget_remaining
  }

  if (budgetRemaining < coinsAmount) {
    return { error: `Not enough budget. You have ${budgetRemaining} coins left this month.` }
  }

  // Check 1-gift-per-recipient-per-month rule
  const { count: existingCount } = await adminClient
    .from('gifts')
    .select('*', { count: 'exact', head: true })
    .eq('sender_id', senderId)
    .eq('recipient_id', recipientId)
    .eq('month_year', monthYear)

  if ((existingCount ?? 0) > 0) {
    return { error: 'You can only send one gift per person per month.' }
  }

  // Generate a unique token
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 6)}`

  // Insert gift record
  const { error: insertError } = await adminClient.from('gifts').insert({
    sender_id: senderId,
    recipient_id: recipientId,
    coins_amount: coinsAmount,
    verse_text: verseText,
    verse_reference: verseReference,
    personal_note: personalNote,
    token,
    month_year: monthYear,
  })

  if (insertError) {
    console.error('Failed to insert gift:', insertError)
    return { error: 'Failed to send gift. Please try again.' }
  }

  // Deduct from budget
  await adminClient
    .from('gift_budgets')
    .update({ budget_remaining: budgetRemaining - coinsAmount })
    .eq('id', budgetId)

  // Fetch sender name and recipient email
  const { data: senderProfile } = await adminClient
    .from('profiles')
    .select('full_name, email')
    .eq('id', senderId)
    .maybeSingle()

  const { data: recipientProfile } = await adminClient
    .from('profiles')
    .select('full_name, email')
    .eq('id', recipientId)
    .maybeSingle()

  const senderName = senderProfile?.full_name || senderProfile?.email?.split('@')[0] || 'Someone'
  const recipientName = recipientProfile?.full_name || recipientProfile?.email?.split('@')[0] || 'Friend'
  const recipientEmail = recipientProfile?.email

  // Send the gift email
  if (recipientEmail) {
    try {
      const giftUrl = `${siteUrl}/gift/${token}`
      const htmlStr = await render(GiftEmail({
        senderName,
        recipientName,
        coinsAmount,
        personalNote: personalNote || '',
        verseText: verseText || '',
        verseReference: verseReference || '',
        giftUrl,
      }) as React.ReactElement)

      await transporter.sendMail({
        from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
        to: recipientEmail,
        subject: `${senderName} sent you a gift from The Upper Room! 🎁`,
        html: htmlStr,
      })
    } catch (err) {
      console.error('Failed to send gift email:', err)
      // Don't fail the whole operation if email fails
    }
  }

  revalidatePath('/wallet')
}


// FORGOT PASSWORD
export async function forgotPassword(formData: FormData) {
  const email = (formData.get('email') as string)?.trim()
  if (!email) redirect('/forgot-password?error=Please+enter+your+email+address')

  const adminClient = createAdminClient()
  const { data, error } = await adminClient.auth.admin.generateLink({
    type: 'recovery',
    email,
  })

  if (error) {
    // Do not leak whether the email exists unless it's an unexpected server failure
    console.error('Password recovery link error:', error.message)
    redirect('/forgot-password?success=1')
  }

  const hashedToken = data?.properties?.hashed_token
  if (hashedToken) {
    const resetUrl = `${siteUrl}/auth/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`
    try {
      const htmlStr = await render(ResetPasswordEmail({ resetUrl }) as React.ReactElement)
      await transporter.sendMail({
        from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
        to: email,
        subject: 'Reset your UR Wallet password',
        html: htmlStr,
      })
    } catch (e: any) {
      console.error('Failed to send reset email:', e)
      redirect('/forgot-password?error=Could+not+send+reset+email.+Please+try+again+later.')
    }
  }

  redirect('/forgot-password?success=1')
}

// UPDATE PASSWORD (called from /auth/reset-password after user clicks email link)
export async function updatePassword(formData: FormData) {
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string
  const tokenHash = (formData.get('tokenHash') as string)?.trim() || ''

  const tokenQuery = tokenHash ? `&token_hash=${encodeURIComponent(tokenHash)}&type=recovery` : ''

  if (!password || password.length < 6) {
    redirect(`/auth/reset-password?error=Password+must+be+at+least+6+characters${tokenQuery}`)
  }
  if (password !== confirmPassword) {
    redirect(`/auth/reset-password?error=Passwords+do+not+match${tokenQuery}`)
  }

  const supabase = await createClient()

  if (tokenHash) {
    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    })
    if (verifyError) {
      redirect('/auth/reset-password?error=This+reset+link+is+invalid+or+has+expired.+Please+request+a+new+one.')
    }
  }

  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    redirect(`/auth/reset-password?error=${encodeURIComponent(error.message)}`)
  }

  redirect('/wallet?reset=1')
}

// ADMIN: SEND DAILY PUZZLE LIVE ALERT TO ALL MEMBERS VIA BCC
export async function sendDailyPuzzleAlert(challengeId?: string): Promise<{ success?: boolean; count?: number; error?: string }> {
  try {
    const adminClient = createAdminClient()
    const { data: users, error } = await adminClient
      .from('profiles')
      .select('email')
      .eq('role', 'user')

    if (error) {
      return { error: error.message }
    }

    const emails = Array.from(
      new Set(
        (users || [])
          .map((u) => (u.email || '').trim())
          .filter((e) => e.includes('@'))
      )
    )

    if (emails.length === 0) {
      return { error: 'No member emails found.' }
    }

    const htmlStr = await render(
      DailyPuzzleEmail({ loginUrl: `${siteUrl}/` }) as React.ReactElement
    )

    await sendBccBroadcast({
      emails,
      subject: '⚡ New Daily Quest Puzzle Is Live Now!',
      html: htmlStr,
      context: 'Daily puzzle',
    })

    // Stamp alert_sent_at if column exists so automated cron skips double-sending
    try {
      const targetDate = getCairoDateAndHour().dateStr
      if (challengeId) {
        await adminClient
          .from('daily_challenges')
          .update({ alert_sent_at: new Date().toISOString() })
          .eq('id', challengeId)
      } else {
        await adminClient
          .from('daily_challenges')
          .update({ alert_sent_at: new Date().toISOString() })
          .eq('active_date', targetDate)
      }
    } catch {
      // Column alert_sent_at may not exist yet
    }

    return { success: true, count: emails.length }
  } catch (e: any) {
    console.error('Failed to send daily puzzle alert:', e)
    return { error: e?.message || 'Failed to send puzzle alert email.' }
  }
}

// CRON: AUTO-PUBLISH (IF NEEDED) AND SEND 8:00 PM EGYPT DAILY PUZZLE ALERT
export async function runDailyPuzzleCron(): Promise<{
  success: boolean
  skipped?: boolean
  reason?: string
  characterId?: string
  alertCount?: number
  error?: string
}> {
  try {
    const adminClient = createAdminClient()
    const { dateStr: todayEgypt } = getCairoDateAndHour()

    // Check if today already has a challenge
    let todayChallenge: { id: string; character_id: string; alert_sent_at?: string | null } | null = null
    const withCol = await adminClient
      .from('daily_challenges')
      .select('id, character_id, alert_sent_at')
      .eq('active_date', todayEgypt)
      .maybeSingle()

    if (withCol.error) {
      // Fallback if alert_sent_at column hasn't been added yet
      const withoutCol = await adminClient
        .from('daily_challenges')
        .select('id, character_id')
        .eq('active_date', todayEgypt)
        .maybeSingle()
      todayChallenge = withoutCol.data || null
    } else {
      todayChallenge = withCol.data || null
    }

    // If no challenge is set for today yet, pick a random unused character
    if (!todayChallenge) {
      const { BIBLE_CHARACTERS } = await import('@/data/bible-characters')
      const { data: usedRows } = await adminClient
        .from('daily_challenges')
        .select('character_id')
      const usedSet = new Set((usedRows || []).map((r: any) => r.character_id))
      const available = BIBLE_CHARACTERS.filter(c => !usedSet.has(c.id))

      if (available.length === 0) {
        return { success: false, error: 'No unused Bible characters remaining.' }
      }

      const chosen = available[Math.floor(Math.random() * available.length)]
      const { data: inserted, error: insertErr } = await adminClient
        .from('daily_challenges')
        .insert({
          character_id: chosen.id,
          active_date: todayEgypt,
        })
        .select('id, character_id')
        .single()

      if (insertErr || !inserted) {
        return { success: false, error: insertErr?.message || 'Failed to create daily challenge.' }
      }

      todayChallenge = inserted
    }

    if (todayChallenge.alert_sent_at) {
      return {
        success: true,
        skipped: true,
        reason: 'Alert already sent for today.',
        characterId: todayChallenge.character_id,
      }
    }

    const alertRes = await sendDailyPuzzleAlert(todayChallenge.id)
    if (alertRes.error) {
      return { success: false, error: alertRes.error }
    }

    revalidatePath('/admin')
    revalidatePath('/wallet')

    return {
      success: true,
      characterId: todayChallenge.character_id,
      alertCount: alertRes.count,
    }
  } catch (e: any) {
    console.error('Daily puzzle cron failed:', e)
    return { success: false, error: e?.message || 'Daily puzzle cron failed.' }
  }
}

// ==========================================
// SECRET SANTA ACTIONS
// ==========================================

async function verifyNotMemberUser(): Promise<string | null> {
  try {
    const supabase = await createClient()
    const { data: authData } = await supabase.auth.getUser()
    if (!authData.user) return null
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .single()
    if (profile?.role !== 'admin') {
      return 'Unauthorized: admin access required.'
    }
    return null
  } catch {
    return null
  }
}

export async function createSecretSantaGroup(name: string): Promise<{ success?: boolean; groupId?: string; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  const cleanName = name.trim()
  if (!cleanName) return { error: 'Please enter a group name.' }

  try {
    const adminClient = createAdminClient()
    const { data, error } = await adminClient
      .from('secret_santa_groups')
      .insert({ name: cleanName })
      .select('id')
      .single()

    if (error) return { error: error.message }

    revalidatePath('/admin')
    return { success: true, groupId: data.id }
  } catch (e: any) {
    return { error: e?.message || 'Failed to create Secret Santa group.' }
  }
}

export async function deleteSecretSantaGroup(groupId: string): Promise<{ success?: boolean; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }

  try {
    const adminClient = createAdminClient()
    const { data: sentRows } = await adminClient
      .from('secret_santa_assignments')
      .select('id')
      .eq('group_id', groupId)
      .not('email_sent_at', 'is', null)
      .limit(1)

    if (sentRows && sentRows.length > 0) {
      return { error: 'Cannot delete a group whose emails have already been sent.' }
    }

    const { error } = await adminClient
      .from('secret_santa_groups')
      .delete()
      .eq('id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to delete Secret Santa group.' }
  }
}

export async function loadDefaultSecretSantaParticipants(groupId: string): Promise<{ success?: boolean; count?: number; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }

  try {
    const adminClient = createAdminClient()
    const ids = DEFAULT_SECRET_SANTA_USERS.map(u => u.id)
    const { data: existingProfiles, error: profErr } = await adminClient
      .from('profiles')
      .select('id')
      .in('id', ids)

    if (profErr) return { error: profErr.message }
    if (!existingProfiles || existingProfiles.length === 0) {
      return { error: 'No matching participant profiles found.' }
    }

    const { error } = await adminClient
      .from('secret_santa_participants')
      .upsert(
        existingProfiles.map(p => ({ group_id: groupId, user_id: p.id })),
        { onConflict: 'group_id,user_id', ignoreDuplicates: true }
      )

    if (error) return { error: error.message }

    if (DEFAULT_SECRET_SANTA_GUESTS.length > 0) {
      const { error: guestErr } = await adminClient
        .from('secret_santa_participants')
        .upsert(
          DEFAULT_SECRET_SANTA_GUESTS.map(name => ({ group_id: groupId, guest_name: name })),
          { onConflict: 'group_id,guest_name', ignoreDuplicates: true }
        )
      if (guestErr) return { error: guestErr.message }
    }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true, count: existingProfiles.length + DEFAULT_SECRET_SANTA_GUESTS.length }
  } catch (e: any) {
    return { error: e?.message || 'Failed to load default participants.' }
  }
}

export async function addSecretSantaParticipant(userId: string, groupId: string): Promise<{ success?: boolean; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }
  if (!userId) return { error: 'Please choose a member to add.' }

  try {
    const adminClient = createAdminClient()
    const { data: existingAssignments } = await adminClient
      .from('secret_santa_assignments')
      .select('id')
      .eq('group_id', groupId)
      .limit(1)

    if (existingAssignments && existingAssignments.length > 0) {
      return { error: 'Matches are already generated for this group. Reset matches first before changing participants.' }
    }

    const { error } = await adminClient
      .from('secret_santa_participants')
      .upsert({ group_id: groupId, user_id: userId }, { onConflict: 'group_id,user_id', ignoreDuplicates: true })

    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to add participant.' }
  }
}

export async function addSecretSantaGuest(guestName: string, groupId: string): Promise<{ success?: boolean; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }
  const cleanName = guestName.trim()
  if (!cleanName) return { error: 'Please enter a guest name.' }

  try {
    const adminClient = createAdminClient()
    const { data: existingAssignments } = await adminClient
      .from('secret_santa_assignments')
      .select('id')
      .eq('group_id', groupId)
      .limit(1)

    if (existingAssignments && existingAssignments.length > 0) {
      return { error: 'Matches are already generated for this group. Reset matches first before changing participants.' }
    }

    const { error } = await adminClient
      .from('secret_santa_participants')
      .upsert({ group_id: groupId, guest_name: cleanName }, { onConflict: 'group_id,guest_name', ignoreDuplicates: true })

    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to add offline guest.' }
  }
}

export async function removeSecretSantaParticipant(participantId: string, groupId: string): Promise<{ success?: boolean; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!participantId || !groupId) return { error: 'Missing participant or group ID.' }

  try {
    const adminClient = createAdminClient()
    const { data: existingAssignments } = await adminClient
      .from('secret_santa_assignments')
      .select('id')
      .eq('group_id', groupId)
      .limit(1)

    if (existingAssignments && existingAssignments.length > 0) {
      return { error: 'Reset matches in this group first before removing a participant.' }
    }

    const { error } = await adminClient
      .from('secret_santa_participants')
      .delete()
      .eq('id', participantId)
      .eq('group_id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to remove participant.' }
  }
}

export async function resetSecretSantaMatches(groupId: string): Promise<{ success?: boolean; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }

  try {
    const adminClient = createAdminClient()
    const { error } = await adminClient
      .from('secret_santa_assignments')
      .delete()
      .eq('group_id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to reset matches.' }
  }
}

export async function generateSecretSantaMatches(groupId: string): Promise<{ success?: boolean; count?: number; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }

  try {
    const adminClient = createAdminClient()
    const { data: participants, error: pErr } = await adminClient
      .from('secret_santa_participants')
      .select('id, user_id')
      .eq('group_id', groupId)

    if (pErr) return { error: pErr.message }

    const nodes = (participants || [])
      .filter((p: any) => Boolean(p.id))
      .map((p: any) => ({
        participantId: p.id as string,
        userId: (p.user_id as string) || null,
      }))

    if (nodes.length < 3) {
      return { error: 'Need at least 3 participants in this group to generate valid Secret Santa pairs.' }
    }

    const pairs = generateSecretSantaPairs(nodes).map(pair => ({
      ...pair,
      group_id: groupId,
    }))

    // Clear previous assignments in this group only before inserting the fresh cycle
    const { error: delErr } = await adminClient
      .from('secret_santa_assignments')
      .delete()
      .eq('group_id', groupId)

    if (delErr) return { error: delErr.message }

    const { error: insErr } = await adminClient
      .from('secret_santa_assignments')
      .insert(pairs)

    if (insErr) return { error: insErr.message }

    revalidatePath('/admin')
    revalidatePath('/wallet')
    return { success: true, count: pairs.length }
  } catch (e: any) {
    return { error: e?.message || 'Failed to generate Secret Santa matches.' }
  }
}

export async function sendSecretSantaSampleEmail(): Promise<{ success?: boolean; to?: string; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }

  try {
    const recipient = process.env.GMAIL_USER
    if (!recipient) return { error: 'GMAIL_USER environment variable is not configured.' }

    const htmlStr = await render(
      SecretSantaEmail({ revealUrl: `${siteUrl}/wallet?tab=santa` }) as React.ReactElement
    )

    await transporter.sendMail({
      from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
      to: recipient,
      subject: '[SAMPLE] 🎄 Secret Santa Is Live! Reveal Your Match',
      html: htmlStr,
    })

    return { success: true, to: recipient }
  } catch (e: any) {
    console.error('Failed to send Secret Santa sample email:', e)
    return { error: e?.message || 'Failed to send sample email.' }
  }
}

export async function sendSecretSantaEmails(groupId: string): Promise<{ success?: boolean; count?: number; error?: string }> {
  const authErr = await verifyNotMemberUser()
  if (authErr) return { error: authErr }
  if (!groupId) return { error: 'Missing group ID.' }

  try {
    const adminClient = createAdminClient()
    const { data: assignments, error: aErr } = await adminClient
      .from('secret_santa_assignments')
      .select('id, giver_user_id')
      .eq('group_id', groupId)

    if (aErr) return { error: aErr.message }
    if (!assignments || assignments.length === 0) {
      return { error: 'Generate Secret Santa matches for this group first before sending emails.' }
    }

    // Only email registered website participants in this group (skip offline guests)
    const registeredAssignments = assignments.filter((a: any) => Boolean(a.giver_user_id))
    const giverUserIds = registeredAssignments.map((a: any) => a.giver_user_id as string)

    if (giverUserIds.length === 0) {
      return { error: 'No registered participants with email accounts found in this group.' }
    }

    const { data: profiles, error: pErr } = await adminClient
      .from('profiles')
      .select('id, email')
      .in('id', giverUserIds)

    if (pErr) return { error: pErr.message }

    const emails = Array.from(
      new Set(
        (profiles || [])
          .map((p: any) => (p.email || '').trim())
          .filter((e: string) => e.includes('@'))
      )
    )

    if (emails.length === 0) {
      return { error: 'No valid emails found for Secret Santa participants in this group.' }
    }

    const htmlStr = await render(
      SecretSantaEmail({ revealUrl: `${siteUrl}/wallet?tab=santa` }) as React.ReactElement
    )

    await sendBccBroadcast({
      emails,
      subject: '🎄 Secret Santa Is Live! Reveal Your Match',
      html: htmlStr,
      context: 'Secret Santa',
    })

    await adminClient
      .from('secret_santa_assignments')
      .update({ email_sent_at: new Date().toISOString() })
      .in('id', registeredAssignments.map((a: any) => a.id))

    revalidatePath('/admin')
    return { success: true, count: emails.length }
  } catch (e: any) {
    console.error('Failed to send Secret Santa emails:', e)
    return { error: e?.message || 'Failed to send Secret Santa emails.' }
  }
}

export async function revealMySecretSanta(assignmentId?: string): Promise<{ success?: boolean; error?: string }> {
  try {
    const supabase = await createClient()
    const { data: authData } = await supabase.auth.getUser()
    if (!authData.user) return { error: 'Not signed in.' }

    const adminClient = createAdminClient()
    let query = adminClient
      .from('secret_santa_assignments')
      .select('id, revealed_at')
      .eq('giver_user_id', authData.user.id)

    if (assignmentId) {
      query = query.eq('id', assignmentId)
    }

    const { data: existing } = await query.maybeSingle()

    if (!existing) return { error: 'You are not assigned a Secret Santa match.' }

    if (!existing.revealed_at) {
      await adminClient
        .from('secret_santa_assignments')
        .update({ revealed_at: new Date().toISOString() })
        .eq('id', existing.id)
    }

    revalidatePath('/admin')
    return { success: true }
  } catch (e: any) {
    return { error: e?.message || 'Failed to mark reveal.' }
  }
}
