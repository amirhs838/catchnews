// ─────────────────────────────────────────────────────────────
// Deduplication Engine — حذف تکراری‌ها
// Canonical URL + نرمال‌سازی URL + شباهت عنوان + اثر انگشت
// اخبار رسانه‌های مختلف از یک رویداد حذف نمی‌شوند.
// ─────────────────────────────────────────────────────────────

import { createHash } from 'crypto';
import { normalizeForMatch, tokenize } from './normalize';

const TRACKING_PARAMS = /^(utm_|fbclid|gclid|ref|referrer|source|cmpid|mpid|share|sm_|sr_share|ito|s|siteid)/i;

export function canonicalizeUrl(rawUrl: string): { canonical: string; fingerprint: string } | null {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    u.protocol = u.protocol.toLowerCase();
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    const drop: string[] = [];
    u.searchParams.forEach((_, k) => {
      if (TRACKING_PARAMS.test(k)) drop.push(k);
    });
    drop.forEach((k) => u.searchParams.delete(k));
    // حذف index.php/preview و slash پایانی
    let pathname = u.pathname.replace(/\/$/, '') || '/';
    u.pathname = pathname;
    const canonical = u.toString().replace(/\?$/, '');
    const fingerprint = createHash('sha1').update(canonical).digest('hex').slice(0, 20);
    return { canonical, fingerprint };
  } catch {
    return null;
  }
}

function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  return inter / (sa.size + sb.size - inter);
}

export interface SeenItem {
  fingerprint: string;
  domain: string;
  titleTokens: string[];
}

export class Deduplicator {
  private seen: Map<string, SeenItem> = new Map();
  private titleMap: Map<string, SeenItem[]> = new Map();

  /** تکراری؟ (فقط درون یک رسانه؛ رسانه‌های مختلف پوشش متفاوت می‌مانند) */
  isDuplicate(sourceId: string, canonical: string, fingerprint: string, title: string): boolean {
    // ۱) URL یکسان در هر رسانه
    if (this.seen.has(fingerprint)) return true;

    // ۲) URL متفاوت با عنوان یکسان در همان رسانه → نسخه استاندارد قبلی می‌ماند
    const titleKey = normalizeForMatch(title).slice(0, 90);
    if (titleKey) {
      const bucket = this.titleMap.get(`${sourceId}:${titleKey}`);
      if (bucket && bucket.length > 0) return true;
    }

    // ۳) شباهت بالای عنوان در همان رسانه (نسخه‌های مختلف یک خبر)
    const tokens = tokenize(title);
    const bucket2 = this.titleMap.get(`${sourceId}:t`);
    if (bucket2) {
      for (const item of bucket2) {
        if (jaccard(item.titleTokens, tokens) >= 0.82) return true;
      }
    }
    return false;
  }

  add(sourceId: string, fingerprint: string, canonical: string, title: string, domain: string): void {
    this.seen.set(fingerprint, { fingerprint, domain, titleTokens: tokenize(title) });
    const titleKey = normalizeForMatch(title).slice(0, 90);
    if (titleKey) {
      const k = `${sourceId}:${titleKey}`;
      const bucket = this.titleMap.get(k) ?? [];
      bucket.push({ fingerprint, domain, titleTokens: tokenize(title) });
      this.titleMap.set(k, bucket);
    }
    const tKey = `${sourceId}:t`;
    const bucket2 = this.titleMap.get(tKey) ?? [];
    bucket2.push({ fingerprint, domain, titleTokens: tokenize(title) });
    this.titleMap.set(tKey, bucket2);
  }

  get size(): number {
    return this.seen.size;
  }
}
