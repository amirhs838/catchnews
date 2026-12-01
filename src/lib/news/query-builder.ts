// ─────────────────────────────────────────────────────────────
// Query Builder — ساخت کوئری اختصاصی هر رسانه با عملگر site:
// عبارت‌ها به‌درستی URL Encode می‌شوند (داخل fetch)؛
// محدودیت دامنه قابل تغییر توسط کاربر نیست.
// ─────────────────────────────────────────────────────────────

import type { SourceDef, SearchRequest } from './types';
import { parseKeywordInput, normalizeText, detectLanguage } from './normalize';

export interface BuiltQuery {
  q: string; // متن خام برای SearXNG
  language: 'fa' | 'en';
  keywords: string[]; // کلمات کلیدی مؤثر برای امتیازدهی
}

function quotePhrase(p: string): string {
  return `"${p.replace(/"/g, '')}"`;
}

/** عبارت اصلی بر اساس زبان رسانه + مترادف‌ها به‌صورت OR */
function buildExpression(req: SearchRequest, lang: 'fa' | 'en', synonyms: string[]): string | null {
  const fa = normalizeText(req.faKeyword || '').trim();
  const en = normalizeText(req.enKeyword || '').trim();

  const syns = synonyms.filter((s) => detectLanguage(s) === lang || /^[A-Za-z0-9\s]+$/.test(s) === (lang === 'en'));
  const parts: string[] = [];

  const given = lang === 'fa' ? fa : en;
  const otherLangInput = lang === 'fa' ? en : fa;

  if (given) {
    // ورودی هم‌زبان با رسانه → استفاده مستقیم
    parts.push(quotePhrase(given));
  } else if (!otherLangInput && syns.length === 0) {
    // هیچ ورودی‌ای نیست
    return null;
  } else if (otherLangInput && syns.length === 0) {
    // فقط ورودیِ زبان دیگر موجود است؛ جست‌وجوی آن در رسانه‌های این زبان بی‌معناست
    // (مثلاً عبارت فارسی در رسانه‌های انگلیسی) → null؛ فراخواننده از ترجمه استفاده می‌کند
    return null;
  }
  for (const s of syns) parts.push(quotePhrase(s.trim()));

  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return `(${parts.join(' OR ')})`;
}

/** عبارت مستثنی‌شده */
function buildExclusions(excludeRaw: string): string {
  const words = excludeRaw.split(/[\s،,;؛]+/).map((w) => w.trim()).filter(Boolean);
  return words.map((w) => `-${quotePhrase(w)}`).join(' ').trim();
}

export function buildQueryForSource(source: SourceDef, req: SearchRequest, translated?: string | null): BuiltQuery | null {
  const synonyms = parseKeywordInput(req.synonyms || '').words.concat(parseKeywordInput(req.synonyms || '').phrases);
  const lang: 'fa' | 'en' = source.language;

  // اگر ترجمه خودکار فعال و معتبر است، عبارتِ متناظر با زبان رسانه را از ترجمه بگیر
  let expr = buildExpression(req, lang, synonyms);
  const hasBoth = !!(req.faKeyword?.trim() && req.enKeyword?.trim());
  if (!expr && translated) {
    expr = quotePhrase(normalizeText(translated).trim());
  }
  if (!expr && !hasBoth) {
    // هیچ عبارتی برای این زبان موجود نیست
    return null;
  }
  if (!expr) return null;

  const excl = buildExclusions(req.exclude || '');
  const q = [`site:${source.domain}`, expr, excl].filter(Boolean).join(' ');

  const primaryText = lang === 'fa' ? (req.faKeyword || translated || '') : (req.enKeyword || translated || '');
  const kw = [primaryText, ...synonyms].map((s) => s.trim()).filter(Boolean);

  return { q, language: lang, keywords: kw.length ? kw : [primaryText] };
}

/** کلمات کلیدی برای Relevance Engine (بدون site:) */
export function relevanceKeywords(req: SearchRequest, lang: 'fa' | 'en', translated?: string | null): string[] {
  const fa = normalizeText(req.faKeyword || '').trim();
  const en = normalizeText(req.enKeyword || '').trim();
  const syns = parseKeywordInput(req.synonyms || '').words.concat(parseKeywordInput(req.synonyms || '').phrases);
  const primary = lang === 'fa' ? (fa || translated || en) : (en || translated || fa);
  return [primary, ...syns.map((s) => s.trim())].filter(Boolean);
}

/**
 * عبارت جست‌وجوی مشترک برای یک زبان (بدون site:) — فاز نجات مشترک.
 * وقتی کوئری‌های site:دار موتورها نتیجه نمی‌دهند، یک کوئری ساده مشترک اجرا
 * می‌شود و نتایج بر اساس دامنه در Backend بین رسانه‌ها توزیع می‌شوند.
 */
export function buildSharedExpression(req: SearchRequest, lang: 'fa' | 'en', translated?: string | null): string | null {
  const synonyms = parseKeywordInput(req.synonyms || '').words.concat(parseKeywordInput(req.synonyms || '').phrases);
  let expr = buildExpression(req, lang, synonyms);
  if (!expr && translated) {
    const t = normalizeText(translated).trim();
    if (t) expr = quotePhrase(t);
  }
  return expr;
}

export function excludedTerms(req: SearchRequest): string[] {
  return (req.exclude || '').split(/[\s،,;؛]+/).map((w) => w.trim()).filter(Boolean);
}
