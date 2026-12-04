import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

const SAMPLE = `Oil prices settled higher on Tuesday as traders weighed a larger-than-expected draw in U.S. crude inventories against renewed trade talks. Brent crude futures rose 1.8 percent, or 1.24 dollars, to settle at 69.94 dollars a barrel, while U.S. West Texas Intermediate crude gained 1.9 percent to settle at 66.65 dollars. The American Petroleum Institute reported a draw of 4.3 million barrels in crude oil inventories for the week, well above analyst expectations of a 1.1 million barrel draw. Refinery crude runs increased by 210,000 barrels per day in the latest week, utilization climbing to 87.1 percent of capacity. Meanwhile, OPEC+ is set to proceed with a planned output increase of 180,000 barrels per day in April, sources told Reuters, as the group continues its gradual unwinding of voluntary cuts. Analysts expect U.S. energy firms to have produced crude at a weekly average of 13.5 million barrels per day, close to record highs.`;

(async () => {
  const c = await db.article.create({
    data: {
      fingerprint: 'prod-test-' + Date.now(),
      canonicalUrl: 'https://www.reuters.com/business/energy/prod-test-oil-check/',
      url: 'https://www.reuters.com/business/energy/prod-test-oil-check/',
      sourceId: 'reuters',
      sourceDomain: 'reuters.com',
      titleOriginal: 'PROD-TEST: Oil prices settle higher on surprise crude inventory draw',
      description: 'Brent crude rose 1.8% to $69.94 as U.S. crude stocks drew 4.3 million barrels; OPEC+ to proceed with April output hike.',
      language: 'en',
      publishedAtUtc: new Date(Date.now() - 3 * 3600 * 1000),
      matchedKeywords: JSON.stringify(['Oil']),
      discoveredByEngines: JSON.stringify(['bing']),
    },
  });
  const nw = await db.newsroomArticle.create({
    data: {
      articleId: c.id,
      url: c.canonicalUrl,
      titleOriginal: c.titleOriginal,
      description: c.description,
      sourceId: 'reuters',
      sourceName: 'رویترز',
      sourceDomain: 'reuters.com',
      language: 'en',
      publishedAtUtc: c.publishedAtUtc,
      keywords: JSON.stringify(['Oil']),
      approvedBy: '6650481592',
      status: 'approved',
    },
  });
  // ثبت متن کامل هم برای تست مرحله بعدی
  await db.newsroomArticle.update({ where: { id: nw.id }, data: { fullText: SAMPLE, textSubmittedAt: new Date(), status: 'text_submitted' } });
  console.log('INSERTED newsroom id=' + nw.id);
  await db.$disconnect();
})().catch((e) => {
  console.error('ERR ' + e.message);
  process.exit(1);
});
