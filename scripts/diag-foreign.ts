// Diagnosis: why foreign RSS items get rejected on the VPS
// Simulates orchestrator.processRawItem stages 1-6 using real modules + live Bing RSS
import { SOURCE_BY_ID, validateDomain } from '../src/lib/news/sources';
import { fetchRssFeed } from '../src/lib/news/rss';
import { canonicalizeUrl } from '../src/lib/news/dedup';
import { scoreRelevance } from '../src/lib/news/relevance';
import { resolveWithoutFetch } from '../src/lib/news/date-resolver';
import { resolveAbsoluteRange, isInRange } from '../src/lib/news/timefilter';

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

const SITES = ['reuters.com', 'bloomberg.com', 'cnbc.com', 'cnn.com', 'wsj.com', 'ft.com'];
const KEYWORDS = ['oil'];
const range = resolveAbsoluteRange('h24', null, null);

for (const site of SITES) {
  const source = [...SOURCE_BY_ID.values()].find((s) => s.domain === site)!;
  const q = `site:${site} "oil"`;
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`;
  const items = await fetchRssFeed(url, 12000);
  console.log(`\n========== ${source.id} — RSS items: ${items.length} ==========`);
  let accepted = 0;
  for (const it of items) {
    const link = unwrapBingNewsUrl(it.link);
    const stages: string[] = [];
    let ok = true;
    let host = '', pathname = '';
    try {
      const u = new URL(link);
      host = u.hostname; pathname = u.pathname;
    } catch {
      stages.push('FAIL:url-invalid'); ok = false;
    }
    if (ok && !validateDomain(source, host, pathname)) { stages.push(`FAIL:domain(${host}${pathname.slice(0, 45)})`); ok = false; }
    let canon: ReturnType<typeof canonicalizeUrl> = null;
    if (ok) {
      canon = canonicalizeUrl(link);
      if (!canon) { stages.push('FAIL:canonical'); ok = false; }
    }
    if (ok) {
      const rel = scoreRelevance({ title: it.title, description: it.description, keywords: KEYWORDS, matchMode: 'phrase', excludeTerms: [] });
      if (rel.score <= 0) { stages.push('FAIL:relevance(score=0)'); ok = false; }
      else stages.push(`rel:${rel.score}`);
    }
    if (ok) {
      const resolved = resolveWithoutFetch({ publishedDateRaw: it.date?.utc ? it.date.utc.toISOString() : null, relativeRaw: it.pubDate ?? undefined, url: link });
      const dateCheck = { utc: resolved?.utc ?? null, dateOnly: resolved?.dateOnly ?? null, precision: resolved?.precision ?? null };
      const inRange = isInRange(dateCheck, range, 'h24');
      if (!inRange) { stages.push(`FAIL:range(utc=${dateCheck.utc?.toISOString() ?? 'null'},only=${dateCheck.dateOnly})`); ok = false; }
      else stages.push(`date:${dateCheck.utc?.toISOString().slice(0, 16) ?? dateCheck.dateOnly}`);
    }
    if (ok) accepted++;
    console.log(` ${ok ? 'PASS' : 'REJ'} | ${stages.join(' -> ')} | ${it.title.slice(0, 55)}`);
  }
  console.log(`>>> ${source.id}: accepted ${accepted}/${items.length}`);
}
