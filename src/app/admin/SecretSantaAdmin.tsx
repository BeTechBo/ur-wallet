'use client'

import { useState, useTransition } from 'react'
import {
  Gift, Users, Shuffle, Mail, Send, Eye, EyeOff,
  CheckCircle2, AlertTriangle, Plus, X, RotateCcw, Sparkles, UserCheck, FolderPlus, Trash2
} from 'lucide-react'
import {
  createSecretSantaGroup,
  deleteSecretSantaGroup,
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
  groupId: string
  userId: string | null
  full_name: string
  email: string
  isGuest: boolean
}

type MemberOption = {
  id: string
  full_name: string
  email: string
  existingGroupNames: string[]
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

type SecretSantaGroup = {
  id: string
  name: string
  participants: ParticipantInfo[]
  assignments: AssignmentInfo[]
}

type SecretSantaAdminProps = {
  tableReady: boolean
  groupsReady: boolean
  groups: SecretSantaGroup[]
  allMembers: MemberOption[]
  emailPreviewHtml: string
}

export default function SecretSantaAdmin({
  tableReady,
  groupsReady,
  groups,
  allMembers,
  emailPreviewHtml,
}: SecretSantaAdminProps) {
  const [isPending, startTransition] = useTransition()
  const [activeGroupId, setActiveGroupId] = useState<string>(
    groups[groups.length - 1]?.id || groups[0]?.id || ''
  )
  const [newGroupName, setNewGroupName] = useState('')
  const [showNewGroupInput, setShowNewGroupInput] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState('')
  const [guestNameInput, setGuestNameInput] = useState('')
  const [showEmailPreview, setShowEmailPreview] = useState(true)
  const [showPairings, setShowPairings] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const currentGroup = groups.find(g => g.id === activeGroupId) || groups[0] || null
  const participants = currentGroup?.participants || []
  const assignments = currentGroup?.assignments || []

  const hasMatches = assignments.length > 0
  const registeredParticipants = participants.filter(p => !p.isGuest)
  const offlineParticipants = participants.filter(p => p.isGuest)
  const registeredAssignments = assignments.filter(a => !a.isGuestGiver)
  const offlineAssignments = assignments.filter(a => a.isGuestGiver)

  const revealedCount = registeredAssignments.filter(a => Boolean(a.revealed_at)).length
  const emailsSentCount = registeredAssignments.filter(a => Boolean(a.email_sent_at)).length
  const emailsAlreadySent = emailsSentCount > 0

  const currentParticipantUserIds = new Set(
    participants.map(p => p.userId).filter((id): id is string => Boolean(id))
  )
  const eligibleMembers = allMembers.filter(m => !currentParticipantUserIds.has(m.id))
  const ungroupedMembers = eligibleMembers.filter(m => m.existingGroupNames.length === 0)
  const otherGroupMembers = eligibleMembers.filter(m => m.existingGroupNames.length > 0)

  const runAction = (
    fn: () => Promise<{ success?: boolean; count?: number; to?: string; groupId?: string; error?: string }>,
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
    <div className="bg-white rounded-2xl p-8 border border-secondary/30 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Gift className="w-5 h-5 text-[#b83227]" />
          <div>
            <h2 className="font-bold text-lg text-foreground">Secret Santa Exchange</h2>
            <p className="text-xs text-foreground/60 mt-0.5">
              Create separate Secret Santa groups and send targeted reveal emails to each group independently.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowEmailPreview(v => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-secondary/30 text-xs font-bold text-foreground hover:bg-gray-50 transition-colors cursor-pointer self-start sm:self-auto"
        >
          {showEmailPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          {showEmailPreview ? 'Hide Email Sample' : 'View Email Sample'}
        </button>
      </div>

      {/* Migration Banner if secret_santa_groups doesn't exist yet */}
      {tableReady && !groupsReady && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Run multi-group SQL migration to add another group</p>
            <p className="text-xs mt-1 text-amber-800">
              Run <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase_secret_santa_groups.sql</code> in your Supabase SQL Editor. It keeps all 30 existing pairings and reveal statuses safe inside &quot;Main Group&quot; and lets you create new independent groups.
            </p>
          </div>
        </div>
      )}

      {/* Initial SQL Table Reminder if tables missing entirely */}
      {!tableReady && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Database setup needed</p>
            <p className="text-xs mt-1 text-amber-800">
              Run <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase_secret_santa.sql</code> and <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase_secret_santa_groups.sql</code> in your Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Group Tabs Bar */}
      {tableReady && (
        <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-gray-100">
          {groups.map(g => {
            const isSelected = currentGroup?.id === g.id
            const gSent = g.assignments.some(a => Boolean(a.email_sent_at))
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setActiveGroupId(g.id)
                  setSelectedUserId('')
                  setShowPairings(false)
                  setStatusMsg(null)
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-[#324b4c] text-white border-[#324b4c] shadow-xs'
                    : 'bg-gray-50 text-foreground/75 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <span>{g.name}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-gray-200 text-foreground/70'
                }`}>
                  {g.participants.length}
                </span>
                {gSent && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    isSelected ? 'bg-emerald-400/25 text-emerald-100' : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    Sent
                  </span>
                )}
              </button>
            )
          })}

          {groupsReady && !showNewGroupInput && (
            <button
              type="button"
              onClick={() => setShowNewGroupInput(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-dashed border-[#b83227]/50 text-[#b83227] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New Group
            </button>
          )}

          {groupsReady && showNewGroupInput && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. Round 2 (6 New)"
                className="px-3 py-1.5 border border-secondary/30 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-secondary/20"
              />
              <button
                type="button"
                disabled={isPending || !newGroupName.trim()}
                onClick={() => {
                  const name = newGroupName
                  runAction(
                    () => createSecretSantaGroup(name),
                    (r) => {
                      if (r.groupId) setActiveGroupId(r.groupId)
                      setNewGroupName('')
                      setShowNewGroupInput(false)
                      setShowPairings(false)
                      return `Created Secret Santa group "${name.trim()}"!`
                    }
                  )
                }}
                className="px-3 py-1.5 rounded-xl bg-[#b83227] text-white text-xs font-bold hover:bg-[#9c281f] disabled:opacity-40 cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewGroupInput(false)
                  setNewGroupName('')
                }}
                className="text-xs font-bold text-foreground/50 hover:text-foreground px-1.5 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Selected Group Status Pills */}
      {currentGroup && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[#324b4c] bg-[#324b4c]/10 px-2.5 py-0.5 rounded-full">
              {currentGroup.name}: {participants.length} players ({registeredParticipants.length} website, {offlineParticipants.length} offline)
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

          {groupsReady && groups.length > 1 && !emailsAlreadySent && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                if (!window.confirm(`Delete "${currentGroup.name}" and its participants?`)) return
                runAction(
                  () => deleteSecretSantaGroup(currentGroup.id),
                  () => {
                    const fallback = groups.find(g => g.id !== currentGroup.id)
                    if (fallback) setActiveGroupId(fallback.id)
                    return `Deleted group "${currentGroup.name}".`
                  }
                )
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Empty/Unsent Group
            </button>
          )}
        </div>
      )}

      {/* Offline Player Assignment Callout for this group */}
      {hasMatches && offlineAssignments.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#b83227]/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#b83227]">
            <UserCheck className="w-4 h-4" />
            <span>Offline Player Assignment in {currentGroup?.name} (Tell Directly, No Email Sent)</span>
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
        {/* Left: Selected Group Participants & Matching Controls */}
        <div className="space-y-6">
          {/* Participants Box */}
          <div className="bg-gray-50/70 rounded-2xl p-5 border border-secondary/20 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-secondary" />
                <h3 className="text-sm font-bold text-foreground">
                  {currentGroup?.name || 'Group'} Participants ({participants.length})
                </h3>
              </div>
              {tableReady && groupsReady && currentGroup && participants.length === 0 && currentGroup.name === 'Main Group' && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      () => loadDefaultSecretSantaParticipants(currentGroup.id),
                      (r) => `Loaded ${r.count} Secret Santa players!`
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-secondary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  Load Default 30
                </button>
              )}
            </div>

            {/* Add Registered Member or Offline Guest */}
            {tableReady && groupsReady && currentGroup && !hasMatches && (
              <div className="space-y-2">
                {eligibleMembers.length > 0 && (
                  <div className="flex gap-2">
                    <select
                      value={selectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                      className="flex-1 px-3 py-2 border border-secondary/30 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-secondary/20"
                    >
                      <option value="">Choose a member to add to {currentGroup.name}...</option>
                      {ungroupedMembers.length > 0 && (
                        <optgroup label={`Not in any Secret Santa group (${ungroupedMembers.length})`}>
                          {ungroupedMembers.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.full_name} ({m.email})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherGroupMembers.length > 0 && (
                        <optgroup label={`Already in another group (${otherGroupMembers.length})`}>
                          {otherGroupMembers.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.full_name} [in {m.existingGroupNames.join(', ')}]
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <button
                      type="button"
                      disabled={isPending || !selectedUserId}
                      onClick={() => {
                        const id = selectedUserId
                        runAction(
                          () => addSecretSantaParticipant(id, currentGroup.id),
                          () => {
                            setSelectedUserId('')
                            return `Added to ${currentGroup.name}!`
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
                        () => addSecretSantaGuest(name, currentGroup.id),
                        () => {
                          setGuestNameInput('')
                          return `Added offline guest to ${currentGroup.name}!`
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
                    {groupsReady && currentGroup && !hasMatches && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () => removeSecretSantaParticipant(p.id, currentGroup.id),
                            () => `Removed ${p.full_name} from ${currentGroup.name}.`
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
              <p className="text-xs text-foreground/50 italic">No participants added to this group yet. Pick members above!</p>
            )}
          </div>

          {/* Matching & Email Controls */}
          <div className="bg-gray-50/70 rounded-2xl p-5 border border-secondary/20 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#b83227]" />
              <h3 className="text-sm font-bold text-foreground">
                Draw & Email: {currentGroup?.name || 'Group'}
              </h3>
            </div>

            <p className="text-xs text-foreground/70 leading-relaxed">
              Draws one independent ring across only the {participants.length} players in <strong>{currentGroup?.name}</strong> (nobody draws themselves, X -&gt; Y never implies Y -&gt; X). Other groups are untouched.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isPending || !tableReady || !groupsReady || !currentGroup || participants.length < 3 || emailsAlreadySent}
                onClick={() =>
                  currentGroup && runAction(
                    () => generateSecretSantaMatches(currentGroup.id),
                    (r) => `Generated ${r.count} Secret Santa pairs for ${currentGroup.name}!`
                  )
                }
                className="flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-secondary text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                {hasMatches ? 'Re-draw Group Matches' : 'Generate Group Matches'}
              </button>

              {groupsReady && currentGroup && hasMatches && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    const warnMsg = emailsAlreadySent
                      ? `WARNING: Emails have ALREADY been sent for "${currentGroup.name}" (${revealedCount} revealed!). Resetting will erase these pairings. Continue?`
                      : `Reset matches for "${currentGroup.name}"?`
                    if (!window.confirm(warnMsg)) return
                    runAction(
                      () => resetSecretSantaMatches(currentGroup.id),
                      () => `Cleared matches for ${currentGroup.name}.`
                    )
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>

            {emailsAlreadySent && (
              <p className="text-[11px] font-semibold text-amber-700">
                Emails already sent to {emailsSentCount} website players in {currentGroup?.name}.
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
                disabled={isPending || !groupsReady || !currentGroup || !hasMatches || registeredAssignments.length === 0}
                onClick={() => {
                  if (!currentGroup) return
                  if (emailsAlreadySent && !window.confirm(`Emails were already sent to ${currentGroup.name}. Send again?`)) return
                  runAction(
                    () => sendSecretSantaEmails(currentGroup.id),
                    (r) => `Reveal email sent via BCC to ${r.count} players in ${currentGroup.name}!`
                  )
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#b83227] text-white text-xs font-bold hover:bg-[#9c281f] transition-colors disabled:opacity-40 cursor-pointer shadow-xs"
              >
                <Send className="w-4 h-4" />
                {emailsAlreadySent
                  ? `Resend to ${currentGroup?.name}`
                  : `Send to ${registeredAssignments.length || registeredParticipants.length} in Group`}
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
                  {showPairings ? `Hide ${currentGroup?.name} Pairings` : `Peek at ${currentGroup?.name} Pairings (Spoilers!)`}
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
                Sent to the {registeredParticipants.length} website players in {currentGroup?.name}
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
