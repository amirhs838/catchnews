// ─────────────────────────────────────────────────────────────
// Source Test — تست تک‌رسانه‌ای پوشش خبر با کلمه کلیدی
// فقط «مصرف‌کننده» موتور جست‌وجو است (همان query-builder و
// مسیرهای searxng/rss/bing/news-sitemap)؛ هیچ تغییری در موتور
// ایجاد نمی‌کند. خروجی: وضعیت، تعداد خبر معتبر، نمونه‌ها.
// ─────────────────────────────────────────────────────────────

import { buildQueryForSource } from './query-builder';
import { searxngSearch } from './searxng-client';
import { validateDomain, SOURCE_FEEDS } from './sources';
import { scoreRelevance } from './relevance';
import { canonicalizeUrl } from './dedup';
import { fetchRssFeed, fetchForeignNewsRss, fetchNewsSitemap } from './rss';
import { normalizeText } from './normalize';
import type { SourceDef, SearchRequest } from './types';

export interface SourceTestSample {
  title: string;
  url: string;
  engine: string;
  publishedAtUtc: string | null;
}

export type SourceTestStatus = 'done' | 'partial' | 'no_result' | 'limited' | 'error';

export interface SourceTestResult {
  sourceId: string;
  sourceName: string;
  status: SourceTestStatus;
  rawCount: number;
  acceptedCount: number;
  durationMs: number;
  query: string;
  engines: Record<string, number>;
  errors: string[];
  samples: SourceTestSample[];
}

const SEARCH_TIMEOUT_MS = 12000;
const FEED_TIMEOUT_MS = 8000;
const SITEMAP_TIMEOUT_MS = 9000;
const TOTAL_BUDGET_MS = 45000;

