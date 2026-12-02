import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { schedulerStatus } from '@/lib/news/monitor-scheduler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** گزارش عملکرد — آمار کامل تحریریه + مصرف AI */
export async function GET() {
  try {
    const [totalArticles, deliveryStates, aiUsage, monitors] = await Promise.all([
      db.article.count(),
      db.telegramDelivery.groupBy({ by: ['state'], _count: { state: true } }),
      db.aiUsageLog.aggregate({
        _sum: { costUsd: true, totalTokens: true, requests: true },
        _avg: { durationMs: true },
        where: { status: 'ok' },
      }),
      db.monitoredKeyword.findMany({ select: { id: true, name: true, lastResult: true, active: true } }),
    ]);

    const byState: Record<string, number> = {};
    for (const s of deliveryStates) byState[s.state] = s._count.state;

    const sent = (byState['PENDING_REVIEW'] ?? 0) + (byState['APPROVED'] ?? 0) + (byState['DELIVERED'] ?? 0) + (byState['AI_PROCESSING'] ?? 0) + (byState['FILE_GENERATED'] ?? 0) + (byState['EDITORIAL_REVIEW'] ?? 0) + (byState['EDITORIAL_HOLD'] ?? 0) + (byState['QUALITY_CHECK'] ?? 0);
    const approved = (byState['APPROVED'] ?? 0) + (byState['AI_PROCESSING'] ?? 0) + (byState['FILE_GENERATED'] ?? 0) + (byState['DELIVERED'] ?? 0) + (byState['EDITORIAL_REVIEW'] ?? 0) + (byState['EDITORIAL_HOLD'] ?? 0) + (byState['QUALITY_CHECK'] ?? 0);
    const rejected = byState['REJECTED'] ?? 0;
    const edited = (byState['DELIVERED'] ?? 0) + (byState['FILE_GENERATED'] ?? 0);

    return NextResponse.json({
      scheduler: schedulerStatus(),
      totalArticles,
      sentToTelegram: sent,
      approved,
      rejected,
      edited,
      acceptanceRate: sent > 0 ? Math.round(((approved + rejected > 0 ? approved : 0) / Math.max(1, approved + rejected)) * 100) : 0,
      ai: {
        requests: aiUsage._sum.requests ?? 0,
        totalTokens: aiUsage._sum.totalTokens ?? 0,
        costUsd: Math.round((aiUsage._sum.costUsd ?? 0) * 10000) / 10000,
        avgDurationMs: Math.round(aiUsage._avg.durationMs ?? 0),
      },
      monitors: monitors.map((m) => ({
        id: m.id,
        name: m.name,
        active: m.active,
        lastResult: (() => {
          try {
            return m.lastResult ? JSON.parse(m.lastResult) : null;
          } catch {
            return null;
          }
        })(),
      })),
    });
  } catch (e) {
    console.error('[api/editorial/stats] error', e);
    return NextResponse.json({ error: 'خطا' }, { status: 500 });
  }
}
