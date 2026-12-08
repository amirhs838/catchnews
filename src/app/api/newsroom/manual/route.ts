import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rewriteNewsroomArticle } from '@/lib/news/newsroom';
import { detectSourceLanguage } from '@/lib/news/translation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// ─────────────────────────────────────────────────────────────
// ساخت خبر دستی — POST /api/newsroom/manual
// ادمین متن خام خبر را می‌نویسد/می‌چسباند؛ خبر فوراً در نیوزروم ثبت
// می‌شود (ذخیره همیشه و سریع موفق است) و پردازش هوش مصنوعی به‌صورت
// پس‌زمینه اجرا می‌شود: متن کاملاً انگلیسی → ترجمه دقیق (Close
// Translation)؛ متن فارسی → بازنویسی مسترپرامپت.
// بدنه: { title?, url?, rawText, keyword? , category?, autoRewrite? }
// ─────────────────────────────────────────────────────────────

const MANUAL_SOURCE_ID = 'manual';
const MANUAL_SOURCE_NAME = 'خبر دستی تحریریه';

/** قفل در-حافظه‌ای پردازش پس‌زمینه — مشترک با مسیر ثبت متن (/api/newsroom/[id]/text) */
const g = globalThis as unknown as {
  __petroNwBgProcessing?: Set<number>;
  __petroNwBgRerun?: Set<number>;
};
const bgProcessing = (g.__petroNwBgProcessing ??= new Set<number>());
const bgRerun = (g.__petroNwBgRerun ??= new Set<number>());

/** اجرای پس‌زمینه پردازش AI — خطا در aiNotes ثبت می‌شود و خبر حذف نمی‌شود */
function startBackgroundRewrite(nid: number): void {
  if (bgProcessing.has(nid)) {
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
          console.error(`[api/newsroom/manual] background rewrite failed for ${nid}`, msg);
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

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const rawText = String(b.rawText ?? '').trim();
    if (rawText.length < 80) {
      return NextResponse.json({ error: 'متن خبر بسیار کوتاه است — حداقل ۸۰ نویسه لازم است' }, { status: 400 });
    }
    if (rawText.length > 60000) {
      return NextResponse.json({ error: 'متن خبر بیش از حد طولانی است (سقف ۶۰٬۰۰۰ نویسه)' }, { status: 400 });
    }

    const urlRaw = String(b.url ?? '').trim();
    const url = /^https?:\/\//i.test(urlRaw) ? urlRaw.slice(0, 500) : `manual://draft-${Date.now()}`;

    const providedTitle = String(b.title ?? '').trim().slice(0, 300);
    const fallbackTitle = rawText.split(/\n{1,}/).map((l) => l.trim()).filter(Boolean)[0] ?? 'خبر دستی';
    const titleOriginal = providedTitle || fallbackTitle.slice(0, 200);

    const keyword = String(b.keyword ?? '').trim().slice(0, 120);
    // دسته‌بندی دستی ادمین — در صورت ورود، در بازنویسی حفظ می‌شود و مدل حق تغییرش را ندارد
    const category = String(b.category ?? '').trim().slice(0, 120);
    // تشخیص زبان روی کل متن (تیتر + بدنه) — اگر متن کاملاً انگلیسی و بدون حرف فارسی باشد → en
    const language = detectSourceLanguage(`${titleOriginal}\n${rawText}`);

    const autoRewrite = b.autoRewrite !== false;

    // ── ثبت فوری خبر — همیشه و سریع موفق می‌شود (پردازش AI بعداً در پس‌زمینه) ──
    const row = await db.newsroomArticle.create({
      data: {
        articleId: null, // خبر دستی به Article جست‌وجو پیوند ندارد
        url,
        titleOriginal,
        description: null,
        sourceId: MANUAL_SOURCE_ID,
        sourceName: MANUAL_SOURCE_NAME,
        sourceDomain: 'local',
        language,
        publishedAtUtc: new Date(),
        keywords: JSON.stringify(keyword ? [keyword] : []),
        fullText: rawText,
        category: category || null,
        textSubmittedAt: new Date(),
        status: 'text_submitted',
      },
    });

    if (autoRewrite) startBackgroundRewrite(row.id);

    return NextResponse.json({ ok: true, id: row.id, rewritten: false, processing: autoRewrite });
  } catch (e) {
    console.error('[api/newsroom/manual] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطا در ساخت خبر دستی' }, { status: 500 });
  }
}
