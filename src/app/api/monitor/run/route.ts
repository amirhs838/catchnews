import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { startSearch } from '@/lib/news/orchestrator';
import { SOURCES } from '@/lib/news/sources';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * اجرای پایش دوره‌ای کلمات کلیدی
 * فقط مانیتورهای فعال با فاصله زمانی سپری‌شده اجرا می‌شوند.
 */
export async function POST() {
  try {
    const monitors = await db.monitoredKeyword.findMany({ where: { active: true } });
    const now = Date.now();
    const due = monitors.filter((m) => {
      if (!m.lastRunAt) return true;
      return now - m.lastRunAt.getTime() >= m.intervalMin * 60_000;
    });

    const results: { id: number; newsCount: number; newCount: number; latestAt: string | null }[] = [];

    for (const m of due.slice(0, 3)) {
      // شمارش مقالات موجود قبل از اجرا
      const before = new Set<string>(
        (await db.article.findMany({ select: { fingerprint: true }, take: 5000 })).map((a) => a.fingerprint),
      );

      const { jobId } = await startSearch({
        faKeyword: m.faKeyword ?? '',
        enKeyword: m.enKeyword ?? '',
        synonyms: '',
        exclude: '',
        timeRange: 'h24',
        customStart: null,
        customEnd: null,
        matchMode: 'phrase',
        mode: 'quick',
        sources: SOURCES.map((s) => s.id),
        autoTranslate: true,
        monitorId: m.id,
      });

      // انتظار برای پایان job (حداکثر 90 ثانیه)
      await waitForJob(jobId, 90_000);

      const after = await db.articleDiscovery.findMany({ where: { jobId }, select: { articleId: true } });
      const articleIds = [...new Set(after.map((a) => a.articleId))];
      const articles = await db.article.findMany({ where: { id: { in: articleIds } } });
      const fresh = articles.filter((a) => !before.has(a.fingerprint));

      await db.monitoredKeyword.update({
        where: { id: m.id },
        data: {
          lastRunAt: new Date(),
          lastResult: JSON.stringify({
            ranAt: new Date().toISOString(),
            newsCount: articles.length,
            newCount: fresh.length,
            latestAt: articles
              .map((a) => a.publishedAtUtc?.toISOString() ?? null)
              .filter(Boolean)
              .sort()
              .reverse()[0] ?? null,
          }),
        },
      });
      results.push({
        id: m.id,
        newsCount: articles.length,
        newCount: fresh.length,
        latestAt: articles
          .map((a) => a.publishedAtUtc?.toISOString() ?? null)
          .filter(Boolean)
          .sort()
          .reverse()[0] ?? null,
      });
    }

    return NextResponse.json({ checked: due.length, ran: results.length, results });
  } catch (e) {
    console.error('[api/monitor/run] error', e);
    return NextResponse.json({ error: 'خطا در اجرای پایش' }, { status: 500 });
  }
}

async function waitForJob(jobId: string, timeoutMs: number): Promise<void> {
  const { getJob } = await import('@/lib/news/job-store');
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const job = getJob(jobId);
    if (!job || job.status !== 'running') return;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
