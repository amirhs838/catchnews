// ─────────────────────────────────────────────────────────────
// RSS Supplement — فیدهای رسمی رسانه‌های ایرانی
// فید رسمی رسانه منبع معتبر تاریخ انتشار (اولویت ۵) است.
// ─────────────────────────────────────────────────────────────

import { resolveIsoDate, type ResolvedDate } from './time';
import { SOURCE_FEEDS } from './sources';

export interface RssItem {
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
  date: ResolvedDate | null;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function tagContent(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

export async function fetchRssFeed(feedUrl: string, timeoutMs = 7000): Promise<RssItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsIntel/1.0)', Accept: 'application/rss+xml, application/xml, text/xml' },
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
    const items: RssItem[] = [];
    for (const b of blocks.slice(0, 80)) {
      const title = tagContent(b, 'title');
      const link = tagContent(b, 'link') || (b.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ?? '');
      if (!title || !link) continue;
      const pubDateRaw = tagContent(b, 'pubDate') || tagContent(b, 'dc:date') || tagContent(b, 'published');
      const description = tagContent(b, 'description').replace(/<[^>]+>/g, '').slice(0, 500);
      const date = pubDateRaw ? resolveIsoDate(pubDateRaw, 'rss', 0.9) : null;
      items.push({ title, link, description, pubDate: pubDateRaw || null, date });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSourceFeed(sourceId: string): Promise<RssItem[]> {
  const feed = SOURCE_FEEDS[sourceId];
  if (!feed) return [];
  return fetchRssFeed(feed);
}

// ── فید اخبار خارجی (Bing News RSS) ─────────────────────────
// منابع بین‌المللی فید رسمی پایدار ندارند؛ Bing News RSS با
// مرتب‌سازی بر اساس تاریخ (sortbydate) تازه‌ترین خبر هر رسانه را
// با URL مستقیم ناشر و pubDate دقیق (RFC 822) ارائه می‌دهد.

/** استخراج URL واقعی ناشر از لینک ریدایرکت Bing */
function unwrapBingNewsUrl(link: string): string {
  try {
    if (!/bing\.com\/news\/apiclick\.aspx/i.test(link)) return link;
    const u = new URL(link);
    const real = u.searchParams.get('url');
    if (real && /^https?:\/\//i.test(real)) return real;
    return link;
  } catch {
    return link;
  }
}

/** آدرس فید Bing News برای یک رسانه خارجی (کوئری شامل site:domain است) */
export function buildForeignFeedUrl(query: string): string {
  const q = encodeURIComponent(query);
  return `https://www.bing.com/news/search?q=${q}&qft=sortbydate%3d%221%22&format=rss&setmkt=en-US`;
}

/**
 * دریافت تازه‌ترین خبرهای یک رسانه خارجی از Bing News RSS.
 * query باید شامل site:domain و عبارت کلیدی باشد (خروجی buildQueryForSource).
 */
export async function fetchForeignNewsRss(query: string, timeoutMs = 8000): Promise<RssItem[]> {
  if (!query.trim()) return [];
  const items = await fetchRssFeed(buildForeignFeedUrl(query), timeoutMs);
  const resolved: RssItem[] = [];
  for (const it of items) {
    const link = unwrapBingNewsUrl(it.link);
    if (!link || /bing\.com/i.test(link)) continue; // لینک ریدایرکت حل نشد → حذف
    resolved.push({ ...it, link });
  }
  return resolved;
}

// ── News Sitemap — مسیر عمومیِ مستقل از RSS ──────────────────
// تقریباً هر رسانه‌ای (با یا بدون RSS) طبق استاندارد سئو یک
// news-sitemap دارد: فهرست خبرهای ۴۸ ساعت اخیر با تاریخ دقیق
// انتشار (news:publication_date). این مسیر هیچ وابستگی به فید RSS
// یا موتورهای جست‌وجو ندارد و برای رسانه‌های سفارشی کاربر هم کار می‌کند.

const SITEMAP_CACHE = new Map<string, { at: number; items: RssItem[] }>();
const SITEMAP_CACHE_TTL = 10 * 60_000; // ده دقیقه
const SITEMAP_MAX_BYTES = 3_000_000; // سقف حجم پاسخ

/** عنوان تقریبی از اسلاگ URL وقتی news:title وجود ندارد */
function slugTitleFromLoc(loc: string): string {
  try {
    const slug = new URL(loc).pathname.split('/').filter(Boolean).pop() ?? '';
    const words = decodeURIComponent(slug)
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return words.length >= 8 ? words : '';
  } catch {
    return '';
  }
}

async function fetchXmlBody(url: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsIntel/1.0)', Accept: 'application/xml, text/xml, application/rss+xml' },
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > SITEMAP_MAX_BYTES) return text.slice(0, SITEMAP_MAX_BYTES);
    return text;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** مقدار یک تگ با هر پیشوند namespace (news:title / n:title / dc:title ...) */
function tagContentAnyNs(block: string, localName: string): string {
  const m = block.match(new RegExp(`<[\\w-]+:?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)</[\\w-]+:?${localName}>`, 'i'));
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

/** استخراج آیتم‌های خبری از XML یک news-sitemap (با هر پیشوند namespace) */
function parseNewsSitemap(xml: string): RssItem[] {
  const blocks = xml.match(/<url>[\s\S]*?<\/url>/gi) ?? [];
  const items: RssItem[] = [];
  for (const b of blocks.slice(0, 400)) {
    const loc = tagContent(b, 'loc');
    if (!loc || !/^https?:\/\//i.test(loc)) continue;
    // عنوان: با هر پیشوند namespace (news:title / n:title) و سپس title ساده یا اسلاگ URL
    const title = tagContentAnyNs(b, 'title') || tagContent(b, 'title') || slugTitleFromLoc(loc);
    if (!title) continue;
    // تاریخ: news:publication_date / n:publication_date / lastmod
    const pubRaw = tagContentAnyNs(b, 'publication_date') || tagContent(b, 'publication_date') || tagContent(b, 'lastmod');
    const description = tagContentAnyNs(b, 'keywords') || tagContentAnyNs(b, 'description') || '';
    const date = pubRaw ? resolveIsoDate(pubRaw, 'sitemap', 0.9) : null;
    items.push({ title, link: loc, description, pubDate: pubRaw || null, date });
  }
  return items;
}

/** اگر فایل، sitemap index بود، اولین sitemap خبری را پیدا کن */
function findNewsSitemapInIndex(xml: string): string | null {
  if (!/<sitemapindex/i.test(xml)) return null;
  const locs = [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map((m) => decodeXmlEntities(m[1]).trim());
  const news = locs.find((l) => /news/i.test(l)) ?? null;
  return news;
}

/** استخراج آدرس‌های sitemap از robots.txt (روش استاندارد کشف) */
async function discoverSitemapUrlsFromRobots(domain: string, timeoutMs: number): Promise<string[]> {
  const key = domain.replace(/^www\./, '');
  const robots = await fetchXmlBody(`https://www.${key}/robots.txt`, Math.min(timeoutMs, 5000));
  if (!robots) return [];
  const lines = robots.split('\n');
  const urls: string[] = [];
  for (const line of lines) {
    const m = line.match(/^\s*sitemap\s*:\s*(\S+)\s*$/i);
    if (m && /^https?:\/\//i.test(m[1])) urls.push(m[1].trim());
    if (urls.length >= 8) break;
  }
  return urls;
}

/**
 * دریافت تازه‌ترین خبرهای رسانه از news-sitemap — بدون وابستگی به RSS.
 * کشف مسیر: ابتدا robots.txt (استاندارد)، سپس مسیرهای متداول.
 * مکمل سوم مسیرهای جست‌وجو و Bing RSS؛ نتیجه ۱۰ دقیقه کش می‌شود.
 */
export async function fetchNewsSitemap(domain: string, timeoutMs = 9000): Promise<RssItem[]> {
  const key = domain.replace(/^www\./, '').toLowerCase();
  const cached = SITEMAP_CACHE.get(key);
  if (cached && Date.now() - cached.at < SITEMAP_CACHE_TTL) return cached.items;

  // اولویت ۱: sitemapهای معرفی‌شده در robots.txt (موارد دارای «news» اول)
  const robotsUrls = await discoverSitemapUrlsFromRobots(domain, timeoutMs);
  const newsFirst = [
    ...robotsUrls.filter((u) => /news/i.test(u)),
    ...robotsUrls.filter((u) => !/news/i.test(u)).slice(0, 2),
  ];
  // اولویت ۲: مسیرهای متداول
  const candidates = [
    ...newsFirst,
    `https://www.${key}/news-sitemap.xml`,
    `https://www.${key}/sitemap-news.xml`,
    `https://www.${key}/sitemap_news.xml`,
    `https://www.${key}/news_sitemap.xml`,
    `https://www.${key}/sitemap_index.xml`,
    `https://www.${key}/sitemap.xml`,
  ];

  let items: RssItem[] = [];
  for (const url of candidates) {
    const xml = await fetchXmlBody(url, timeoutMs);
    if (!xml) continue;
    const newsUrl = findNewsSitemapInIndex(xml);
    if (newsUrl) {
      const inner = await fetchXmlBody(newsUrl, timeoutMs);
      if (inner) {
        const parsed = parseNewsSitemap(inner);
        // اگر هیچ خبر تازه‌ای (۷ روز اخیر) در این فایل نیست، سراغ گزینه بعدی می‌رویم
        const hasFresh = parsed.some((i) => i.date?.utc && Date.now() - i.date.utc.getTime() < 7 * 86400_000);
        if (parsed.length > 0 && hasFresh) { items = parsed; break; }
        if (parsed.length > items.length) items = parsed; // حداقل بهترین گزینه تا اینجا
      }
    }
    const parsed = parseNewsSitemap(xml);
    const hasFresh = parsed.some((i) => i.date?.utc && Date.now() - i.date.utc.getTime() < 7 * 86400_000);
    if (parsed.length > 0 && hasFresh) { items = parsed; break; }
    if (parsed.length > items.length) items = parsed;
  }

  SITEMAP_CACHE.set(key, { at: Date.now(), items });
  return items;
}
