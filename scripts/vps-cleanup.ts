import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
(async () => {
  await db.newsroomArticle.deleteMany({});
  await db.article.deleteMany({ where: { fingerprint: { startsWith: 'prod-test-' } } });
  const c = await db.newsroomArticle.count();
  console.log('CLEANED — remaining newsroom rows: ' + c);
  await db.$disconnect();
})().catch((e) => { console.error('ERR ' + e.message); process.exit(1); });
