import { Users, Coins, Mail, Plus, Trophy, Cake, Calendar, CheckCircle, Clock, Sparkles, Award, TrendingUp, TrendingDown } from 'lucide-react';
import { registerMember, distributeVerses, sendBirthdayAction, distributeSchedule, distributeLeaderboard, finalizeRankArrowsNow } from '@/app/actions';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { calculateRankTrends } from '@/lib/rankTrends';
import { getCairoChallengeCutoffDate } from '@/lib/egyptTime';
import type { RecapStats } from '@/lib/semesterRecap';
import AwardForm from './AwardForm';
import AdminSchedule from './AdminSchedule';
import MemoriesAdmin from './MemoriesAdmin';
import DailyChallengeAdmin from './DailyChallengeAdmin';
import SecretSantaAdmin from './SecretSantaAdmin';
import { SubmitButton } from '@/components/SubmitButton';
import { render } from '@react-email/render';
import SecretSantaEmail from '@/emails/SecretSantaEmail';
import React from 'react';

export default async function AdminDashboard(props: { searchParams?: Promise<{ error?: string }> }) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    redirect('/?error=' + encodeURIComponent('Please sign in with an admin account.'));
  }

  const { data: callerProfile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', authData.user.id)
    .single();

  if (callerProfile?.role !== 'admin') {
    redirect('/wallet');
  }

  const adminClient = createAdminClient();
  const { data: users } = await adminClient.from('profiles').select('id, email, full_name, date_of_birth').eq('role', 'user');
  const { data: allTransactions } = await adminClient.from('transactions').select('user_id, points_added, event_name, created_at');
  const { data: events } = await adminClient.from('events').select('*');

  // Memory albums
  let memoryAlbums: any[] = [];
  try {
    const { data } = await adminClient
      .from('memory_albums')
      .select('*, memory_photos(id, url)')
      .order('event_date', { ascending: false });
    memoryAlbums = data || [];
  } catch (e) {}

  // Daily Challenge data
  let todayChallenge: { id: string; character_id: string; active_date: string } | null = null;
  let usedChallenges: {
    id: string
    character_id: string
    active_date: string
    solver_count: number
    solvers: {
      userId: string
      userName: string
      solvedAt: string
      coinsAwarded: number
      rank: number
    }[]
  }[] = [];
  let usedCharacterIds: string[] = [];
  try {
    const cutoffStr = getCairoChallengeCutoffDate(20);

    // All-time used characters (for no-repeat logic)
    const { data: allChallenges } = await adminClient
      .from('daily_challenges')
      .select('id, character_id, active_date')
      .order('active_date', { ascending: false });

    if (allChallenges && allChallenges.length > 0) {
      usedCharacterIds = allChallenges.map(c => c.character_id);

      // Active challenge
      const activeRaw = allChallenges.find(c => c.active_date >= cutoffStr);
      todayChallenge = activeRaw || null;

      // Fetch all submissions with solver profile names
      const { data: allSubmissions } = await adminClient
        .from('challenge_submissions')
        .select('challenge_id, user_id, solved_at, coins_awarded')
        .order('solved_at', { ascending: true });

      const { data: allProfiles } = await adminClient
        .from('profiles')
        .select('id, email, full_name');

      const profileMap = new Map((allProfiles || []).map(p => [p.id, p.full_name || p.email || 'Member']));

      type SolverRecord = {
        userId: string
        userName: string
        solvedAt: string
        coinsAwarded: number
        rank: number
      }

      const submissionsByChallenge: Record<string, SolverRecord[]> = {};

      (allSubmissions || []).forEach(sub => {
        if (!submissionsByChallenge[sub.challenge_id]) {
          submissionsByChallenge[sub.challenge_id] = [];
        }
        const rank = submissionsByChallenge[sub.challenge_id].length + 1;
        submissionsByChallenge[sub.challenge_id].push({
          userId: sub.user_id,
          userName: profileMap.get(sub.user_id) || 'Member',
          solvedAt: sub.solved_at,
          coinsAwarded: sub.coins_awarded,
          rank,
        });
      });

      usedChallenges = allChallenges.map(ch => {
        const solvers = submissionsByChallenge[ch.id] || [];
        return {
          ...ch,
          solver_count: solvers.length,
          solvers,
        };
      });
    }
  } catch (e) {
    // daily_challenges table may not exist yet
  }

  // Schedule tracking
  const sixDaysAgo = new Date();
  sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);
  sixDaysAgo.setUTCHours(0, 0, 0, 0);
  const { data: scheduleLogs } = await adminClient.from('schedule_logs').select('user_id').gte('created_at', sixDaysAgo.toISOString());
  const usersWithSchedule = new Set(scheduleLogs?.map(v => v.user_id) || []);
  const receivedScheduleUsers = (users || []).filter(u => usersWithSchedule.has(u.id));
  const pendingScheduleUsers = (users || []).filter(u => !usersWithSchedule.has(u.id));

  // Top 5 Leaderboard tracking
  let leaderboardLogs: any[] = [];
  try {
    const { data: lbData } = await adminClient
      .from('leaderboard_logs')
      .select('user_id')
      .gte('created_at', sixDaysAgo.toISOString());
    leaderboardLogs = lbData || [];
  } catch (e) {}
  const usersWithLeaderboard = new Set(leaderboardLogs.map(v => v.user_id));
  const receivedLeaderboardUsers = (users || []).filter(u => usersWithLeaderboard.has(u.id));
  const pendingLeaderboardUsers = (users || []).filter(u => !usersWithLeaderboard.has(u.id));

  const [{ count: adminVersesCount }, { count: adminGiftsCount }] = await Promise.all([
    adminClient.from('verses').select('id', { count: 'exact', head: true }).then(r => r, () => ({ count: 0 })),
    adminClient.from('gifts').select('id', { count: 'exact', head: true }).then(r => r, () => ({ count: 0 })),
  ]);
  const adminRecapStats: Partial<RecapStats> = {
    memberCount: users?.length || 0,
    versesCount: adminVersesCount || 0,
    giftsCount: adminGiftsCount || 0,
    challengeSolvesCount: usedChallenges.reduce((sum, c) => sum + c.solver_count, 0),
  };

  // Secret Santa data (supports multiple independent groups + offline guest players)
  let santaTableReady = true;
  let santaGroupsReady = true;
  let santaGroupsRaw: { id: string; name: string }[] = [];
  let santaParticipantsRaw: { id: string; group_id?: string; user_id: string | null; guest_name: string | null }[] = [];
  let santaAssignmentsRaw: any[] = [];
  try {
    const groupsRes = await adminClient
      .from('secret_santa_groups')
      .select('id, name')
      .order('created_at', { ascending: true });

    if (groupsRes.error) {
      santaGroupsReady = false;
      const [partRes, assignRes] = await Promise.all([
        adminClient.from('secret_santa_participants').select('id, user_id, guest_name'),
        adminClient
          .from('secret_santa_assignments')
          .select('id, giver_participant_id, receiver_participant_id, giver_user_id, revealed_at, email_sent_at')
          .order('created_at', { ascending: true }),
      ]);
      if (partRes.error || assignRes.error) {
        santaTableReady = false;
      } else {
        santaGroupsRaw = [{ id: 'legacy-main', name: 'Main Group' }];
        santaParticipantsRaw = ((partRes.data || []) as any[]).map(p => ({ ...p, group_id: 'legacy-main' }));
        santaAssignmentsRaw = ((assignRes.data || []) as any[]).map(a => ({ ...a, group_id: 'legacy-main' }));
      }
    } else {
      santaGroupsRaw = (groupsRes.data || []) as { id: string; name: string }[];
      const [partRes, assignRes] = await Promise.all([
        adminClient.from('secret_santa_participants').select('id, group_id, user_id, guest_name'),
        adminClient
          .from('secret_santa_assignments')
          .select('id, group_id, giver_participant_id, receiver_participant_id, giver_user_id, revealed_at, email_sent_at')
          .order('created_at', { ascending: true }),
      ]);
      if (partRes.error || assignRes.error) {
        santaTableReady = false;
      } else {
        santaParticipantsRaw = (partRes.data || []) as any[];
        santaAssignmentsRaw = assignRes.data || [];
      }
    }
  } catch {
    santaTableReady = false;
  }

  const allUserMap = new Map((users || []).map(u => [u.id, {
    id: u.id,
    full_name: u.full_name || u.email || 'Member',
    email: u.email || '',
  }]));

  const allMappedParticipants = santaParticipantsRaw
    .map(p => {
      if (p.user_id) {
        const u = allUserMap.get(p.user_id);
        if (!u) return null;
        return {
          id: p.id,
          groupId: p.group_id || 'legacy-main',
          userId: p.user_id,
          full_name: u.full_name,
          email: u.email,
          isGuest: false,
        };
      }
      return {
        id: p.id,
        groupId: p.group_id || 'legacy-main',
        userId: null,
        full_name: p.guest_name || 'Guest',
        email: '',
        isGuest: true,
      };
    })
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const participantById = new Map(allMappedParticipants.map(p => [p.id, p]));
  const groupNameById = new Map(santaGroupsRaw.map(g => [g.id, g.name]));

  // Track which group(s) each registered member already belongs to
  const memberGroupsMap = new Map<string, string[]>();
  allMappedParticipants.forEach(p => {
    if (!p.userId) return;
    const gName = groupNameById.get(p.groupId) || 'Group';
    const existing = memberGroupsMap.get(p.userId) || [];
    if (!existing.includes(gName)) {
      memberGroupsMap.set(p.userId, [...existing, gName]);
    }
  });

  const santaGroups = santaGroupsRaw.map(g => {
    const groupParticipants = allMappedParticipants
      .filter(p => p.groupId === g.id)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    const groupAssignments = santaAssignmentsRaw
      .filter(a => (a.group_id || 'legacy-main') === g.id)
      .map(a => {
        const giver = participantById.get(a.giver_participant_id);
        const receiver = participantById.get(a.receiver_participant_id);
        return {
          id: a.id as string,
          giver_name: giver?.full_name || 'Member',
          receiver_name: receiver?.full_name || 'Member',
          isGuestGiver: Boolean(giver?.isGuest),
          isGuestReceiver: Boolean(receiver?.isGuest),
          revealed_at: (a.revealed_at as string) || null,
          email_sent_at: (a.email_sent_at as string) || null,
        };
      });

    return {
      id: g.id,
      name: g.name,
      participants: groupParticipants,
      assignments: groupAssignments,
    };
  });

  const santaAllMembers = (users || [])
    .map(u => ({
      id: u.id,
      full_name: u.full_name || u.email || 'Member',
      email: u.email || '',
      existingGroupNames: memberGroupsMap.get(u.id) || [],
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  const santaPreviewSiteUrl = process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` :
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'));
  const santaEmailPreviewHtml = await render(
    SecretSantaEmail({ revealUrl: `${santaPreviewSiteUrl}/wallet?tab=santa` }) as React.ReactElement
  );

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const { data: todayVersesData } = await adminClient
    .from('verses')
    .select('user_id, created_at')
    .gte('created_at', startOfToday.toISOString())
    .order('created_at', { ascending: false });
    
  const todayVersesLog = (todayVersesData || []).map(v => {
    const user = users?.find(u => u.id === v.user_id);
    return { ...v, user_name: user?.full_name || user?.email || 'Unknown Member' };
  });

  const searchParams = await props.searchParams;
  const errorMsg = searchParams?.error;

  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();

  const upcomingBirthdays = (users || [])
    .filter(u => u.date_of_birth)
    .map(u => {
      const parts = u.date_of_birth.split('-');
      if (parts.length !== 3) return null;
      const month = parseInt(parts[1], 10);
      const day = parseInt(parts[2], 10);
      
      let nextBirthdayYear = today.getFullYear();
      let nextBday = new Date(nextBirthdayYear, month - 1, day);
      let daysUntil = Math.ceil((nextBday.getTime() - today.getTime()) / (1000 * 3600 * 24));
      
      // If the birthday was more than 4 days ago, set it to next year
      if (daysUntil < -4) {
        nextBirthdayYear++;
        nextBday = new Date(nextBirthdayYear, month - 1, day);
        daysUntil = Math.ceil((nextBday.getTime() - today.getTime()) / (1000 * 3600 * 24));
      }
      
      return { ...u, month, day, daysUntil, nextBday };
    })
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .sort((a, b) => (a as any).daysUntil - (b as any).daysUntil)
    .slice(0, 5);

  type LeaderboardEntry = {
    userId: string;
    name: string;
    totalCoins: number;
    badges: Set<string>;
  };

  const leaderboardMap = new Map<string, LeaderboardEntry>();
  
  users?.forEach(u => {
    leaderboardMap.set(u.id, { userId: u.id, name: u.full_name || u.email, totalCoins: 0, badges: new Set() });
  });

  allTransactions?.forEach(tx => {
    if (leaderboardMap.has(tx.user_id)) {
      const entry = leaderboardMap.get(tx.user_id)!;
      entry.totalCoins += tx.points_added;
      if (tx.event_name && tx.event_name !== 'Custom Points' && !tx.event_name.toLowerCase().includes('verse')) {
        entry.badges.add(tx.event_name);
      }
    }
  });

  const leaderboard = Array.from(leaderboardMap.values()).sort((a, b) => b.totalCoins - a.totalCoins);
  const uniqueScores = Array.from(new Set(leaderboard.map(u => u.totalCoins))).sort((a, b) => b - a);

  const cookieStore = await cookies();
  const settledCookieRaw = cookieStore.get('ur_arrows_settled_at')?.value;
  const cookieSettledAt = settledCookieRaw ? parseInt(settledCookieRaw, 10) : null;
  const allUserIds = (users || []).map(u => u.id);
  const trendResult = calculateRankTrends(allUserIds, allTransactions, cookieSettledAt);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-10 border-b border-secondary/30 pb-6">
        <h1 className="text-3xl font-bold text-foreground">Admin Controls</h1>
        <p className="text-sm text-foreground/60 mt-2">Manage the family, award UR-coins, and distribute the verses of the day.</p>
        
        {errorMsg && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm font-medium">
            ⚠️ Error: {errorMsg}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Register Member */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-5 h-5 text-primary" />
            <h2 className="font-bold text-lg text-foreground">Register Member</h2>
          </div>
          <p className="text-xs text-foreground/60 mb-6 leading-relaxed flex-1">
            Add a new member. They will automatically receive a beautifully styled welcome email containing their login credentials.
          </p>
          <form className="space-y-5" action={registerMember}>
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">Full Name</label>
              <input name="fullName" type="text" className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none transition-all" placeholder="John Doe" required />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">Email Address</label>
              <input name="email" type="email" className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none transition-all" placeholder="member@example.com" required />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">Major</label>
              <input name="major" type="text" className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none transition-all" placeholder="e.g. Computer Science" required />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">Birthday (Opt)</label>
              <div className="flex gap-2">
                <select name="dob_month" className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none text-foreground/70">
                  <option value="">Month</option>
                  <option value="01">Jan</option>
                  <option value="02">Feb</option>
                  <option value="03">Mar</option>
                  <option value="04">Apr</option>
                  <option value="05">May</option>
                  <option value="06">Jun</option>
                  <option value="07">Jul</option>
                  <option value="08">Aug</option>
                  <option value="09">Sep</option>
                  <option value="10">Oct</option>
                  <option value="11">Nov</option>
                  <option value="12">Dec</option>
                </select>
                <select name="dob_day" className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none text-foreground/70">
                  <option value="">Day</option>
                  {Array.from({length: 31}).map((_, i) => <option key={i} value={String(i+1).padStart(2, '0')}>{i+1}</option>)}
                </select>
                <input name="dob_year" type="number" placeholder="Year" min="1900" max={new Date().getFullYear()} className="w-20 px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm bg-gray-50 outline-none" />
              </div>
            </div>
            <SubmitButton loadingText="Adding..." className="w-full bg-foreground text-white py-3 rounded-xl text-sm font-bold hover:bg-foreground/90 transition-colors shadow-sm">
              Add Member & Send Email
            </SubmitButton>
          </form>
        </div>

        {/* Award UR-coins */}
        <AwardForm users={users || []} />

        {/* Verse of the Day */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <Mail className="w-5 h-5 text-secondary" />
            <h2 className="font-bold text-lg text-foreground">Distribute Verses</h2>
          </div>
          <p className="text-xs text-foreground/60 mb-6 leading-relaxed">
            Picks a daily pool of 10 random verses from your collection, then distributes 1 to everyone in small batches (20 at a time), or sends 1 to a specific targeted member.
          </p>
          <div className="bg-background border border-secondary/40 rounded-xl p-6 mb-6 text-center flex-1 flex flex-col justify-center items-center relative">
             <div className="absolute top-0 left-1/2 -translate-x-1/2 -mt-3 bg-white px-2 text-secondary text-xl">✨</div>
             <p className="text-sm text-foreground font-medium mt-2">
              Ready to distribute verses to the family!
             </p>
          </div>
          <form action={distributeVerses} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">Select Target</label>
              <select 
                name="userId" 
                className="w-full px-4 py-2 border border-secondary/30 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary text-sm bg-gray-50 outline-none transition-all"
              >
                <option value="all">Everyone (Send next 20)</option>
                {users?.map(u => (
                  <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
                ))}
              </select>
            </div>
            <SubmitButton loadingText="Distributing..." className="w-full border-2 border-secondary text-secondary py-3 rounded-xl text-sm font-bold hover:bg-secondary hover:text-white transition-colors cursor-pointer">
              Randomize & Send Emails
            </SubmitButton>
          </form>
        </div>

        {/* Today's Verses Log */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm lg:col-span-2 flex flex-col h-[420px]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-secondary" />
              <h2 className="font-bold text-lg text-foreground">Today's Distributions Log</h2>
            </div>
            <span className="bg-secondary/10 text-secondary px-3 py-1 rounded-full text-xs font-bold">
              {todayVersesLog.length} sent today
            </span>
          </div>
          <div className="overflow-y-auto flex-1 pr-2 space-y-2">
            {todayVersesLog.length === 0 ? (
              <div className="h-full flex items-center justify-center text-foreground/50 text-sm italic">
                No verses sent yet today.
              </div>
            ) : (
              todayVersesLog.map((log, i) => (
                <div key={i} className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 border border-gray-100 hover:bg-gray-50 transition-colors">
                  <span className="font-medium text-sm text-foreground truncate mr-4">
                    {log.user_name}
                  </span>
                  <span className="text-xs font-bold text-secondary/70 shrink-0">
                    {(() => {
                      const d = new Date(log.created_at);
                      // Add 3 hours for UTC+3 (Cairo Time)
                      d.setUTCHours(d.getUTCHours() + 3);
                      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
                    })()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
      
      {/* Weekly Schedule Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">
        
        {/* Distribute Schedule */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <Calendar className="w-5 h-5 text-secondary" />
            <h2 className="font-bold text-lg text-foreground">Distribute Weekly Schedule</h2>
          </div>
          <p className="text-xs text-foreground/60 mb-6 leading-relaxed">
            Select events to include in the weekly schedule email. You can batch send 20 at a time to members who haven't received it in the last 6 days.
          </p>
          
          <form action={distributeSchedule} className="flex-1 flex flex-col">
            <div className="mb-6 bg-gray-50/50 p-4 rounded-xl border border-gray-100 max-h-[250px] overflow-y-auto space-y-3">
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-3">Include Events</label>
              {events?.map(event => (
                <label key={event.id} className="flex items-start gap-3 cursor-pointer group">
                  <div className="pt-0.5">
                    <input type="checkbox" name="eventIds" value={event.id} defaultChecked className="w-4 h-4 text-secondary rounded border-gray-300 focus:ring-secondary/20 transition-all cursor-pointer" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-foreground group-hover:text-secondary transition-colors">{event.title}</span>
                    <span className="text-xs text-foreground/60">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][event.day_of_week]} at {event.start_time}</span>
                  </div>
                </label>
              ))}
              {(!events || events.length === 0) && (
                <p className="text-xs text-foreground/50 italic">No events configured in the schedule.</p>
              )}
            </div>
            
            <div className="mt-auto space-y-4">
              <SubmitButton loadingText="Sending..." className="w-full border-2 border-secondary text-secondary py-3 rounded-xl text-sm font-bold hover:bg-secondary hover:text-white transition-colors cursor-pointer">
                Send Schedule Emails
              </SubmitButton>
            </div>
          </form>
        </div>

        {/* Schedule Tracking Log */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col h-[520px]">
          <div className="flex items-center gap-3 mb-6">
            <Clock className="w-5 h-5 text-secondary" />
            <h2 className="font-bold text-lg text-foreground">Schedule Distribution Status</h2>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="bg-green-50 rounded-xl p-4 border border-green-100 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black text-green-600 mb-1">{receivedScheduleUsers.length}</span>
              <span className="text-xs font-bold text-green-600/70 uppercase tracking-wider">Received</span>
            </div>
            <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black text-amber-600 mb-1">{pendingScheduleUsers.length}</span>
              <span className="text-xs font-bold text-amber-600/70 uppercase tracking-wider">Pending</span>
            </div>
          </div>
          
          <div className="flex-1 overflow-hidden flex flex-col">
            <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-3">Pending Members ({pendingScheduleUsers.length})</label>
            <div className="overflow-y-auto pr-2 space-y-2 flex-1">
              {pendingScheduleUsers.length === 0 ? (
                <div className="h-full flex items-center justify-center text-foreground/50 text-sm italic">
                  All members have received the schedule!
                </div>
              ) : (
                pendingScheduleUsers.map((user, i) => (
                  <div key={user.id} className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 border border-gray-100 hover:bg-gray-50 transition-colors">
                    <span className="font-medium text-sm text-foreground truncate mr-4">
                      {user.full_name || user.email}
                    </span>
                    <div className="w-2 h-2 rounded-full bg-amber-400 shrink-0"></div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Top 5 Leaderboard Distribution Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">
        
        {/* Distribute Top 5 Email */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="font-bold text-lg text-foreground">Distribute Top 5 Leaderboard</h2>
          </div>
          <p className="text-xs text-foreground/60 mb-6 leading-relaxed">
            Send a celebratory email showcasing our current top 5 champions. You can batch send 20 at a time to members who haven't received it in the last 6 days.
          </p>

          {/* Live Top 5 Preview Card */}
          <div className="mb-6 bg-amber-50/40 p-4 rounded-xl border border-amber-200/60 space-y-2">
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-bold text-amber-800 uppercase tracking-widest flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Current Top 5 Preview
              </label>
              <span className="text-[10px] font-bold text-amber-700/60 uppercase">Live Points</span>
            </div>

            {leaderboard.slice(0, 5).map((entry, idx) => (
              <div key={entry.userId} className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/90 border border-amber-100 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                  </span>
                  <span className="font-bold text-foreground truncate max-w-[170px]">{entry.name}</span>
                </div>
                <span className="font-black text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-md">
                  {entry.totalCoins} coins
                </span>
              </div>
            ))}
            {leaderboard.length === 0 && (
              <p className="text-xs text-foreground/50 italic py-2">No members have points yet.</p>
            )}
          </div>

          <form action={distributeLeaderboard} className="flex-1 flex flex-col justify-end space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-2">
                Personal Celebration Note (Optional)
              </label>
              <input 
                name="customNote" 
                type="text" 
                placeholder="e.g. Huge congratulations to our leaders! Keep up the wonderful spirit!" 
                className="w-full px-4 py-2 border border-secondary/30 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary text-sm bg-gray-50 outline-none transition-all placeholder:text-gray-400"
              />
            </div>

            <SubmitButton loadingText="Sending Top 5 Emails..." className="w-full bg-amber-500 hover:bg-amber-600 text-white py-3 rounded-xl text-sm font-bold shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2">
              <Trophy className="w-4 h-4" />
              Send Top 5 Emails
            </SubmitButton>
          </form>
        </div>

        {/* Top 5 Distribution Status */}
        <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm flex flex-col h-[560px]">
          <div className="flex items-center gap-3 mb-6">
            <Award className="w-5 h-5 text-amber-500" />
            <h2 className="font-bold text-lg text-foreground">Top 5 Distribution Status</h2>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="bg-green-50 rounded-xl p-4 border border-green-100 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black text-green-600 mb-1">{receivedLeaderboardUsers.length}</span>
              <span className="text-xs font-bold text-green-600/70 uppercase tracking-wider">Received</span>
            </div>
            <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black text-amber-600 mb-1">{pendingLeaderboardUsers.length}</span>
              <span className="text-xs font-bold text-amber-600/70 uppercase tracking-wider">Pending</span>
            </div>
          </div>
          
          <div className="flex-1 overflow-hidden flex flex-col">
            <label className="block text-[11px] font-bold text-foreground/50 uppercase tracking-widest mb-3">
              Pending Members ({pendingLeaderboardUsers.length})
            </label>
            <div className="overflow-y-auto pr-2 space-y-2 flex-1">
              {pendingLeaderboardUsers.length === 0 ? (
                <div className="h-full flex items-center justify-center text-foreground/50 text-sm italic">
                  All members have received the Top 5 celebration email!
                </div>
              ) : (
                pendingLeaderboardUsers.map((user) => (
                  <div key={user.id} className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 border border-gray-100 hover:bg-gray-50 transition-colors">
                    <span className="font-medium text-sm text-foreground truncate mr-4">
                      {user.full_name || user.email}
                    </span>
                    <div className="w-2 h-2 rounded-full bg-amber-400 shrink-0"></div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Upcoming Birthdays */}
      {upcomingBirthdays.length > 0 && (
        <div className="mt-8 bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <Cake className="w-5 h-5 text-secondary" />
            <h2 className="font-bold text-xl text-foreground">Upcoming Birthdays</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {upcomingBirthdays.map((u, i) => (
              <div key={i} className="border border-gray-100 bg-gray-50/50 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-foreground text-lg">{u.full_name || u.email || 'Member'}</h3>
                  <p className="text-sm text-foreground/50 mb-4 mt-1">
                    {u.nextBday.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} 
                    <span className="font-bold text-secondary ml-2">
                      ({u.daysUntil === 0 ? 'Today!' : u.daysUntil === -1 ? 'Yesterday' : u.daysUntil < 0 ? `${Math.abs(u.daysUntil)} days ago` : `in ${u.daysUntil} day${u.daysUntil > 1 ? 's' : ''}`})
                    </span>
                  </p>
                </div>
                <form action={sendBirthdayAction}>
                  <input type="hidden" name="userId" value={u.id} />
                  <SubmitButton loadingText="Sending..." className="w-full bg-secondary/10 text-secondary hover:bg-secondary hover:text-white py-2.5 rounded-xl text-sm font-bold transition-colors">
                    Send Birthday Email
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8">
        <AdminSchedule initialEvents={events || []} />
      </div>

      {/* Leaderboard Section */}
      <div className="mt-8 bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm">
        <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
          <Trophy className="w-5 h-5 text-secondary" />
          <h2 className="font-bold text-xl text-foreground">Community Leaderboard</h2>
        </div>

        {trendResult.isSessionInProgress && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 bg-amber-50/90 border border-amber-200 rounded-xl mb-6">
            <div className="flex items-center gap-2.5 text-xs font-bold text-amber-900">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
              <span>
                Points session in progress: Rank trend arrows are paused and will settle in {trendResult.remainingMinutes} min (giving you time to add all event points).
              </span>
            </div>
            <form action={finalizeRankArrowsNow}>
              <SubmitButton
                loadingText="Applying..."
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                Apply Arrows Now
              </SubmitButton>
            </form>
          </div>
        )}
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="py-4 px-4 text-[11px] font-bold text-foreground/50 uppercase tracking-widest w-16">Rank</th>
                <th className="py-4 px-4 text-[11px] font-bold text-foreground/50 uppercase tracking-widest">Name</th>
                <th className="py-4 px-4 text-[11px] font-bold text-foreground/50 uppercase tracking-widest text-right">Coins</th>
                <th className="py-4 px-4 text-[11px] font-bold text-foreground/50 uppercase tracking-widest">Badges</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((user) => {
                const userRank = uniqueScores.indexOf(user.totalCoins) + 1;
                const trendItem = trendResult.userTrends.get(user.userId);
                return (
                <tr key={user.userId} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                  <td className="py-4 px-4 font-bold text-foreground/50">#{userRank}</td>
                  <td className="py-4 px-4 font-bold text-foreground">
                    <div className="flex items-center gap-2">
                      <span>{user.name}</span>
                      {trendItem?.trend === 'up' && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-black bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-xs"
                          title={`Climbed ${trendItem.diff} ${trendItem.diff === 1 ? 'rank' : 'ranks'}${trendItem.prevRank ? ` (was #${trendItem.prevRank})` : ''}`}
                        >
                          <TrendingUp className="w-3 h-3 stroke-[2.5]" />
                          <span>{trendItem.diff > 0 ? `+${trendItem.diff}` : ''}</span>
                        </span>
                      )}
                      {trendItem?.trend === 'down' && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-black bg-rose-50 text-rose-600 border border-rose-200/80 shadow-xs"
                          title={`Dropped ${trendItem.diff} ${trendItem.diff === 1 ? 'rank' : 'ranks'}${trendItem.prevRank ? ` (was #${trendItem.prevRank})` : ''}`}
                        >
                          <TrendingDown className="w-3 h-3 stroke-[2.5]" />
                          <span>{trendItem.diff > 0 ? `${trendItem.diff}` : ''}</span>
                        </span>
                      )}
                      {trendItem?.trend === 'same' && (
                        <span className="text-gray-300 font-bold text-xs px-1 select-none" title="Rank unchanged">•</span>
                      )}
                      {trendItem?.trend === 'pending' && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-600 border border-amber-200/70"
                          title="Points session in progress: Rank trend arrows are settling"
                        >
                          <Clock className="w-2.5 h-2.5" />
                          <span>Settling</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-4 px-4 font-black text-secondary text-right">{user.totalCoins}</td>
                  <td className="py-4 px-4 text-xs font-medium text-foreground/70">
                    {user.badges.size > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {Array.from(user.badges).map(badge => (
                          <span key={badge} className="bg-secondary/10 text-secondary px-2 py-1 rounded-md text-[10px] uppercase tracking-wider font-bold">
                            {badge}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="opacity-50">None</span>
                    )}
                  </td>
                </tr>
                );
              })}
              {leaderboard.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-foreground/50 text-sm">
                    No members have earned points yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Memories Management */}
      <div className="mt-8">
        <MemoriesAdmin initialAlbums={memoryAlbums} recapStats={adminRecapStats} />
      </div>

      {/* Daily Bible Challenge Management */}
      <div className="mt-8">
        <DailyChallengeAdmin todayChallenge={todayChallenge} usedChallenges={usedChallenges} usedCharacterIds={usedCharacterIds} />
      </div>

      {/* Secret Santa Exchange Management */}
      <div className="mt-8">
        <SecretSantaAdmin
          tableReady={santaTableReady}
          groupsReady={santaGroupsReady}
          groups={santaGroups}
          allMembers={santaAllMembers}
          emailPreviewHtml={santaEmailPreviewHtml}
        />
      </div>

    </div>
  );
}
