// ─────────────────────────────────────────────────────────────
// Search Orchestrator — موتور مرکزی جست‌وجو
// جست‌وجوی موازی کنترل‌شده هر ۱۹ رسانه؛ خرابی یک منبع
// باعث توقف سایر عملیات نمی‌شود. نتایج به‌صورت تدریجی منتشر می‌شوند.
// ─────────────────────────────────────────────────────────────

import { createJob, getJob, emit, finishJob, stopJob, publish, type RunningJob } from './job-store';
import { SOURCES, SOURCE_BY_ID, validateDomain, type SourceDef } from './sources';
import { buildQueryForSource, relevanceKeywords, excludedTerms, buildSharedExpression } from './query-builder';
import { searxngSearch, type SearxngResult, type SearxngResponse } from './searxng-client';
import { resolveWithoutFetch, resolveWithMetadata, fetchDateFromMetadata } from './date-resolver';
import { scoreRelevance } from './relevance';
import { canonicalizeUrl, Deduplicator } from './dedup';
import { fetchSourceFeed } from './rss';
import { translateKeyword } from './translate';
import { resolveAbsoluteRange, isInRange } from './timefilter';
import { detectLanguage, normalizeText } from './normalize';
import { toIsoDay, searxngTimeRangeFor, parseRelativeDate } from './time';
import { db } from '@/lib/db';
import type { SearchRequest, ArticleDTO, SourceStatus, StreamEvent } from './types';
import { SOURCE_LOGO } from './logos';

