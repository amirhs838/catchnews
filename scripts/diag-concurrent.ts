// Test: concurrent Bing RSS fetches — does Bing throttle parallel requests?
import { fetchRssFeed } from '../src/lib/news/rss';

const SITES = ['reuters.com', 'bloomberg.com', 'cnbc.com', 'cnn.com', 'wsj.com'];

for (let round = 1; round <= 3; round++) {
  const t0 = Date.now();
  const results = await Promise.all(
    SITES.map(async (site) => {
      const q = `site:${site} "oil"`;
      const url = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&qft=sortbydate%3D%221%22&format=rss&setmkt=en-US`;
      const t1 = Date.now();
      const items = await fetchRssFeed(url, 8000);
      return { site, count: items.length, ms: Date.now() - t1 };
    }),
  );
  console.log(`round ${round} (${Date.now() - t0}ms):`, results.map((r) => `${r.site}=${r.count}(${r.ms}ms)`).join('  '));
  await new Promise((r) => setTimeout(r, 1500));
}
