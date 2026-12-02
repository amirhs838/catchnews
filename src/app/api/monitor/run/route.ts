import { NextResponse } from 'next/server';
import { runMonitor } from '@/lib/news/monitor-scheduler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * اجرای فوری/دستی پایش‌ها
 * - با id: اجرای همان پایش
 * - بدون id: اجرای همه پایش‌های فعال سررسیدشده (max 3)
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { id?: number };
    if (body.id) {
      const r = await runMonitor(Number(body.id));
      return NextResponse.json({ ok: true, ran: 1, results: [r] });
    }
    const db = (await import('@/lib/db')).db;
    const monitors = await db.monitoredKeyword.findMany({ where: { active: true } });
    const now = Date.now();
    const due = monitors
      .filter((m) => !m.lastRunAt || now - m.lastRunAt.getTime() >= m.intervalMin * 60_000)
      .slice(0, 3);
    const results: unknown[] = [];
    for (const m of due) {
      try {
        results.push(await runMonitor(m.id));
      } catch (e) {
        results.push({ monitorId: m.id, error: (e as Error).message });
      }
    }
    return NextResponse.json({ ok: true, ran: results.length, results });
  } catch (e) {
    console.error('[api/monitor/run] error', e);
    return NextResponse.json({ error: 'خطا در اجرای پایش' }, { status: 500 });
  }
}
