import { NextResponse } from 'next/server';
import { tick } from '@/lib/news/monitor-scheduler';
import { runQueuedEditorialJobs } from '@/lib/news/editorial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * تیک دستی Scheduler (برای تریگر خارجی یا تست)
 * - پردازش Updateهای تلگرام (تصمیم سردبیران)
 * - اجرای پایش‌های سررسیدشده
 * - اجرای jobهای صف AI
 */
export async function POST() {
  try {
    const t = await tick();
    const processed = await runQueuedEditorialJobs();
    return NextResponse.json({ ok: true, ...t, editorialProcessed: processed });
  } catch (e) {
    console.error('[api/telegram/poll] error', e);
    return NextResponse.json({ error: 'خطا در تیک' }, { status: 500 });
  }
}
