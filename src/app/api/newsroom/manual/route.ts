import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rewriteNewsroomArticle } from '@/lib/news/newsroom';
import { detectSourceLanguage } from '@/lib/news/translation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// ─────────────────────────────────────────────────────────────
// ساخت خبر دستی — POST /api/newsroom/manual
// ادمین متن خام خبر را می‌نویسد/می‌چسباند؛ خبر در نیوزروم ثبت
// می‌شود و بلافاصله هوش مصنوعی طبق مسترپرامپت آن را به‌صورت
// خبر استاندارد (تیتر/لید/بدنه/سئو) بازنویسی و تکمیل می‌کند.
// بدنه: { title?, url?, rawText, keyword? , autoRewrite? }
// ─────────────────────────────────────────────────────────────

const MANUAL_SOURCE_ID = 'manual';
const MANUAL_SOURCE_NAME = 'خبر دستی تحریریه';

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

    if (!autoRewrite) {
      return NextResponse.json({ ok: true, id: row.id, rewritten: false });
    }

    // بازنویسی فوری با هوش مصنوعی — در صورت خطا خبر همچنان ثبت شده است
    try {
      const result = await rewriteNewsroomArticle(row.id);
      return NextResponse.json({ ok: true, id: row.id, rewritten: result.ok, qualityScore: result.qualityScore, notes: result.notes });
    } catch (aiErr) {
      const msg = (aiErr as Error).message || 'بازنویسی ناموفق بود';
      console.error('[api/newsroom/manual] rewrite failed', aiErr);
      return NextResponse.json({
        ok: true,
        id: row.id,
        rewritten: false,
        warning: `خبر ثبت شد اما بازنویسی خودکار انجام نشد: ${msg} — از صفحه ویرایش، دکمه بازنویسی را بزنید.`,
      });
    }
  } catch (e) {
    console.error('[api/newsroom/manual] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطا در ساخت خبر دستی' }, { status: 500 });
  }
}
