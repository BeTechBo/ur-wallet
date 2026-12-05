import { distributeVersesCore } from '@/lib/cronJobs';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export const maxDuration = 60; // Allow max duration to handle batching delays

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');
  
  // Simple auth so nobody else can trigger your emails
  if (key !== 'upperroom2024') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Call shared verse distribution helper (batches of 20)
    await distributeVersesCore();
    revalidatePath('/admin');
    revalidatePath('/wallet');
    return NextResponse.json({ success: true, message: 'Verse distribution batch executed successfully' });
  } catch (error: any) {
    console.error('Cron distribution error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
