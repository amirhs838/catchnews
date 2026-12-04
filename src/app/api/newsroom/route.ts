import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/newsroom — فهرست اخبار تأییدشده پنل تحریریه + شمارش وضعیت‌ها */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const status = (url.searchParams.get('status') ?? 'all').trim();
    const take = Math.min(Math.max(Number(url.searchParams.get('take') ?? 100) || 100, 1), 200);

    const where = status && status !== 'all' ? { status } : {};
    const items = await db.newsroomArticle.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        url: true,
        titleOriginal: true,
        description: true,
        sourceId: true,
        sourceName: true,
        sourceDomain: true,
        language: true,
        publishedAtUtc: true,
        keywords: true,
        headline: true,
        lead: true,
        status: true,
        qualityScore: true,
        fullText: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    // فیلدهای سنگین از لیست حذف می‌شوند — فقط طول متن گزارش می‌شود
    const rows = items.map((it) => ({
      ...it,
      fullText: undefined,
      hasFullText: Boolean(it.fullText && it.fullText.trim().length > 0),
      textLength: it.fullText?.length ?? 0,
    }));

    const group = await db.newsroomArticle.groupBy({ by: ['status'], _count: { _all: true } });
    const counts: Record<string, number> = {};
    for (const g of group) counts[g.status] = g._count._all;
    counts.all = Object.values(counts).reduce((a, b) => a + b, 0);

    return NextResponse.json({ ok: true, items: rows, counts });
  } catch (e) {
    console.error('[api/newsroom] list error', e);
    return NextResponse.json({ error: 'خطا در دریافت فهرست نیوزروم' }, { status: 500 });
  }
}
