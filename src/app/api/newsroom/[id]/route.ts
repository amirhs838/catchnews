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
      'lead',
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

    // ── لینک خبر اصلی — برای خبر دستی (manual://draft) که لینک خارجی ندارد ──
    // فقط آدرس معتبر http/https پذیرفته می‌شود؛ لینک خالی/نامعتبر ذخیره نمی‌شود
    if (typeof body.url === 'string') {
      const urlRaw = body.url.trim().slice(0, 500);
      if (!urlRaw || !/^https?:\/\/\S+$/i.test(urlRaw)) {
        return NextResponse.json({ error: 'لینک نامعتبر است — آدرس کامل با http:// یا https:// وارد کنید' }, { status: 400 });
      }
      data.url = urlRaw;
    }

    // ── گارد ضد پاک‌شدن محتوا: تیتر/بدنهِ غیرخالیِ خبرِ بازنویسی‌شده را نمی‌شود با ذخیره خالی کرد ──
    // (جلوگیری از خراب شدن خبر در اثر ذخیرهٔ تصادفی فرمِ خالی؛ خالی‌کردن عمدی = حذف خبر)
    const headlineBlank = typeof data.headline === 'string' && data.headline.trim() === '' && (existing.headline ?? '').trim() !== '';
    const bodyBlank = typeof data.body === 'string' && data.body.trim() === '' && (existing.body ?? '').trim() !== '';
    if ((existing.status === 'rewritten' || existing.status === 'approved' || existing.status === 'published') && (headlineBlank || bodyBlank)) {
      return NextResponse.json(
        { error: headlineBlank ? 'ذخیرهٔ تیتر خالی مجاز نیست — تیتر جدید را وارد کنید یا برای حذف خبر از دکمه حذف استفاده کنید' : 'ذخیرهٔ بدنهٔ خالی مجاز نیست — برای حذف خبر از دکمه حذف استفاده کنید' },
        { status: 400 },
      );
    }

    const item = await db.newsroomArticle.update({ where: { id: nid }, data });
    return NextResponse.json({ ok: true, item });
  } catch (e) {
    console.error('[api/newsroom/id] put error', e);
    return NextResponse.json({ error: 'خطا در ذخیره تغییرات' }, { status: 500 });
  }
}

/** DELETE /api/newsroom/[id] — حذف خبر بی‌استفاده از نیوزروم */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    if (!Number.isFinite(nid)) return NextResponse.json({ error: 'شناسه نامعتبر' }, { status: 400 });
    const existing = await db.newsroomArticle.findUnique({ where: { id: nid } });
    if (!existing) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });
    await db.newsroomArticle.delete({ where: { id: nid } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/newsroom/id] delete error', e);
    return NextResponse.json({ error: 'خطا در حذف خبر' }, { status: 500 });
  }
}
