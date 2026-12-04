// رکورد تستی نیوزروم برای بررسی جریان کامل
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

const SAMPLE_TEXT = `Oil prices settled higher on Tuesday as traders weighed a larger-than-expected draw in U.S. crude inventories against renewed talks on trade tariffs.

Brent crude futures rose 1.8%, or $1.24, to settle at $69.94 a barrel, while U.S. West Texas Intermediate (WTI) crude gained 1.9%, or $1.22, to settle at $66.65.

The American Petroleum Institute reported a draw of 4.3 million barrels in crude oil inventories for the week ended March 21, according to market sources, well above analyst expectations of a 1.1 million barrel draw.

"Inventory draws of this size signal firming demand as refineries ramp up run rates," said John Kilduff, partner at Again Capital in New York.

Industry stocks had fallen 1.9 million barrels in the prior week, per Reuters calculations. Refinery crude runs increased by 210,000 barrels per day in the latest week, utilization climbing to 87.1% of capacity.

Traders also monitored talks between U.S. and Chinese officials scheduled for later this week, which could ease tariff pressures that have weighed on global growth and fuel demand forecasts this year.

Meanwhile, OPEC+ is set to proceed with a planned output increase of 180,000 barrels per day in April, sources told Reuters, as the group continues its gradual unwinding of voluntary cuts.

"Market participants are balancing constructive inventory signals against macroeconomic uncertainty," said Desmond Chua of CMC Markets.

Analysts polled by Reuters expect U.S. energy firms to have produced crude at a weekly average of 13.5 million barrels per day, close to record highs.`;

async function main() {
  const id = `test-${Date.now()}`;
  const article = await db.article.create({
    data: {
      fingerprint: id,
      canonicalUrl: 'https://www.reuters.com/business/energy/oil-prices-rise-2025-test/',
      url: 'https://www.reuters.com/business/energy/oil-prices-rise-2025-test/',
      sourceId: 'reuters',
      sourceDomain: 'reuters.com',
      titleOriginal: 'Oil prices settle higher on surprise crude inventory draw',
      description: 'Brent crude rose 1.8% to $69.94 as U.S. crude stocks drew 4.3 million barrels; OPEC+ to proceed with April output hike of 180,000 bpd.',
      language: 'en',
      publishedAtUtc: new Date(Date.now() - 3 * 3600 * 1000),
      matchedKeywords: JSON.stringify(['Oil', 'gas']),
      discoveredByEngines: JSON.stringify(['bing']),
    },
  });
  const nw = await db.newsroomArticle.upsert({
    where: { articleId: article.id },
    create: {
      articleId: article.id,
      url: article.canonicalUrl,
      titleOriginal: article.titleOriginal,
      description: article.description,
      sourceId: 'reuters',
      sourceName: 'رویترز',
      sourceDomain: 'reuters.com',
      language: 'en',
      publishedAtUtc: article.publishedAtUtc,
      keywords: JSON.stringify(['Oil', 'gas']),
      approvedBy: '6650481592',
      status: 'approved',
    },
    update: {},
  });
  console.log('created newsroom test id =', nw.id);
  const ai = await db.aiSettings.findUnique({ where: { id: 1 } });
  console.log('ai configured:', Boolean(ai?.apiKey && ai?.modelId), ai?.modelId ?? '');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
