import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rewriteNewsroomArticle } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// ─────────────────────────────────────────────────────────────
// POST /api/newsroom/[id]/text — ثبت متن کامل خبر توسط ادمین (کپی از منبع)
// الزام ادمین: «متن خبر اصلی رو باید بتونم ذخیره کنم» — ذخیره متن باید
// همیشه و سریع موفق شود؛ بنابراین متن ابتدا ذخیره می‌شود و پاسخ بلافاصله
// برمی‌گردد. پردازش هوش مصنوعی (ترجمه دقیق برای متن کاملاً انگلیسی /
// بازنویسی مسترپرامپت برای فارسی) به‌صورت «پس‌زمینه» اجرا می‌شود و نتیجه
// با GET /api/newsroom/[id] (polling در ویرایشگر) دریافت می‌شود.
// با autoTranslate=false فقط ذخیره می‌شود (بدون پردازش AI).
// ─────────────────────────────────────────────────────────────

/** قفل در-حافظه‌ای: پردازش موازی همان خبر ممنوع؛ متن تازه‌تر → اجرای مجدد پس از پایان */
const g = globalThis as unknown as {
  __petroNwBgProcessing?: Set<number>;
  __petroNwBgRerun?: Set<number>;
};
const bgProcessing = (g.__petroNwBgProcessing ??= new Set<number>());
const bgRerun = (g.__petroNwBgRerun ??= new Set<number>());

/** اجرای پس‌زمینه پردازش AI — هرگز پاسخ HTTP را نگه نمی‌دارد؛ خطا در aiNotes ثبت می‌شود */
function startBackgroundRewrite(nid: number): void {
  if (bgProcessing.has(nid)) {
    // پردازش قبلی هنوز در جریان است — پس از پایان، با متن تازه‌تر دوباره اجرا شود
    bgRerun.add(nid);
    return;
  }
  bgProcessing.add(nid);
  void (async () => {
    try {
      do {
        bgRerun.delete(nid);
        // نشانه «در حال پردازش» برای polling ویرایشگر — در پایان با نتیجه واقعی جایگزین می‌شود
        await db.newsroomArticle
          .update({ where: { id: nid }, data: { aiNotes: 'در حال پردازش پس‌زمینه…' } })
          .catch(() => {});
        try {
          await rewriteNewsroomArticle(nid);
        } catch (e) {
          const msg = (e as Error).message || 'پردازش هوش مصنوعی ناموفق بود';
          console.error(`[api/newsroom/text] background rewrite failed for ${nid}`, msg);
          // ثبت خطا در خود خبر — متن ذخیره شده است و ادمین می‌تواند دوباره تلاش کند
          const row = await db.newsroomArticle.findUnique({ where: { id: nid }, select: { aiNotes: true } });
          const prev = (row?.aiNotes ?? '').trim();
          const note = `پردازش پس‌زمینه ناموفق بود: ${msg}`.slice(0, 900);
          await db.newsroomArticle
            .update({ where: { id: nid }, data: { aiNotes: prev ? `${prev} | ${note}` : note } })
            .catch(() => {});
        }
      } while (bgRerun.has(nid));
    } finally {
      bgProcessing.delete(nid);
    }
  })();
}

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

    // ── ذخیره فوری متن — همیشه و سریع موفق می‌شود (پردازش AI بعداً در پس‌زمینه) ──
    // یادداشت‌های اجرای قبلی پاک می‌شود تا خطای قدیمی با خطای تازه اشتباه نشود
    const item = await db.newsroomArticle.update({
      where: { id: nid },
      data: { fullText: text, textSubmittedAt: new Date(), status: nextStatus, ...(autoTranslate !== false && textChanged ? { aiNotes: null } : {}) },
    });

    // ── پردازش خودکار AI در پس‌زمینه — الزام ادمین: بعد از ثبت متن، خبر باید ترجمه/بازنویسی شود ──
    // فقط وقتی: متن تازه/تغییرکرده، خبر منتشرنشده، و ادمین صریحاً «فقط ذخیره» نخواسته
    const shouldProcess = autoTranslate !== false && textChanged && nextStatus === 'text_submitted';
    if (shouldProcess) startBackgroundRewrite(nid);

    return NextResponse.json({ ok: true, item, textChanged, rewritten: false, processing: shouldProcess });
  } catch (e) {
    console.error('[api/newsroom/text] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطا در ثبت متن خبر' }, { status: 500 });
  }
}
