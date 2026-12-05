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

export function toPersianDigits(text: string): string {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  return text.replace(/\d/g, (d) => fa[Number(d)]);
}

export function toEnglishDigits(text: string): string {
  // ارقام فارسی (۰-۹) و عربی (٠-٩) → لاتین — نگاشت مستقیم ایندکس
  return text.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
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
  t = t.replace(/\u066B/g, '.').replace(/\u066C/g, ','); // ممیز/هزارگان فارسی → لاتین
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

/**
 * جداسازی «فهرست عبارت‌ها» از ورودی کاربر.
 * جداکننده فقط ویرگول/سمی‌کالن/خط جدید است — فاصله بخشی از خود عبارت است:
 * «نفت گاز، گازوییل» دقیقاً دو عبارت کامل می‌دهد: «نفت گاز» و «گازوییل».
 * عبارت‌های نقل‌قول‌شده (مثل "1,3-butadiene") با ویرگولِ داخل خود، یک پارچه می‌مانند.
 */
export function splitPhraseList(raw: string): string[] {
  const quoted: string[] = [];
  let rest = String(raw ?? '');
  rest = rest.replace(/["«»'`]([^"«»'`]+)["«»'`]/g, (_, p) => {
    const t = normalizeText(p).replace(/\s+/g, ' ').trim();
    if (t) quoted.push(t);
    return ' ';
  });
  const plain = rest
    .split(/[\r\n]+|[،,;؛]/)
    .map((s) => normalizeText(s).replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);
  return [...new Set([...plain, ...quoted])];
}

/** ساخت رشته فهرست عبارت‌ها برای ذخیره/انتقال — عبارت‌های دارای ویرگول داخل خود، داخل گیومه قرار می‌گیرند */
export function joinPhraseList(phrases: string[]): string {
  return (phrases || [])
    .map((p) => {
      const t = String(p ?? '').trim();
      if (!t) return '';
      return /[,،;؛]/.test(t) ? `"${t.replace(/["«»'`]/g, '')}"` : t;
    })
    .filter(Boolean)
    .join(', ');
}

/** تجزیه ورودی کاربر: عبارت‌های نقل‌قول‌شده + عبارت‌های جدا‌شده با ویرگول (فاصله شکسته نمی‌شود) */
export function parseKeywordInput(raw: string): { phrases: string[]; words: string[] } {
  const phrases: string[] = [];
  let rest = normalizeText(raw || '');
  rest = rest.replace(/["«»'`]([^"«»'`]+)["«»'`]/g, (_, p) => {
    const t = p.replace(/\s+/g, ' ').trim();
    if (t) phrases.push(t);
    return ' ';
  });
  const words = splitPhraseList(rest);
  return { phrases, words };
}

/** تشخیص زبان تقریبی عبارت */
export function detectLanguage(text: string): 'fa' | 'en' {
  const faChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const enChars = (text.match(/[A-Za-z]/g) || []).length;
  return faChars >= enChars ? 'fa' : 'en';
}
