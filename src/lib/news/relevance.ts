// ─────────────────────────────────────────────────────────────
// Relevance Engine — امتیاز ارتباط سبک و مستقل (BM25-گونه)
// اخبار نامرتبط پیش از مرتب‌سازی زمانی حذف می‌شوند.
//
// قانون پذیرش (رفع باگ برچسب جعلی):
// - واژه‌های عمومی زبان (به/در/از/با/the/of/...) در پوشش شمرده نمی‌شوند
// - عبارت چندکلمه‌ای فقط با «عبارت کامل در متن» یا «حداقل نیمی از
//   واژه‌های معنادار» پذیرفته می‌شود؛ تطبیق صرفاً با حرف اضافه یا
//   واژه عمومی، امتیاز صفر دارد (قبلاً هر خبری با «به» قبول می‌شد و
//   برچسب کلیدواژه‌ای می‌گرفت که در متنش وجود نداشت)
// - پوشش واژه‌ها سطح «توکن» سنجیده می‌شود نه زیررشته: کلیدواژه
//   «بوتادی‌ان» (بوتادی + ان) دیگر با هر واژه‌ای که «ان» در دلش دارد
//   (دانشجویان، خواهران، آنفلوآنزا...) برچسب جعلی نمی‌گیرد
//   (رفع باگ دوم برچسب جعلی — نیم‌فاصله توکن را می‌شکند)
// - برچسب matched فقط برای عبارت‌هایی ثبت می‌شود که واقعاً در متن
//   هستند یا واژه‌های معنادارشان واقعاً پوشش داده شده‌اند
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

/** واژه‌های عمومی زبان — در پوشش عبارت شمرده نمی‌شوند */
const STOPWORDS = new Set([
  // فارسی
  'به', 'در', 'از', 'با', 'که', 'این', 'را', 'برای', 'و', 'تا', 'بر', 'می', 'است',
  'آن', 'یک', 'های', 'یا', 'هم', 'نیز', 'شود', 'شده', 'شد', 'کرد', 'کند', 'دارد',
  'بود', 'ها', 'های', 'هر', 'اما', 'اگر', 'همه', 'بین', 'روی', 'سوی', 'دور',
  // انگلیسی
  'the', 'a', 'an', 'of', 'on', 'in', 'for', 'to', 'with', 'and', 'or', 'is',
  'are', 'was', 'were', 'at', 'by', 'from', 'as', 'it', 'its', 'this', 'that',
  'be', 'has', 'have', 'had', 'will', 'would', 'can', 'could', 'not', 'no',
  'but', 'about', 'after', 'before', 'over', 'under', 'amid', 'vs', 'per',
  'up', 'down', 'out', 'into', 'than', 'then', 'so', 'such', 'may', 'might',
]);

function meaningfulWords(kw: string): string[] {
  return tokenize(kw).filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function scoreRelevance(input: RelevanceInput): RelevanceResult {
  const title = normalizeForMatch(input.title || '');
  const desc = normalizeForMatch(input.description || '');
  const both = `${title} ${desc}`;

  // توکن‌های واقعی متن — پوشش واژه‌های کلیدواژه سطح توکن سنجیده می‌شود
  // (تطبیق زیررشته‌ای، واژه‌های کوتاه مثل «ان» را در «دانشجویان» هم می‌یافت)
  const titleTokens = new Set(tokenize(input.title || ''));
  const descTokens = new Set(tokenize(input.description || ''));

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
    const realWords = meaningfulWords(kw);
    if (realWords.length === 0) continue; // عبارت تماماً عمومی — بی‌معنا

    // واقعاً در متن هست؟ (عبارت کامل — مرجع نهایی پایش‌ها هم همین است)
    const inTitleFull = title.includes(kwN);
    const inBothFull = both.includes(kwN);
    const fullPhrase = inTitleFull || inBothFull;

    const realInTitle = realWords.filter((w) => titleTokens.has(w));
    const realInDesc = realWords.filter((w) => descTokens.has(w));
    const realCoverage = (realInTitle.length + realInDesc.length) / realWords.length;

    let s = 0;
    // تطبیق عبارت چندکلمه‌ای کامل در عنوان — بیشترین وزن
    if (inTitleFull) s += 10;
    else if (inBothFull) s += 5; // در توضیحات عمومی

    if (kwWords.length > 1) {
      // پوشش واژه‌های معنادار (حرف اضافه/واژه عمومی شمرده نمی‌شود)
      s += realCoverage * 4;
      if (realInTitle.length === realWords.length) s += 3; // همه واژه‌های معنادار در عنوان
      // آستانه پذیرش: عبارت کامل یا حداقل نیمی از واژه‌های معنادار
      if (!fullPhrase && realCoverage < 0.5) s = 0;
    } else {
      // تک‌واژه: فقط وقتی واقعاً در متن است امتیاز دارد
      if (!fullPhrase) s = 0;
      if (realInTitle.length > 0) s += 4;
      else if (realInDesc.length > 0) s += 1.5;
    }

    // حالت all: همه واژه‌های معنادار باید در عنوان+توضیحات باشند (سطح توکن)
    if (input.matchMode === 'all' && !realWords.every((w) => titleTokens.has(w) || descTokens.has(w))) s = 0;
    if (s > 0) {
      matched.push(kw);
      best = Math.max(best, s);
    }
  }

  // حد آستانه پذیرش: حداقل تطبیق معنادار
  return { score: Math.round(best * 10) / 10, matched, excluded: false };
}
