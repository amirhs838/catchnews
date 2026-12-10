import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { buildPublishPayload, getPublishConfig } from '@/lib/news/newsroom';
import { deliverNewsroomPost } from '@/lib/news/publish-delivery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * POST /api/newsroom/[id]/publish — «ایجاد پست»
 * ارسال به سایت مقصد؛ وضعیت published در پنل به معنی تحویل موفق است.
 * سایت بیمه‌نیوز خبر را پیش‌نویس ثبت می‌کند. ارسال ناموفق وضعیت خبر را عوض نمی‌کند.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    const nw = await db.newsroomArticle.findUnique({ where: { id: nid } });
    if (!nw) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });
    if (!nw.headline?.trim() || !nw.body?.trim()) {
      return NextResponse.json({ error: 'تیتر و بدنه خبر باید تکمیل باشند تا پست ایجاد شود' }, { status: 400 });
    }

    const payload = buildPublishPayload(nw);

    // ارسال به endpoint سایت (در صورت تنظیم)
    const cfg = await getPublishConfig();
    const delivery = await deliverNewsroomPost(cfg, payload);
    const { forwarded, forwardStatus, forwardError } = delivery;
    const publishResult = JSON.stringify({ ...delivery, at: new Date().toISOString() });
    if (!forwarded) {
      // Preserve editorial status, publication date and previous successful payload.
      await db.newsroomArticle.update({ where: { id: nid }, data: { publishResult } });
      return NextResponse.json({ ok: false, error: forwardError, forwarded, forwardStatus, forwardError }, { status: 502 });
    }

    const item = await db.newsroomArticle.update({
      where: { id: nid },
      data: {
        status: 'published',
        publishedAt: new Date(),
        publishedPayload: JSON.stringify(payload),
        publishResult,
      },
    });

    return NextResponse.json({ ok: true, ...delivery, payload, item: { id: item.id, status: item.status, publishedAt: item.publishedAt } });
  } catch (e) {
    console.error('[api/newsroom/publish] error', e);
    return NextResponse.json({ error: 'خطا در ایجاد پست' }, { status: 500 });
  }
}