/** تست پوشش یک رسانه: آیا با این کلمات کلیدی خبر برمی‌گرداند؟ */
export async function runSourceTest(source: SourceDef, faKeyword: string, enKeyword: string): Promise<SourceTestResult> {
  const started = Date.now();
  const req: SearchRequest = {
    faKeyword: faKeyword || '',
    enKeyword: enKeyword || '',
    synonyms: '',
    exclude: '',
    timeRange: 'week',
    customStart: null,
    customEnd: null,
    matchMode: 'phrase',
    mode: 'quick',
    sources: [source.id],
    autoTranslate: false,
  };

  const base: Omit<SourceTestResult, 'status'> = {
    sourceId: source.id,
    sourceName: source.nameFa,
    rawCount: 0,
    acceptedCount: 0,
    durationMs: 0,
    query: '',
    engines: {},
    errors: [],
    samples: [],
  };

  try {
    const built = buildQueryForSource(source, req, null);
    if (!built) {
      return {
        ...base,
        status: 'no_result',
        durationMs: Date.now() - started,
        errors: ['عبارت جست‌وجویی برای زبان این رسانه تعریف نشده است'],
      };
    }
    base.query = built.q;

    interface Candidate {
      url: string;
      title: string;
      content?: string;
      engine: string;
      publishedDate?: string | null;
      pubdate?: string;
    }
    const candidates: Candidate[] = [];
    const seenUrls = new Set<string>();
    let searxErrors = 0;
    let budgetLeft = () => Date.now() - started < TOTAL_BUDGET_MS;

    // ── مسیر ۱: موتور جست‌وجو (news و در صورت نیاز general) ──
    for (const category of ['news', 'general'] as const) {
      if (!budgetLeft()) break;
      if (category === 'general' && candidates.length > 0) break; // news کافی است
      const res = await searxngSearch({
        q: built.q,
        language: built.language,
        categories: category,
        timeRange: null,
        pageno: 1,
        timeoutMs: SEARCH_TIMEOUT_MS,
      });
      if (!res.ok || !res.data) {
        searxErrors++;
        base.errors.push(`${category}: ${res.error ?? 'پاسخ نامعتبر'}`.slice(0, 120));
        continue;
      }
      for (const r of res.data.results ?? []) {
        const url = r.url?.trim();
        const title = (r.title || '').trim();
        if (!url || !title || seenUrls.has(url)) continue;
        seenUrls.add(url);
        candidates.push({
          url,
          title,
          content: r.content,
          engine: r.engine || 'searxng',
          publishedDate: r.publishedDate ?? null,
          pubdate: r.pubdate,
        });
      }
    }

    // ── مسیر ۲: فید رسمی رسانه (در صورت وجود) ──
    const feedUrl = source.rssUrl || SOURCE_FEEDS[source.id] || null;
    if (feedUrl && budgetLeft()) {
      try {
        const items = await fetchRssFeed(feedUrl, FEED_TIMEOUT_MS);
        for (const it of items) {
          if (!it.link || seenUrls.has(it.link)) continue;
          seenUrls.add(it.link);
          candidates.push({
            url: it.link,
            title: it.title,
            content: it.description,
            engine: 'rss',
            publishedDate: it.date?.utc ? it.date.utc.toISOString() : null,
            pubdate: it.pubDate,
          });
        }
      } catch (e) {
        base.errors.push(`rss: ${(e as Error).message.slice(0, 80)}`);
      }
    }

    // ── مسیر ۳: Bing News RSS برای رسانه‌های خارجی ──
    if (source.language === 'en' && built.q && budgetLeft()) {
      try {
        const items = await fetchForeignNewsRss(built.q, FEED_TIMEOUT_MS);
        for (const it of items) {
          if (!it.link || seenUrls.has(it.link)) continue;
          seenUrls.add(it.link);
          candidates.push({
            url: it.link,
            title: it.title,
            content: it.description,
            engine: 'bing-rss',
            publishedDate: it.date?.utc ? it.date.utc.toISOString() : null,
            pubdate: it.pubDate,
          });
        }
      } catch {
        /* خرابی فید Bing مانع گزارش نیست */
      }
    }

    // ── اعتبارسنجی موازی بر نتایج خام ──
    const accepted: SourceTestSample[] = [];
    const engines: Record<string, number> = {};
    for (const c of candidates) {
      base.rawCount++;
      let host = '';
      let pathname = '';
      try {
        const u = new URL(c.url);
        host = u.hostname;
        pathname = u.pathname;
      } catch {
        continue;
      }
      if (!validateDomain(source, host, pathname)) continue;
      const canon = canonicalizeUrl(c.url);
      if (!canon) continue;
      const rel = scoreRelevance({
        title: c.title,
        description: c.content,
        keywords: built.keywords,
        matchMode: 'phrase',
        excludeTerms: [],
      });
      if (rel.excluded || rel.score <= 0) continue;
      engines[c.engine] = (engines[c.engine] ?? 0) + 1;
      accepted.push({
        title: c.title.slice(0, 200),
        url: c.url.slice(0, 400),
        engine: c.engine,
        publishedAtUtc: c.publishedDate ?? null,
      });
    }

    // ── مسیر ۴: News Sitemap — وقتی موتور و فید نتیجه معتبر ندادند ──
    if (accepted.length === 0 && budgetLeft()) {
      try {
        const sitemapItems = await fetchNewsSitemap(source.domain, SITEMAP_TIMEOUT_MS);
        for (const it of sitemapItems.slice(0, 60)) {
          if (!it.link) continue;
          let host = '';
          let pathname = '';
          try {
            const u = new URL(it.link);
            host = u.hostname;
            pathname = u.pathname;
          } catch {
            continue;
          }
          if (!validateDomain(source, host, pathname)) continue;
          const rel = scoreRelevance({
            title: it.title,
            description: it.description,
            keywords: built.keywords,
            matchMode: 'phrase',
            excludeTerms: [],
          });
          if (rel.excluded || rel.score <= 0) continue;
          base.rawCount++;
          engines['news-sitemap'] = (engines['news-sitemap'] ?? 0) + 1;
          accepted.push({
            title: it.title.slice(0, 200),
            url: it.link.slice(0, 400),
            engine: 'news-sitemap',
            publishedAtUtc: it.date?.utc ? it.date.utc.toISOString() : null,
          });
        }
      } catch {
        /* خرابی سایت‌مپ مانع گزارش نیست */
      }
    }

    // ── طبقه‌بندی وضعیت (همان منطق orchestrator) ──
    base.acceptedCount = accepted.length;
    base.engines = engines;
    base.samples = accepted
      .sort((a, b) => (b.publishedAtUtc ?? '').localeCompare(a.publishedAtUtc ?? ''))
      .slice(0, 5);
    base.durationMs = Date.now() - started;

    let status: SourceTestStatus;
    if (accepted.length > 0 && searxErrors === 0) status = 'done';
    else if (accepted.length > 0 && searxErrors > 0) status = 'partial';
    else if (base.rawCount > 0) status = 'no_result'; // نتیجه بود اما با کلمه کلیدی هم‌خوان نبود
    else if (searxErrors > 0) status = 'limited';
    else status = 'no_result';

    // نگه‌داشتن حداکثر ۳ خطا برای نمایش
    base.errors = base.errors.slice(0, 3);
    return { ...base, status };
  } catch (e) {
    return {
      ...base,
      status: 'error',
      durationMs: Date.now() - started,
      errors: [((e as Error).message || 'خطای غیرمنتظره').slice(0, 160)],
    };
  }
}

/** برچسب فارسی وضعیت تست — مشابه برچسب‌های پنل اصلی */
export function sourceTestStatusLabel(s: SourceTestStatus): string {
  switch (s) {
    case 'done':
      return 'پوشش کامل';
    case 'partial':
      return 'پوشش ناقص';
    case 'no_result':
      return 'بدون نتیجه';
    case 'limited':
      return 'دسترسی محدود';
    case 'error':
      return 'خطا';
  }
}

/** نرمال‌سازی کلمه کلیدی برای نمایش در لاگ */
export function testKeywordLabel(fa: string, en: string): string {
  return normalizeText(fa || en || '').slice(0, 120);
}
