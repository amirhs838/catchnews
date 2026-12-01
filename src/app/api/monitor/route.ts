import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const items = await db.monitoredKeyword.findMany({ orderBy: { createdAt: 'desc' } });
    return NextResponse.json({
      items: items.map((m) => ({
        id: m.id,
        faKeyword: m.faKeyword,
        enKeyword: m.enKeyword,
        intervalMin: m.intervalMin,
        active: m.active,
        lastRunAt: m.lastRunAt?.toISOString() ?? null,
        lastResult: m.lastResult ? JSON.parse(m.lastResult) : null,
      })),
    });
  } catch (e) {
    console.error('[api/monitor] error', e);
    return NextResponse.json({ items: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { faKeyword?: string; enKeyword?: string; intervalMin?: number };
    const fa = (body.faKeyword ?? '').trim().slice(0, 200);
    const en = (body.enKeyword ?? '').trim().slice(0, 200);
    if (!fa && !en) return NextResponse.json({ error: 'حداقل یک کلمه کلیدی الزامی است' }, { status: 400 });
    const intervalMin = [5, 15, 30, 60, 360].includes(body.intervalMin ?? 30) ? (body.intervalMin ?? 30) : 30;
    const item = await db.monitoredKeyword.create({
      data: { faKeyword: fa || null, enKeyword: en || null, intervalMin },
    });
    return NextResponse.json({ ok: true, id: item.id });
  } catch (e) {
    console.error('[api/monitor] create error', e);
    return NextResponse.json({ error: 'خطا در ایجاد پایش' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { id: number; active: boolean };
    await db.monitoredKeyword.update({ where: { id: body.id }, data: { active: !!body.active } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: 'خطا' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get('id'));
    await db.monitoredKeyword.delete({ where: { id } }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: 'خطا در حذف' }, { status: 500 });
  }
}
