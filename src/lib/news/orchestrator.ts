// ─────────────────────────────────────────────────────────────
// Search Orchestrator — موتور مرکزی جست‌وجو
// جست‌وجوی موازی کنترل‌شده هر ۱۹ رسانه؛ خرابی یک منبع
// باعث توقف سایر عملیات نمی‌شود. نتایج به‌صورت تدریجی منتشر می‌شوند.
// ─────────────────────────────────────────────────────────────

import { createJob, getJob, emit, finishJob, stopJob, publish, type RunningJob } from './job-store';
import { validateDomain, SOURCE_FEEDS, type SourceDef } from './sources';
import { getActiveSources } from './source-registry';
import { buildQueriesForSource, relevanceKeywords, excludedTerms } from './query-builder';
import { searxngSearch, type SearxngResult } from './searxng-client';
import { resolveWithoutFetch, resolveWithMetadata, fetchDateFromMetadata } from './date-resolver';
import { scoreRelevance } from './relevance';
import { canonicalizeUrl, Deduplicator } from './dedup';
import { fetchRssFeed, fetchForeignNewsRss, fetchNewsSitemap } from './rss';
import { translateKeyword } from './translate';
import { resolveAbsoluteRange, isInRange, getRangeDef } from './timefilter';
import { detectLanguage, normalizeText } from './normalize';
import { toIsoDay, parseRelativeDate } from './time';
import { db } from '@/lib/db';
import type { SearchRequest, ArticleDTO, SourceStatus, StreamEvent } from './types';
import { SOURCE_LOGO } from './logos';

const MAX_CONCURRENCY = 5; // پردازش موازی کنترل‌شده
const REQUEST_TIMEOUT_MS = 15000;

// ── اپشن «جست‌وجو در تمام سایت‌ها» (وب‌واید) ──
// دو مسیر وب‌واید فارسی/انگلیسی که به منابع انتخابی پایش اضافه می‌شوند؛
// domain='*' یعنی کوئری بدون عملگر site: ساخته می‌شود و دامنه/منبع واقعی
// هر نتیجه از خود URL همان نتیجه استخراج می‌شود (در processRawItem).
export const WEB_WIDE_SOURCES: SourceDef[] = [
  { id: 'web-wide-fa', nameFa: 'تمام سایت‌ها (فارسی)', nameEn: 'All sites (FA)', domain: '*', altDomains: [], language: 'fa', category: 'general', allowedPaths: [], freeAccess: true },
  { id: 'web-wide-en', nameFa: 'تمام سایت‌ها (انگلیسی)', nameEn: 'All sites (EN)', domain: '*', altDomains: [], language: 'en', category: 'general', allowedPaths: [], freeAccess: true },
];
const JOB_MAX_MS: Record<'quick' | 'deep', number> = { quick: 55000, deep: 150000 };
const PAGES: Record<'quick' | 'deep', { news: number; general: number }> = {
  quick: { news: 1, general: 1 },
  deep: { news: 2, general: 2 },
};
const METADATA_FETCH_BUDGET = 40; // سقف کل fetch متادیتا در هر job
const REJECT_LOG_LIMIT = 200;

interface RawItem {
  source: SourceDef;
  url: string;
  title: string;
  content?: string;
  engine: string;
  publishedDate?: string | null;
  pubdate?: string;
  thumbnail?: string;
}

