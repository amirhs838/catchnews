// ─────────────────────────────────────────────────────────────
// Time Range Filter — ۱۹ بازه زمانی + بازه سفارشی
// کشف اولیه با بازه‌های مستند SearXNG و فیلتر دقیق در Backend
// مرز «امروز/دیروز» مطابق نیمه‌شب تهران
// ─────────────────────────────────────────────────────────────

import { tehranStartOfToday, tehranStartOfYesterday } from './time';

export interface TimeRangeDef {
  id: string;
  label: string;
  /** مدت بازه (میلی‌ثانیه) یا null برای بازه‌های ویژه */
  durationMs: number | null;
  special?: 'today' | 'yesterday' | 'all' | 'custom';
}

export const TIME_RANGES: TimeRangeDef[] = [
  { id: 'min15', label: '۱۵ دقیقه گذشته', durationMs: 15 * 60_000 },
  { id: 'min30', label: '۳۰ دقیقه گذشته', durationMs: 30 * 60_000 },
  { id: 'h1', label: 'یک ساعت گذشته', durationMs: 60 * 60_000 },
  { id: 'h2', label: 'دو ساعت گذشته', durationMs: 2 * 60 * 60_000 },
  { id: 'h3', label: 'سه ساعت گذشته', durationMs: 3 * 60 * 60_000 },
  { id: 'h6', label: 'شش ساعت گذشته', durationMs: 6 * 60 * 60_000 },
  { id: 'h12', label: 'دوازده ساعت گذشته', durationMs: 12 * 60 * 60_000 },
  { id: 'h24', label: '۲۴ ساعت گذشته', durationMs: 24 * 60 * 60_000 },
  { id: 'h48', label: '۴۸ ساعت گذشته', durationMs: 48 * 60 * 60_000 },
  { id: 'today', label: 'امروز', durationMs: null, special: 'today' },
  { id: 'yesterday', label: 'دیروز', durationMs: null, special: 'yesterday' },
  { id: 'd3', label: 'سه روز گذشته', durationMs: 3 * 86400_000 },
  { id: 'd7', label: 'هفت روز گذشته', durationMs: 7 * 86400_000 },
  { id: 'd14', label: 'چهارده روز گذشته', durationMs: 14 * 86400_000 },
  { id: 'd30', label: 'یک ماه گذشته', durationMs: 30 * 86400_000 },
  { id: 'd90', label: 'سه ماه گذشته', durationMs: 90 * 86400_000 },
  { id: 'd365', label: 'یک سال گذشته', durationMs: 365 * 86400_000 },
  { id: 'all', label: 'تمام زمان‌های در دسترس', durationMs: null, special: 'all' },
  { id: 'custom', label: 'بازه سفارشی', durationMs: null, special: 'custom' },
];

export const DEFAULT_RANGE = 'h24';

export function getRangeDef(id: string): TimeRangeDef {
  return TIME_RANGES.find((r) => r.id === id) ?? TIME_RANGES[7];
}

export interface AbsoluteRange {
  start: Date | null;
  end: Date | null; // null = تا الان
}

/**
 * محاسبه بازه مطلق [start, end) بر مبنای وقت تهران.
 */
export function resolveAbsoluteRange(rangeId: string, customStartIso?: string | null, customEndIso?: string | null): AbsoluteRange {
  const def = getRangeDef(rangeId);
  const now = new Date();
  if (def.special === 'today') {
    return { start: tehranStartOfToday(), end: null };
  }
  if (def.special === 'yesterday') {
    return { start: tehranStartOfYesterday(), end: tehranStartOfToday() };
  }
  if (def.special === 'all') {
    return { start: null, end: null };
  }
  if (def.special === 'custom') {
    const s = customStartIso ? new Date(customStartIso) : null;
    const e = customEndIso ? new Date(customEndIso) : null;
    return {
      start: s && !isNaN(s.getTime()) ? s : null,
      end: e && !isNaN(e.getTime()) ? e : null,
    };
  }
  const dur = def.durationMs ?? 24 * 3600_000;
  return { start: new Date(now.getTime() - dur), end: null };
}

export interface DateCheck {
  utc: Date | null;
  dateOnly: string | null;
  precision: string | null;
}

/** آیا خبر در بازه قرار می‌گیرد؟
 * قوانین:
 * - بازه‌های ساعتی فقط اخبار با زمان دقیق معتبر را می‌پذیرند؛
 *   اما وقتی SearXNG با فیلتر زمانی (day/week/…) نتیجه را پیش‌فیلتر کرده،
 *   به فیلتر موتور اعتماد می‌شود (رسانه‌های خارجی بدون RSS اغلب هیچ تاریخی
 *   قابل استخراج ندارند و رد کامل آن‌ها یعنی خالی شدن نتایج رسانه‌های خارجی).
 * - اخبار فقط-روز در بازه‌های روزانه قابل ارزیابی‌اند.
 * - اخبار بدون تاریخ معتبر فقط در بازه «تمام زمان‌ها» یا با تأیید فیلتر موتور پذیرفته می‌شوند.
 */
export function isInRange(item: DateCheck, range: AbsoluteRange, rangeId: string, enginePreFiltered = false): boolean {
  const def = getRangeDef(rangeId);
  const hourly = def.durationMs !== null && (def.durationMs ?? 0) <= 48 * 3600_000 && !def.special;

  if (item.utc) {
    if (range.start && item.utc.getTime() < range.start.getTime()) return false;
    if (range.end && item.utc.getTime() >= range.end.getTime()) return false;
    return true;
  }
  if (item.dateOnly) {
    if (hourly && !enginePreFiltered) {
      // بازه ساعتی بدون تأیید فیلتر موتور:
      // در بازه‌های ≥۲۴ ساعته (h24/h48) هر خبرِ «امروز» قطعاً داخل بازه است
      // (شروعِ امروز حداکثر ۲۴ ساعت پیش بوده)؛ فقط روزهای قبل نیاز به تأیید دارد.
      const dur = def.durationMs ?? 0;
      if (dur < 24 * 3600_000) return false;
      const todayDay = dayKeyOf(new Date());
      if (item.dateOnly !== todayDay) return false;
    }
    // تبدیل مرزهای بازه به روز (وقت تهران) برای اخبار فقط-روز
    if (range.start) {
      const startDay = dayKeyOf(range.start);
      if (item.dateOnly < startDay) return false;
    }
    if (range.end) {
      // بازه [start, end): روز اخبار باید قبل از روزِ end باشد یا اگر end خودش نیمه‌شب است همان روزِ قبل
      const endDay = dayKeyOf(range.end);
      if (item.dateOnly >= endDay) return false;
    }
    return true;
  }
  // بدون تاریخ معتبر: فقط با فیلتر زمانی موتور جست‌وجو یا در بازه «تمام زمان‌ها»
  if (item.precision === 'engine') return enginePreFiltered;
  return def.special === 'all';
}

function dayKeyOf(d: Date): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(d);
}
