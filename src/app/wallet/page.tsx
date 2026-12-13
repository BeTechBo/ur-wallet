import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { cookies } from 'next/headers';
import { calculateRankTrends, type RankTrendItem } from '@/lib/rankTrends';
import { redirect } from 'next/navigation';
import { BIBLE_CHARACTERS } from '@/data/bible-characters';
import { getCairoChallengeCutoffDate } from '@/lib/egyptTime';
import { DEFAULT_SECRET_SANTA_USERS } from '@/lib/secretSanta';
import type { RecapStats } from '@/lib/semesterRecap';
import WalletTabs from './WalletTabs';

export default async function WalletPage(props: {
  searchParams?: Promise<{ tab?: string; reset?: string }>;
}) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    if (searchParams?.tab) {
      redirect(`/?next=${encodeURIComponent(`/wallet?tab=${searchParams.tab}`)}`);
    }
    redirect('/');
  }

  const userId = authData.user.id;
  const adminClient = createAdminClient();
  const monthYear = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const cutoffStr = getCairoChallengeCutoffDate(20);
  // Flip to false when ready to reveal member ranks again
  const HIDE_MEMBER_RANK = true;

  // Run independent database queries in parallel for fast page loads
  const [
    txRes,
    versesRes,
    eventsRes,
    albumsRes,
    challengeRes,
    allTxsRes,
    profileRes,
    budgetRes,
    membersRes,
    sentRawRes,
    recvRawRes,
    santaPartRes,
    santaAssignRes,
    totalVersesCountRes,
    totalGiftsCountRes,
    totalChallengeSubsCountRes,
    cookieStore,
  ] = await Promise.all([
    supabase
      .from('transactions')
      .select('points_added, event_name, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('verses')
      .select('verse_text, reference')
      .eq('user_id', userId),
    supabase
      .from('events')
      .select('*')
      .then(r => r, () => ({ data: [] as any[] })),
    supabase
      .from('memory_albums')
      .select('*, memory_photos(id, url)')
      .order('event_date', { ascending: false })
      .then(r => r, () => ({ data: [] as any[] })),
    adminClient
      .from('daily_challenges')
      .select('id, character_id, active_date')
      .gte('active_date', cutoffStr)
      .order('active_date', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(r => r, () => ({ data: null })),
    HIDE_MEMBER_RANK
      ? Promise.resolve({ data: [] as { user_id: string; points_added: number; created_at: string }[] })
      : adminClient
          .from('transactions')
          .select('user_id, points_added, created_at'),
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single(),
    adminClient
      .from('gift_budgets')
      .select('budget_remaining, budget_total')
      .eq('user_id', userId)
      .eq('month_year', monthYear)
      .maybeSingle()
      .then(r => r, () => ({ data: null })),
    adminClient
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'user')
      .neq('id', userId)
      .order('full_name', { ascending: true })
      .then(r => r, () => ({ data: [] as any[] })),
    adminClient
      .from('gifts')
      .select('id, recipient_id, coins_amount, verse_reference, personal_note, sent_at, opened_at')
      .eq('sender_id', userId)
      .order('sent_at', { ascending: false })
      .then(r => r, () => ({ data: [] as any[] })),
    adminClient
      .from('gifts')
      .select('id, sender_id, coins_amount, verse_text, verse_reference, personal_note, sent_at, opened_at')
      .eq('recipient_id', userId)
      .order('sent_at', { ascending: false })
      .then(r => r, () => ({ data: [] as any[] })),
    adminClient
      .from('secret_santa_participants')
      .select('id, user_id')
      .eq('user_id', userId)
      .then(r => r, () => ({ data: null, error: { message: 'missing' } })),
    adminClient
      .from('secret_santa_assignments')
      .select('id, receiver_participant_id, revealed_at')
      .eq('giver_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(r => r, () => ({ data: null, error: { message: 'missing' } })),
    adminClient
      .from('verses')
      .select('id', { count: 'exact', head: true })
      .then(r => r, () => ({ count: 0 })),
    adminClient
      .from('gifts')
      .select('id', { count: 'exact', head: true })
      .then(r => r, () => ({ count: 0 })),
    adminClient
      .from('challenge_submissions')
      .select('id', { count: 'exact', head: true })
      .then(r => r, () => ({ count: 0 })),
    cookies(),
  ]);

  const txs = txRes.data || [];
  const totalCoins = txs.reduce((sum, tx) => sum + tx.points_added, 0);

  const collectedPackages: Record<string, number> = {};
  txs.forEach(tx => {
    collectedPackages[tx.event_name] = (collectedPackages[tx.event_name] || 0) + 1;
  });

  const verses = versesRes.data || [];
  const events = eventsRes.data || [];
  const memoryAlbums = albumsRes.data || [];
  const isMemberProfile = profileRes.data?.role === 'user';
  const recapStats: Partial<RecapStats> = {
    memberCount: (membersRes.data?.length || 0) + (isMemberProfile ? 1 : 0),
    versesCount: totalVersesCountRes.count || 0,
    giftsCount: totalGiftsCountRes.count || 0,
    challengeSolvesCount: totalChallengeSubsCountRes.count || 0,
  };

  const todayChallenge = challengeRes.data || null;
  let userSubmission: { solved_at: string; coins_awarded: number } | null = null;
  let submissionsCount = 0;

  if (todayChallenge) {
    try {
      const [countRes, subRes] = await Promise.all([
        adminClient
          .from('challenge_submissions')
          .select('*', { count: 'exact', head: true })
          .eq('challenge_id', todayChallenge.id),
        adminClient
          .from('challenge_submissions')
          .select('solved_at, coins_awarded')
          .eq('challenge_id', todayChallenge.id)
          .eq('user_id', userId)
          .maybeSingle(),
      ]);
      submissionsCount = countRes.count || 0;
      userSubmission = subRes.data || null;
    } catch {}
  }

  const challengeCharacter = todayChallenge
    ? BIBLE_CHARACTERS.find(c => c.id === todayChallenge.character_id) ?? null
    : null;

  // Calculate Rank (skipped when hidden for end-of-semester suspense)
  let myRank = 0;
  let myTrend: RankTrendItem | undefined = undefined;
  let rankStrokeColor = 'var(--secondary)';

  if (!HIDE_MEMBER_RANK) {
    const allTxs = allTxsRes.data || [];
    const userTotals: Record<string, number> = {};
    allTxs.forEach(tx => {
      userTotals[tx.user_id] = (userTotals[tx.user_id] || 0) + tx.points_added;
    });
    userTotals[userId] = totalCoins;
    const uniqueScores = Array.from(new Set(Object.values(userTotals))).sort((a, b) => b - a);
    myRank = uniqueScores.indexOf(totalCoins) + 1;

    const settledCookieRaw = cookieStore.get('ur_arrows_settled_at')?.value;
    const cookieSettledAt = settledCookieRaw ? parseInt(settledCookieRaw, 10) : null;
    const allUserIds = Array.from(new Set([...Object.keys(userTotals), userId]));
    const rankTrendsResult = calculateRankTrends(allUserIds, allTxs, cookieSettledAt);
    myTrend = rankTrendsResult.userTrends.get(userId);

    if (myRank === 1) rankStrokeColor = '#1e3a8a';
    else if (myRank === 2) rankStrokeColor = 'var(--primary)';
    else if (myRank > 3) rankStrokeColor = '#c84b31';
  }

  const profile = profileRes.data;
  const fullName = profile?.full_name || authData.user.user_metadata?.full_name || '-';

  const giftBudgetRemaining = budgetRes.data ? budgetRes.data.budget_remaining : 30;
  const giftBudgetTotal = budgetRes.data ? budgetRes.data.budget_total : 30;

  const giftableMembers = (membersRes.data || []).map((m: any) => ({
    id: m.id,
    full_name: m.full_name || m.email || '',
    email: m.email || '',
  }));

  const sentRaw = sentRawRes.data || [];
  const recvRaw = recvRawRes.data || [];
  const profileIdsToFetch = Array.from(
    new Set([
      ...sentRaw.map((g: any) => g.recipient_id),
      ...recvRaw.map((g: any) => g.sender_id),
    ])
  );

  const giftProfileMap: Record<string, string> = {};
  if (profileIdsToFetch.length > 0) {
    const { data: gProfiles } = await adminClient
      .from('profiles')
      .select('id, full_name, email')
      .in('id', profileIdsToFetch);
    (gProfiles || []).forEach((p: any) => {
      giftProfileMap[p.id] = p.full_name || p.email || 'Member';
    });
  }

  const sentGifts = sentRaw.map((g: any) => ({
    id: g.id,
    recipient_name: giftProfileMap[g.recipient_id] || 'Member',
    coins_amount: g.coins_amount,
    verse_reference: g.verse_reference,
    personal_note: g.personal_note,
    sent_at: g.sent_at,
    opened_at: g.opened_at,
  }));

  const receivedGifts = recvRaw.map((g: any) => ({
    id: g.id,
    sender_name: giftProfileMap[g.sender_id] || 'Member',
    coins_amount: g.coins_amount,
    verse_text: g.verse_text,
    verse_reference: g.verse_reference,
    personal_note: g.personal_note,
    sent_at: g.sent_at,
    opened_at: g.opened_at,
  }));

  // Secret Santa status (strictly for the signed-in user only; supports guest match names like Mariam Mofeed)
  const isSantaParticipant = santaPartRes.error
    ? DEFAULT_SECRET_SANTA_USERS.some(u => u.id === userId)
    : Array.isArray(santaPartRes.data) && santaPartRes.data.length > 0;
  let santaMatchName: string | null = null;
  const santaAssignmentsList = Array.isArray(santaAssignRes.data) ? santaAssignRes.data : [];
  const santaAssignment = (santaAssignmentsList[0] || null) as { id: string; receiver_participant_id: string; revealed_at: string | null } | null;
  if (santaAssignment?.receiver_participant_id) {
    const { data: receiverParticipant } = await adminClient
      .from('secret_santa_participants')
      .select('user_id, guest_name')
      .eq('id', santaAssignment.receiver_participant_id)
      .single();

    if (receiverParticipant?.guest_name) {
      santaMatchName = receiverParticipant.guest_name;
    } else if (receiverParticipant?.user_id) {
      const { data: matchProfile } = await adminClient
        .from('profiles')
        .select('full_name, email')
        .eq('id', receiverParticipant.user_id)
        .single();
      santaMatchName = matchProfile?.full_name || matchProfile?.email || null;
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <WalletTabs
        initialTab={searchParams?.tab}
        passwordResetSuccess={searchParams?.reset === '1'}
        userId={userId}
        email={authData.user.email || profile?.email || '-'}
        fullName={fullName}
        profile={profile}
        totalCoins={totalCoins}
        hideRank={HIDE_MEMBER_RANK}
        myRank={myRank}
        rankStrokeColor={rankStrokeColor}
        myTrend={myTrend}
        txs={txs}
        collectedPackages={collectedPackages}
        verses={verses}
        memoryAlbums={memoryAlbums}
        recapStats={recapStats}
        events={events}
        todayChallenge={todayChallenge}
        challengeCharacter={challengeCharacter}
        userSubmission={userSubmission}
        submissionsCount={submissionsCount}
        giftBudgetRemaining={giftBudgetRemaining}
        giftBudgetTotal={giftBudgetTotal}
        giftableMembers={giftableMembers}
        sentGifts={sentGifts}
        receivedGifts={receivedGifts}
        secretSanta={{
          isParticipant: isSantaParticipant,
          matchName: santaMatchName,
          initiallyRevealed: Boolean(santaAssignment?.revealed_at),
        }}
      />
    </div>
  );
}
