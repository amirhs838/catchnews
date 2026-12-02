// ─────────────────────────────────────────────────────────────
// Export Service — خروجی Excel / CSV / JSON با مرتب‌سازی انتخابی
// encoding مناسب برای نمایش صحیح فارسی (BOM برای اکسل)
// ─────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import { formatJalaliDate, formatTehranTime, toFaDigits } from './time';
import type { ArticleDTO } from './types';

export type SortMode = 'newest' | 'oldest' | 'relevance';

function sortArticles(articles: ArticleDTO[], mode: SortMode): ArticleDTO[] {
  const withTime = articles.filter((a) => a.publishedAtUtc);
  const dayOnly = articles.filter((a) => !a.publishedAtUtc && a.dateOnly);
  const unknown = articles.filter((a) => !a.publishedAtUtc && !a.dateOnly);
  const time = (a: ArticleDTO) => new Date(a.publishedAtUtc as string).getTime();
  const rel = (a: ArticleDTO) => a.relevanceScore;

  withTime.sort((a, b) => (mode === 'oldest' ? time(a) - time(b) : mode === 'relevance' ? rel(b) - rel(a) || time(b) - time(a) : time(b) - time(a)));
  dayOnly.sort((a, b) => (mode === 'oldest' ? a.dateOnly!.localeCompare(b.dateOnly!) : mode === 'relevance' ? rel(b) - rel(a) || b.dateOnly!.localeCompare(a.dateOnly!) : b.dateOnly!.localeCompare(a.dateOnly!)));
  unknown.sort((a, b) => (mode === 'relevance' ? rel(b) - rel(a) : 0));

  // اخبار بدون ساعت دقیق بعد از اخبار دقیق قرار می‌گیرند تا دقت زمانی نادرست القا نشود
  return mode === 'oldest' ? [...unknown, ...dayOnly, ...withTime] : [...withTime, ...dayOnly, ...unknown];
}

export interface ExportRow {
  'عنوان اصلی': string;
  'عنوان فارسی': string;
  'نام رسانه': string;
  'تاریخ شمسی': string;
  'تاریخ میلادی': string;
  'ساعت انتشار به وقت تهران': string;
  'زبان': string;
  'توضیحات عمومی': string;
  'لینک مستقیم خبر': string;
}

function rows(articles: ArticleDTO[], mode: SortMode): ExportRow[] {
  return sortArticles(articles, mode).map((a) => {
    const d = a.publishedAtUtc ? new Date(a.publishedAtUtc) : null;
    return {
      'عنوان اصلی': a.titleOriginal,
      'عنوان فارسی': a.titlePersian ?? '',
      'نام رسانه': `${a.sourceName} (${a.sourceNameEn})`,
      'تاریخ شمسی': d ? formatJalaliDate(d) : a.dateOnly ? 'ساعت انتشار نامشخص' : 'نامشخص',
      'تاریخ میلادی': d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(d) : a.dateOnly ?? '',
      'ساعت انتشار به وقت تهران': d ? `${toFaDigits(formatTehranTime(d))} به وقت تهران` : 'ساعت انتشار نامشخص',
      'زبان': a.language === 'fa' ? 'فارسی' : 'انگلیسی',
      'توضیحات عمومی': a.description ?? '',
      'لینک مستقیم خبر': a.url,
    };
  });
}

export function exportCsv(articles: ArticleDTO[], mode: SortMode): Buffer {
  const data = rows(articles, mode);
  const headers = Object.keys(data[0] ?? { 'عنوان اصلی': '' });
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(','), ...data.map((r) => headers.map((h) => esc(String(r[h as keyof ExportRow]))).join(','))];
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8'); // BOM برای اکسل
}

export function exportJson(articles: ArticleDTO[], mode: SortMode): Buffer {
  return Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), sort: mode, count: articles.length, articles: sortArticles(articles, mode) }, null, 2), 'utf8');
}

export function exportExcel(articles: ArticleDTO[], mode: SortMode): Buffer {
  const data = rows(articles, mode);
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'اخبار');
  // تنظیم عرض ستون‌ها
  ws['!cols'] = [{ wch: 50 }, { wch: 30 }, { wch: 24 }, { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 8 }, { wch: 60 }, { wch: 60 }];
  ws['!rtl'] = true;
  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return out;
}
