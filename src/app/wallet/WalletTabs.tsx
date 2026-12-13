'use client';

import { useState } from 'react';
import {
  Trophy, History, BookOpen, Book, Package, Images, Calendar,
  ScrollText, Gift, User, TrendingUp, TrendingDown, Clock,
  Home, HeartHandshake, Flame, Star, Lightbulb, EyeOff, Snowflake
} from 'lucide-react';
import AnimatedWallet from '@/components/AnimatedWallet';
import URCoin from '@/components/URCoin';
import ScheduleView from './ScheduleView';
import MemoriesView from './MemoriesView';
import DailyChallenge from './DailyChallenge';
import SendGifts from './SendGifts';
import SecretSantaView, { type SecretSantaInfo } from './SecretSantaView';
import { PACKAGES } from '@/lib/packages';
import type { RankTrendItem } from '@/lib/rankTrends';
import type { BibleCharacter } from '@/data/bible-characters';
import type { RecapStats } from '@/lib/semesterRecap';

export type Tx = { points_added: number; event_name: string; created_at: string };
export type Verse = { verse_text: string; reference: string };
export type MemoryAlbum = any;
export type GiftMember = { id: string; full_name: string; email: string };
export type SentGift = {
  id: string; recipient_name: string; coins_amount: number;
  verse_reference: string | null; personal_note: string | null;
  sent_at: string; opened_at: string | null;
};
export type ReceivedGift = {
  id: string; sender_name: string; coins_amount: number;
  verse_text: string | null; verse_reference: string | null;
  personal_note: string | null; sent_at: string; opened_at: string | null;
};
export type Challenge = { id: string; character_id: string; active_date: string } | null;
export type UserSubmission = { solved_at: string; coins_awarded: number } | null;

type Profile = { full_name?: string; email?: string; major?: string; date_of_birth?: string } | null;

interface WalletTabsProps {
  initialTab?: string;
  passwordResetSuccess?: boolean;
  userId: string;
  email: string;
  fullName: string;
  profile: Profile;
  totalCoins: number;
  hideRank?: boolean;
  myRank: number;
  rankStrokeColor: string;
  myTrend: RankTrendItem | undefined;
  txs: Tx[];
  collectedPackages: Record<string, number>;
  verses: Verse[];
  memoryAlbums: MemoryAlbum[];
  recapStats?: Partial<RecapStats>;
  events: any[];
  todayChallenge: Challenge;
  challengeCharacter: BibleCharacter | null;
  userSubmission: UserSubmission;
  submissionsCount: number;
  giftBudgetRemaining: number;
  giftBudgetTotal: number;
  giftableMembers: GiftMember[];
  sentGifts: SentGift[];
  receivedGifts: ReceivedGift[];
  secretSanta: SecretSantaInfo;
}

const NaqoosIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="9" cy="12" r="6" />
    <circle cx="9" cy="12" r="2" />
    <path d="M5 12 C3 16, 8 18, 10.5 14 C12 11, 7 8, 5 12 Z" />
    <path d="M14 4 L6 20 L22 20 L18 12" />
    <line x1="14" y1="4" x2="14" y2="1" />
    <line x1="22" y1="9" x2="15" y2="16" strokeWidth="2" />
    <line x1="23" y1="8" x2="21" y2="10" strokeWidth="3" />
  </svg>
);

const TABS = [
  { id: 'profile',   label: 'Profile',           icon: User },
  { id: 'wallet',    label: 'UR Wallet',          icon: Trophy },
  { id: 'verses',    label: 'Verses Collected',   icon: BookOpen },
  { id: 'badges',    label: 'Badges',             icon: Package },
  { id: 'memories',  label: 'Memories',           icon: Images },
  { id: 'schedule',  label: 'Schedule',           icon: Calendar },
  { id: 'challenge', label: 'Daily Quest',        icon: ScrollText },
  { id: 'gifts',     label: 'Send Gifts',         icon: Gift },
  { id: 'santa',     label: 'Secret Santa',       icon: Snowflake },
];

