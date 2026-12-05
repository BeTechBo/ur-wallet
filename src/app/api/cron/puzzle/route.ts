import { runDailyPuzzleCronCore } from '@/lib/cronJobs';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');
  const authHeader = request.headers.get('authorization');
  const userAgent = request.headers.get('user-agent') || '';

  const isVercelCron =
    (process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`) ||
    (!process.env.CRON_SECRET && userAgent.includes('vercel-cron'));

  if (key !== 'upperroom2024' && !isVercelCron) {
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
