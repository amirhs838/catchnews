// ─────────────────────────────────────────────────────────────
// Shared types for the News Intelligence platform
// ─────────────────────────────────────────────────────────────

export type SourceLanguage = 'fa' | 'en';
export type SourceCategory = 'energy' | 'economy' | 'general';

export interface SourceDef {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  altDomains: string[];
  language: SourceLanguage;
  category: SourceCategory;
  allowedPaths: string[];
  freeAccess: boolean;
  /** فید RSS/Atom اختیاری رسانه — مکمل جست‌وجو، نه تنها مسیر */
  rssUrl?: string | null;
  /** رسانه‌ای که کاربر از طریق پنل اضافه کرده است */
  custom?: boolean;
  /** وضعیت فعال/غیرفعال از دیتابیس — false یعنی از جست‌وجو حذف می‌شود */
  enabled?: boolean;
}

export type SourceRunStatus =
  | 'pending' // در انتظار بررسی
  | 'searching' // در حال جست‌وجو
  | 'validating' // در حال اعتبارسنجی نتایج
  | 'done' // تکمیل شد
  | 'no_result' // نتیجه معتبر یافت نشد
  | 'limited' // دسترسی محدود است
  | 'error' // خطا در ارتباط
  | 'partial'; // جست‌وجوی ناقص

export interface SourceStatus {
  id: string;
  status: SourceRunStatus;
  rawCount: number;
  validCount: number;
  latestAtUtc: string | null; // ISO
  latestHasTime: boolean;
  error: string | null;
  checkedAt: string | null;
}

export interface ArticleDTO {
  id: number | null;
  fingerprint: string;
  sourceId: string;
  sourceName: string;
  sourceNameEn: string;
  sourceDomain: string;
  titleOriginal: string;
  titlePersian: string | null;
  description: string | null;
  url: string;
  canonicalUrl: string;
  language: string;
  publishedAtUtc: string | null;
  dateOnly: string | null;
  dateSource: string | null;
  datePrecision: string | null;
  dateConfidence: number | null;
  publicAccessStatus: string;
  relevanceScore: number;
  matchedKeywords: string[];
  discoveredByEngines: string[];
  thumbnailUrl: string | null;
  retrievedAt: string;
  isNew: boolean;
}

export interface SearchSummary {
  totalResults: number;
  selectedSources: number;
  checkedSources: number;
  sourcesWithResults: number;
  sourcesWithIssues: number;
  newestAtUtc: string | null;
  latestUpdateAt: string;
  durationMs: number;
  running: boolean;
}

export interface SearchRequest {
  faKeyword: string;
  enKeyword: string;
  synonyms: string;
  /** عبارت‌های جست‌وجو (ریشه‌ها) — اگر غیرخالی باشد، کوئری موتور فقط با همین‌ها ساخته می‌شود؛
   *  اما امتیازدهی ارتباط و تطبیق نهایی همچنان با کلیدواژه+مترادف‌های کامل انجام می‌شود. */
  searchSynonyms?: string;
  exclude: string;
  timeRange: string;
  customStart: string | null; // ISO
  customEnd: string | null; // ISO
  matchMode: 'phrase' | 'all' | 'any';
  mode: 'quick' | 'deep';
  sources: string[]; // source ids, empty = all enabled
  /** اپشن «جست‌وجو در تمام سایت‌ها» — علاوه بر منابع انتخابی، کل وب جست‌وجو می‌شود */
  anySite?: boolean;
  autoTranslate: boolean;
  monitorId?: number;
}

// SSE event payloads
export type StreamEvent =
  | { type: 'init'; jobId: string; sources: { id: string; nameFa: string; nameEn: string; domain: string; logo: string }[] }
  | { type: 'source'; status: SourceStatus }
  | { type: 'result'; article: ArticleDTO }
  | { type: 'summary'; summary: SearchSummary }
  | { type: 'done'; status: string; message?: string }
  | { type: 'stopped' }
  | { type: 'error'; message: string }
  | { type: 'heartbeat' };