class ConcurrencyLimiter {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

function articleDto(
  partial: Omit<ArticleDTO, 'id' | 'isNew' | 'retrievedAt'> & { id?: number | null; isNew?: boolean; retrievedAt?: string },
): ArticleDTO {
  return {
    ...partial,
    id: partial.id ?? null,
    isNew: partial.isNew ?? false,
    retrievedAt: partial.retrievedAt ?? new Date().toISOString(),
  } as ArticleDTO;
}

export async function startSearch(request: SearchRequest): Promise<{ jobId: string; job: RunningJob }> {
  // انتخاب رسانه‌ها: رجیستری کامل (داخلی + سفارشی) با اعمال وضعیت فعال
  const enabled = await getActiveSources();
  let selected = request.sources.length > 0 ? enabled.filter((s) => request.sources.includes(s.id)) : enabled;
  if (selected.length === 0) selected = enabled;
  // اپشن «تمام سایت‌ها»: دو مسیر وب‌واید به منابع job اضافه می‌شود (وضعیت/خلاصه هم می‌بینند)
  const webWideIds = request.anySite === true ? WEB_WIDE_SOURCES.map((s) => s.id) : [];
  const request2: SearchRequest = { ...request, sources: [...selected.map((s) => s.id), ...webWideIds] };

  const jobId = crypto.randomUUID();
  const job = createJob(jobId, request2);

  // ثبت در دیتابیس
  try {
    await db.searchQuery.create({
      data: {
        id: jobId,
        faKeyword: request.faKeyword || null,
        enKeyword: request.enKeyword || null,
        synonyms: request.synonyms || '',
        exclude: request.exclude || '',
        timeRange: request.timeRange,
        customStart: request.customStart ? new Date(request.customStart) : null,
        customEnd: request.customEnd ? new Date(request.customEnd) : null,
        matchMode: request.matchMode,
        mode: request.mode,
        sources: JSON.stringify(request2.sources),
        autoTranslate: request.autoTranslate,
        status: 'running',
      },
    });
    await db.searchJob.create({ data: { id: jobId, queryId: jobId, status: 'running', startedAt: new Date() } });
  } catch (e) {
    console.error('[orchestrator] db create failed', e);
  }

  // اجرای غیرهمگام؛ رویدادها از طریق SSE منتشر می‌شوند
  runJob(job).catch((e) => {
    console.error('[orchestrator] job crashed', e);
    finishJob(job, 'error');
    publish(job, { type: 'error', message: 'خطای غیرمنتظره در اجرای جست‌وجو' });
    publish(job, { type: 'done', status: 'error' });
    persistFinal(job).catch(() => {});
  });

  return { jobId, job };
}

async function runJob(job: RunningJob): Promise<void> {
  const req = job.request;
  const started = Date.now();
  // فهرست قطعی رسانه‌های این job — از خودِ request (که startSearch پر کرده) + رجیستری
  // + مسیرهای وب‌واید در صورت فعال بودن اپشن «تمام سایت‌ها»
  const jobSources = (await getActiveSources()).filter((s) => req.sources.includes(s.id));
  const webWide = req.anySite === true ? WEB_WIDE_SOURCES : [];
  const allSources: SourceDef[] = [...jobSources, ...webWide];
  const range = resolveAbsoluteRange(req.timeRange, req.customStart, req.customEnd);
  // پارامتر time_range به SearXNG ارسال نمی‌شود؛ موتورهای خبری (bing news) با این پارامتر
  // خطای parsing می‌دهند. اعتبارسنجی بازه زمانی به‌صورت قطعی در Backend (isInRange) انجام می‌شود.
  const sxTimeRange: 'day' | 'week' | 'month' | 'year' | null = null;
  const def = getRangeDef(req.timeRange);
  const hourly = (def.durationMs ?? Infinity) <= 48 * 3600_000 && !def.special;

  publish(job, {
    type: 'init',
    jobId: job.id,
    sources: allSources.map((s) => ({
      id: s.id,
      nameFa: s.nameFa,
      nameEn: s.nameEn,
      domain: s.domain,
      logo: SOURCE_LOGO(s.id),
    })),
  });

  // ── ترجمه اختیاری (اگر فقط یک زبان داده شده) ──
  let faToEn: string | null = null;
  let enToFa: string | null = null;
  if (req.autoTranslate) {
    const faOnly = req.faKeyword.trim() && !req.enKeyword.trim();
    const enOnly = !req.faKeyword.trim() && req.enKeyword.trim();
    if (faOnly) faToEn = await translateKeyword(req.faKeyword, 'fa', 'en');
    if (enOnly) enToFa = await translateKeyword(req.enKeyword, 'en', 'fa');
  }

  const limiter = new ConcurrencyLimiter(MAX_CONCURRENCY);
  const globalDedup = new Deduplicator(); // برای حذف URL تکراری سراسری (همان رسانه)
  let metadataBudget = METADATA_FETCH_BUDGET;
  let rejectLogged = 0;

  const seenFingerprints = new Set<string>(); // همه مقالات پذیرفته‌شده
  const articleMap = new Map<string, { dto: ArticleDTO; engines: Set<string> }>();

  const persistSeen = new Set<string>(); // fingerprintهای قبلی برای نشان «جدید»
  try {
    const recent = await db.article.findMany({
      where: { firstSeenAt: { lt: new Date(Date.now() - 5 * 60_000) } },
      select: { fingerprint: true },
      take: 2000,
    });
    recent.forEach((r) => persistSeen.add(r.fingerprint));
  } catch { /* ignore */ }

  function reject(sourceId: string, url: string, title: string, reason: string) {
    if (rejectLogged < REJECT_LOG_LIMIT) {
      rejectLogged++;
      db.rejectedResult
        .create({ data: { jobId: job.id, url: url.slice(0, 500), title: title?.slice(0, 300) || null, sourceId, reason } })
        .catch(() => {});
    }
  }

  function updateSummary() {
    const statuses = [...job.sourceStatuses.values()];
    const checked = statuses.filter((s) => s.status !== 'pending').length;
    const withResults = statuses.filter((s) => s.validCount > 0).length;
    const issues = statuses.filter((s) => s.status === 'error' || s.status === 'limited' || s.status === 'partial').length;
    const newest = [...articleMap.values()]
      .map((a) => (a.dto.publishedAtUtc ? new Date(a.dto.publishedAtUtc) : null))
      .filter((d): d is Date => !!d)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    job.summary = {
      totalResults: articleMap.size,
      selectedSources: job.request.sources.length,
      checkedSources: checked,
      sourcesWithResults: withResults,
      sourcesWithIssues: issues,
      newestAtUtc: newest ? newest.toISOString() : null,
      latestUpdateAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      running: job.status === 'running',
    };
    publish(job, { type: 'summary', summary: job.summary });
  }

  function emitArticle(key: string, dto: ArticleDTO) {
    publish(job, { type: 'result', article: dto });
    void key;
  }

  /** اعتبارسنجی کامل یک نتیجه خام → DTO یا رد */
  async function processRawItem(item: RawItem): Promise<boolean> {
    let source = item.source;

    // ۱) اعتبارسنجی دامنه در Backend
    let host = '';
    let pathname = '';
    try {
      const u = new URL(item.url);
      host = u.hostname;
      pathname = u.pathname;
    } catch {
      reject(source.id, item.url, item.title, 'url نامعتبر');
      return false;
    }
    // اپشن «تمام سایت‌ها» (domain='*'): بدون محدودیت دامنه — منبع واقعی هر نتیجه
    // (نام، دامنه و id) از خود URL استخراج می‌شود تا اخبار هر سایت جدیدی هم پذیرفته شود
    if (source.domain === '*') {
      const realHost = host.toLowerCase().replace(/^www\./, '');
      if (!realHost.includes('.') || realHost.length < 4) {
        reject(source.id, item.url, item.title, 'دامنه نامعتبر');
        return false;
      }
      source = { ...source, id: `web:${realHost}`, nameFa: realHost, nameEn: realHost, domain: realHost };
    } else if (!validateDomain(source, host, pathname)) {
      reject(source.id, item.url, item.title, 'دامنه یا مسیر خارج از محدوده مجاز رسانه');
      return false;
    }

    // ۲) Canonical URL و شناسه پایدار
    const canon = canonicalizeUrl(item.url);
    if (!canon) {
      reject(source.id, item.url, item.title, 'URL نامعتبر');
      return false;
    }

    // ۳) حذف تکراری
    if (globalDedup.isDuplicate(source.id, canon.canonical, canon.fingerprint, item.title)) {
      return false; // تکراری؛ بی‌صدا حذف
    }

    // ۴) تشخیص ارتباط موضوعی
    const lang = source.language;
    const translated = lang === 'en' ? faToEn : enToFa;
    const kws = relevanceKeywords(req, lang, translated);
    const rel = scoreRelevance({
      title: item.title,
      description: item.content,
      keywords: kws,
      matchMode: req.matchMode,
      excludeTerms: excludedTerms(req),
    });
    if (rel.excluded) {
      reject(source.id, item.url, item.title, 'شامل کلمه مستثنی‌شده');
      return false;
    }
    if (rel.score <= 0) {
      reject(source.id, item.url, item.title, 'نامرتبط با کلمه کلیدی');
      return false;
    }

    // ۵) تاریخ انتشار — اولویت تشخیص + fetch متادیتا فقط در صورت نیاز
    const noFetch = resolveWithoutFetch({ publishedDateRaw: item.publishedDate, relativeRaw: item.pubdate, url: item.url });
    let resolved = noFetch;
    let accessibleForFree: boolean | null = null;
    if (!resolved || resolved.confidence < 0.8) {
      if (metadataBudget > 0 && !job.stopped) {
        metadataBudget--;
        const meta = await fetchDateFromMetadata(item.url, 2500);
        accessibleForFree = meta.accessibleForFree;
        if (meta.date) resolved = meta.date;
      }
    }
    if (!resolved && item.pubdate) {
      // آخرین شانس: عبارت نسبی خام‌تر
      resolved = parseRelativeDate(item.pubdate);
    }

    // ۶) اعتبارسنجی تاریخ: آینده ممنوع (در resolver انجام شده) + قرارگیری در بازه
    const dateCheck = { utc: resolved?.utc ?? null, dateOnly: resolved?.dateOnly ?? null, precision: resolved?.precision ?? null };
    if (!isInRange(dateCheck, range, req.timeRange)) {
      reject(source.id, item.url, item.title, 'خارج از بازه زمانی انتخاب‌شده');
      return false;
    }
    // در فیلترهای ساعتی، اخبار بدون تأیید بازه پذیرفته نمی‌شوند
    if (hourly && !dateCheck.utc) {
      reject(source.id, item.url, item.title, 'زمان انتشار دقیق قابل تأیید نیست');
      return false;
    }

    // ۷) تأیید عمومی بودن
    let access = 'public_verified';
    if (accessibleForFree === false) {
      reject(source.id, item.url, item.title, 'دسترسی عمومی و رایگان تأیید نشد (isAccessibleForFree=false)');
      return false;
    }
    if (accessibleForFree === true) access = 'public_verified';
    else if (!source.freeAccess) access = 'unknown';

    globalDedup.add(source.id, canon.fingerprint, canon.canonical, item.title, source.domain);

    // ۸) ساخت DTO و انتشار تدریجی
    const existingKey = canon.fingerprint;
    const prev = articleMap.get(existingKey);
    if (prev) {
      // همان URL از دو موتور مختلف → ادغام موتورها
      prev.engines.add(item.engine);
      prev.dto.discoveredByEngines = [...prev.engines];
      emitArticle(existingKey, prev.dto);
      return true;
    }

    const dto = articleDto({
      fingerprint: canon.fingerprint,
      sourceId: source.id,
      sourceName: source.nameFa,
      sourceNameEn: source.nameEn,
      sourceDomain: source.domain,
      titleOriginal: item.title.slice(0, 500),
      titlePersian: null,
      description: (item.content || '').slice(0, 600) || null,
      url: item.url,
      canonicalUrl: canon.canonical,
      language: lang,
      publishedAtUtc: resolved?.utc ? resolved.utc.toISOString() : null,
      dateOnly: resolved?.dateOnly ?? null,
      dateSource: resolved?.source ?? null,
      datePrecision: resolved?.precision ?? 'none',
      dateConfidence: resolved?.confidence ?? 0,
      publicAccessStatus: access,
      relevanceScore: rel.score,
      matchedKeywords: rel.matched,
      discoveredByEngines: [item.engine],
      thumbnailUrl: item.thumbnail || null,
      isNew: !persistSeen.has(canon.fingerprint),
    });

    articleMap.set(existingKey, { dto, engines: new Set([item.engine]) });
    seenFingerprints.add(canon.fingerprint);
    job.results.push(dto);
    emitArticle(existingKey, dto);

    // به‌روزرسانی وضعیت رسانه (زمان جدیدترین خبر) — برای مسیر وب‌واید با id مجازی منبع
    const st = job.sourceStatuses.get(item.source.id);
    if (st) {
      st.validCount++;
      st.rawCount++;
      if (dto.publishedAtUtc) {
        const t = new Date(dto.publishedAtUtc);
        if (!st.latestAtUtc || new Date(st.latestAtUtc).getTime() < t.getTime()) {
          st.latestAtUtc = dto.publishedAtUtc;
          st.latestHasTime = true;
        }
      } else if (dto.dateOnly && !st.latestHasTime) {
        if (!st.latestAtUtc || dto.dateOnly > toIsoDay(new Date(st.latestAtUtc))) {
          st.latestAtUtc = null; // فقط روز؛ در summary جداگانه نگه داشته می‌شود
        }
      }
    }
    return true;
  }

  /** جست‌وجوی یک رسانه با هر دو دسته news و general */
  async function searchSource(source: SourceDef): Promise<void> {
    if (job.stopped) return;
    const st = job.sourceStatuses.get(source.id);
    if (!st) return;
    st.status = 'searching';
    publish(job, { type: 'source', status: { ...st } });

    const translated = source.language === 'en' ? faToEn : enToFa;
    let rawCount = 0;
    let errors = 0;
    let unresponsive: string[] = [];

    try {
      // فهرست کوئری‌های رسانه — برای پایش‌های معمولی یک کوئری؛
      // برای فهرست‌های بلند کالایی چند کوئری جایگزین (chunk) ساخته می‌شود
      const builtList = buildQueriesForSource(source, req, translated);
      if (builtList.length === 0) {
        st.status = 'no_result';
        st.error = 'عبارت جست‌وجویی برای زبان این رسانه تعریف نشده است';
        st.checkedAt = new Date().toISOString();
        publish(job, { type: 'source', status: { ...st } });
        return;
      }
      const pages = PAGES[req.mode];
      const seenUrls = new Set<string>();
      let accepted = 0;

      for (const built of builtList) {
        if (job.stopped || Date.now() - started > JOB_MAX_MS[req.mode]) break;
        for (const category of ['news', 'general'] as const) {
          const maxPages = category === 'news' ? pages.news : pages.general;
          for (let pageno = 1; pageno <= maxPages; pageno++) {
            if (job.stopped || Date.now() - started > JOB_MAX_MS[req.mode]) break;
            const res = await searxngSearch({
              q: built.q,
              language: built.language,
              categories: category,
              timeRange: sxTimeRange,
              pageno,
              timeoutMs: REQUEST_TIMEOUT_MS,
            });
            if (!res.ok || !res.data) {
              errors++;
              unresponsive.push(`${category}: ${res.error ?? 'پاسخ نامعتبر'}`);
              break;
            }
            const results = res.data.results ?? [];
            unresponsive.push(...(res.data.unresponsive_engines ?? []).map(([e, r]) => `${category}/${e}: ${r}`));
            if (results.length === 0) break; // صفحه بعدی وجود ندارد

            st.status = 'validating';
            publish(job, { type: 'source', status: { ...st } });

            for (const r of results) {
              if (job.stopped) break;
              const url = r.url?.trim();
              const title = (r.title || '').trim();
              if (!url || !title) continue;
              if (seenUrls.has(url)) continue;
              seenUrls.add(url);
              rawCount++;
              const ok = await processRawItem({
                source,
                url,
                title,
                content: r.content,
                engine: r.engine || 'unknown',
                publishedDate: r.publishedDate ?? null,
                pubdate: r.pubdate,
                thumbnail: r.thumbnail || r.img_src || null,
              });
              if (ok) accepted++;
            }
            // توقف در صورت کاهش شدید نتایج تازه
            if (pageno === 1 && results.length < 5) break;
          }
          if (job.stopped) break;
        }

        // ── مکمل Bing News RSS برای رسانه‌های خارجی ──
        // موتورهای جست‌وجو نتایج خارجی را بدون تاریخ دقیق می‌دهند و در
        // پنجره‌های پایش (بازه سفارشی) همه رد می‌شوند؛ فید Bing با تاریخ
        // دقیق RFC 822 و مرتب‌سازی جدیدترین، تازگی را تضمین می‌کند.
        if (!job.stopped && source.language === 'en' && built.q) {
          // فقط اگر بودجه زمانی job اجازه دهد (فید با timeout کوتاه)
          if (Date.now() - started < JOB_MAX_MS[req.mode] - 9000) {
            try {
              const feedItems = await fetchForeignNewsRss(built.q, 8000);
              for (const item of feedItems) {
                if (job.stopped) break;
                if (!item.link) continue;
                if (seenUrls.has(item.link)) continue;
                seenUrls.add(item.link);
                rawCount++;
                const ok = await processRawItem({
                  source,
                  url: item.link,
                  title: item.title,
                  content: item.description,
                  engine: 'bing-rss',
                  publishedDate: item.date?.utc ? item.date.utc.toISOString() : null,
                  pubdate: item.pubDate ?? undefined,
                  thumbnail: null,
                });
                if (ok) accepted++;
              }
            } catch { /* خرابی فید مانع ادامه نیست */ }
          }
        }
      }

      // ── مکمل RSS (فید رسمی رسانه‌های ایرانی یا فید دلخواه رسانه سفارشی) ──
      if (!job.stopped) {
        const feedUrl = source.rssUrl || SOURCE_FEEDS[source.id] || null;
        if (feedUrl) {
          try {
            const feedItems = await fetchRssFeed(feedUrl);
            for (const item of feedItems) {
              if (job.stopped) break;
              if (!item.link) continue;
              if (seenUrls.has(item.link)) continue;
              seenUrls.add(item.link);
              rawCount++;
              const ok = await processRawItem({
                source,
                url: item.link,
                title: item.title,
                content: item.description,
                engine: 'rss',
                publishedDate: item.date?.utc ? item.date.utc.toISOString() : null,
                pubdate: item.pubDate ?? undefined,
                thumbnail: null,
              });
              if (ok) accepted++;
            }
          } catch { /* خرابی فید مانع ادامه نیست */ }
        }
      }

      // ── مسیر سوم: News Sitemap — مستقل از RSS و موتور جست‌وجو ──
      // هر رسانه‌ای که فید ندارد (یا فیدش پاسخ نداده) طبق استاندارد سئو
      // یک news-sitemap دارد: فهرست خبرهای ۴۸ ساعت اخیر با تاریخ دقیق.
      // با تأخیر بیشتر مشکلی نداریم؛ پوشش رسانه مهم‌تر از سرعت است.
      {
        const hasFeed = !!(source.rssUrl || SOURCE_FEEDS[source.id]);
        const needMore = hasFeed ? accepted === 0 : accepted < 3;
        const budgetOk = Date.now() - started < JOB_MAX_MS[req.mode] - 9000;
        if (!job.stopped && needMore && budgetOk) {
          try {
            const sitemapItems = await fetchNewsSitemap(source.domain, 9000);
            for (const item of sitemapItems) {
              if (job.stopped) break;
              if (!item.link) continue;
              if (seenUrls.has(item.link)) continue;
              seenUrls.add(item.link);
              rawCount++;
              const ok = await processRawItem({
                source,
                url: item.link,
                title: item.title,
                content: item.description,
                engine: 'news-sitemap',
                publishedDate: item.date?.utc ? item.date.utc.toISOString() : null,
                pubdate: item.pubDate ?? undefined,
                thumbnail: null,
              });
              if (ok) accepted++;
            }
          } catch { /* خرابی سایت‌مپ مانع ادامه نیست */ }
        }
      }

      st.rawCount = rawCount;
      st.checkedAt = new Date().toISOString();
      if (job.stopped) {
        st.status = 'partial';
      } else if (accepted > 0 && errors === 0) {
        st.status = 'done';
      } else if (accepted > 0 && errors > 0) {
        st.status = 'partial';
      } else if (accepted === 0 && rawCount > 0) {
        st.status = 'no_result'; // نتایج بود اما معتبر نبود
      } else if (accepted === 0 && errors > 0) {
        st.status = 'limited';
        st.error = unresponsive.slice(0, 3).join(' | ') || 'دسترسی محدود';
      } else {
        st.status = 'no_result';
      }
      st.error = st.status === 'limited' || st.status === 'partial' ? (unresponsive.slice(0, 3).join(' | ') || st.error) : st.error;
      publish(job, { type: 'source', status: { ...st } });
      updateSummary();
      db.source
        .update({ where: { id: source.id }, data: { lastStatus: st.status, lastOkAt: st.status === 'done' || st.status === 'partial' ? new Date() : undefined } })
        .catch(() => {});
    } catch (e) {
      st.status = 'error';
      st.error = e instanceof Error ? e.message.slice(0, 120) : 'خطا در ارتباط';
      st.checkedAt = new Date().toISOString();
      publish(job, { type: 'source', status: { ...st } });
      updateSummary();
    }
  }

  // اجرای موازی کنترل‌شده — منابع انتخابی + مسیرهای وب‌واید (اپشن «تمام سایت‌ها»)
  await Promise.all(
    [...jobSources.filter((s) => req.sources.includes(s.id)), ...webWide].map((s) => limiter.run(() => searchSource(s))),
  );

  // ── ذخیره‌سازی در دیتابیس ──
  await persistJob(job, articleMap);

  updateSummary();
  const finalStatus = job.stopped ? 'stopped' : 'done';
  finishJob(job, finalStatus);
  if (job.stopped) publish(job, { type: 'stopped' });
  publish(job, { type: 'done', status: finalStatus });
  await persistFinal(job);
}

async function persistJob(job: RunningJob, articleMap: Map<string, { dto: ArticleDTO; engines: Set<string> }>): Promise<void> {
  const req = job.request;
  for (const [fp, { dto, engines }] of articleMap) {
    try {
      const pub = dto.publishedAtUtc ? new Date(dto.publishedAtUtc) : null;
      const row = await db.article.upsert({
        where: { fingerprint: fp },
        create: {
          fingerprint: fp,
          canonicalUrl: dto.canonicalUrl,
          url: dto.url,
          sourceId: dto.sourceId,
          sourceDomain: dto.sourceDomain,
          titleOriginal: dto.titleOriginal,
          titlePersian: dto.titlePersian,
          description: dto.description,
          language: dto.language,
          publishedAtUtc: pub,
          dateOnly: dto.dateOnly,
          dateSource: dto.dateSource,
          datePrecision: dto.datePrecision,
          dateConfidence: dto.dateConfidence,
          publicAccessStatus: dto.publicAccessStatus,
          relevanceScore: dto.relevanceScore,
          matchedKeywords: JSON.stringify(dto.matchedKeywords),
          discoveredByEngines: JSON.stringify([...engines]),
          thumbnailUrl: dto.thumbnailUrl,
          retrievedAt: new Date(),
        },
        update: {
          lastSeenAt: new Date(),
          relevanceScore: dto.relevanceScore,
          discoveredByEngines: JSON.stringify([...engines]),
          publishedAtUtc: pub ?? undefined,
          dateOnly: dto.dateOnly ?? undefined,
          dateSource: dto.dateSource ?? undefined,
          datePrecision: dto.datePrecision ?? undefined,
          dateConfidence: dto.dateConfidence ?? undefined,
          titlePersian: dto.titlePersian ?? undefined,
        },
      });
      dto.id = row.id;
      const first = row.firstSeenAt.getTime();
      if (Date.now() - first <= 5 * 60_000) dto.isNew = true;
      await db.articleDiscovery
        .create({
          data: {
            articleId: row.id,
            jobId: job.id,
            keyword: normalizeText(req.faKeyword || req.enKeyword || '').slice(0, 120),
            engine: [...engines].join(','),
          },
        })
        .catch(() => {});
    } catch (e) {
      console.error('[orchestrator] persist article failed', e);
    }
  }
}

async function persistFinal(job: RunningJob): Promise<void> {
  try {
    await db.searchQuery.update({
      where: { id: job.id },
      data: {
        status: job.status,
        resultCount: job.summary.totalResults,
        durationMs: job.summary.durationMs,
        finishedAt: new Date(),
      },
    });
    await db.searchJob.update({
      where: { id: job.id },
      data: {
        status: job.status,
        sourceStatuses: JSON.stringify(Object.fromEntries([...job.sourceStatuses.entries()].map(([k, v]) => [k, v]))),
        stats: JSON.stringify(job.summary),
        finishedAt: new Date(),
      },
    });
  } catch (e) {
    console.error('[orchestrator] persist final failed', e);
  }
}

export async function requestStop(jobId: string): Promise<boolean> {
  return stopJob(jobId);
}

export function getJobSnapshot(jobId: string): { results: ArticleDTO[]; summary: SearchSummary | null; statuses: SourceStatus[] } | null {
  const job = getJob(jobId);
  if (!job) return null;
  return {
    results: [...job.results],
    summary: job.summary,
    statuses: [...job.sourceStatuses.values()],
  };
}

export { emit as emitEvent };
export type { StreamEvent };
