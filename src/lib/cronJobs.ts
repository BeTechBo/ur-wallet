import nodemailer from 'nodemailer'
import crypto from 'crypto'
import { render } from '@react-email/render'
import React from 'react'
import { createAdminClient } from '@/utils/supabase/admin'
import { getCairoDateAndHour } from '@/lib/egyptTime'
import VerseEmail from '@/emails/VerseEmail'
import DailyPuzzleEmail from '@/emails/DailyPuzzleEmail'
import versesData from '@/data/verses.json'

const FALLBACK_CRON_KEY = 'ur_cron_3c34292a0fd3f637088e7881'

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function isAuthorizedCronRequest(request: Request, allowVercelUaFallback = false): boolean {
  const { searchParams } = new URL(request.url)
  const key = searchParams.get('key') || ''
  const authHeader = request.headers.get('authorization') || ''
  const userAgent = request.headers.get('user-agent') || ''

  const activeCronKey = process.env.ADMIN_CRON_KEY || FALLBACK_CRON_KEY
  if (key && safeEqual(key, activeCronKey)) {
    return true
  }

  if (process.env.CRON_SECRET && safeEqual(authHeader, `Bearer ${process.env.CRON_SECRET}`)) {
    return true
  }

  if (allowVercelUaFallback && !process.env.CRON_SECRET && userAgent.includes('vercel-cron')) {
    return true
  }

  return false
}

export const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
})

export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000')

/**
 * Send a broadcast email via BCC in batches of up to 95 recipients.
 * Gmail SMTP caps total recipients per message at 100 (To + BCC), so 95 keeps
 * ~80 members in 1 single email while protecting against future growth.
 */
export async function sendBccBroadcast({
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

export async function distributeVersesCore(targetUserId?: string) {
  const adminClient = createAdminClient()

  const selectedVerses = [...versesData].sort(() => 0.5 - Math.random()).slice(0, 10)
  if (selectedVerses.length === 0) return

  let targetUsers: any[] = []

  if (targetUserId && targetUserId !== 'all') {
    const { data } = await adminClient
      .from('profiles')
      .select('id, email')
      .eq('role', 'user')
      .eq('id', targetUserId)
    targetUsers = data || []
  } else {
    const startOfToday = new Date()
    startOfToday.setUTCHours(0, 0, 0, 0)

    const { data: versesToday } = await adminClient
      .from('verses')
      .select('user_id')
      .gte('created_at', startOfToday.toISOString())

    const usersWithVerseToday = new Set(versesToday?.map((v) => v.user_id) || [])

    const { data: allUsers } = await adminClient
      .from('profiles')
      .select('id, email')
      .eq('role', 'user')
    if (allUsers) {
      targetUsers = allUsers.filter((u) => !usersWithVerseToday.has(u.id)).slice(0, 20)
    }
  }

  if (targetUsers.length === 0) return

  const delay = (ms: number) => new Promise((res) => setTimeout(res, ms))

  for (const user of targetUsers) {
    const randomVerse = selectedVerses[Math.floor(Math.random() * selectedVerses.length)]

    const { data: existingVerse } = await adminClient
      .from('verses')
      .select('id')
      .eq('user_id', user.id)
      .eq('verse_text', randomVerse.text)
      .maybeSingle()

    if (!existingVerse) {
      await adminClient.from('verses').insert({
        user_id: user.id,
        verse_text: randomVerse.text,
        reference: randomVerse.reference,
      })
    } else {
      await adminClient
        .from('verses')
        .update({ created_at: new Date().toISOString() })
        .eq('id', existingVerse.id)
    }

    try {
      const htmlStr = await render(
        VerseEmail({
          verseText: randomVerse.text,
          verseReference: randomVerse.reference,
          englishVerseText: randomVerse.english_text,
          englishVerseReference: randomVerse.english_reference,
          walletUrl: `${siteUrl}/wallet`,
        }) as React.ReactElement
      )
      await transporter.sendMail({
        from: `"The Upper Room" <${process.env.GMAIL_USER}>`,
        to: user.email,
        subject: 'Echoes from the Upper Room',
        html: htmlStr,
      })
    } catch (e) {
      console.error('Email failed to send:', e)
    }

    await delay(1500)
  }
}

export async function sendDailyPuzzleAlertCore(
  challengeId?: string
): Promise<{ success?: boolean; count?: number; error?: string }> {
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

export async function runDailyPuzzleCronCore(): Promise<{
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

    let todayChallenge: { id: string; character_id: string; alert_sent_at?: string | null } | null = null
    const withCol = await adminClient
      .from('daily_challenges')
      .select('id, character_id, alert_sent_at')
      .eq('active_date', todayEgypt)
      .maybeSingle()

    if (withCol.error) {
      const withoutCol = await adminClient
        .from('daily_challenges')
        .select('id, character_id')
        .eq('active_date', todayEgypt)
        .maybeSingle()
      todayChallenge = withoutCol.data || null
    } else {
      todayChallenge = withCol.data || null
    }

    if (!todayChallenge) {
      const { BIBLE_CHARACTERS } = await import('@/data/bible-characters')
      const { data: usedRows } = await adminClient
        .from('daily_challenges')
        .select('character_id')
      const usedSet = new Set((usedRows || []).map((r: any) => r.character_id))
      const available = BIBLE_CHARACTERS.filter((c) => !usedSet.has(c.id))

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

    const alertRes = await sendDailyPuzzleAlertCore(todayChallenge.id)
    if (alertRes.error) {
      return { success: false, error: alertRes.error }
    }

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
