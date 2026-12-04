// Test decoding Google News redirect URLs to real publisher URLs
function b64urlDecode(s: string): Buffer {
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  return Buffer.from(b, 'base64');
}

/** Extract publisher URL from Google News RSS article id (CBMi... protobuf) */
function decodeGoogleNewsUrl(id: string): string | null {
  try {
    const buf = b64urlDecode(id);
    const s = buf.toString('latin1');
    // URLs appear as protobuf strings — find http(s):// sequences
    const m = s.match(/https?:\/\/[\x20-\x7e]{10,}/);
    if (m) return m[0].replace(/[\x00-\x1f].*$/, '').trim();
    return null;
  } catch { return null; }
}

const gUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:reuters.com "oil" when:24h`)}&hl=en-US&gl=US&ceid=US:en`;
const r = await fetch(gUrl, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
const xml = await r.text();
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
  const link = m[1].match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? '';
  const source = m[1].match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1]?.trim() ?? '';
  return { link, source };
});

console.log(`items: ${items.length}`);
let ok = 0, fail = 0;
for (const it of items.slice(0, 12)) {
  const id = it.link.match(/\/articles\/([^?]+)/)?.[1] ?? '';
  const decoded = decodeGoogleNewsUrl(id);
  const kind = id.startsWith('CBMi') ? 'CBMi' : id.slice(0, 6);
  if (decoded && !decoded.includes('news.google.com')) { ok++; console.log(`OK   [${kind}] ${decoded.slice(0, 110)}`); }
  else { fail++; console.log(`FAIL [${kind}] link=${it.link.slice(0, 90)}`); }
}
console.log(`\ndecoded ok=${ok} fail=${fail}`);
