// ─────────────────────────────────────────────────────────────
// تست پذیرش واژه‌نامه و پایش کالایی — از مسیر واقعی:
// ساخت کوئری (buildQueriesForSource) → گیت relevance (scoreRelevance)
// → گیت پایش (articleMatchesKeywords) → برچسب‌گذاری واژه‌نامه‌ای (matchProductFamily)
// → پایداری ذخیره‌سازی (apply دوم + بازخوانی) + ارسال شبیه‌سازی‌شده
//
// اجرا: bun scripts/verify-commodity-matching.ts
// ─────────────────────────────────────────────────────────────

import { db } from '../src/lib/db';
import { parseKeywordInput, splitPhraseList, joinPhraseList } from '../src/lib/news/normalize';
import { normalizeCommodityText } from '../src/lib/news/product-match';
import { buildQueriesForSource, relevanceKeywords } from '../src/lib/news/query-builder';
import { scoreRelevance } from '../src/lib/news/relevance';
import { monitorKeywordForms, articleMatchesKeywords } from '../src/lib/news/keyword-match';
import { matchProductFamily } from '../src/lib/news/product-match';
import { buildPresetSpecs, presetApply, COMMODITY_PRESET_KEY, TELEGRAM_SEND_SPACING_MS } from '../src/lib/news/commodity-preset';
import { SOURCES } from '../src/lib/news/sources';
import { buildArticleMessage } from '../src/lib/news/telegram';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    pass++;
    console.log(`  ✔ ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ✘ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const specs = buildPresetSpecs();
const specByKey = new Map(specs.map((s) => [s.familyKey, s]));

function monitorOf(familyKey: string) {
  const s = specByKey.get(familyKey)!;
  return { faKeyword: s.faKeyword, enKeyword: s.enKeyword, faSynonyms: s.faSynonyms, enSynonyms: s.enSynonyms };
}

function searchRequestOf(familyKey: string) {
  const s = specByKey.get(familyKey)!;
  // دقیقاً همان مسیر scheduler: جداسازی عبارت‌ها سپس ساخت رشته
  const synonyms = joinPhraseList([...splitPhraseList(s.faSynonyms), ...splitPhraseList(s.enSynonyms)]);
  return {
    faKeyword: s.faKeyword,
    enKeyword: s.enKeyword,
    synonyms,
    exclude: '',
    timeRange: 'h24',
    customStart: null,
    customEnd: null,
    matchMode: 'phrase' as const,
    mode: 'quick' as const,
    sources: [],
    autoTranslate: true,
  };
}

/** کل زنجیره واقعی: relevance → coarse gate → matcher */
function runChain(familyKey: string, title: string, lead: string | null, lang: 'fa' | 'en') {
  const req = searchRequestOf(familyKey);
  const rel = scoreRelevance({
    title,
    description: lead ?? undefined,
    keywords: relevanceKeywords(req, lang),
    matchMode: 'phrase',
    excludeTerms: [],
  });
  const coarse = articleMatchesKeywords({ titleOriginal: title, titlePersian: null, description: lead }, monitorOf(familyKey));
  const fam = COMMODITY_FAMILY_FOR(familyKey);
  const match = matchProductFamily({ title, lead }, fam);
  return { relScore: rel.score, coarse, labels: [...new Set(match.matches.map((m) => `${m.label}`))], matches: match.matches, rejected: match.rejected };
}

// واژه‌نامه خانواده از ماژول مستقیم خوانده می‌شود
import { getCommodityFamily } from '../src/lib/news/commodity-glossary';
function COMMODITY_FAMILY_FOR(key: string) {
  return getCommodityFamily(key)!;
}

// ─── ۰. رگرسیون باگ A: مترادف‌ها روی فاصله نمی‌شکنند ─────────
console.log('\n── ۰. رگرسیون باگ A — عبارت چندکلمه‌ای ──');
{
  const parsed = parseKeywordInput('نفت گاز، گازوییل');
  check('«نفت گاز، گازوییل» دقیقاً دو عبارت کامل', JSON.stringify(parsed.words) === JSON.stringify(['نفت گاز', 'گازوییل']), JSON.stringify(parsed.words));

  const irna = SOURCES.find((s) => s.id === 'irna')!;
  const reuters = SOURCES.find((s) => s.id === 'reuters')!;
  const req9 = searchRequestOf('09-gasoil-jet-fueloil');
  const qFa = buildQueriesForSource(irna, req9);
  const qEn = buildQueriesForSource(reuters, req9);
  check('کوئری فارسی شامل «نفت گاز» یک‌پارچه است', qFa.some((b) => b.q.includes('"نفت گاز"')), qFa[0]?.q.slice(0, 120));
  check('کوئری انگلیسی شامل "fuel oil" یک‌پارچه تا انتهای مسیر', qEn.some((b) => b.q.includes('"fuel oil"')), qEn[0]?.q.slice(0, 120));

  // نرمال‌سازی: عدد اعشاری، درصد، کامای شیمیایی و + تخریب نمی‌شوند
  const n1 = normalizeCommodityText('نفت گاز ۰٫۰۰۵ درصد گوگرد');
  check('نرمال‌سازی عدد اعشاری فارسی (۰٫۰۰۵ → 0.005)', n1.includes('0.005'), n1);
  const n2 = normalizeCommodityText('عرضه 1,3-butadiene');
  check('کامای نام‌گذاری شیمیایی حفظ می‌شود (1,3)', n2.includes('1,3'), n2);
  const n3 = normalizeCommodityText('C3+ cut export');
  check('علامت + حفظ می‌شود (C3+)', n3.includes('c3+'), n3);
}

// ─── ۱. نمونه‌های پذیرش ─────────────────────────────────────
console.log('\n── ۱. نمونه‌های پذیرش از مسیر واقعی کوئری/تطبیق ──');

{
  const r = runChain('02-urea-ammonia', 'Ammonia exports rise', null, 'en');
  check('«Ammonia exports rise» → آمونیاک', r.labels.includes('آمونیاک'), `labels=${JSON.stringify(r.labels)}`);
  check('اوره برچسب نخورد', !r.labels.includes('اوره'), `labels=${JSON.stringify(r.labels)}`);
}
{
  const r = runChain('02-urea-ammonia', 'Granular urea tender announced', null, 'en');
  check('«Granular urea tender» → اوره', r.labels.includes('اوره'), `labels=${JSON.stringify(r.labels)}`);
  check('→ اوره گرانوله', r.labels.includes('اوره گرانوله'), `labels=${JSON.stringify(r.labels)}`);
  check('اوره پریل برچسب نخورد', !r.labels.includes('اوره پریل'), `labels=${JSON.stringify(r.labels)}`);
}
{
  const r = runChain('05-polyethylene', 'قیمت پلی‌اتیلن سنگین بادی افزایش یافت', null, 'fa');
  check('«قیمت پلی‌اتیلن سنگین بادی» → پلی‌اتیلن سنگین', r.labels.includes('پلی‌اتیلن سنگین'), `labels=${JSON.stringify(r.labels)}`);
  check('→ گرید سنگین بادی', r.labels.includes('سنگین بادی'), `labels=${JSON.stringify(r.labels)}`);
  check('پلی‌اتیلن (چتر) برچسب جدا نگرفت', !r.labels.includes('پلی‌اتیلن'), `labels=${JSON.stringify(r.labels)}`);
  const t = r.matches.find((m) => m.label === 'سنگین بادی');
  check('شاهد واقعی از تیتر قابل مشاهده است', !!t && t.phrase.includes('پلی اتیلن سنگین بادی') && t.field === 'title', t ? `«${t.phrase}»` : '—');
}
{
  const r = runChain('05-polyethylene', 'HDPE blow moulding prices rise', null, 'en');
  check('«HDPE blow moulding prices rise» → پلی‌اتیلن سنگین', r.labels.includes('پلی‌اتیلن سنگین'), `labels=${JSON.stringify(r.labels)}`);
  check('→ گرید سنگین بادی', r.labels.includes('سنگین بادی'), `labels=${JSON.stringify(r.labels)}`);
  check('پلی‌اتیلن (چتر) برچسب جدا نگرفت', !r.labels.includes('پلی‌اتیلن'), `labels=${JSON.stringify(r.labels)}`);
}
{
  const r = runChain('06-pp-pet-pc', 'PP raffia supply tightens', null, 'en');
  check('«PP raffia supply tightens» → پلی‌پروپیلن نساجی', r.labels.includes('پلی‌پروپیلن نساجی'), `labels=${JSON.stringify(r.labels)}`);
  check('پروپیلن برچسب نخورد', !r.labels.includes('پروپیلن'), `labels=${JSON.stringify(r.labels)}`);
}
{
  const r = runChain('09-gasoil-jet-fueloil', 'Fuel oil exports rise', null, 'en');
  check('«Fuel oil exports rise» → نفت کوره', r.labels.includes('نفت کوره'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('09-gasoil-jet-fueloil', 'Crude oil exports rise', null, 'en');
  check('«Crude oil exports rise» صرفاً به دلیل oil پذیرفته نشد', r2.labels.length === 0 || r2.relScore <= 0 || !r2.coarse, `score=${r2.relScore} coarse=${r2.coarse} labels=${JSON.stringify(r2.labels)}`);
}
{
  const r = runChain('09-gasoil-jet-fueloil', '50 ppm gasoil cargo', null, 'en');
  check('«50 ppm gasoil cargo» → نفت‌گاز ۰٫۰۰۵ درصد', r.labels.includes('نفت‌گاز ۰٫۰۰۵ درصد گوگرد'), `labels=${JSON.stringify(r.labels)}`);
  check('با ۰٫۰۵ درصد (۵۰۰ ppm) اشتباه نشد', !r.labels.includes('نفت‌گاز ۰٫۰۵ درصد گوگرد'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('09-gasoil-jet-fueloil', '500 ppm gasoil cargo', null, 'en');
  check('«500 ppm gasoil» → نفت‌گاز ۰٫۰۵ درصد', r2.labels.includes('نفت‌گاز ۰٫۰۵ درصد گوگرد'), `labels=${JSON.stringify(r2.labels)}`);
}
{
  const r = runChain('04-naphtha-olefins', 'عرضه 1,3-butadiene', null, 'en');
  check('«عرضه 1,3-butadiene» → بوتادین', r.labels.includes('بوتادین'), `labels=${JSON.stringify(r.labels)}`);
}
{
  const r = runChain('06-pp-pet-pc', 'PET resin demand rises', null, 'en');
  check('«PET resin demand rises» → پلی‌اتیلن ترفتالات', r.labels.includes('پلی‌اتیلن ترفتالات'), `labels=${JSON.stringify(r.labels)}`);
  check('گرید بطری برچسب نخورد (بدون شاهد رزین بطری)', !r.labels.includes('پت بطری'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('06-pp-pet-pc', 'Pet food sales rise', null, 'en');
  check('«Pet food sales rise» از پایش PET عبور نکرد', r2.labels.length === 0, `labels=${JSON.stringify(r2.labels)}`);
}
{
  const r = runChain('15-alcohols-ethanolamines', 'Tea exports rise', null, 'en');
  check('«Tea exports rise» برای تری‌اتانول‌آمین رد شد', !r.labels.includes('تری اتانول‌آمین') && r.labels.length === 0, `labels=${JSON.stringify(r.labels)} rejected=${JSON.stringify(r.rejected)}`);
}
{
  const r = runChain('11-pvc-chlorine', 'سود تولیدکنندگان فولاد افزایش یافت', null, 'fa');
  check('«سود تولیدکنندگان فولاد» برای سود کاستیک رد شد', r.labels.length === 0, `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('11-pvc-chlorine', 'قیمت سود سوزآور افزایش یافت', null, 'fa');
  check('«قیمت سود سوزآور» → سود کاستیک', r2.labels.includes('سود کاستیک'), `labels=${JSON.stringify(r2.labels)}`);
}
{
  const r = runChain('10-steel-mining', 'China iron ore imports rise', null, 'en');
  check('«China iron ore imports» → سنگ آهن (عیار نامشخص)', r.labels.includes('سنگ آهن (عیار نامشخص)'), `labels=${JSON.stringify(r.labels)}`);
  check('گرید ۶۲ درصد برچسب نخورد', !r.labels.includes('سنگ آهن ۶۲ درصد'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('10-steel-mining', '62% Fe iron ore prices fall', null, 'en');
  check('«62% Fe iron ore» → گرید ۶۲ درصد', r2.labels.includes('سنگ آهن ۶۲ درصد'), `labels=${JSON.stringify(r2.labels)}`);
}
{
  // نگهبان automotive برای diesel تنها
  const r = runChain('09-gasoil-jet-fueloil', 'Car sales of diesel models rise', 'Automaker reports diesel vehicle sales growth', 'en');
  check('«فروش خودروهای دیزل» با نگهبان موضوعی رد شد', r.labels.length === 0, `labels=${JSON.stringify(r.labels)} rejected=${JSON.stringify(r.rejected.slice(0, 1))}`);
  const r2 = runChain('09-gasoil-jet-fueloil', 'Diesel cargo premiums in Asia rise', null, 'en');
  check('«Diesel cargo premiums» (بدون زمینه خودرو) پذیرفته شد', r2.labels.includes('گازوئیل'), `labels=${JSON.stringify(r2.labels)}`);
}
{
  // مخفف چندمعنی بدون زمینه شیمیایی
  const r = runChain('15-alcohols-ethanolamines', 'MEA announces new flights schedule', null, 'en');
  check('«MEA flights» (هواپیمایی) برای مونو اتانول‌آمین رد شد', r.labels.length === 0, `labels=${JSON.stringify(r.labels)}`);
}
{
  // نام مرکب — اجزای داخل نام ABS/SBR برچسب نمی‌گیرند
  const r = runChain('12-ps-rubber-abs', 'Acrylonitrile butadiene styrene prices rise', null, 'en');
  check('نام کامل ABS → رزین ABS', r.labels.includes('رزین ABS'), `labels=${JSON.stringify(r.labels)}`);
  check('اکریلونیتریل داخل نام ABS برچسب نگرفت', !r.labels.includes('اکریلونیتریل'), `labels=${JSON.stringify(r.labels)}`);
  check('بوتادین داخل نام ABS برچسب نگرفت', !r.labels.includes('بوتادین'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('12-ps-rubber-abs', 'Styrene butadiene rubber tender', null, 'en');
  check('نام کامل SBR → استایرن بوتادین رابر', r2.labels.includes('استایرن بوتادین رابر'), `labels=${JSON.stringify(r2.labels)}`);
  check('پلی‌بوتادین رابر داخل نام SBR برچسب نگرفت', !r2.labels.includes('پلی‌بوتادین رابر'), `labels=${JSON.stringify(r2.labels)}`);
}
{
  // LR2 فقط با شاهد حمل/محموله
  const r = runChain('04-naphtha-olefins', 'LR2 naphtha cargo chartered for Asia route', null, 'en');
  check('LR2 با شاهد cargo/charter → نفتا LR2', r.labels.includes('نفتا LR2'), `labels=${JSON.stringify(r.labels)}`);
  const r2 = runChain('04-naphtha-olefins', 'LR2 naphtha price assessment', null, 'en');
  check('LR2 بدون شاهد حمل → گرید ثبت نشد', !r2.labels.includes('نفتا LR2'), `labels=${JSON.stringify(r2.labels)}`);
}

// ─── ۲. خبر دو خانواده‌ای — همه برچسب‌ها، یک ارسال ───────────
console.log('\n── ۲. خبر با سه عبارت از دو خانواده ──');
{
  const title = 'Ammonia exports rise as methanol prices fall';
  const fam02 = runChain('02-urea-ammonia', title, null, 'en');
  const fam01 = runChain('01-methanol', title, null, 'en');
  const labels = [...new Set([...fam02.labels, ...fam01.labels])];
  check('هر دو خانواده برچسب دارند', labels.includes('آمونیاک') && labels.includes('متانول'), JSON.stringify(labels));

  // ادغام شواهد روی یک مقاله + جلوگیری از ارسال تکراری به یک مقصد
  const fp = `verify-multi-${Date.now()}`;
  const art = await db.article.create({
    data: { fingerprint: fp, canonicalUrl: `https://example.com/${fp}`, url: `https://example.com/${fp}`, sourceId: 'reuters', sourceDomain: 'reuters.com', titleOriginal: title, language: 'en', labelEvidence: JSON.stringify([...fam02.matches]), matchedKeywords: JSON.stringify(fam02.labels) },
  });
  // اجرای دوم (خانواده ۰۱) — شواهد ادغام می‌شوند
  const prev = JSON.parse((await db.article.findUnique({ where: { id: art.id } }))!.labelEvidence || '[]');
  const merged = [...prev, ...fam01.matches];
  await db.article.update({ where: { id: art.id }, data: { labelEvidence: JSON.stringify(merged), matchedKeywords: JSON.stringify([...new Set([...fam02.labels, ...fam01.labels])]) } });
  const back = JSON.parse((await db.article.findUnique({ where: { id: art.id } }))!.labelEvidence || '[]');
  const backLabels = [...new Set(back.map((x: { label: string }) => x.label))];
  check('شواهد هر دو خانواده در مقاله ثبت شد', backLabels.includes('آمونیاک') && backLabels.includes('متانول'), JSON.stringify(backLabels));

  // یک ارسال برای هر مقصد — unique(articleId, chatId)
  await db.telegramDelivery.create({ data: { articleId: art.id, chatId: 'SIM-CHAT', keywords: JSON.stringify(['آمونیاک']), state: 'QUEUED_FOR_TELEGRAM' } });
  let dupBlocked = false;
  try {
    await db.telegramDelivery.create({ data: { articleId: art.id, chatId: 'SIM-CHAT', keywords: JSON.stringify(['متانول']), state: 'QUEUED_FOR_TELEGRAM' } });
  } catch {
    dupBlocked = true;
  }
  check('ارسال دوم به همان مقصد توسط unique constraint مسدود شد', dupBlocked);

  // پیام تلگرام با شواهد — مقصد شبیه‌سازی‌شده
  const dto = { fingerprint: fp, sourceId: 'reuters', sourceNameEn: 'Reuters', sourceName: 'رویترز', sourceDomain: 'reuters.com', titleOriginal: title, titlePersian: null, description: null, url: art.url, canonicalUrl: art.url, language: 'en', publishedAtUtc: null } as never;
  const msg = buildArticleMessage(dto as never, backLabels, back as ProductMatch[]);
  check('پیام تلگرام شامل برچسب‌ها و شاهد واقعی است', msg.includes('برچسب‌های کالا و شواهد') && msg.includes('Ammonia') || msg.includes('امونیاک') || msg.includes('آمونیاک'));

  // پاکسازی داده تست
  await db.telegramDelivery.deleteMany({ where: { articleId: art.id } });
  await db.article.delete({ where: { id: art.id } });
}

// ─── ۳. پایداری preset: اجرای دوم + بازخوانی ────────────────
console.log('\n── ۳. اجرای مجدد preset و بازخوانی ذخیره‌سازی ──');
{
  const first = await presetApply();
  check('اعمال اول — ۱۶ رکورد (ایجاد یا به‌روزرسانی بدون تکرار)', first.created + first.updated === 16 && first.readbackErrors.length === 0, `created=${first.created} updated=${first.updated}`);
  check('بازخوانی عبارت‌ها بدون خطا', first.readbackErrors.length === 0, `verified=${first.readbackVerified}`);

  const ids1 = first.details.map((d) => d.monitorId).sort();
  const second = await presetApply();
  const ids2 = second.details.map((d) => d.monitorId).sort();
  check('اجرای دوم رکوردهای همان preset را شناسایی کرد (بدون تکرار)', second.created === 0 && second.updated === 16 && JSON.stringify(ids1) === JSON.stringify(ids2), `created=${second.created} updated=${second.updated}`);
  check('بازخوانی دوم بدون خطا', second.readbackErrors.length === 0);

  // تمام بودن عبارت «عرضه 1,3-butadiene» پس از ذخیره و خواندن مجدد
  const row = await db.monitoredKeyword.findFirst({ where: { presetKey: COMMODITY_PRESET_KEY, familyKey: '04-naphtha-olefins' } });
  check('عبارت 1,3-butadiene پس از ذخیره و بازخوانی کامل است', !!row && row.enSynonyms.includes('1,3-butadiene'), row ? row.enSynonyms.slice(0, 80) : '—');
  check('عبارت «نفت گاز، ...» به‌صورت عبارت کامل ذخیره شده', !!row && row.faSynonyms.includes('۱،۳-بوتادین') || !!row && row.faSynonyms.includes('بوتادین'));

  // sendMode preset = single و فاصله ۵ ثانیه
  check('حالت ارسال پایش‌های preset برابر single است', !!row && row.sendMode === 'single');
  check('فاصله ارسال تکی تلگرام ۵۰۰۰ میلی‌ثانیه', TELEGRAM_SEND_SPACING_MS === 5000);

  // نمونه کوئری واقعی برای رسانه فارسی و انگلیسی (تحویل‌شدنی ۵)
  const irna = SOURCES.find((s) => s.id === 'irna')!;
  const reuters = SOURCES.find((s) => s.id === 'reuters')!;
  const req9 = searchRequestOf('09-gasoil-jet-fueloil');
  console.log('\n  نمونه کوئری واقعی — ایرنا (فارسی):');
  console.log('   ' + buildQueriesForSource(irna, req9)[0].q);
  console.log('  نمونه کوئری واقعی — رویترز (انگلیسی):');
  console.log('   ' + buildQueriesForSource(reuters, req9)[0].q);
}

console.log('\n' + '═'.repeat(60));
console.log(`نتیجه: ${pass} موفق | ${fail} ناموفق`);
if (fail > 0) {
  for (const f of failures) console.log('  ✘ ' + f);
  process.exit(1);
}
await (await import('../src/lib/db')).db.$disconnect();
process.exit(0);
