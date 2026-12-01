import { NextRequest, NextResponse } from 'next/server';
import { getJob, getRecentFinishedJobs } from '@/lib/news/job-store';
import { exportCsv, exportExcel, exportJson, type SortMode } from '@/lib/news/export';
import type { ArticleDTO } from '@/lib/news/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId') ?? '';
  const format = (req.nextUrl.searchParams.get('format') ?? 'csv').toLowerCase();
  const sort = (req.nextUrl.searchParams.get('sort') ?? 'newest') as SortMode;

  const job = getJob(jobId) ?? getRecentFinishedJobs().find((j) => j.id === jobId);
  if (!job) {
    return NextResponse.json({ error: 'جست‌وجو یافت نشد یا منقضی شده است' }, { status: 404 });
  }
  const articles: ArticleDTO[] = [...job.results];

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const fname = `news-export-${stamp}`;

  if (format === 'json') {
    const buf = exportJson(articles, sort);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fname}.json"`,
      },
    });
  }
  if (format === 'xlsx' || format === 'excel') {
    const buf = exportExcel(articles, sort);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fname}.xlsx"`,
      },
    });
  }
  const buf = exportCsv(articles, sort);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fname}.csv"`,
    },
  });
}
