// ─────────────────────────────────────────────────────────────
// Query Normalizer — یکسان‌سازی حروف فارسی/عربی، نیم‌فاصله،
// اعداد فارسی/انگلیسی و پردازش عبارت‌ها برای جست‌وجو و امتیازدهی
// ─────────────────────────────────────────────────────────────

const ARABIC_TO_PERSIAN: Record<string, string> = {
  'ي': 'ی',
  'ك': 'ک',
  'ﻻ': 'لا',
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'آ',
  'ة': 'ه',
  'ؤ': 'و',
  'ٱ': 'ا',
};

const DIGITS = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩0123456789';

export function toPersianDigits(text: string): string {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  return text.replace(/\d/g, (d) => fa[Number(d)]);
}

export function toEnglishDigits(text: string): string {
  return text.replace(/[۰-۹٠-٩]/g, (d) => {
    const i = DIGITS.indexOf(d);
    return i >= 20 ? String(i - 20) : String(i - 10);
  });
}

/** نرمال‌سازی برای جست‌وجو و مقایسه (بدون حذف نیم‌فاصله) */
export function normalizeText(text: string): string {
  if (!text) return '';
  let t = text.normalize('NFC');
  t = t.replace(/[يﻻأإةؤٱﻚﻞ]/g, (c) => ARABIC_TO_PERSIAN[c] ?? c);
  t = t.replace(/ك/g, 'ک').replace(/ي/g, 'ی');
  // یکسان‌سازی انواع نیم‌فاصله
  t = t.replace(/[\u200B\u200C\u200D\u200E\u200F]/g, '\u200C');
  t = toEnglishDigits(t);
  return t;
}

/** نرمال‌سازی برای تطبیق (بدون اعراب، بدون نیم‌فاصله، بدون علائم) */
export function normalizeForMatch(text: string): string {
  let t = normalizeText(text);
  t = t.replace(/[\u064B-\u065F\u0670]/g, ''); // اعراب
  t = t.replace(/\u200C/g, ' '); // نیم‌فاصله → فاصله
  t = t.replace(/[«»"'`؛،؛:(){}\[\]?!.,\-\u061F]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim().toLowerCase();
  return t;
}

export function tokenize(text: string): string[] {
  const t = normalizeForMatch(text);
  if (!t) return [];
  return t.split(' ').filter((w) => w.length > 1);
}

/** تجزیه ورودی کاربر: عبارت‌های نقل‌قول‌شده + کلمات */
export function parseKeywordInput(raw: string): { phrases: string[]; words: string[] } {
  const phrases: string[] = [];
  let rest = normalizeText(raw || '');
  rest = rest.replace(/["«»'`]([^"«»'`]+)["«»'`]/g, (_, p) => {
    phrases.push(p.trim());
    return ' ';
  });
  const words = rest.split(/[\s،,;؛]+/).map((w) => w.trim()).filter((w) => w.length > 0);
  return { phrases, words };
}

/** تشخیص زبان تقریبی عبارت */
export function detectLanguage(text: string): 'fa' | 'en' {
  const faChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const enChars = (text.match(/[A-Za-z]/g) || []).length;
  return faChars >= enChars ? 'fa' : 'en';
}
