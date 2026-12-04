// Test news-sitemap fetch for several outlets (RSS-independent path)
import { fetchNewsSitemap } from '../src/lib/news/rss';

const SITES = ['reuters.com', 'wsj.com', 'cnbc.com', 'economictimes.indiatimes.com', 'irna.ir', 'shana.ir'];
const now = Date.now();
for (const site of SITES) {
  const t0 = Date.now();
  try {
    const items = await fetchNewsSitemap(site, 9000);
    const ms = Date.now() - t0;
    const withDate = items.filter((i) => i.date).length;
    const freshest = items
      .filter((i) => i.date)
      .sort((a, b) => (b.date!.utc?.getTime() ?? 0) - (a.date!.utc?.getTime() ?? 0))[0];
    const ageH = freshest ? ((now - freshest.date!.utc!.getTime()) / 3600_000).toFixed(1) : '?';
    console.log(`${site.padEnd(30)} ${String(ms).padStart(6)}ms  items=${String(items.length).padStart(3)} withDate=${String(withDate).padStart(3)}  freshest=${ageH}h ago :: ${(freshest?.title ?? '').slice(0, 50)}`);
  } catch (e) {
    console.log(`${site} ERROR ${(e as Error).message}`);
  }
}
