import { NextRequest, NextResponse } from 'next/server';
import { getAllSources } from '@/lib/news/source-registry';
import { runSourceTest } from '@/lib/news/source-test';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// ─────────────────────────────────────────────────────────────
// تست پوشش رسانه — POST /api/sources/test
// بدنه: { id, faKeyword?, enKeyword? }
// آیا این رسانه با این کلمات کلیدی خبر معتبر برمی‌گرداند؟
// همان سه مسیر موتور (جست‌وجو + RSS/Bing + news-sitemap) بدون تغییر موتور.
// وضعیت رسانه (lastStatus/lastOkAt) هم مثل جست‌وجوی واقعی به‌روز می‌شود.
// ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const id = String(b.id ?? '').trim();
    if (!id) return NextResponse.json({ error: 'شناسه رسانه الزامی است' }, { status: 400 });

    const fa = String(b.faKeyword ?? '').trim().slice(0, 200);
    const en = String(b.enKeyword ?? '').trim().slice(0, 200);
    if (!fa && !en) return NextResponse.json({ error: 'حداقل یک کلمه کلیدی برای تست الزامی است' }, { status: 400 });

    const source = (await getAllSources()).find((s) => s.id === id);
    if (!source) return NextResponse.json({ error: 'رسانه یافت نشد' }, { status: 404 });
    if (source.enabled === false) {
      return NextResponse.json({ error: 'این رسانه غیرفعال است — ابتدا فعالش کنید' }, { status: 400 });
    }

    const result = await runSourceTest(source, fa, en);

    // همگام با orchestrator: وضعیت سلامت رسانه ثبت می‌شود
    await db.source
      .update({
        where: { id: source.id },
        data: {
          lastStatus: result.status,
          lastOkAt: result.status === 'done' || result.status === 'partial' ? new Date() : undefined,
        },
      })
      .catch(() => {});

    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error('[api/sources/test] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطا در تست رسانه' }, { status: 500 });
  }
}
