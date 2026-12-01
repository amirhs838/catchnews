// ─────────────────────────────────────────────────────────────
// Tehran Time Engine — تبدیل و اعتبارسنجی زمان انتشار
// همه زمان‌ها به‌صورت UTC ذخیره و به وقت Asia/Tehran نمایش داده می‌شوند.
// هیچ زمانی تولید یا حدس زده نمی‌شود؛ فقط زمان‌های معتبر پذیرفته می‌شوند.
// ─────────────────────────────────────────────────────────────

export const TEHRAN_TZ = 'Asia/Tehran';

export interface ResolvedDate {
  utc: Date | null; // exact instant (may be null when only the day is known)
  dateOnly: string | null; // "yyyy-MM-dd" gregorian, day precision
  precision: 'second' | 'minute' | 'hour' | 'day' | 'engine' | 'none';
  confidence: number; // 0..1
  source: string; // engine | metadata | url_path | url_path_jalali | rss | relative
}

/** آینده نیست؟ تاریخ‌های آینده به‌عنوان خبر منتشرشده پذیرفته نمی‌شوند. */
function isNotFuture(d: Date, toleranceMin = 10): boolean {
  return d.getTime() <= Date.now() + toleranceMin * 60_000;
}

/** منطقی بودن بازه (خبرهای وب معمولاً بعد از ۱۹۹۶ منتشر شده‌اند) */
function isPlausible(d: Date): boolean {
  return d.getTime() >= 836301600000; // 1996-07-01
}

export function resolveIsoDate(raw: string | Date | null | undefined, source: string, confidence: number): ResolvedDate | null {
  if (!raw) return null;
  try {
    const d = raw instanceof Date ? raw : new Date(raw);
    if (isNaN(d.getTime())) return null;
    if (!isPlausible(d) || !isNotFuture(d)) return null;
    const precision = /T?\d{2}:\d{2}/.test(String(raw)) || raw instanceof Date ? 'second' : 'day';
    if (precision === 'day') {
      return { utc: null, dateOnly: toIsoDay(d), precision: 'day', confidence, source };
    }
    return { utc: d, dateOnly: toIsoDay(d), precision: 'second', confidence, source };
  } catch {
    return null;
  }
}

export function toIsoDay(d: Date): string {
  // روز بر اساس وقت تهران
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TEHRAN_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(d);
}

/** تبدیل زمان مؤلفه‌ای به وقت تهران به UTC (بدون فرض ثابت بودن آفست) */
export function tehranWallTimeToUtc(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): Date {
  // حدس اولیه با آفست +03:30 سپس اصلاح با Intl
  let guess = new Date(Date.UTC(year, month - 1, day, hour, minute, second) - 3.5 * 3600_000);
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TEHRAN_TZ,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(guess);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
    const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    const diff = Date.UTC(year, month - 1, day, hour, minute, second) - shown;
    if (Math.abs(diff) < 1000) break;
    guess = new Date(guess.getTime() + diff);
  }
  return guess;
}

/** نیمه‌شب تهران برای «امروز» / «دیروز» */
export function tehranStartOfToday(): Date {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TEHRAN_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  return tehranWallTimeToUtc(get('year'), get('month'), get('day'), 0, 0, 0);
}

export function tehranStartOfYesterday(): Date {
  const t = tehranStartOfToday();
  return new Date(t.getTime() - 24 * 3600_000);
}

// ─── تاریخ در مسیر URL ───

/** الگوهای میلادی: /2026/11/30/ ، 2026-11-30 ، /20261130/ */
const GREGORIAN_PATTERNS: RegExp[] = [
  /\/(20\d{2})\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\//,
  /(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])/,
  /\/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\//,
];

/** الگوی جلالی فشرده در مسیر URL خبرگزاری‌های ایرانی:
 *  /news/1405091006574/ → سال ۱۴۰۵، ماه ۰۹، روز ۱۰، ساعت ۰۶:۵۷ */
