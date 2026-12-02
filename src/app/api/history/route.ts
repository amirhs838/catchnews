import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const limit = Math.min(Number(req.nextUrl.searchParams.get('limit') ?? 50), 200);
  const withJobs = req.nextUrl.searchParams.get('withJobs') === '1';
  try {
    const queries = await db.searchQuery.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: withJobs ? { jobs: true } : undefined,
    });
    return NextResponse.json({
      items: queries.map((q) => ({
        id: q.id,
        faKeyword: q.faKeyword,
        enKeyword: q.enKeyword,
        timeRange: q.timeRange,
        matchMode: q.matchMode,
        mode: q.mode,
        status: q.status,
        resultCount: q.resultCount,
        durationMs: q.durationMs,
        startedAt: q.startedAt.toISOString(),
      })),
    });
  } catch (e) {
    console.error('[api/history] error', e);
    return NextResponse.json({ items: [] });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  try {
    if (id === 'all') {
      await db.searchQuery.deleteMany({});
      return NextResponse.json({ ok: true });
    }
    if (!id) return NextResponse.json({ error: 'id الزامی است' }, { status: 400 });
    await db.searchJob.deleteMany({ where: { queryId: id } });
    await db.searchQuery.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/history] delete error', e);
    return NextResponse.json({ error: 'خطا در حذف' }, { status: 500 });
  }
}
