// تست محلی getBotPersian — زنجیره ترجمه + کش
import { getBotPersian } from '../src/lib/news/bot-translate';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main() {
  const t0 = Date.now();
  const p1 = await getBotPersian({
    id: 999901,
    language: 'en',
    titleOriginal: 'Iran-linked gas tankers attacked as US steps up blockade pressure',
    description: 'TWO US-sanctioned tankers linked to Iranian liquefied petroleum gas shipments were attacked in the Gulf of Oman, officials said.',
  });
  console.log('=== first call (fresh) ===', Date.now() - t0, 'ms');
  console.log(JSON.stringify(p1, null, 1));

  const t1 = Date.now();
  const p2 = await getBotPersian({
    id: 999901,
    language: 'en',
    titleOriginal: 'Iran-linked gas tankers attacked as US steps up blockade pressure',
    description: 'TWO US-sanctioned tankers linked to Iranian liquefied petroleum gas shipments were attacked in the Gulf of Oman, officials said.',
  });
  console.log('=== second call (cache) ===', Date.now() - t1, 'ms');
  console.log(JSON.stringify(p2, null, 1));

  // fa source → null
  const p3 = await getBotPersian({ id: 999902, language: 'fa', titleOriginal: 'قیمت نفت امروز', description: null });
  console.log('=== fa source (must be null) ===', p3);

  // verify cache row
  const rows = await db.$queryRawUnsafe<unknown[]>(`SELECT * FROM BotTranslationCache WHERE articleId = 999901`);
  console.log('=== cache rows ===', JSON.stringify(rows, null, 1));

  await db.$executeRawUnsafe(`DELETE FROM BotTranslationCache WHERE articleId = 999901`);
  console.log('cleanup done');
}

main().catch((e) => { console.error('FAIL:', e); process.exit(1); }).finally(() => db.$disconnect());
