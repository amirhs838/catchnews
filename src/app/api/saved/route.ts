import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const saved = await db.savedArticle.findMany({
      include: { article: true },
      orderBy: { savedAt: 'desc' },
      take: 300,
    });
    return NextResponse.json({
      items: saved.map((s) => ({
        savedId: s.id,
        note: s.note,
        savedAt: s.savedAt.toISOString(),
        ...articleDto(s.article),
      })),
    });
  } catch (e) {
    console.error('[api/saved] error', e);
    return NextResponse.json({ items: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { fingerprint: string; note?: string };
    const article = await db.article.findUnique({ where: { fingerprint: body.fingerprint } });
    if (!article) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });
    await db.savedArticle.upsert({
      where: { articleId: article.id },
      update: { note: body.note ?? null },
      create: { articleId: article.id, note: body.note ?? null },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/saved] post error', e);
    return NextResponse.json({ error: 'خطا در ذخیره خبر' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!id) return NextResponse.json({ error: 'id الزامی است' }, { status: 400 });
    await db.savedArticle.delete({ where: { id } }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/saved] delete error', e);
    return NextResponse.json({ error: 'خطا در حذف خبر ذخیره‌شده' }, { status: 500 });
  }
}

function articleDto(a: {
  id: number; fingerprint: string; sourceId: string; sourceDomain: string;
  titleOriginal: string; titlePersian: string | null; description: string | null;
  url: string; canonicalUrl: string; language: string;
  publishedAtUtc: Date | null; dateOnly: string | null; dateSource: string | null;
  datePrecision: string | null; dateConfidence: number | null;
  publicAccessStatus: string; relevanceScore: number;
  matchedKeywords: string; discoveredByEngines: string;
  thumbnailUrl: string | null; retrievedAt: Date | null;
}) {
  return {
    id: a.id,
    fingerprint: a.fingerprint,
    sourceId: a.sourceId,
    sourceName: '',
    sourceNameEn: a.sourceId,
    sourceDomain: a.sourceDomain,
    titleOriginal: a.titleOriginal,
    titlePersian: a.titlePersian,
    description: a.description,
    url: a.url,
    canonicalUrl: a.canonicalUrl,
    language: a.language,
    publishedAtUtc: a.publishedAtUtc?.toISOString() ?? null,
    dateOnly: a.dateOnly,
    dateSource: a.dateSource,
    datePrecision: a.datePrecision,
    dateConfidence: a.dateConfidence,
    publicAccessStatus: a.publicAccessStatus,
    relevanceScore: a.relevanceScore,
    matchedKeywords: JSON.parse(a.matchedKeywords || '[]'),
    discoveredByEngines: JSON.parse(a.discoveredByEngines || '[]'),
    thumbnailUrl: a.thumbnailUrl,
    retrievedAt: a.retrievedAt?.toISOString() ?? new Date().toISOString(),
    isNew: false,
  };
}
