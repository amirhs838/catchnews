import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { searxngSearch, type SearxngResult } from '@/lib/news/searxng-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// ─────────────────────────────────────────────────────────────
// یافتن خودکار لینک خبر اصلی برای خبرهای دستی (manual://draft)
// GET /api/newsroom/[id]/find-source
// تیتر خبر در وب جست‌وجو می‌شود (SearXNG) و نزدیک‌ترین نتیجه از نظر
// شباهت تیتر به‌عنوان لینک سایت منبع پیشنهاد می‌شود.
// پاسخ: { ok, confident, best: {url,title,domain,similarity}, candidates }
// confident=true یعنی شباهت تیتر به‌قدری بالاست که لینک بدون تأیید
// ادمین هم قابل ذخیره است.
// ─────────────────────────────────────────────────────────────

/** دامنه‌های تجمیعی/شبکه اجتماعی — لینک اصلی خبر نیستند */
const EXCLUDED_HOST_RE = [
  /(^|\.)news\.google\./i,
  /(^|\.)t\.me$/i,
  /(^|\.)telegram\.me$/i,
  /(^|\.)twitter\.com$/i,
  /(^|\.)x\.com$/i,
  /(^|\.)facebook\.com$/i,
  /(^|\.)threads\.net$/i,
  /(^|\.)linkedin\.com$/i,
  /(^|\.)instagram\.com$/i,
  /(^|\.)pinterest\./i,
  /(^|\.)reddit\.com$/i,
  /(^|\.)whatsapp\.com$/i,
  /(^|\.)youtube\.com$/i,
  /(^|\.)msn\.com$/i,
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'on', 'in', 'to', 'for', 'and', 'or', 'is', 'are', 'was', 'were',
  'be', 'been', 'with', 'at', 'by', 'from', 'as', 'that', 'this', 'it', 'its', 'has', 'have',
  'had', 'will', 'would', 'can', 'could', 'should', 'after', 'over', 'amid', 'up', 'out',
]);

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/** حذف پسوند منبع/برند بعد از جداکنندهٔ پایانی (– — |) از تیتر — مثل «… – Feique» */
function stripTrailingBrand(t: string): string {
  const s = t.replace(/\s+/g, ' ').trim().replace(/[.…]+$/, '');
  const m = s.match(/^(.+?)\s+[–—|]\s*([^\s–—|]{1,32})$/);
  if (m && m[1].trim().split(/\s+/).length >= 5) return m[1].trim();
  return s;
}

/** نرمال‌سازی URL — حذف fragment و پارامترهای ردیابی برای جلوگیری از تکراری */
function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = '';
    const drop: string[] = [];
    u.searchParams.forEach((_, k) => {
      const kl = k.toLowerCase();
      if (kl.startsWith('utm_') || ['fbclid', 'gclid', 'ref', 'ref_src', 'mc_cid', 'mc_eid', 'cmpid', 'smid'].includes(kl)) drop.push(k);
    });
    for (const k of drop) u.searchParams.delete(k);
    return u.toString().replace(/\/$/, '');
  } catch {
    return raw;
  }
}

function hostAllowed(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return false;
    return !EXCLUDED_HOST_RE.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

interface Candidate {
  url: string;
  title: string;
  domain: string;
  similarity: number;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const nid = Number(id);
    if (!Number.isFinite(nid)) return NextResponse.json({ error: 'شناسه نامعتبر' }, { status: 400 });

    const item = await db.newsroomArticle.findUnique({
      where: { id: nid },
      select: { titleOriginal: true, url: true },
    });
    if (!item) return NextResponse.json({ error: 'خبر یافت نشد' }, { status: 404 });
    if (item.url.startsWith('http')) {
      return NextResponse.json({
        ok: true,
        already: true,
        confident: true,
        best: { url: item.url, title: '', domain: '', similarity: 1 },
        candidates: [],
      });
    }

    const fullTitle = item.titleOriginal.replace(/\s+/g, ' ').trim();
    const stripped = stripTrailingBrand(fullTitle);
    const variants = Array.from(new Set([fullTitle, stripped].filter((t) => tokenize(t).length >= 3)));
    if (variants.length === 0) {
      return NextResponse.json({ ok: false, error: 'تیتر خبر برای جست‌وجوی لینک کوتاه است' }, { status: 400 });
    }

    const queryTokens = tokenize(stripped);
    const seen = new Map<string, Candidate>();

    const consider = (r: SearxngResult): void => {
      const rawUrl = (r.url ?? '').trim();
      if (!rawUrl || !hostAllowed(rawUrl)) return;
      const url = canonicalUrl(rawUrl);
      if (seen.has(url)) return;
      const resultTokens = new Set(tokenize(r.title ?? ''));
      if (resultTokens.size < 4) return; // تیتر نتیجه برای سنجش شباهت کوتاه است
      let inter = 0;
      for (const w of queryTokens) if (resultTokens.has(w)) inter++;
      const similarity = inter / Math.min(queryTokens.length, resultTokens.size);
      if (similarity < 0.2) return;
      let domain = '';
      try {
        domain = new URL(url).hostname.replace(/^www\./, '');
      } catch {}
      seen.set(url, { url, title: (r.title ?? '').slice(0, 200), domain, similarity: Math.round(similarity * 100) / 100 });
    };

    // ترتیب: عبارت دقیق تیتر در news → تیتر ساده در news (SearXNG دسته news روی سرور فعال است)
    const queries: string[] = [];
    for (const v of variants) queries.push(`"${v}"`);
    for (const v of variants) queries.push(v);

    for (const q of queries) {
      const { ok, data } = await searxngSearch({ q, categories: 'news', timeoutMs: 12000 });
      if (ok && data) for (const r of data.results.slice(0, 25)) consider(r);
      const ranked = [...seen.values()].sort((a, b) => b.similarity - a.similarity);
      if (ranked[0] && ranked[0].similarity >= 0.85) break; // نتیجه قطعی — ادامه نده
    }
    // اگر دسته news نتیجه‌ای نداد، یک تلاش با دسته general هم انجام می‌شود
    if (seen.size === 0) {
      const { ok, data } = await searxngSearch({ q: variants[0], categories: 'general', timeoutMs: 12000 });
      if (ok && data) for (const r of data.results.slice(0, 25)) consider(r);
    }

    const ranked = [...seen.values()].sort((a, b) => b.similarity - a.similarity).slice(0, 6);
    const best = ranked[0] ?? null;
    // ذخیرهٔ خودکار فقط وقتی شباهت تیتر واقعاً بالاست (تطابق نزدیک به کامل)
    const confident = Boolean(best && best.similarity >= 0.6);
    return NextResponse.json({ ok: true, confident, best, candidates: ranked });
  } catch (e) {
    console.error('[api/newsroom/find-source] error', e);
    return NextResponse.json({ error: (e as Error).message || 'خطای جست‌وجوی لینک اصلی' }, { status: 500 });
  }
}