const JALALI_COMPACT = /\/(news|fullnews)\/(1[2-5]\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(\d{2})(\d{2})/;

import * as jalaali from 'jalaali-js';

function jalaliToGregorianPrecise(jy: number, jm: number, jd: number): [number, number, number] {
  const g = jalaali.toGregorian(jy, jm, jd);
  return [g.gy, g.gm, g.gd];
}

function div(a: number, b: number) { return Math.trunc(a / b); }
function mod(a: number, b: number) { return a - Math.trunc(a / b) * b; }

/** استخراج تاریخ از مسیر URL (میلادی یا جلالی) */
export function extractDateFromUrl(urlStr: string): ResolvedDate | null {
  try {
    const u = new URL(urlStr);
    const path = decodeURIComponent(u.pathname);

    // جلالی فشرده خبرگزاری‌ها: /news/1405091006574…
    const j = path.match(JALALI_COMPACT);
    if (j) {
      const jy = Number(j[2]);
      const jm = Number(j[3]);
      const jd = Number(j[4]);
      const hh = Number(j[5]);
      const mm = Number(j[6]);
      if (jy >= 1300 && jy <= 1500 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31 && hh < 24 && mm < 60) {
        const [gy, gmo, gd] = jalaliToGregorianPrecise(jy, jm, jd);
        const utc = tehranWallTimeToUtc(gy, gmo, gd, hh, mm, 0);
        if (isPlausible(utc) && isNotFuture(utc)) {
          return { utc, dateOnly: toIsoDay(utc), precision: 'minute', confidence: 0.8, source: 'url_path_jalali' };
        }
      }
    }

    for (const re of GREGORIAN_PATTERNS) {
      const m = path.match(re);
      if (m) {
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        if (y >= 1996 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
          const dateOnly = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const noonUtc = new Date(`${dateOnly}T12:00:00Z`); // ظهر UTC به‌عنوان نماینده روز؟ نه! زمان ساختگی ممنوع
          // فقط روز معتبر است؛ ساعت ساختگی نمی‌سازیم
          const dd = new Date(`${dateOnly}T00:00:00Z`);
          if (isPlausible(dd) && isNotFuture(dd)) {
            return { utc: null, dateOnly, precision: 'day', confidence: 0.7, source: 'url_path' };
          }
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** پارس رشته‌های نسبی مانند "2 hours ago" ، "39 minutes ago" ، "3 days ago" */
const REL_MAP: Record<string, number> = { second: 1, sec: 1, minute: 60, min: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 };

export function parseRelativeDate(raw: string): ResolvedDate | null {
  if (!raw) return null;
  const t = raw.toLowerCase().trim();
  const m = t.match(/(\d+)\s*(second|sec|minute|min|hour|day|week|month|year)s?\s*ago/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = REL_MAP[m[2]];
  if (!unit || n <= 0) return null;
  const seconds = n * unit;
  // بیش از ۷ روز با الگوی نسبی کم‌دقت تلقی می‌شود
  const confidence = seconds <= 86400 ? 0.65 : 0.45;
  const utc = new Date(Date.now() - seconds * 1000);
  if (!isNotFuture(utc) || !isPlausible(utc)) return null;
  const precision = seconds < 3600 ? 'minute' : seconds < 86400 ? 'hour' : 'day';
  return { utc: precision === 'day' ? null : utc, dateOnly: toIsoDay(utc), precision, confidence, source: 'relative' };
}

/** حداکثر سن مجاز برای انتخاب SearXNG time_range */
export function searxngTimeRangeFor(range: string, customStart: Date | null): 'day' | 'week' | 'month' | 'year' | null {
  const days = (ms: number) => ms / 86400_000;
  let maxAgeMs = 0;
  switch (range) {
    case 'min15': case 'min30': case 'h1': case 'h2': case 'h3': case 'h6': case 'h12': case 'h24': case 'today': case 'yesterday': maxAgeMs = 86400_000; break;
    case 'h48': case 'd3': case 'd7': maxAgeMs = 7 * 86400_000; break;
    case 'd14': case 'd30': maxAgeMs = 30 * 86400_000; break;
    case 'd90': maxAgeMs = 90 * 86400_000; break;
    case 'd365': maxAgeMs = 365 * 86400_000; break;
    case 'all': return null;
    case 'custom': {
      if (!customStart) return null;
      maxAgeMs = Date.now() - customStart.getTime();
      break;
    }
    default: maxAgeMs = 86400_000;
  }
  if (maxAgeMs <= 1.5 * 86400_000) return 'day';
  if (maxAgeMs <= 8 * 86400_000) return 'week';
  if (maxAgeMs <= 32 * 86400_000) return 'month';
  if (maxAgeMs <= 400 * 86400_000) return 'year';
  return null;
}

// ─── نمایش فارسی ───

const faFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, year: 'numeric', month: 'long', day: 'numeric' });
const faTimeFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const faFullFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: TEHRAN_TZ, year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export function formatJalaliDate(d: Date): string {
  return faFmt.format(d);
}

export function formatTehranTime(d: Date): string {
  return faTimeFmt.format(d);
}

export function formatTehranFull(d: Date): string {
  return faFullFmt.format(d);
}

export function relativeFa(from: Date, now: Date = new Date()): string {
  const diffSec = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 1000));
  if (diffSec < 60) return 'چند لحظه پیش';
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${toFaDigits(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${toFaDigits(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFaDigits(d)} روز پیش`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${toFaDigits(mo)} ماه پیش`;
  const y = Math.floor(mo / 12);
  return `${toFaDigits(y)} سال پیش`;
}

export function toFaDigits(text: string | number): string {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  return String(text).replace(/\d/g, (d) => fa[Number(d)]);
}
