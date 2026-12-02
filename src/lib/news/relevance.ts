// ─────────────────────────────────────────────────────────────
// Relevance Engine — امتیاز ارتباط سبک و مستقل (BM25-گونه)
// اخبار نامرتبط پیش از مرتب‌سازی زمانی حذف می‌شوند.
// ─────────────────────────────────────────────────────────────

import { normalizeForMatch, tokenize } from './normalize';

export interface RelevanceInput {
  title: string;
  description?: string;
  keywords: string[]; // عبارات اصلی و مترادف‌ها برای این زبان
  matchMode: 'phrase' | 'all' | 'any';
  excludeTerms: string[];
}

export interface RelevanceResult {
  score: number;
  matched: string[];
  excluded: boolean;
}

function containsAll(hay: string, words: string[]): boolean {
  return words.every((w) => hay.includes(w));
}

export function scoreRelevance(input: RelevanceInput): RelevanceResult {
  const title = normalizeForMatch(input.title || '');
  const desc = normalizeForMatch(input.description || '');
  const both = `${title} ${desc}`;

  // حذف کلمات مستثنی‌شده — رد قطعی
  for (const ex of input.excludeTerms) {
    const exN = normalizeForMatch(ex);
    if (exN && (title.includes(exN) || desc.includes(exN))) {
      return { score: 0, matched: [], excluded: true };
    }
  }

  let best = 0;
  const matched: string[] = [];

  for (const kw of input.keywords) {
    const kwN = normalizeForMatch(kw);
    if (!kwN) continue;
    const kwWords = tokenize(kw);
    if (kwWords.length === 0) continue;

    let s = 0;
    // تطبیق عبارت چندکلمه‌ای کامل در عنوان — بیشترین وزن
    if (title.includes(kwN)) s += 10;
    else if (both.includes(kwN)) s += 5; // در توضیحات عمومی

    // پوشش تک‌تک کلمات (جست‌وجوی تمام کلمات)
    const inTitleWords = kwWords.filter((w) => title.includes(w));
    const inDescWords = kwWords.filter((w) => desc.includes(w));
    const coverage = (inTitleWords.length + inDescWords.length) / kwWords.length;

    if (kwWords.length > 1) {
      // تطبیق چندکلمه‌ای پشت سر هم (عبارت ناقص)
      if (s === 0 && title.includes(kwN.replace(/\s+/g, ' '))) s += 6;
      s += coverage * 4;
      if (inTitleWords.length === kwWords.length) s += 3; // همه کلمات در عنوان
    } else {
      s += (inTitleWords.length > 0 ? 4 : 0) + (inDescWords.length > 0 ? 1.5 : 0);
    }

    // حالت all: همه کلمات باید در عنوان+توضیحات باشند
    if (input.matchMode === 'all' && !containsAll(both, kwWords)) s = 0;
    if (s > 0) {
      matched.push(kw);
      best = Math.max(best, s);
    }
  }

  // حد آستانه پذیرش: حداقل تطبیق معنادار
  return { score: Math.round(best * 10) / 10, matched, excluded: false };
}
