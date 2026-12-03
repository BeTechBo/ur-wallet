'use client'

import { useState, useTransition } from 'react'
import {
  Gift, Users, Shuffle, Mail, Send, Eye, EyeOff,
  CheckCircle2, AlertTriangle, Plus, X, RotateCcw, Sparkles, UserCheck
} from 'lucide-react'
import {
  loadDefaultSecretSantaParticipants,
  addSecretSantaParticipant,
  addSecretSantaGuest,
  removeSecretSantaParticipant,
  generateSecretSantaMatches,
  resetSecretSantaMatches,
  sendSecretSantaSampleEmail,
  sendSecretSantaEmails,
} from '@/app/actions'

type ParticipantInfo = {
  id: string
  userId: string | null
  full_name: string
  email: string
  isGuest: boolean
}

type MemberOption = {
  id: string
  full_name: string
  email: string
}

type AssignmentInfo = {
  id: string
  giver_name: string
  receiver_name: string
  isGuestGiver: boolean
  isGuestReceiver: boolean
  revealed_at: string | null
  email_sent_at: string | null
}

type SecretSantaAdminProps = {
  tableReady: boolean
  participants: ParticipantInfo[]
  availableMembers: MemberOption[]
  assignments: AssignmentInfo[]
  emailPreviewHtml: string
}