const MAX_CONCURRENCY = 3; // پردازش موازی کنترل‌شده — فشار کمتر به موتورهای جست‌وجو = تعلیق کمتر
const REQUEST_TIMEOUT_MS = 15000;
const JOB_MAX_MS: Record<'quick' | 'deep', number> = { quick: 90000, deep: 180000 };
const QUERY_PACE_MS = 1300; // حداقل فاصله بین شروع کوئری‌های SearXNG — موتورهای خبری (bing/brave) سهمیه سخت‌گیرانه per-IP دارند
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
  /** آیا این نتیجه با فیلتر زمانی SearXNG (time_range) دریافت شده؟ */
  enginePreFiltered?: boolean;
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
  // انتخاب رسانه‌ها
  const enabled = SOURCES;
  let selected = request.sources.length > 0 ? enabled.filter((s) => request.sources.includes(s.id)) : enabled;
  if (selected.length === 0) selected = enabled;
  const request2: SearchRequest = { ...request, sources: selected.map((s) => s.id) };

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
  const range = resolveAbsoluteRange(req.timeRange, req.customStart, req.customEnd);
  const sxTimeRange = searxngTimeRangeFor(req.timeRange, range.start);

  publish(job, {
    type: 'init',
    jobId: job.id,
    sources: SOURCES.filter((s) => req.sources.includes(s.id)).map((s) => ({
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

  // ── Pacer سراسری کوئری‌های SearXNG ──
  // موتورهای خبری سهمیه سخت‌گیرانه per-IP دارند؛ اجرای ۱۹ کوئری پشت‌سرهم
  // در چند ثانیه کل سهمیه را می‌سوزاند و بقیه رسانه‌ها خالی می‌مانند.
  // این Pacer شروعِ کوئری‌ها را با فاصله زمانی منظم پخش می‌کند (پاسخ‌ها هم‌پوشان‌اند).
  let lastQueryAt = 0;
  let paceChain: Promise<void> = Promise.resolve();
  function pacedQuery(params: Parameters<typeof searxngSearch>[0]): ReturnType<typeof searxngSearch> {
    const slot = paceChain.then(async () => {
      const wait = lastQueryAt + QUERY_PACE_MS - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastQueryAt = Date.now();
    });
    paceChain = slot;
    return slot.then(() => searxngSearch(params));
  }

  // ── کوئری مشترک بدون site: برای هر زبان (فاز نجات) ──
  // فقط یک بار در هر جاب اجرا می‌شود و نتایج بین رسانه‌ها توزیع می‌شود؛
  // قبل از فن‌اوت رسانه‌ها پیش‌واکشی می‌شود تا سهمیه موتورها هدر نرود.
  const sharedNewsCache = new Map<'fa' | 'en', Promise<SearxngResponse | null>>();
  function getSharedNews(lang: 'fa' | 'en'): Promise<SearxngResponse | null> {
    const cached = sharedNewsCache.get(lang);
    if (cached) return cached;
    const translated = lang === 'en' ? faToEn : enToFa;
    const expr = buildSharedExpression(req, lang, translated);
    if (!expr) {
      const p = Promise.resolve<SearxngResponse | null>(null);
      sharedNewsCache.set(lang, p);
      return p;
    }
    const p = pacedQuery({
      q: expr,
      language: lang,
      categories: 'news',
      timeRange: null,
      pageno: 1,
      timeoutMs: REQUEST_TIMEOUT_MS,
    }).then((res) => (res.ok && res.data ? res.data : null));
    sharedNewsCache.set(lang, p);
    return p;
  }
  // کوئری مشترک فقط در صورت نیاز (رسانه بدون نتیجه) اجرا می‌شود تا سهمیه
  // محدود موتورها هدر نرود.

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
    const { source } = item;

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
    if (!validateDomain(source, host, pathname)) {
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
    // آخرین راهکار: موتور جست‌وجو خودش با time_range نتیجه را پیش‌فیلتر کرده است.
    // بسیاری از رسانه‌های خارجی (پردیواری/ضدربات) هیچ تاریخی قابل استخراج ندارند؛
    // رد کامل آن‌ها یعنی خالی شدن همیشگی نتایج رسانه‌های خارجی.
    if (!resolved && item.enginePreFiltered) {
      resolved = { utc: null, dateOnly: null, precision: 'engine', confidence: 0.25, source: 'engine' };
    }

    // ۶) اعتبارسنجی تاریخ: آینده ممنوع (در resolver انجام شده) + قرارگیری در بازه
    //    وقتی موتور جست‌وجو با فیلتر زمانی پیش‌فیلتر کرده، به فیلتر موتور اعتماد می‌شود.
    const dateCheck = { utc: resolved?.utc ?? null, dateOnly: resolved?.dateOnly ?? null, precision: resolved?.precision ?? null };
    if (!isInRange(dateCheck, range, req.timeRange, !!item.enginePreFiltered)) {
      reject(source.id, item.url, item.title, 'خارج از بازه زمانی انتخاب‌شده');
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

    // به‌روزرسانی وضعیت رسانه (زمان جدیدترین خبر)
    const st = job.sourceStatuses.get(source.id);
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

  // ── فاز دسته‌ای: همه دامنه‌های یک زبان در یک کوئری با عملگر OR (کش‌شده) ──
  // موتورهای خبری (bing/brave) سهمیه per-IP بسیار محدودی دارند و بعد از چند
  // کوئری تا دقایقی throttle می‌شوند. کل دامنه‌های هر زبان در «یک» کوئری پوشش
  // داده می‌شود و نتایج در Backend با اعتبارسنجی دامنه بین رسانه‌ها توزیع می‌شود.
  const batchCache = new Map<'fa' | 'en', Promise<SearxngResult[]>>();
  function getBatchResults(lang: 'fa' | 'en'): Promise<SearxngResult[]> {
    const cached = batchCache.get(lang);
    if (cached) return cached;
    const p = (async () => {
      const translated = lang === 'en' ? faToEn : enToFa;
      const expr = buildSharedExpression(req, lang, translated);
      if (!expr) return [];
      const domains = [
        ...new Set(SOURCES.filter((s) => req.sources.includes(s.id) && s.language === lang).map((s) => s.domain)),
      ];
      if (domains.length === 0) return [];
      const q = `(${domains.map((d) => `site:${d}`).join(' OR ')}) ${expr}`;
      const out: SearxngResult[] = [];
      for (let pageno = 1; pageno <= PAGES[req.mode].news; pageno++) {
        if (job.stopped || Date.now() - started > JOB_MAX_MS[req.mode]) break;
        const res = await pacedQuery({
          q,
          language: lang,
          categories: 'news',
          timeRange: sxTimeRange,
          pageno,
          timeoutMs: REQUEST_TIMEOUT_MS,
        });
        if (!res.ok || !res.data) break;
        const results = res.data.results ?? [];
        out.push(...results);
        if (results.length === 0) break;
        if (pageno === 1 && results.length < 5) break;
      }
      return out;
    })();
    batchCache.set(lang, p);
    return p;
  }

  /** مسیریابی نتایج خام به یک رسانه بر اساس دامنه + اعتبارسنجی کامل */
  async function routeResults(
    source: SourceDef,
    results: SearxngResult[],
    seenUrls: Set<string>,
    enginePreFiltered: boolean,
  ): Promise<{ raw: number; accepted: number }> {
    let raw = 0;
    let accepted = 0;
    for (const r of results) {
      if (job.stopped) break;
      const url = r.url?.trim();
      const title = (r.title || '').trim();
      if (!url || !title) continue;
      let host = '';
      let pathname = '';
      try {
        const u = new URL(url);
        host = u.hostname;
        pathname = u.pathname;
      } catch {
        continue;
      }
      if (!validateDomain(source, host, pathname)) continue;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      raw++;
      const ok = await processRawItem({
        source,
        url,
        title,
        content: r.content,
        engine: r.engine || 'unknown',
        publishedDate: r.publishedDate ?? null,
        pubdate: r.pubdate,
        thumbnail: r.thumbnail || r.img_src || null,
        enginePreFiltered,
      });
      if (ok) accepted++;
    }
    return { raw, accepted };
  }

  /** جست‌وجوی یک رسانه (فازها: دسته‌ای → اختصاصی → مشترک → RSS) */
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
      const built = buildQueryForSource(source, req, translated);
      if (!built) {
        st.status = 'no_result';
        st.error = 'عبارت جست‌وجویی برای زبان این رسانه تعریف نشده است';
        st.checkedAt = new Date().toISOString();
        publish(job, { type: 'source', status: { ...st } });
        return;
      }
      const seenUrls = new Set<string>();
      let accepted = 0;

      // ── فاز ۱: نتایج دسته‌ای (چند دامنه در یک کوئری) ──
      const batch = await getBatchResults(source.language);
      if (batch.length > 0) {
        st.status = 'validating';
        publish(job, { type: 'source', status: { ...st } });
        const r1 = await routeResults(source, batch, seenUrls, !!sxTimeRange);
        rawCount += r1.raw;
        accepted += r1.accepted;
      }

      // ── فاز ۲: کوئری مشترک بدون site: (فقط یک بار در هر جاب، کش‌شده) ──
      // فقط وقتی از نتایج دسته‌ای هیچ چیزی برای این رسانه نرسید؛ کوئری‌های
      // اختصاصی per-source سهمیه موتورها را می‌سوزانند و اجرا نمی‌شوند.
      if (!job.stopped && rawCount === 0 && Date.now() - started <= JOB_MAX_MS[req.mode]) {
        const shared = await getSharedNews(source.language);
        if (shared) {
          st.status = 'searching';
          publish(job, { type: 'source', status: { ...st } });
          const r3 = await routeResults(source, shared.results ?? [], seenUrls, false);
          rawCount += r3.raw;
          accepted += r3.accepted;
        }
      }

      // ── مکمل RSS برای رسانه‌های ایرانی ──
      if (!job.stopped && source.language === 'fa') {
        try {
          const feedItems = await fetchSourceFeed(source.id);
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

  // اجرای موازی کنترل‌شده
  await Promise.all(
    SOURCES.filter((s) => req.sources.includes(s.id)).map((s) => limiter.run(() => searchSource(s))),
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
