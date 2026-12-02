// ─────────────────────────────────────────────────────────────
// تطبیق خبر با کلمات کلیدی پایش — سمت Backend
// خبر با هر کلمه فارسی/انگلیسی/مترادف (فرم‌های اصلی) تطبیق داده می‌شود.
// ─────────────────────────────────────────────────────────────

import { normalizeText } from './normalize';

export interface MonitorKeywordSpec {
  faKeyword: string | null;
  enKeyword: string | null;
  faSynonyms: string;
  enSynonyms: string;
}

function tokenize(raw: string): string[] {
  return raw
    .split(/[\s،,;؛|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

/** فرم‌های تطبیق یک پایش: کلمه اصلی + مترادف‌ها */
export function monitorKeywordForms(m: MonitorKeywordSpec): { fa: string[]; en: string[] } {
  const fa = [m.faKeyword ?? '', ...tokenize(m.faSynonyms ?? '')].map((s) => normalizeText(s)).filter(Boolean);
  const en = [m.enKeyword ?? '', ...tokenize(m.enSynonyms ?? '')]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

/**
 * آیا خبر با این پایش تطبیق دارد؟
 * برای هر فرم: تطبیق عبارت در تیتر/توضیح (متن اصلی یا ترجمه فارسی)
 */
export function articleMatchesKeywords(
  article: { titleOriginal: string; titlePersian: string | null; description: string | null },
  m: MonitorKeywordSpec,
): boolean {
  const titleFa = normalizeText(article.titlePersian ?? '');
  const titleOrig = normalizeText(article.titleOriginal);
  const descFa = normalizeText(article.description ?? '');
  const haystacks = [titleFa, titleOrig, descFa].filter(Boolean);
  const haystackLower = haystacks.map((h) => h.toLowerCase());
  const { fa, en } = monitorKeywordForms(m);

  for (const form of fa) {
    if (haystacks.some((h) => h.includes(form))) return true;
  }
  for (const form of en) {
    if (haystackLower.some((h) => h.includes(form))) return true;
  }
  return false;
}
