import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** صف تحریریه — همه اخبار با وضعیت + فایل‌های تولیدشده */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const state = url.searchParams.get('state');
    const take = Math.min(200, Number(url.searchParams.get('take') ?? 80) || 80);

    const where = state && state !== 'all' ? { state } : {};
    const deliveries = await db.telegramDelivery.findMany({
      where,
      include: { article: true, outputs: { select: { id: true, fileName: true, qualityScore: true, createdAt: true } } },
      orderBy: { createdAt: 'desc' },
      take,
    });

    const counts = await db.telegramDelivery.groupBy({ by: ['state'], _count: { state: true } });
    const stats: Record<string, number> = {};
    for (const c of counts) stats[c.state] = c._count.state;

    return NextResponse.json({
      items: deliveries.map((d) => ({
        id: d.id,
        state: d.state,
        statusNote: d.statusNote,
        keywords: (() => {
          try {
            return JSON.parse(d.keywords) as string[];
          } catch {
            return [];
          }
        })(),
        title: d.article.titleOriginal,
        titlePersian: d.article.titlePersian,
        sourceId: d.article.sourceId,
        sourceName: d.article.sourceDomain,
        url: d.article.canonicalUrl || d.article.url,
        publishedAtUtc: d.article.publishedAtUtc?.toISOString() ?? null,
        sentAt: d.sentAt.toISOString(),
        decidedAt: d.decidedAt?.toISOString() ?? null,
        approvedBy: d.approvedBy,
        rejectedBy: d.rejectedBy,
        baseline: d.state === 'BASELINE',
        outputs: d.outputs.map((o) => ({ id: o.id, fileName: o.fileName, qualityScore: o.qualityScore, createdAt: o.createdAt.toISOString() })),
      })),
      stats,
    });
  } catch (e) {
    console.error('[api/editorial/queue] error', e);
    return NextResponse.json({ items: [], stats: {} });
  }
}
