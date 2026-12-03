'use client';

import { useState, useTransition } from 'react';
import { Gift, Eye, EyeOff, Sparkles, Lock, Snowflake } from 'lucide-react';
import { revealMySecretSanta } from '@/app/actions';

export type SecretSantaInfo = {
  isParticipant: boolean;
  matchName: string | null;
  initiallyRevealed: boolean;
};

export default function SecretSantaView({
  isParticipant,
  matchName,
  initiallyRevealed,
}: SecretSantaInfo) {
  const [isVisible, setIsVisible] = useState(false);
  const [hasRecordedReveal, setHasRecordedReveal] = useState(initiallyRevealed);
  const [, startTransition] = useTransition();

  const handleReveal = () => {
    setIsVisible(true);
    if (!hasRecordedReveal) {
      setHasRecordedReveal(true);
      startTransition(async () => {
        await revealMySecretSanta();
      });
    }
  };

  if (!isParticipant) {
    return (
      <div className="bg-zakhrafa rounded-2xl p-10 border border-secondary/30 shadow-sm text-center max-w-2xl mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-secondary/10 border border-secondary/20 flex items-center justify-center mx-auto mb-5">
          <Lock className="w-8 h-8 text-secondary/70" />
        </div>
        <h2 className="text-2xl font-bold text-foreground mb-2">
          You did not register for Secret Santa
        </h2>
        <p className="text-sm text-foreground/70 max-w-md mx-auto leading-relaxed">
          This Secret Santa exchange is only for members who signed up for this round. Stay tuned for upcoming Upper Room fellowship activities!
        </p>
      </div>
    );
  }

  if (!matchName) {
    return (
      <div className="bg-zakhrafa rounded-2xl p-10 border border-secondary/30 shadow-sm text-center max-w-2xl mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-[#b83227]/10 border border-[#b83227]/20 flex items-center justify-center mx-auto mb-5">
          <Snowflake className="w-8 h-8 text-[#b83227]" />
        </div>
        <span className="inline-block text-[11px] font-black uppercase tracking-[0.2em] text-[#b83227] bg-[#b83227]/10 px-3 py-1 rounded-full mb-3">
          Secret Santa Registered
        </span>
        <h2 className="text-2xl font-bold text-foreground mb-2">
          Get Ready for Secret Santa!
        </h2>
        <p className="text-sm text-foreground/70 max-w-md mx-auto leading-relaxed">
          You are on the participant list! Matches have not been drawn yet. Watch your email for the notification once the draw goes live.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-zakhrafa rounded-2xl p-8 sm:p-12 border-2 border-[#b83227]/25 shadow-sm text-center max-w-2xl mx-auto relative overflow-hidden">
      <div className="inline-flex items-center gap-2 bg-[#b83227]/10 border border-[#b83227]/20 text-[#b83227] text-xs font-black uppercase tracking-[0.2em] px-4 py-1.5 rounded-full mb-6">
        <Snowflake className="w-3.5 h-3.5" />
        <span>Upper Room Secret Santa</span>
      </div>

      {!isVisible ? (
        <div className="space-y-6">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#b83227] to-[#8f2219] text-white flex items-center justify-center mx-auto shadow-lg">
            <Gift className="w-12 h-12" />
          </div>

          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-2">
              Your Secret Santa Match Awaits!
            </h2>
            <p className="text-sm text-foreground/70 max-w-md mx-auto leading-relaxed">
              Make sure no one is looking over your shoulder, then click below to reveal who you are gifting.
            </p>
          </div>

          <button
            type="button"
            onClick={handleReveal}
            className="inline-flex items-center gap-2.5 bg-[#b83227] hover:bg-[#9c281f] text-white font-bold text-base px-8 py-4 rounded-2xl shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Eye className="w-5 h-5" />
            <span>Reveal Your Secret Santa</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-200 text-emerald-700 mx-auto">
            <Sparkles className="w-10 h-10" />
          </div>

          <div className="bg-white border-2 border-[#b83227]/30 rounded-2xl p-6 sm:p-8 shadow-xs max-w-md mx-auto">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-foreground/50 mb-2">
              You are the Secret Santa for
            </p>
            <p className="text-3xl sm:text-4xl font-black text-[#b83227] tracking-tight">
              {matchName}
            </p>
          </div>

          <p className="text-xs font-semibold text-foreground/70 max-w-sm mx-auto">
            Keep it completely secret until the gift exchange! Tap below to hide the name again.
          </p>

          <button
            type="button"
            onClick={() => setIsVisible(false)}
            className="inline-flex items-center gap-2 border border-secondary/40 bg-white hover:bg-gray-50 text-foreground font-bold text-xs px-5 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            <EyeOff className="w-4 h-4" />
            <span>Hide Name</span>
          </button>
        </div>
      )}
    </div>
  );
}
