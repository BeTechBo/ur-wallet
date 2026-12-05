import { isAuthorizedCronRequest, runDailyPuzzleCronCore } from '@/lib/cronJobs';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request, true)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await runDailyPuzzleCronCore();
  if (!result.success) {
    return NextResponse.json({ error: result.error || 'Failed to run daily puzzle cron' }, { status: 500 });
  }

  revalidatePath('/admin');
  revalidatePath('/wallet');
  return NextResponse.json(result);
}
