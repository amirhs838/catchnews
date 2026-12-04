import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_LEN = 400_000; // حداکثر طول هر فیلد متنی

/** GET /api/newsroom/[id] — جزئیات کامل یک خبر نیوزروم */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const item = await db.newsroomArticle.findUnique({ where: { id: Number(id) } });
    if (!item) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });
    return NextResponse.json({ ok: true, item });
  } catch (e) {
    console.error('[api/newsroom/id] get error', e);
    return NextResponse.json({ error: 'خطای داخلی' }, { status: 500 });
  }
}

/** PUT /api/newsroom/[id] — ویرایش دستی فیلدها توسط ادمین */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    const existing = await db.newsroomArticle.findUnique({ where: { id: nid } });
    if (!existing) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });

    const body = (await req.json()) as Record<string, unknown>;
    const data: Record<string, string> = {};
    const textFields = [
      'rotitle',
      'headline',
      'body',
      'category',
      'tags',
      'metaTitle',
      'metaDescription',
      'metaKeywords',
      'slug',
      'focusKeyword',
      'imageUrl',
      'imageAlt',
      'videoUrl',
    ] as const;
    for (const f of textFields) {
      const v = body[f];
      if (typeof v === 'string') data[f] = v.slice(0, MAX_LEN);
    }

    const item = await db.newsroomArticle.update({ where: { id: nid }, data });
    return NextResponse.json({ ok: true, item });
  } catch (e) {
    console.error('[api/newsroom/id] put error', e);
    return NextResponse.json({ error: 'خطا در ذخیره تغییرات' }, { status: 500 });
  }
}
