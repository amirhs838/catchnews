import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─────────────────────────────────────────────────────────────
// پایش کلمات کلیدی — نسخه ۲
// فاصله زمانی به‌صورت دستی توسط کاربر انتخاب می‌شود (۱..۱۴۴۰ دقیقه)
// ─────────────────────────────────────────────────────────────

function serialize(m: {
  id: number;
  name: string;
  faKeyword: string | null;
  enKeyword: string | null;
  faSynonyms: string;
  enSynonyms: string;
  exclude: string;
  timeRange: string;
  sources: string;
  intervalMin: number;
  telegramSend: boolean;
  threadId: number | null;
  baselineDone: boolean;
  overlapMin: number;
  active: boolean;
  lastRunAt: Date | null;
  lastResult: string | null;
  createdAt: Date;
}) {
  let lastResult: unknown = null;
  try {
    lastResult = m.lastResult ? JSON.parse(m.lastResult) : null;
  } catch {
    lastResult = null;
  }
  const nextRunAt = m.lastRunAt && m.active ? new Date(m.lastRunAt.getTime() + m.intervalMin * 60_000).toISOString() : null;
  return {
    id: m.id,
    name: m.name,
    faKeyword: m.faKeyword,
    enKeyword: m.enKeyword,
    faSynonyms: m.faSynonyms,
    enSynonyms: m.enSynonyms,
    exclude: m.exclude,
    timeRange: m.timeRange,
    sources: (() => {
      try {
        return JSON.parse(m.sources) as string[];
      } catch {
        return [];
      }
    })(),
    intervalMin: m.intervalMin,
    telegramSend: m.telegramSend,
    threadId: m.threadId,
    baselineDone: m.baselineDone,
    overlapMin: m.overlapMin,
    active: m.active,
    lastRunAt: m.lastRunAt?.toISOString() ?? null,
    nextRunAt,
    lastResult,
    createdAt: m.createdAt.toISOString(),
  };
}

export async function GET() {
  try {
    const items = await db.monitoredKeyword.findMany({ orderBy: { createdAt: 'desc' } });
    return NextResponse.json({ items: items.map(serialize) });
  } catch (e) {
    console.error('[api/monitor] error', e);
    return NextResponse.json({ items: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const fa = String(b.faKeyword ?? '').trim().slice(0, 200);
    const en = String(b.enKeyword ?? '').trim().slice(0, 200);
    if (!fa && !en) return NextResponse.json({ error: 'حداقل یک کلمه کلیدی الزامی است' }, { status: 400 });

    // فاصله دستی: هر عدد صحیح ۱..۱۴۴۰ (پیش‌فرض ۱۵ دقیقه)
    let intervalMin = Number(b.intervalMin ?? 15);
    if (!Number.isFinite(intervalMin)) intervalMin = 15;
    intervalMin = Math.max(1, Math.min(1440, Math.floor(intervalMin)));

    const sources = Array.isArray(b.sources) ? (b.sources as unknown[]).slice(0, 30).map(String) : [];
    const threadIdRaw = b.threadId;
    const threadId = threadIdRaw != null && String(threadIdRaw).trim() !== '' && Number.isFinite(Number(threadIdRaw)) ? Math.floor(Number(threadIdRaw)) : null;

    const item = await db.monitoredKeyword.create({
      data: {
        name: String(b.name ?? '').trim().slice(0, 120),
        faKeyword: fa || null,
        enKeyword: en || null,
        faSynonyms: String(b.faSynonyms ?? '').slice(0, 400),
        enSynonyms: String(b.enSynonyms ?? '').slice(0, 400),
        exclude: String(b.exclude ?? '').slice(0, 200),
        timeRange: String(b.timeRange ?? 'h24').slice(0, 20),
        sources: JSON.stringify(sources),
        intervalMin,
        telegramSend: b.telegramSend !== false,
        threadId,
        overlapMin: Math.max(0, Math.min(240, Number(b.overlapMin ?? 120) || 120)),
        active: b.active !== false,
      },
    });
    return NextResponse.json({ ok: true, id: item.id });
  } catch (e) {
    console.error('[api/monitor] create error', e);
    return NextResponse.json({ error: 'خطا در ایجاد پایش' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const id = Number(b.id);
    if (!Number.isFinite(id)) return NextResponse.json({ error: 'شناسه الزامی است' }, { status: 400 });

    const data: Record<string, unknown> = {};
    if (b.active !== undefined) data.active = !!b.active;
    if (b.intervalMin !== undefined) {
      let iv = Number(b.intervalMin);
      if (!Number.isFinite(iv)) iv = 15;
      data.intervalMin = Math.max(1, Math.min(1440, Math.floor(iv)));
    }
    if (b.telegramSend !== undefined) data.telegramSend = !!b.telegramSend;
    if (b.name !== undefined) data.name = String(b.name).trim().slice(0, 120);
    if (b.faKeyword !== undefined) data.faKeyword = String(b.faKeyword).trim().slice(0, 200) || null;
    if (b.enKeyword !== undefined) data.enKeyword = String(b.enKeyword).trim().slice(0, 200) || null;
    if (b.faSynonyms !== undefined) data.faSynonyms = String(b.faSynonyms).slice(0, 400);
    if (b.enSynonyms !== undefined) data.enSynonyms = String(b.enSynonyms).slice(0, 400);
    if (b.exclude !== undefined) data.exclude = String(b.exclude).slice(0, 200);
    if (b.timeRange !== undefined) data.timeRange = String(b.timeRange).slice(0, 20);
    if (b.sources !== undefined && Array.isArray(b.sources)) data.sources = JSON.stringify((b.sources as unknown[]).slice(0, 30).map(String));
    if (b.resetBaseline) {
      data.baselineDone = false;
      data.lastRunAt = null;
    }

    await db.monitoredKeyword.update({ where: { id }, data });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/monitor] update error', e);
    return NextResponse.json({ error: 'خطا در به‌روزرسانی' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get('id'));
    await db.monitoredKeyword.delete({ where: { id } }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/monitor] delete error', e);
    return NextResponse.json({ error: 'خطا در حذف' }, { status: 500 });
  }
}
