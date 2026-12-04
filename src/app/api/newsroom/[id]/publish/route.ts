import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { buildPublishPayload, getPublishConfig } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/newsroom/[id]/publish — «ایجاد پست»
 * ۱) payload استاندارد پست ساخته و در DB ذخیره می‌شود (منبع API برای سایت مقصد)
 * ۲) در صورت تنظیم newsroom_publish_url در AppSetting، payload با توکن به endpoint سایت POST می‌شود
 * پاسخ همیشه شامل payload کامل است تا سایت مقصد بتواند مستقیم از همین endpoint مصرف کند.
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
    let forwarded = false;
    let forwardStatus = 0;
    let forwardError = '';
    if (cfg.url) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 20000);
        const res = await fetch(cfg.url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(cfg.token ? { Authorization: `Bearer ${cfg.token}`, 'X-Newsroom-Token': cfg.token } : {}),
          },
          body: JSON.stringify(payload),
        });
        clearTimeout(t);
        forwardStatus = res.status;
        forwarded = res.ok;
        if (!res.ok) forwardError = `پاسخ سایت مقصد: ${res.status} ${res.statusText}`;
      } catch (e) {
        forwardError = `خطای اتصال به سایت مقصد: ${(e as Error).message}`;
      }
    } else {
      forwardError = 'endpoint سایت تنظیم نشده است — payload ذخیره شد و از طریق همین API قابل مصرف است';
    }

    const publishResult = JSON.stringify({ forwarded, forwardStatus, forwardError, at: new Date().toISOString() });
    const item = await db.newsroomArticle.update({
      where: { id: nid },
      data: {
        status: 'published',
        publishedAt: new Date(),
        publishedPayload: JSON.stringify(payload),
        publishResult,
      },
    });

    return NextResponse.json({ ok: true, forwarded, forwardStatus, forwardError, payload, item: { id: item.id, status: item.status, publishedAt: item.publishedAt } });
  } catch (e) {
    console.error('[api/newsroom/publish] error', e);
    return NextResponse.json({ error: 'خطا در ایجاد پست' }, { status: 500 });
  }
}
