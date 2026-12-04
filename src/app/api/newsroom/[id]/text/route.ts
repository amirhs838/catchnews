import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST /api/newsroom/[id]/text — ثبت متن کامل خبر توسط ادمین (کپی از منبع) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    const existing = await db.newsroomArticle.findUnique({ where: { id: nid } });
    if (!existing) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });

    const { fullText } = (await req.json()) as { fullText?: string };
    const text = (fullText ?? '').trim();
    if (text.length < 80) {
      return NextResponse.json({ error: 'متن کامل خبر بسیار کوتاه است — کل متن خبر را از لینک اصلی کپی و اینجا بچسبانید' }, { status: 400 });
    }
    if (text.length > 400_000) {
      return NextResponse.json({ error: 'متن بسیار بلند است (حداکثر ۴۰۰ هزار کاراکتر)' }, { status: 400 });
    }

    // اگر متن تغییر کرده و قبلاً بازنویسی شده، وضعیت به «متن ثبت‌شده» برمی‌گردد تا ادمین بازنویسی را دوباره اجرا کند
    const textChanged = existing.fullText?.trim() !== text;
    const nextStatus =
      existing.status === 'published'
        ? 'published' // خبر منتشرشده وضعیتش حفظ می‌شود
        : existing.status === 'rewritten' && !textChanged
          ? 'rewritten'
          : 'text_submitted';

    const item = await db.newsroomArticle.update({
      where: { id: nid },
      data: { fullText: text, textSubmittedAt: new Date(), status: nextStatus },
    });
    return NextResponse.json({ ok: true, item, textChanged });
  } catch (e) {
    console.error('[api/newsroom/text] error', e);
    return NextResponse.json({ error: 'خطا در ثبت متن خبر' }, { status: 500 });
  }
}
