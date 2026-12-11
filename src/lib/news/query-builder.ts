// ─────────────────────────────────────────────────────────────
// Query Builder — ساخت کوئری اختصاصی هر رسانه با عملگر site:
// - مترادف‌ها عبارت‌های کامل می‌مانند (روی فاصله شکسته نمی‌شوند):
//   «نفت گاز، گازوییل» → ("نفت گاز" OR "گازوییل")
// - اختصارات لاتین پرکاربرد (HDPE، MTBE، LPG و...) در کوئری رسانه‌های
//   فارسی هم به‌کار می‌روند (فقط توکن‌های یک‌پارچه حروف بزرگ).
// - اگر فهرست عبارت‌ها از حد طول کوئری موتور بزرگ‌تر شود، به چند
//   کوئری جایگزین (chunk) شکسته می‌شود — هر chunk یک مسیر مستقل جست‌وجو
//   در همان اجراست و نتایج همه در یک ادغام می‌شوند.
// ─────────────────────────────────────────────────────────────

import type { SourceDef, SearchRequest } from './types';
import { parseKeywordInput, normalizeText } from './normalize';

export interface BuiltQuery {
  q: string; // متن خام برای SearXNG
  language: 'fa' | 'en';
  keywords: string[]; // کلمات کلیدی مؤثر برای امتیازدهی
}

/** سقف طول بخش عبارت‌های OR در کوئری — عبور از این حد یعنی شکستن به chunk */
export const MAX_QUERY_EXPR_CHARS = 420;

function quotePhrase(p: string): string {
  return `"${p.replace(/"/g, '')}"`;
}

const LATIN_ACRONYM_RE = /^[A-Z0-9][A-Z0-9+\-.%\/]{1,9}$/; // توکن لاتین یک‌پارچه حروف بزرگ مثل HDPE / MTBE / C3+ / SN500

function hasPersian(s: string): boolean {
  return /[\u0600-\u06FF]/.test(s);
}

