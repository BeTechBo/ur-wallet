'use client';

import { useState, useTransition } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { sendDailyPuzzleAlert } from '@/app/actions';

export default function PuzzleAlertButton() {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ count?: number; error?: string } | null>(null);

  const handleSend = () => {
    setResult(null);
    startTransition(async () => {
      const res = await sendDailyPuzzleAlert();
      if (res.error) {
        setResult({ error: res.error });
      } else {
        setResult({ count: res.count });
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <button
        type="button"
        onClick={handleSend}
        disabled={isPending}
        className="inline-flex items-center gap-2 rounded-xl bg-[#b84c1c] hover:bg-[#9e3f15] disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 transition shadow-xs cursor-pointer"
      >
        <BellRing className="w-3.5 h-3.5" />
        {isPending ? 'Sending BCC Alert...' : 'Notify All Members (BCC Email)'}
      </button>

      {result?.count !== undefined && (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#416047] bg-[#416047]/10 px-3 py-1.5 rounded-full">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Sent to {result.count} members!
        </span>
      )}

      {result?.error && (
        <span className="text-xs font-semibold text-red-600">
          {result.error}
        </span>
      )}
    </div>
  );
}
