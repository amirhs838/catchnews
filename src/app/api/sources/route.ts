import { NextRequest, NextResponse } from 'next/server';
import { SOURCES, faviconUrl } from '@/lib/news/sources';
import { getAllSources } from '@/lib/news/source-registry';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─────────────────────────────────────────────────────────────
// مدیریت رسانه‌ها — فهرست داخلی + رسانه‌های سفارشی کاربر
// GET    : فهرست کامل (داخلی + سفارشی) با وضعیت
// POST   : افزودن رسانه جدید (custom=true) — id همان دامنه است
// PATCH  : فعال/غیرفعال + ویرایش فیلدها
// DELETE : حذف رسانه سفارشی (رسانه‌های داخلی فقط غیرفعال می‌شوند)
// ─────────────────────────────────────────────────────────────

const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

export async function GET() {
  // همگام‌سازی رجیستری داخلی با دیتابیس + ادغام رسانه‌های سفارشی
  try {
    const rows = await db.source.findMany();
    const missing = SOURCES.filter((s) => !rows.some((r) => r.id === s.id));
    if (missing.length > 0) {
      await db.source.createMany({
        data: missing.map((s) => ({
          id: s.id,
          nameFa: s.nameFa,
          nameEn: s.nameEn,
          domain: s.domain,
          altDomains: s.altDomains.join(','),
          language: s.language,
          category: s.category,
          allowedPaths: s.allowedPaths.join(','),
          logo: faviconUrl(s.domain),
          enabled: true,
          freeAccess: s.freeAccess,
        })),
      });
    }
    const all = await getAllSources();
    const rowMap = new Map(rows.map((r) => [r.id, r]));
    return NextResponse.json({
      sources: all.map((s) => ({
        ...s,
        logo: s.logo || faviconUrl(s.domain),
        lastStatus: rowMap.get(s.id)?.lastStatus ?? null,
        lastOkAt: rowMap.get(s.id)?.lastOkAt?.toISOString() ?? null,
        rssUrl: s.rssUrl ?? null,
        custom: !!s.custom,
      })),
    });
  } catch (e) {
    console.error('[api/sources] error', e);
    return NextResponse.json({ sources: SOURCES.map((s) => ({ ...s, logo: faviconUrl(s.domain), enabled: true })) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const domain = String(b.domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    if (!domain || !DOMAIN_RE.test(domain) || domain.length > 120) {
      return NextResponse.json({ error: 'دامنه معتبر نیست — مثال: bbc.com' }, { status: 400 });
    }
    const language = b.language === 'en' ? 'en' : 'fa';
    const category = ['energy', 'economy', 'general'].includes(String(b.category)) ? String(b.category) : 'general';
    const id = domain; // شناسه رسانه سفارشی = دامنه (یکتا و قابل تشخیص)

    const existing = await db.source.findUnique({ where: { id } });
    if (existing) {
      // اگر قبلاً حذف شده باشد، دوباره فعال می‌شود؛ در غیر این صورت خطا
      if (existing.custom) return NextResponse.json({ error: 'این رسانه قبلاً اضافه شده است' }, { status: 409 });
      return NextResponse.json({ error: 'این دامنه در فهرست رسانه‌های پیش‌فرض موجود است' }, { status: 409 });
    }

    const rssUrl = String(b.rssUrl ?? '').trim().slice(0, 500) || null;
    if (rssUrl && !/^https?:\/\//i.test(rssUrl)) {
      return NextResponse.json({ error: 'آدرس RSS باید با http/https شروع شود' }, { status: 400 });
    }
    const allowedPaths = String(b.allowedPaths ?? '')
      .split(/[\s,،]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 12)
      .join(',');

    const row = await db.source.create({
      data: {
        id,
        nameFa: String(b.nameFa ?? '').trim().slice(0, 120) || domain,
        nameEn: String(b.nameEn ?? '').trim().slice(0, 120) || domain,
        domain,
        altDomains: domain,
        language,
        category,
        allowedPaths,
        logo: faviconUrl(domain),
        enabled: true,
        freeAccess: b.freeAccess === undefined ? true : !!b.freeAccess,
        rssUrl,
        custom: true,
      },
    });
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    console.error('[api/sources] create error', e);
    return NextResponse.json({ error: 'خطا در افزودن رسانه' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id ?? '');
    if (!id) return NextResponse.json({ error: 'id الزامی است' }, { status: 400 });

    const row = await db.source.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ error: 'رسانه یافت نشد' }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (body.enabled !== undefined) data.enabled = !!body.enabled;
    if (body.nameFa !== undefined) data.nameFa = String(body.nameFa).trim().slice(0, 120) || row.nameFa;
    if (body.nameEn !== undefined) data.nameEn = String(body.nameEn).trim().slice(0, 120) || row.nameEn;
    if (body.rssUrl !== undefined) {
      const rss = String(body.rssUrl).trim().slice(0, 500);
      if (rss && !/^https?:\/\//i.test(rss)) return NextResponse.json({ error: 'آدرس RSS نامعتبر است' }, { status: 400 });
      data.rssUrl = rss || null;
    }
    if (body.allowedPaths !== undefined) {
      data.allowedPaths = String(body.allowedPaths)
        .split(/[\s,،]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 12)
        .join(',');
    }
    await db.source.update({ where: { id }, data });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/sources] patch error', e);
    return NextResponse.json({ error: 'خطا در ذخیره وضعیت رسانه' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id الزامی است' }, { status: 400 });
    const row = await db.source.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ ok: true }); // قبلاً حذف شده
    if (!row.custom) {
      return NextResponse.json({ error: 'رسانه‌های پیش‌فرض حذف نمی‌شوند — می‌توانید غیرفعالشان کنید' }, { status: 400 });
    }
    await db.source.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/sources] delete error', e);
    return NextResponse.json({ error: 'خطا در حذف رسانه' }, { status: 500 });
  }
}