export default function WalletTabs({
  initialTab, passwordResetSuccess,
  userId, email, fullName, profile,
  totalCoins, hideRank = false, myRank, rankStrokeColor, myTrend,
  txs, collectedPackages, verses,
  memoryAlbums, recapStats, events,
  todayChallenge, challengeCharacter, userSubmission, submissionsCount,
  giftBudgetRemaining, giftBudgetTotal, giftableMembers, sentGifts, receivedGifts,
  secretSanta,
}: WalletTabsProps) {
  const validTab = TABS.some(t => t.id === initialTab) ? initialTab! : 'profile';
  const [currentTab, setCurrentTab] = useState(validTab);

  const handleTabChange = (tabId: string) => {
    setCurrentTab(tabId);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tabId);
      url.searchParams.delete('reset');
      window.history.replaceState(null, '', url.toString());
    }
  };

  return (
    <>
      {passwordResetSuccess && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-sm font-semibold text-center">
          Your password has been updated and you are signed in.
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Welcome Child of the King</h1>
            <p className="text-sm text-foreground/70 mt-1">Tracking your journey with The Upper Room family.</p>
          </div>
        </div>
        <div
          className="mt-6 md:mt-0 flex items-center gap-4 bg-zakhrafa px-6 py-3 rounded-full border border-secondary/50 shadow-sm"
          title={hideRank ? 'Ranks are hidden until the end of the semester!' : undefined}
        >
          <Trophy className="w-6 h-6 text-primary" />
          <div className="flex flex-col">
            <span className="text-[10px] text-foreground/50 font-bold uppercase tracking-widest">Current Rank</span>
            {hideRank ? (
              <div className="flex items-center gap-1.5 mt-0.5 text-foreground/80">
                <EyeOff className="w-4 h-4 text-primary" />
                <span className="text-sm font-bold tracking-wide">Hidden</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-foreground">#{myRank || '-'}</span>
                {myTrend?.trend === 'up' && (
                  <span
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-black bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-xs"
                    title={`Climbed ${myTrend.diff} ${myTrend.diff === 1 ? 'rank' : 'ranks'}${myTrend.prevRank ? ` (was #${myTrend.prevRank})` : ''}`}
                  >
                    <TrendingUp className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{myTrend.diff > 0 ? `+${myTrend.diff}` : ''}</span>
                  </span>
                )}
                {myTrend?.trend === 'down' && (
                  <span
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-black bg-rose-50 text-rose-600 border border-rose-200/80 shadow-xs"
                    title={`Dropped ${myTrend.diff} ${myTrend.diff === 1 ? 'rank' : 'ranks'}${myTrend.prevRank ? ` (was #${myTrend.prevRank})` : ''}`}
                  >
                    <TrendingDown className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{myTrend.diff > 0 ? `${myTrend.diff}` : ''}</span>
                  </span>
                )}
                {myTrend?.trend === 'pending' && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-600 border border-amber-200/70"
                    title="Points session in progress: Rank trend arrows are settling"
                  >
                    <Clock className="w-3 h-3" />
                    <span>Settling</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex overflow-x-auto gap-2 mb-8 pb-2 border-b border-foreground/10">
        {TABS.map(tab => {
          const isActive = currentTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 rounded-t-xl font-bold text-sm whitespace-nowrap transition-colors cursor-pointer ${
                isActive ? 'bg-secondary text-white shadow-sm' : 'text-foreground/70 hover:bg-black/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {currentTab === 'profile' && (
        <div className="bg-zakhrafa rounded-2xl p-8 border border-secondary/30 shadow-sm">
          <h2 className="text-2xl font-bold text-foreground mb-6">Profile Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground/50 uppercase tracking-widest">Full Name</p>
              <p className="text-lg font-medium text-foreground">{fullName}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground/50 uppercase tracking-widest">Email Address</p>
              <p className="text-lg font-medium text-foreground">{email}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground/50 uppercase tracking-widest">Major</p>
              <p className="text-lg font-medium text-foreground">{profile?.major || '-'}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground/50 uppercase tracking-widest">Date of Birth</p>
              <p className="text-lg font-medium text-foreground">
                {profile?.date_of_birth ? (
                  profile.date_of_birth.startsWith('XXXX-')
                    ? new Date(`2000-${profile.date_of_birth.substring(5)}`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
                    : new Date(profile.date_of_birth).toLocaleDateString()
                ) : '-'}
              </p>
            </div>
          </div>
        </div>
      )}

      {currentTab === 'wallet' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 self-start bg-zakhrafa text-foreground rounded-2xl p-6 border border-secondary/30 shadow-sm relative overflow-hidden flex flex-col items-center justify-center min-h-[300px]">
            <div className="absolute bottom-0 left-0 -ml-2 mb-[-20px] opacity-90 scale-75 origin-bottom-left">
              <AnimatedWallet />
            </div>
            <div className="relative z-20 w-48 h-48 mt-4">
              <svg className="w-full h-full" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" stroke={rankStrokeColor} strokeWidth="6" fill="none" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center mt-1">
                <span className="text-[9px] uppercase tracking-widest font-bold opacity-80 mb-1">Total</span>
                <span className="text-4xl font-bold tracking-tight">{totalCoins}</span>
                <span className="text-[9px] uppercase tracking-widest font-bold opacity-80 mt-1">UR-coins</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 bg-zakhrafa rounded-2xl p-8 border border-secondary/30 shadow-sm overflow-hidden flex flex-col">
            <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
              <History className="w-5 h-5 text-secondary" />
              <h2 className="text-xl font-bold text-foreground">Recent Activity</h2>
            </div>
            <div className="space-y-4 overflow-y-auto flex-1 pr-2">
              {txs?.length === 0 ? (
                <p className="text-sm text-foreground/50 italic">No activity yet. Attend gatherings to earn UR-coins!</p>
              ) : (
                txs?.map((tx, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 hover:bg-black/5 rounded-xl transition-colors border border-transparent hover:border-black/5">
                    <div>
                      <p className="font-bold text-foreground text-sm">{tx.event_name}</p>
                      <p className="text-[10px] text-foreground/50 mt-1 font-medium tracking-wide uppercase">{new Date(tx.created_at).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center text-primary font-bold bg-primary/10 px-4 py-1.5 rounded-full text-sm shrink-0">
                      <URCoin className="w-5 h-5 text-[10px] mr-2" /> +{tx.points_added}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {currentTab === 'badges' && (
        <div className="bg-zakhrafa rounded-2xl p-8 border border-secondary/30 shadow-sm">
          <div className="flex items-center gap-3 mb-8 border-b border-gray-100 pb-4">
            <Package className="w-5 h-5 text-secondary" />
            <h2 className="text-xl font-bold text-foreground">Collected Packages</h2>
          </div>
          <div className="flex flex-wrap justify-center gap-6 mt-4">
            {Object.values(PACKAGES).map(pkg => {
              const count = collectedPackages[pkg.name] || 0;
              const isCollected = count > 0;

              if (pkg.id === 'david') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><circle cx="50" cy="50" r="48" fill="#324b4c" /><circle cx="50" cy="50" r="43" fill="none" stroke="#FCF8F2" strokeWidth="1.5" strokeDasharray="3 3" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4"><NaqoosIcon className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-xs sm:text-sm tracking-widest uppercase leading-none">David</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Tasbeha</span><div className="mt-2.5 bg-[#FCF8F2] text-[#324b4c] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'samuel') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><polygon points="50,2 95,25 95,75 50,98 5,75 5,25" fill="#d88452" /><polygon points="50,8 89,30 89,70 50,92 11,70 11,30" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4 mt-1"><Book className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-xs sm:text-sm tracking-widest uppercase leading-none">Samuel</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Bible Study</span><div className="mt-2.5 bg-[#FCF8F2] text-[#d88452] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'upper_room') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><path d="M12,5 L88,5 L88,40 C88,75 50,98 50,98 C50,98 12,75 12,40 Z" fill="#223637" /><path d="M17,10 L83,10 L83,40 C83,70 50,89 50,89 C50,89 17,70 17,40 Z" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4 mb-2"><Home className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-[10px] sm:text-xs tracking-widest uppercase leading-none mt-0.5">Upper Room</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Fellowship</span><div className="mt-2.5 bg-[#FCF8F2] text-[#223637] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'paul') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><polygon points="30,5 70,5 95,30 95,70 70,95 30,95 5,70 5,30" fill="#b75d32" /><polygon points="32,10 68,10 90,32 90,68 68,90 32,90 10,68 10,32" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4"><HeartHandshake className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-xs sm:text-sm tracking-widest uppercase leading-none">St. Paul</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Service</span><div className="mt-2.5 bg-[#FCF8F2] text-[#b75d32] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'nehemiah') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><polygon points="25,5 75,5 95,50 75,95 25,95 5,50" fill="#3b5c5e" /><polygon points="28,11 72,11 89,50 72,89 28,89 11,50" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4"><Flame className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-[10px] sm:text-xs tracking-widest uppercase leading-none mt-1">Nehemiah</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Engager</span><div className="mt-2.5 bg-[#FCF8F2] text-[#3b5c5e] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'christmas_night') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><rect x="42" y="5" width="16" height="10" fill="#a03c27" /><rect x="44" y="6" width="12" height="7" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /><circle cx="50" cy="55" r="42" fill="#c84b31" /><circle cx="50" cy="55" r="37" fill="none" stroke="#FCF8F2" strokeWidth="1.5" strokeDasharray="3 3" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4 mt-6"><Star className="w-5 h-5 text-[#FCF8F2] mb-1" fill="#FCF8F2" /><span className="text-[#FCF8F2] font-black text-[10px] sm:text-[11px] tracking-widest uppercase leading-none mt-1">Christmas</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-90 mt-1">Major Event</span><div className="mt-2 bg-[#FCF8F2] text-[#c84b31] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'welcome_badge') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><polygon points="50,5 90,25 90,65 50,95 10,65 10,25" fill="#4a5568" /><polygon points="50,11 84,29 84,62 50,88 16,62 16,29" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4"><User className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-[10px] sm:text-xs tracking-widest uppercase leading-none mt-1">Welcome</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Joined</span><div className="mt-2.5 bg-[#FCF8F2] text-[#4a5568] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              if (pkg.id === 'special_topic') return (
                <div key={pkg.id} className={`relative flex flex-col items-center justify-center w-full max-w-[170px] aspect-square transition-all duration-300 ${isCollected ? 'hover:scale-105' : 'opacity-50 grayscale hover:opacity-80'}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full drop-shadow-md"><polygon points="50,5 82,15 95,45 82,75 50,95 18,75 5,45 18,15" fill="#8b5cf6" /><polygon points="50,12 77,21 88,46 77,71 50,88 23,71 12,46 23,21" fill="none" stroke="#FCF8F2" strokeWidth="1.5" /></svg>
                  <div className="relative z-10 flex flex-col items-center justify-center text-center px-4"><Lightbulb className="w-7 h-7 text-[#FCF8F2] mb-1.5" /><span className="text-[#FCF8F2] font-black text-[10px] sm:text-xs tracking-widest uppercase leading-none mt-1">Special</span><span className="text-[#FCF8F2] font-bold text-[8px] sm:text-[9px] tracking-wider uppercase opacity-80 mt-1">Topic</span><div className="mt-2.5 bg-[#FCF8F2] text-[#8b5cf6] text-[8px] sm:text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">{count > 0 ? `${count}x Earned` : 'Locked'}</div></div>
                </div>
              );
              return null;
            })}
          </div>
        </div>
      )}

      {currentTab === 'verses' && (
        <div className="bg-zakhrafa rounded-2xl p-8 border border-secondary/30 shadow-sm">
          <div className="flex items-center gap-3 mb-8 border-b border-gray-100 pb-4">
            <BookOpen className="w-5 h-5 text-secondary" />
            <h2 className="text-xl font-bold text-foreground">Echoes from the Upper Room</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {verses?.length === 0 ? (
              <p className="text-sm text-foreground/50 italic col-span-full">No verses collected yet.</p>
            ) : (
              verses?.map((verse, idx) => (
                <div key={idx} className="bg-background border border-secondary/40 rounded-xl p-8 text-center hover:shadow-md transition-shadow relative">
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 -mt-3 bg-[#FCF8F2] px-2 text-secondary text-xl">✝</div>
                  <p className="text-2xl text-foreground font-medium leading-[1.6] mt-4" dir="rtl">
                    &ldquo;{verse.verse_text}&rdquo;
                  </p>
                  <p className="text-sm text-secondary font-bold mt-6 tracking-wider">({verse.reference})</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {currentTab === 'memories' && (
        <div className="bg-zakhrafa rounded-2xl p-8 border border-secondary/30 shadow-sm">
          <div className="flex items-center gap-3 mb-8 border-b border-gray-100 pb-4">
            <Images className="w-5 h-5 text-secondary" />
            <h2 className="font-bold text-xl text-foreground">Memories</h2>
          </div>
          <MemoriesView albums={memoryAlbums} recapStats={recapStats} />
        </div>
      )}

      {currentTab === 'schedule' && (
        <ScheduleView initialEvents={events || []} />
      )}

      {currentTab === 'challenge' && (
        <div className="py-2">
          <DailyChallenge
            challenge={todayChallenge}
            character={challengeCharacter}
            userSubmission={userSubmission}
            submissionsCount={submissionsCount}
            userId={userId}
          />
        </div>
      )}

      {currentTab === 'gifts' && (
        <SendGifts
          userId={userId}
          verses={verses || []}
          members={giftableMembers}
          budgetRemaining={giftBudgetRemaining}
          budgetTotal={giftBudgetTotal}
          sentGifts={sentGifts}
          receivedGifts={receivedGifts}
        />
      )}

      {currentTab === 'santa' && (
        <SecretSantaView
          isParticipant={secretSanta.isParticipant}
          matchName={secretSanta.matchName}
          initiallyRevealed={secretSanta.initiallyRevealed}
        />
      )}
    </>
  );
}
