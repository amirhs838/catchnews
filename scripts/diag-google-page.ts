// Test: fetch a Google News article page and extract the real publisher URL
const gUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:reuters.com "oil" when:6h`)}&hl=en-US&gl=US&ceid=US:en`;
const r = await fetch(gUrl, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
const xml = await r.text();
const links = [...xml.matchAll(/<link>([\s\S]*?)<\/link>/g)].map((m) => m[1].trim()).filter((l) => l.includes('/articles/'));
console.log(`items with /articles/ links: ${links.length}`);

// Try fetching the first 3 article pages
for (const link of links.slice(0, 3)) {
  try {
    const t0 = Date.now();
    const res = await fetch(link, {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    const html = await res.text();
    const ms = Date.now() - t0;
    // candidates: data-n-au attribute, c-wiz decode via URL in page, canonical link
    const cands = [
      html.match(/data-n-au="([^"]+)"/)?.[1],
      html.match(/href="(https:\/\/(?!news\.google|www\.google|accounts|policies|support)[^"]+)"/)?.[1],
      html.match(/"(https:\/\/www\.reuters\.com\/[^"]+)"/)?.[1],
      html.match(/"(https:\/\/www\.bloomberg\.com\/[^"]+)"/)?.[1],
    ].filter(Boolean);
    console.log(`\n[${ms}ms] ${res.status} ${link.slice(30, 80)}...`);
    console.log(`  final URL: ${res.url.slice(0, 100)}`);
    console.log(`  candidates: ${cands.slice(0, 2).map((c) => (c as string).slice(0, 90)).join(' | ') || 'NONE'}`);
  } catch (e) {
    console.log(`\nERROR ${link.slice(30, 80)}: ${(e as Error).message}`);
  }
}