function latinOnly(s: string): boolean {
  return /^[A-Za-z0-9\s+\-.%,'()/]+$/.test(s) && !hasPersian(s);
}

/**
 * انتخاب عبارت‌های متناسب با زبان رسانه:
 * - رسانه فارسی: عبارت‌های فارسی + اختصارات لاتین یک‌پارچه (HDPE، MTBE و...)
 * - رسانه انگلیسی: عبارت‌های لاتین (شامل اعداد، درصد، + و کامای نام‌گذاری شیمیایی)
 */
export function filterPhrasesForLanguage(phrases: string[], lang: 'fa' | 'en'): string[] {
  return phrases.filter((p) => {
    const t = normalizeText(p).trim();
    if (!t) return false;
    if (lang === 'fa') return hasPersian(t) || LATIN_ACRONYM_RE.test(t);
    return latinOnly(t);
  });
}

/** عبارت‌های اصلی + مترادف‌ها به‌صورت عبارت کامل (بدون شکستن روی فاصله) */
function collectPhrases(req: SearchRequest): { primary: { fa: string; en: string }; synonyms: string[] } {
  const parsed = parseKeywordInput(req.synonyms || '');
  const synonyms = [...new Set([...parsed.words, ...parsed.phrases].map((s) => s.replace(/\s+/g, ' ').trim()))].filter(Boolean);
  return {
    primary: {
      fa: normalizeText(req.faKeyword || '').replace(/\s+/g, ' ').trim(),
      en: normalizeText(req.enKeyword || '').replace(/\s+/g, ' ').trim(),
    },
    synonyms,
  };
}

/**
 * عبارت‌های کوئری موتور جست‌وجو.
 * اگر searchSynonyms (ریشه‌های جست‌وجو) غیرخالی باشد فقط همان‌ها در کوئری می‌روند —
 * امتیازدهی ارتباط (relevanceKeywords) و تطبیق نهایی همچنان با فهرست کامل کلیدواژه‌هاست.
 */
export function collectSearchPhrases(req: SearchRequest): { primary: { fa: string; en: string }; synonyms: string[] } {
  const searchRaw = (req.searchSynonyms ?? '').trim();
  if (searchRaw) {
    const parsed = parseKeywordInput(searchRaw);
    const phrases = [...new Set([...parsed.words, ...parsed.phrases].map((s) => s.replace(/\s+/g, ' ').trim()))].filter(Boolean);
    if (phrases.length > 0) {
      // primary فقط برای زبان فارسی (ترجمه) استفاده می‌شود؛ ریشه‌ها خودشان کوئری را می‌سازند
      return { primary: { fa: '', en: '' }, synonyms: phrases };
    }
  }
  return collectPhrases(req);
}

/** عبارت مستثنی‌شده */
function buildExclusions(excludeRaw: string): string {
  const words = excludeRaw.split(/[\s،,;؛]+/).map((w) => w.trim()).filter(Boolean);
  return words.map((w) => `-${quotePhrase(w)}`).join(' ').trim();
}

/**
 * بسته‌بندی عبارت‌های OR داخل سقف طول کوئری.
 * primary همیشه اولین جزء اولین chunk است.
 */
function packChunks(parts: string[]): string[][] {
  if (parts.length === 0) return [];
  const chunks: string[][] = [];
  let current: string[] = [];
  let len = 0;
  for (const p of parts) {
    const addLen = (current.length > 0 ? 4 : 0) + p.length; // " OR " جداکننده
    if (current.length > 0 && len + addLen > MAX_QUERY_EXPR_CHARS) {
      chunks.push(current);
      current = [p];
      len = p.length;
    } else {
      current.push(p);
      len += addLen;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * ساخت همه کوئری‌های یک رسانه — برای پایش‌های معمولی یک کوئری؛
 * برای پایش‌های واژه‌نامه کالایی (فهرست بلند) چند کوئری جایگزین.
 */
export function buildQueriesForSource(source: SourceDef, req: SearchRequest, translated?: string | null): BuiltQuery[] {
  const lang: 'fa' | 'en' = source.language;
  // کوئری جست‌وجو: ریشه‌ها (searchSynonyms) در صورت وجود، وگرنه کلیدواژه+مترادف‌های کامل
  const { primary, synonyms } = collectSearchPhrases(req);

  let langPhrases: string[];
  if (lang === 'fa') {
    langPhrases = filterPhrasesForLanguage(synonyms, 'fa');
    if (primary.fa) langPhrases = [primary.fa, ...langPhrases];
    else if (translated) langPhrases = [normalizeText(translated).replace(/\s+/g, ' ').trim(), ...langPhrases];
  } else {
    langPhrases = filterPhrasesForLanguage(synonyms, 'en');
    if (primary.en) langPhrases = [primary.en, ...langPhrases];
    else if (translated) langPhrases = [normalizeText(translated).replace(/\s+/g, ' ').trim(), ...langPhrases];
  }
  langPhrases = [...new Set(langPhrases.filter(Boolean))];
  if (langPhrases.length === 0) return [];

  const excl = buildExclusions(req.exclude || '');

  const chunks = packChunks(langPhrases.map(quotePhrase));
  const queries: BuiltQuery[] = [];
  for (const chunk of chunks) {
    const expr = chunk.length > 1 ? `(${chunk.join(' OR ')})` : chunk[0];
    // domain='*' → جست‌وجوی وب‌واید (بدون عملگر site:) — اپشن «تمام سایت‌ها»
    const siteOp = source.domain === '*' ? null : `site:${source.domain}`;
    const q = [siteOp, expr, excl].filter(Boolean).join(' ');
    queries.push({ q, language: lang, keywords: langPhrases });
  }
  return queries;
}

/** سازگاری نسخه قبلی — اولین (و معمولاً تنها) کوئری رسانه */
export function buildQueryForSource(source: SourceDef, req: SearchRequest, translated?: string | null): BuiltQuery | null {
  const list = buildQueriesForSource(source, req, translated);
  return list[0] ?? null;
}

/** کلمات کلیدی برای Relevance Engine (بدون site:) — عبارت‌ها کامل می‌مانند */
export function relevanceKeywords(req: SearchRequest, lang: 'fa' | 'en', translated?: string | null): string[] {
  const { primary, synonyms } = collectPhrases(req);
  const langSyns = filterPhrasesForLanguage(synonyms, lang);
  const main = lang === 'fa' ? (primary.fa || translated || primary.en || '') : (primary.en || translated || primary.fa || '');
  const mainN = normalizeText(main).replace(/\s+/g, ' ').trim();
  return [mainN, ...langSyns].filter(Boolean);
}

export function excludedTerms(req: SearchRequest): string[] {
  return (req.exclude || '').split(/[\s،,;؛]+/).map((w) => w.trim()).filter(Boolean);
}
