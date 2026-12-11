// ─────────────────────────────────────────────────────────────
// مستثنی‌های سراسری خبر — دستور سردبیر
// اگر هر عبارت از این فهرست در تیتر یا لید خبر دیده شود، خبر
// هرگز به تلگرام ارسال نمی‌شود (آگهی استخدام، دوره، وبینار،
// تبلیغات، کاتالوگ و مطالب آکادمیک).
// فهرست در AppSetting (کلید newsExcludeKeywords) نگه‌داری می‌شود؛
// اگر رکوردی نبود، پیش‌فرض پایین به‌کار می‌رود. کش ۵ دقیقه‌ای.
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { normalizeForMatch } from './normalize';

export const NEWS_EXCLUDE_SETTING_KEY = 'newsExcludeKeywords';

/** پیش‌فرض دستور سردبیر — عیناً همان فهرست اعلام‌شده + جمع‌های بسته رایج */
export const DEFAULT_NEWS_EXCLUDE_PHRASES: string[] = [
  'Job vacancy',
  'Job vacancies',
  'Job opening',
  'Job openings',
  'Job recruitment',
  'Career opportunities',
  'Career opportunity',
  'Hiring now',
  'Internship',
  'Internships',
  'Salary survey',
  'Training course',
  'Training courses',
  'Certification course',
  'Online course',
  'Online courses',
  'Webinar registration',
  'Conference registration',
  'Exhibition registration',
  'Event registration',
  'Register now',
  'Early bird registration',
  'Sponsored content',
  'Advertisement',
  'Advertorial',
  'Product catalogue',
  'Product catalog',
  'Product catalogues',
  'Request a quote',
  'Buy now',
  'For sale',
  'Wholesale supplier',
  'Retail price',
  'Free sample',
  'Product brochure',
  'Safety data sheet',
  'Safety data sheets',
  'Material safety data sheet',
  'Material safety data sheets',
  'MSDS',
  'Laboratory experiment',
  'Laboratory synthesis',
  'Research paper',
  'Research papers',
  'Academic thesis',
  'Homework',
  'School project',
  'DIY tutorial',
  'Stock price prediction',
  'Technical chart analysis',
];

type ExcludeCache = { at: number; phrases: string[] };
const g = globalThis as unknown as { __newsExcludeCache?: ExcludeCache };

/** عبارت‌های مستثنی نرمال‌شده — از AppSetting، با پیش‌فرض داخلی و کش ۵ دقیقه‌ای */
export async function getGlobalExcludePhrases(): Promise<string[]> {
  const cached = g.__newsExcludeCache;
  if (cached && Date.now() - cached.at < 300_000) return cached.phrases;

  let raw = '';
  try {
    const row = await db.appSetting.findUnique({ where: { key: NEWS_EXCLUDE_SETTING_KEY } });
    raw = (row?.value ?? '').trim();
  } catch {
    raw = '';
  }

  const list = raw
    ? raw.split(/[\r\n]+|[،,;؛]/)
    : DEFAULT_NEWS_EXCLUDE_PHRASES;
  const phrases = [...new Set(
    list
      .map((p) => normalizeForMatch(p))
      .filter((p) => p.length >= 3),
  )];

  g.__newsExcludeCache = { at: Date.now(), phrases };
  return phrases;
}

/**
 * نخستین عبارت مستثنی موجود در تیتر/لید — یا null
 * هر دو سمت با نرمال‌ساز یکسان پردازش می‌شوند (بی‌اثر به بزرگ‌بودن حروف و علائم).
 */
export function findGlobalExcludeHit(
  phrases: string[],
  title: string | null,
  description: string | null,
): string | null {
  if (phrases.length === 0) return null;
  const t = normalizeForMatch(title ?? '');
  const d = normalizeForMatch(description ?? '');
  if (!t && !d) return null;
  for (const p of phrases) {
    if (t.includes(p) || d.includes(p)) return p;
  }
  return null;
}
