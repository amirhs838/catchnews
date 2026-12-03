// Compare freshness: Bing News RSS vs Google News RSS for foreign sources
const SITES = ['reuters.com', 'bloomberg.com', 'cnbc.com', 'wsj.com'];
const now = Date.now();

function show(label: string, items: { title: string; date: Date | null; link: string }[]) {
  console.log(`\n=== ${label}: ${items.length} items ===`);
  for (const it of items.slice(0, 6)) {
    const ageH = it.date ? ((now - it.date.getTime()) / 3600_000).toFixed(1) : '?';
    console.log(`  +${ageH}h ago | ${(it.date?.toISOString() ?? 'no-date').slice(0, 16)} | ${it.title.slice(0, 60)}`);
  }
}

for (const site of SITES) {
  // Bing News RSS (current implementation)
  const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(`site:${site} "oil"`)}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`;
  try {
    const r = await fetch(bingUrl, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      const t = m[1].match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] ?? '';
      const d = m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
      return { title: t.trim(), date: d ? new Date(d) : null, link: '' };
    });
    show(`BING ${site}`, items);
  } catch (e) { console.log(`BING ${site} ERROR: ${(e as Error).message}`); }

  // Google News RSS with when:2h
  const gUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:${site} "oil" when:2h`)}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const r = await fetch(gUrl, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      const t = m[1].match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] ?? '';
      const d = m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
      return { title: t.trim(), date: d ? new Date(d) : null, link: '' };
    });
    show(`GOOGLE ${site} (when:2h)`, items);
  } catch (e) { console.log(`GOOGLE ${site} ERROR: ${(e as Error).message}`); }
}
