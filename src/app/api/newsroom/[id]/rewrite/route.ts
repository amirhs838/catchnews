import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rewriteNewsroomArticle } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** POST /api/newsroom/[id]/rewrite — بازنویسی خبر با هوش مصنوعی طبق Master Prompt */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    if (!Number.isFinite(nid)) return NextResponse.json({ error: 'شناسه نامعتبر' }, { status: 400 });

    const result = await rewriteNewsroomArticle(nid);
    const item = await db.newsroomArticle.findUnique({ where: { id: nid } });
    return NextResponse.json({ ok: true, result, item });
  } catch (e) {
    const msg = (e as Error).message || 'خطا در بازنویسی';
    console.error('[api/newsroom/rewrite] error', e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
