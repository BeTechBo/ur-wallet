import { distributeVersesCore, isAuthorizedCronRequest } from '@/lib/cronJobs';
import { after, NextResponse } from 'next/server';

export const maxDuration = 60; // Allow max duration to handle batching delays

export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request, false)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Run the 20-email batch after returning 200 OK immediately so cron-job.org never times out
  after(async () => {
    try {
      await distributeVersesCore();
    } catch (error) {
      console.error('Cron distribution error:', error);
    }
  });

  return NextResponse.json({ success: true, message: 'Verse distribution started' });
}
