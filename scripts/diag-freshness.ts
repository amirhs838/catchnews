// Freshness survey: Bing RSS newest item age per foreign source (mimics VPS query builder)
import { SOURCE_BY_ID } from '../src/lib/news/sources';
import { fetchRssFeed } from '../src/lib/news/rss';

const foreign = [...SOURCE_BY_ID.values()].filter((s) => s.language === 'en');
const KW = process.argv[2] || 'oil';
const now = Date.now();

const rows = await Promise.all(
  foreign.map(async (s) => {
    const q = `site:${s.domain} "${KW}"`;
    const url = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`;
    const t0 = Date.now();
    const items = await fetchRssFeed(url, 10000);
    const withDates = items.filter((i) => i.date?.utc);
    const newest = withDates.sort((a, b) => (b.date!.utc!.getTime()) - (a.date!.utc!.getTime()))[0];
    const ageH = newest ? ((now - newest.date!.utc!.getTime()) / 3600_000).toFixed(1) : '-';
    return { id: s.id, items: items.length, dated: withDates.length, newestAgeH: ageH, ms: Date.now() - t0, title: newest?.title.slice(0, 50) ?? '-' };
  }),
);

for (const r of rows.sort((a, b) => parseFloat(a.newestAgeH) - parseFloat(b.newestAgeH))) {
  console.log(`${r.id.padEnd(15)} items:${String(r.items).padStart(2)} dated:${String(r.dated).padStart(2)} newestAge:${r.newestAgeH.padStart(6)}h  ${r.title}`);
}
console.log(`\nkeyword="${KW}"  total=${rows.length} sources  total items=${rows.reduce((a, b) => a + b.items, 0)}`);
