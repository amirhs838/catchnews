// ─────────────────────────────────────────────────────────────
// Publication Date Resolver — بالاترین اولویت فنی پروژه
// اولویت تشخیص:
//  ۱. publishedDate معتبر نتیجه SearXNG (تأیید معنای آن)
//  ۲. Metadata عمومی صفحه خبر (Schema.org datePublished / article:published_time)
//  ۳. تاریخ در مسیر URL (میلادی و جلالی فشرده خبرگزاری‌ها)
//  ۴. عبارت نسبی موتور جست‌وجو (مثل "2 hours ago") با اطمینان کمتر
// قوانین: هیچ زمانی تولید/حدس زده نمی‌شود؛ تاریخ‌های آینده رد می‌شوند.
// ─────────────────────────────────────────────────────────────

import { resolveIsoDate, extractDateFromUrl, parseRelativeDate, type ResolvedDate } from './time';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/** از Metadata عمومی صفحه (فقط meta و JSON-LD؛ بدون ذخیره متن کامل) */
export async function fetchDateFromMetadata(url: string, timeoutMs = 2500): Promise<{ date: ResolvedDate | null; accessibleForFree: boolean | null; canonical: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) return { date: null, accessibleForFree: null, canonical: null };
    const reader = res.body?.getReader();
    // فقط بخش head کافی است؛ حداکثر ۱۲۰ کیلوبایت
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      while (size < 120_000) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
        // اگر </head> دیده شد کافی است
        const text = new TextDecoder().decode(Buffer.concat(chunks) as any);
        if (text.includes('</head>')) break;
      }
      try { await reader.cancel(); } catch { /* ignore */ }
    }
    const html = new TextDecoder().decode(Buffer.concat(chunks) as any).slice(0, 130_000);

    const date = extractMetadataDate(html);
    const accessible = extractAccessibleForFree(html);
    const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] ?? null;
    return { date, accessibleForFree: accessible, canonical };
  } catch {
    return { date: null, accessibleForFree: null, canonical: null };
  } finally {
    clearTimeout(timer);
  }
}

function extractMetadataDate(html: string): ResolvedDate | null {
  // ۱) JSON-LD datePublished
  const ldMatches = html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const json = JSON.parse(m[1].trim());
      const nodes = Array.isArray(json) ? json : [json, ...(json['@graph'] ?? [])];
      for (const node of nodes) {
        if (node && typeof node === 'object') {
          const dp = node.datePublished || node.dateCreated;
          if (typeof dp === 'string') {
            const r = resolveIsoDate(dp, 'metadata', 0.92);
            if (r) return r;
          }
        }
      }
    } catch { /* JSON نامعتبر نادیده گرفته می‌شود */ }
  }

  // ۲) article:published_time
  const og = html.match(/<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']article:published_time["']/i);
  if (og) {
    const r = resolveIsoDate(og[1], 'metadata', 0.92);
    if (r) return r;
  }

  // ۳) itemprop datePublished / name=date /parsely-pub-date
  const meta = html.match(/<meta[^>]+(?:itemprop=["']datePublished["']|name=["'](?:date|parsely-pub-date|pubdate|publish-date|DC.date)["'])[^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:itemprop=["']datePublished["']|name=["'](?:date|parsely-pub-date|pubdate|publish-date|DC.date)["'])/i);
  if (meta) {
    const r = resolveIsoDate(meta[1], 'metadata', 0.85);
    if (r) return r;
  }

  // ۴) <time datetime="…">
  const time = html.match(/<time[^>]+datetime=["']([^"']+)["']/i);
  if (time) {
    const r = resolveIsoDate(time[1], 'metadata', 0.8);
    if (r) return r;
  }
  return null;
}

function extractAccessibleForFree(html: string): boolean | null {
  const m = html.match(/"isAccessibleForFree"\s*:\s*(true|false)/i);
  if (m) return m[1].toLowerCase() === 'true';
  return null;
}

export interface DateResolutionPipeline {
  publishedDateRaw?: string | null;
  relativeRaw?: string | null;
  url: string;
  metadataUrl?: string | null;
}

/** حل کامل تاریخ برای یک نتیجه (بدون fetch) */
export function resolveWithoutFetch(item: DateResolutionPipeline): ResolvedDate | null {
  // ۱) publishedDate از SearXNG
  const fromEngine = resolveIsoDate(item.publishedDateRaw ?? null, 'engine', 0.85);
  if (fromEngine) return fromEngine;
  // ۲) تاریخ در مسیر URL
  const fromUrl = extractDateFromUrl(item.url);
  if (fromUrl) return fromUrl;
  // ۳) عبارت نسبی
  const fromRel = parseRelativeDate(item.relativeRaw ?? '');
  if (fromRel) return fromRel;
  return null;
}

/** حل کامل + fetch متادیتا در صورت نیاز */
export async function resolveWithMetadata(item: DateResolutionPipeline, timeoutMs = 2500): Promise<{ date: ResolvedDate | null; accessibleForFree: boolean | null; canonical: string | null }> {
  const noFetch = resolveWithoutFetch(item);
  if (noFetch && noFetch.confidence >= 0.8) {
    return { date: noFetch, accessibleForFree: null, canonical: null };
  }
  const meta = await fetchDateFromMetadata(item.metadataUrl || item.url, timeoutMs);
  if (meta.date) return meta;
  if (noFetch) return { date: noFetch, accessibleForFree: meta.accessibleForFree, canonical: meta.canonical };
  return meta;
}
