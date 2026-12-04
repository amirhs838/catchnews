// Test freshness: Bing News RSS plain keyword (no site:) vs site-restricted
async function feed(url: string) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const t = m[1].match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] ?? '';
    const d = m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    const l = m[1].match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? '';
    return { t: t.trim(), d: d ? new Date(d) : null, l };
  });
}
const now = Date.now();
function ages(items: { t: string; d: Date | null; l: string }[], label: string) {
  console.log(`\n=== ${label} (${items.length}) ===`);
  for (const it of items.slice(0, 8)) {
    const ageH = it.d ? ((now - it.d.getTime()) / 3600_000).toFixed(1) : '?';
    const dom = it.l.match(/url=(https?:\/\/([^/\/&]+))/)?.[2] ?? '';
    console.log(`  +${ageH}h | ${dom.slice(0, 28).padEnd(28)} | ${it.t.slice(0, 55)}`);
  }
}
const plain = await feed(`https://www.bing.com/news/search?q=${encodeURIComponent('"oil"')}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`);
ages(plain, 'BING plain "oil" (no site:)');
const gas = await feed(`https://www.bing.com/news/search?q=${encodeURIComponent('"natural gas"')}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`);
ages(gas, 'BING plain "natural gas" (no site:)');
