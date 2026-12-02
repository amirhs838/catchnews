import { NextResponse } from 'next/server';
import { runQueuedEditorialJobs } from '@/lib/news/editorial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** اجرای دستی jobهای صف پردازش AI (پس از رفع خطا یا افزایش سقف) */
export async function POST() {
  try {
    const processed = await runQueuedEditorialJobs();
    return NextResponse.json({ ok: true, processed });
  } catch (e) {
    console.error('[api/editorial/run] error', e);
    return NextResponse.json({ error: 'خطا در اجرای صف' }, { status: 500 });
  }
}
