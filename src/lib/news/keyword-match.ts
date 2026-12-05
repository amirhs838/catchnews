// ─────────────────────────────────────────────────────────────
// تطبیق خبر با کلمات کلیدی پایش — سمت Backend
// خبر با هر عبارت فارسی/انگلیسی/مترادف (عبارت کامل، بدون شکستن روی
// فاصله) تطبیق داده می‌شود: «نفت گاز» یک عبارت واحد است و هرگز به
// «نفت» و «گاز» تجزیه نمی‌شود.
// ─────────────────────────────────────────────────────────────

import { normalizeForMatch, splitPhraseList } from './normalize';

export interface MonitorKeywordSpec {
  faKeyword: string | null;
  enKeyword: string | null;
  faSynonyms: string;
  enSynonyms: string;
}

/** فرم‌های تطبیق یک پایش: عبارت اصلی + مترادف‌ها — همه به‌صورت عبارت کامل */
export function monitorKeywordForms(m: MonitorKeywordSpec): { fa: string[]; en: string[] } {
  const fa = [m.faKeyword ?? '', ...splitPhraseList(m.faSynonyms ?? '')]
    .map((s) => normalizeForMatch(s))
    .filter((s) => s.length >= 2);
  const en = [m.enKeyword ?? '', ...splitPhraseList(m.enSynonyms ?? '')]
    .map((s) => normalizeForMatch(s))
    .filter((s) => s.length >= 2);
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

/**
 * آیا خبر با این پایش تطبیق دارد؟
 * برای هر عبارت کامل: تطبیق در تیتر/توضیح (متن اصلی یا ترجمه فارسی)
 * هر دو سمت (عبارت و متن) با نرمال‌ساز یکسان پردازش می‌شوند تا
 * نیم‌فاصله/ویرگول/اعراب/ارقام اختلال ایجاد نکنند.
 */
export function articleMatchesKeywords(
  article: { titleOriginal: string; titlePersian: string | null; description: string | null },
  m: MonitorKeywordSpec,
): boolean {
  const titleFa = normalizeForMatch(article.titlePersian ?? '');
  const titleOrig = normalizeForMatch(article.titleOriginal);
  const descFa = normalizeForMatch(article.description ?? '');
  const haystacks = [titleFa, titleOrig, descFa].filter(Boolean);
  const { fa, en } = monitorKeywordForms(m);

  for (const form of fa) {
    if (haystacks.some((h) => h.includes(form))) return true;
  }
  for (const form of en) {
    if (haystacks.some((h) => h.includes(form))) return true;
  }
  return false;
}
