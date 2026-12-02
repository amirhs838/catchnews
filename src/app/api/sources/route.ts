import { NextRequest, NextResponse } from 'next/server';
import { SOURCES, faviconUrl } from '@/lib/news/sources';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  // همگام‌سازی رجیستری با دیتابیس (وضعیت فعال/غیرفعال)
  try {
    const rows = await db.source.findMany();
    const enabledMap = new Map(rows.map((r) => [r.id, r.enabled]));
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
    return NextResponse.json({
      sources: SOURCES.map((s) => ({
        ...s,
        logo: faviconUrl(s.domain),
        enabled: enabledMap.get(s.id) ?? true,
        lastStatus: rows.find((r) => r.id === s.id)?.lastStatus ?? null,
        lastOkAt: rows.find((r) => r.id === s.id)?.lastOkAt ?? null,
      })),
    });
  } catch (e) {
    console.error('[api/sources] error', e);
    return NextResponse.json({ sources: SOURCES.map((s) => ({ ...s, logo: faviconUrl(s.domain), enabled: true })) });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { id: string; enabled: boolean };
    if (!body.id) return NextResponse.json({ error: 'id الزامی است' }, { status: 400 });
    await db.source.upsert({
      where: { id: body.id },
      update: { enabled: !!body.enabled },
      create: {
        id: body.id,
        nameFa: SOURCES.find((s) => s.id === body.id)?.nameFa ?? body.id,
        nameEn: SOURCES.find((s) => s.id === body.id)?.nameEn ?? body.id,
        domain: SOURCES.find((s) => s.id === body.id)?.domain ?? '',
        language: SOURCES.find((s) => s.id === body.id)?.language ?? 'fa',
        category: SOURCES.find((s) => s.id === body.id)?.category ?? 'general',
        enabled: !!body.enabled,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/sources] patch error', e);
    return NextResponse.json({ error: 'خطا در ذخیره وضعیت رسانه' }, { status: 500 });
  }
}
