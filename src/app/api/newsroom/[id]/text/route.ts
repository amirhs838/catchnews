import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rewriteNewsroomArticle } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// ─────────────────────────────────────────────────────────────
// POST /api/newsroom/[id]/text — ثبت متن کامل خبر توسط ادمین (کپی از منبع)
// الزام ادمین: بعد از ثبت متن، پردازش هوش مصنوعی باید خودکار اجرا شود —
// متن کاملاً انگلیسی → ترجمه دقیق (Close Translation)؛ متن فارسی → بازنویسی مسترپرامپت.
// با autoTranslate=false فقط ذخیره می‌شود (بدون پردازش AI).
// ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    const existing = await db.newsroomArticle.findUnique({ where: { id: nid } });
    if (!existing) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });

    const { fullText, autoTranslate } = (await req.json()) as { fullText?: string; autoTranslate?: boolean };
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

    // ── پردازش خودکار AI — الزام ادمین: بعد از ثبت متن، خبر باید ترجمه/بازنویسی شود ──
    // فقط وقتی: متن تازه/تغییرکرده، خبر منتشرنشده، و ادمین صریحاً «فقط ذخیره» نخواسته
    const shouldProcess = autoTranslate !== false && textChanged && nextStatus === 'text_submitted';
    if (!shouldProcess) {
      return NextResponse.json({ ok: true, item, textChanged, rewritten: false });
    }

    try {
      const result = await rewriteNewsroomArticle(nid);
      const fresh = await db.newsroomArticle.findUnique({ where: { id: nid } });
      return NextResponse.json({ ok: true, item: fresh, textChanged, rewritten: result.ok, result });
    } catch (aiErr) {
      const msg = (aiErr as Error).message || 'پردازش هوش مصنوعی ناموفق بود';
      console.error('[api/newsroom/text] auto rewrite failed', aiErr);
      return NextResponse.json({
        ok: true,
        item,
        textChanged,
        rewritten: false,
        warning: `متن ثبت شد اما پردازش خودکار انجام نشد: ${msg} — از دکمه «شروع بازنویسی» استفاده کنید.`,
      });
    }
  } catch (e) {
    console.error('[api/newsroom/text] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطا در ثبت متن خبر' }, { status: 500 });
  }
}
