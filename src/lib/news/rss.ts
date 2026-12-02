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
