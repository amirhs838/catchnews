import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  const cmd = `cd /home/debian/catchnews && cat > /tmp/nw-test-insert.ts << 'INNER'
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
(async () => {
  const c = await db.article.create({ data: {
    fingerprint: "prod-test-" + Date.now(),
    canonicalUrl: "https://www.reuters.com/business/energy/prod-test-oil-check/",
    url: "https://www.reuters.com/business/energy/prod-test-oil-check/",
    sourceId: "reuters", sourceDomain: "reuters.com",
    titleOriginal: "PROD-TEST: Oil prices settle higher on surprise crude inventory draw",
    description: "Brent crude rose 1.8% to $69.94 as U.S. crude stocks drew 4.3 million barrels; OPEC+ to proceed with April output hike.",
    language: "en", publishedAtUtc: new Date(Date.now() - 3*3600*1000),
    matchedKeywords: JSON.stringify(["Oil"]), discoveredByEngines: JSON.stringify(["bing"]),
  }});
  const nw = await db.newsroomArticle.create({ data: {
    articleId: c.id, url: c.canonicalUrl, titleOriginal: c.titleOriginal, description: c.description,
    sourceId: "reuters", sourceName: "رویترز", sourceDomain: "reuters.com", language: "en",
    publishedAtUtc: c.publishedAtUtc, keywords: JSON.stringify(["Oil"]), approvedBy: "6650481592", status: "approved",
  }});
  console.log("INSERTED newsroom id=" + nw.id);
  await db.\\$disconnect();
})().catch((e) => { console.error("ERR " + e.message); process.exit(1); });
INNER
$HOME/.bun/bin/bun /tmp/nw-test-insert.ts 2>&1 | tail -2`;
  conn.exec(cmd, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
