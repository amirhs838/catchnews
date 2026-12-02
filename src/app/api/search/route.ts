import { NextRequest, NextResponse } from 'next/server';
import { startSearch, requestStop, getJobSnapshot } from '@/lib/news/orchestrator';
import type { SearchRequest } from '@/lib/news/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<SearchRequest>;
    const request: SearchRequest = {
      faKeyword: String(body.faKeyword ?? '').slice(0, 200),
      enKeyword: String(body.enKeyword ?? '').slice(0, 200),
      synonyms: String(body.synonyms ?? '').slice(0, 400),
      exclude: String(body.exclude ?? '').slice(0, 200),
      timeRange: String(body.timeRange ?? 'h24'),
      customStart: body.customStart ?? null,
      customEnd: body.customEnd ?? null,
      matchMode: body.matchMode === 'all' || body.matchMode === 'any' ? body.matchMode : 'phrase',
      mode: body.mode === 'deep' ? 'deep' : 'quick',
      sources: Array.isArray(body.sources) ? body.sources.slice(0, 30).map(String) : [],
      autoTranslate: body.autoTranslate !== false,
    };

    if (!request.faKeyword.trim() && !request.enKeyword.trim()) {
      return NextResponse.json({ error: 'حداقل یکی از دو فیلد فارسی یا انگلیسی الزامی است' }, { status: 400 });
    }

    const { jobId } = await startSearch(request);
    return NextResponse.json({ jobId });
  } catch (e) {
    console.error('[api/search] error', e);
    return NextResponse.json({ error: 'خطا در آغاز جست‌وجو' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId');
  if (!jobId) return NextResponse.json({ error: 'jobId الزامی است' }, { status: 400 });
  const ok = await requestStop(jobId);
  return NextResponse.json({ stopped: ok });
}

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId');
  if (!jobId) return NextResponse.json({ error: 'jobId الزامی است' }, { status: 400 });
  const snap = getJobSnapshot(jobId);
  if (!snap) return NextResponse.json({ error: 'job یافت نشد' }, { status: 404 });
  return NextResponse.json(snap);
}
