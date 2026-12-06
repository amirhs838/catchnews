import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getPublishConfig } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/newsroom/published — API دریافت پست‌ها برای سایت مقصد (روش Pull)
 *
 * سایتِ مقصد به‌جای وبوک می‌تواند هر چند دقیقه یک‌بار با توکن، پست‌های
 * «ایجادشده» را از همین مسیر بخواند و در خودش درج کند:
 *
 *   GET /api/newsroom/published?token=SECRET&since=2026-01-01T00:00:00Z&limit=20
 *   Authorization: Bearer SECRET   (جایگزین query param)
 *
 * پاسخ: { ok, count, items: [{ id, published_at, payload }] }
 * payload دقیقاً همان ساختاری است که در «ایجاد پست» ذخیره می‌شود
 * (مستندات کامل: /newsroom/integration)
 *
 * امنیت: اگر توکن انتشار (newsroom_publish_token) تنظیم نشده باشد این
 * endpoint پاسخ 403 می‌دهد — توکن باید حتماً در پنل «تنظیمات انتشار» ثبت شود.
 */
export async function GET(req: NextRequest) {
  try {
    const cfg = await getPublishConfig();
    if (!cfg.token) {
      return NextResponse.json(
        { ok: false, error: 'توکن انتشار تنظیم نشده است — در نیوزروم از «تنظیمات انتشار» یک توکن قوی ثبت کنید' },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const authHeader = req.headers.get('authorization') ?? '';
    const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : req.headers.get('x-newsroom-token')?.trim() ?? '';
    const provided = headerToken || url.searchParams.get('token')?.trim() || '';
    if (provided !== cfg.token) {
      return NextResponse.json({ ok: false, error: 'توکن نامعتبر است' }, { status: 401 });
    }

    const sinceRaw = url.searchParams.get('since')?.trim() ?? '';
    const idRaw = url.searchParams.get('id')?.trim() ?? '';
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 20) || 20, 1), 100);

    const where: Record<string, unknown> = { status: 'published' };
    if (idRaw && /^\d+$/.test(idRaw)) where.id = Number(idRaw);
    if (sinceRaw) {
      const since = new Date(sinceRaw);
      if (Number.isNaN(since.getTime())) {
        return NextResponse.json({ ok: false, error: 'پارامتر since نامعتبر است — فرمت ISO مانند 2026-01-01T00:00:00Z' }, { status: 400 });
      }
      where.publishedAt = { gte: since };
    }

    const rows = await db.newsroomArticle.findMany({
      where,
      orderBy: { publishedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        headline: true,
        lead: true,
        slug: true,
        status: true,
        publishedPayload: true,
        publishedAt: true,
        updatedAt: true,
      },
    });

    const items = rows
      .filter((r) => r.publishedPayload)
      .map((r) => {
        let payload: unknown = null;
        try {
          payload = JSON.parse(r.publishedPayload as string);
        } catch {
          payload = null;
        }
        return {
          id: r.id,
          headline: r.headline ?? '',
          slug: r.slug ?? '',
          published_at: r.publishedAt?.toISOString() ?? null,
          updated_at: r.updatedAt?.toISOString() ?? null,
          payload,
        };
      })
      .filter((r) => r.payload);

    return NextResponse.json(
      {
        ok: true,
        count: items.length,
        items,
        // سایت باید این مقدار را ذخیره کند و در درخواست بعدی به‌عنوان since بفرستد
        cursor: rows[0]?.updatedAt?.toISOString() ?? null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    console.error('[api/newsroom/published] error', e);
    return NextResponse.json({ ok: false, error: 'خطای داخلی در دریافت پست‌ها' }, { status: 500 });
  }
}
