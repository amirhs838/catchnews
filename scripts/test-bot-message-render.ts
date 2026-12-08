// تست رندر پیام ربات با ترجمه فارسی — بدون دیتابیس و تلگرام واقعی
import { buildArticleMessage, digestEntryBlock, buildDigestMessage } from '../src/lib/news/telegram';

const article = {
  fingerprint: 'x',
  sourceId: 'oilprice',
  sourceName: 'OilPrice',
  sourceNameEn: 'OilPrice',
  sourceDomain: 'oilprice.com',
  titleOriginal: 'Iran-linked gas tankers attacked as US steps up blockade pressure',
  titlePersian: null,
  description: 'TWO US-sanctioned tankers linked to Iranian liquefied petroleum gas shipments were attacked in the Gulf of Oman, officials said.',
  url: 'https://example.com/a',
  canonicalUrl: 'https://example.com/a',
  language: 'en',
  publishedAtUtc: new Date().toISOString(),
} as never;

const persian = {
  titleFa: 'همزمان با افزایش فشار محاصره آمریکا، تانکرهای گاز مرتبط با ایران مورد حمله قرار گرفتند',
  leadFa: 'به گفته مقامات، دو نفتکش تحت تحریم آمریکا مرتبط با محموله‌های گاز مایع ایران در خلیج عمان مورد حمله قرار گرفتند.',
};

console.log('===== single message WITH persian =====');
console.log(buildArticleMessage(article, ['oil prices'], [], persian));

console.log('\n===== single message WITHOUT persian (fallback = English) =====');
console.log(buildArticleMessage(article, ['oil prices'], [], null));

console.log('\n===== digest block with persian =====');
const entry = { deliveryId: 1, article, keywords: ['oil prices'], evidence: [], persian };
console.log(digestEntryBlock(entry, 0));
const digest = buildDigestMessage([entry]);
console.log('digest keyboard rows:', digest.keyboard.inline_keyboard.length);