export default function SecretSantaAdmin({
  tableReady,
  participants,
  availableMembers,
  assignments,
  emailPreviewHtml,
}: SecretSantaAdminProps) {
  const [isPending, startTransition] = useTransition()
  const [selectedUserId, setSelectedUserId] = useState('')
  const [guestNameInput, setGuestNameInput] = useState('')
  const [showEmailPreview, setShowEmailPreview] = useState(true)
  const [showPairings, setShowPairings] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const hasMatches = assignments.length > 0
  const registeredParticipants = participants.filter(p => !p.isGuest)
  const offlineParticipants = participants.filter(p => p.isGuest)
  const registeredAssignments = assignments.filter(a => !a.isGuestGiver)
  const offlineAssignments = assignments.filter(a => a.isGuestGiver)

  const revealedCount = registeredAssignments.filter(a => Boolean(a.revealed_at)).length
  const emailsSentCount = registeredAssignments.filter(a => Boolean(a.email_sent_at)).length
  const emailsAlreadySent = emailsSentCount > 0

  const runAction = (
    fn: () => Promise<{ success?: boolean; count?: number; to?: string; error?: string }>,
    successText: (res: any) => string
  ) => {
    setStatusMsg(null)
    startTransition(async () => {
      const res = await fn()
      if (res?.error) {
        setStatusMsg({ type: 'err', text: res.error })
      } else {
        setStatusMsg({ type: 'ok', text: successText(res) })
      }
    })
  }

  return (
    <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Gift className="w-5 h-5 text-[#b83227]" />
          <div>
            <h2 className="font-bold text-lg text-foreground">Secret Santa Exchange</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold mt-1">
              <span className="text-[#324b4c] bg-[#324b4c]/10 px-2.5 py-0.5 rounded-full">
                {participants.length} total players ({registeredParticipants.length} website, {offlineParticipants.length} offline)
              </span>
              {hasMatches ? (
                <>
                  <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {assignments.length} cycle pairs ready
                  </span>
                  <span className="text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                    Web Revealed: {revealedCount} / {registeredAssignments.length}
                  </span>
                </>
              ) : (
                <span className="text-foreground/60 bg-gray-100 px-2.5 py-0.5 rounded-full">
                  Matches not drawn yet
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowEmailPreview(v => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-secondary/30 text-xs font-bold text-foreground hover:bg-gray-50 transition-colors cursor-pointer"
        >
          {showEmailPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          {showEmailPreview ? 'Hide Email Sample' : 'View Email Sample'}
        </button>
      </div>

      {/* SQL Table Reminder if not created yet */}
      {!tableReady && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Database setup needed</p>
            <p className="text-xs mt-1 text-amber-800">
              Run <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase_secret_santa.sql</code> in your Supabase SQL Editor first to create the Secret Santa tables and pre-load all 30 players (29 members + Mariam Mofeed).
            </p>
          </div>
        </div>
      )}

      {/* Offline Player Assignment Callout (so Admin can tell Mariam Mofeed manually without emailing her) */}
      {hasMatches && offlineAssignments.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#b83227]/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#b83227]">
            <UserCheck className="w-4 h-4" />
            <span>Offline Player Assignment (Tell Directly, No Email Sent)</span>
          </div>
          <div className="space-y-1.5">
            {offlineAssignments.map(a => (
              <div key={a.id} className="text-sm font-semibold text-foreground bg-white/80 rounded-xl px-3.5 py-2 border border-[#b83227]/15 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-bold">{a.giver_name}</span> should gift <span className="text-[#b83227] font-black">{a.receiver_name}</span>
                </span>
                <span className="text-[11px] font-bold text-foreground/60 bg-gray-100 px-2.5 py-0.5 rounded-full">
                  No website account / no email
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status feedback */}
      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Participants & Matching Controls */}
        <div className="space-y-6">
          {/* Participants Box */}
          <div className="bg-gray-50/70 rounded-2xl p-5 border border-secondary/20 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-secondary" />
                <h3 className="text-sm font-bold text-foreground">
                  Participants ({participants.length})
                </h3>
              </div>
              {tableReady && participants.length === 0 && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      loadDefaultSecretSantaParticipants,
                      (r) => `Loaded ${r.count} Secret Santa players (29 members + Mariam Mofeed)!`
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-secondary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Load Default 30
                </button>
              )}
            </div>

            {/* Add Registered Member or Offline Guest */}
            {tableReady && !hasMatches && (
              <div className="space-y-2">
                {availableMembers.length > 0 && (
                  <div className="flex gap-2">
                    <select
                      value={selectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                      className="flex-1 px-3 py-2 border border-secondary/30 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-secondary/20"
                    >
                      <option value="">Add a registered member...</option>
                      {availableMembers.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} ({m.email})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isPending || !selectedUserId}
                      onClick={() => {
                        const id = selectedUserId
                        runAction(
                          () => addSecretSantaParticipant(id),
                          () => {
                            setSelectedUserId('')
                            return 'Member added to Secret Santa!'
                          }
                        )
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-secondary text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={guestNameInput}
                    onChange={(e) => setGuestNameInput(e.target.value)}
                    placeholder="Add offline guest name (no website account)..."
                    className="flex-1 px-3 py-2 border border-secondary/30 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-secondary/20"
                  />
                  <button
                    type="button"
                    disabled={isPending || !guestNameInput.trim()}
                    onClick={() => {
                      const name = guestNameInput
                      runAction(
                        () => addSecretSantaGuest(name),
                        () => {
                          setGuestNameInput('')
                          return 'Offline guest added to Secret Santa!'
                        }
                      )
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-secondary text-secondary text-xs font-bold hover:bg-secondary hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Guest
                  </button>
                </div>
              </div>
            )}

            {/* Participant Pills */}
            {participants.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto pr-1">
                {participants.map(p => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium shadow-2xs border ${
                      p.isGuest
                        ? 'bg-[#FEF2F2] border-[#b83227]/30 text-[#b83227]'
                        : 'bg-white border-secondary/25 text-foreground'
                    }`}
                  >
                    <span>{p.full_name}</span>
                    {p.isGuest && (
                      <span className="text-[9px] font-black uppercase tracking-wider bg-[#b83227]/15 px-1.5 py-0.2 rounded">
                        Offline
                      </span>
                    )}
                    {!hasMatches && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () => removeSecretSantaParticipant(p.id),
                            () => `Removed ${p.full_name} from Secret Santa.`
                          )
                        }
                        className="text-foreground/40 hover:text-rose-600 cursor-pointer"
                        title={`Remove ${p.full_name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-foreground/50 italic">No participants loaded yet.</p>
            )}
          </div>

          {/* Matching & Email Controls */}
          <div className="bg-gray-50/70 rounded-2xl p-5 border border-secondary/20 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#b83227]" />
              <h3 className="text-sm font-bold text-foreground">Draw Matches & Send Emails</h3>
            </div>

            <p className="text-xs text-foreground/70 leading-relaxed">
              Matches are generated as a single randomized ring across all {participants.length} players so nobody draws themselves and X giving to Y never means Y gives to X.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isPending || !tableReady || participants.length < 3 || emailsAlreadySent}
                onClick={() =>
                  runAction(
                    generateSecretSantaMatches,
                    (r) => `Generated ${r.count} clever Secret Santa matches!`
                  )
                }
                className="flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-secondary text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                {hasMatches ? 'Re-draw Secret Santa Matches' : 'Generate Secret Santa Matches'}
              </button>

              {hasMatches && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      resetSecretSantaMatches,
                      () => 'Matches cleared. You can now edit participants or draw again.'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>

            {emailsAlreadySent && (
              <p className="text-[11px] font-semibold text-amber-700">
                Emails have already been sent to {emailsSentCount} website participants. Reset matches first if you ever need to restart.
              </p>
            )}

            <hr className="border-gray-200" />

            {/* Sample & Live Email Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  runAction(
                    sendSecretSantaSampleEmail,
                    (r) => `Sample email sent to ${r.to}! Check your inbox.`
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-secondary text-secondary text-xs font-bold hover:bg-secondary hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                Send Sample to Admin
              </button>

              <button
                type="button"
                disabled={isPending || !hasMatches || registeredAssignments.length === 0}
                onClick={() =>
                  runAction(
                    sendSecretSantaEmails,
                    (r) => `Reveal email sent via BCC to ${r.count} website participants! (Offline guests excluded)`
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#b83227] text-white text-xs font-bold hover:bg-[#9c281f] transition-colors disabled:opacity-40 cursor-pointer shadow-xs"
              >
                <Send className="w-4 h-4" />
                {emailsAlreadySent
                  ? 'Resend to Website Players'
                  : `Send to ${registeredAssignments.length || registeredParticipants.length} Registered`}
              </button>
            </div>

            {/* Spoiler-safe Pairings Toggle */}
            {hasMatches && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowPairings(v => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground/60 hover:text-foreground cursor-pointer"
                >
                  {showPairings ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPairings ? 'Hide All Pairings (Protect Spoils)' : 'Peek at All Pairings (Spoilers!)'}
                </button>

                {showPairings && (
                  <div className="mt-3 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                    {assignments.map(a => (
                      <div key={a.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                        <div className="font-semibold text-foreground">
                          {a.giver_name} <span className="text-foreground/40 mx-1">→</span>{' '}
                          <span className="text-[#b83227] font-bold">{a.receiver_name}</span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            a.isGuestGiver
                              ? 'bg-amber-50 text-amber-700'
                              : a.revealed_at
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {a.isGuestGiver ? 'Offline (Manual)' : a.revealed_at ? 'Revealed' : 'Unopened'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Email Sample Preview */}
        {showEmailPreview && (
          <div className="bg-gray-50/70 rounded-2xl p-5 border border-secondary/20 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#b83227]" />
                <h3 className="text-sm font-bold text-foreground">Email Sample Preview</h3>
              </div>
              <span className="text-[11px] font-semibold text-foreground/50">
                Sent to the {registeredParticipants.length} website players (excludes offline guests)
              </span>
            </div>
            <div className="rounded-xl overflow-hidden border border-secondary/20 bg-[#FCF8F2] flex-1 min-h-[520px]">
              <iframe
                title="Secret Santa Email Sample"
                srcDoc={emailPreviewHtml}
                className="w-full h-[540px] border-0"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
