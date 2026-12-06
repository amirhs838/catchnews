// ─────────────────────────────────────────────────────────────
// تأیید گسترش کلیدواژه‌های پتروتایمز — نمونه‌های پذیرش از ساخت کوئری
// تا پذیرش نهایی (بدون دیتابیس — موتورهای تطبیق خالص‌اند)
// اجرا: bun scripts/verify-topics-expansion.ts
// ─────────────────────────────────────────────────────────────

import { getCommodityFamily } from '../src/lib/news/commodity-glossary';
import { matchProductFamily } from '../src/lib/news/product-match';
import { TOPIC_FAMILIES, getTopicFamily } from '../src/lib/news/topic-glossary';
import { matchTopics } from '../src/lib/news/topic-match';
import { buildQueriesForSource, type BuiltQuery } from '../src/lib/news/query-builder';
import { SOURCES, type SourceDef } from '../src/lib/news/sources';

let pass = 0;
let fail = 0;

function ok(name: string, cond: boolean, detail: string) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name}\n      ${detail}`);
  }
}

function faSource(): SourceDef {
  return SOURCES.find((s) => s.language === 'fa')!;
}
function enSource(): SourceDef {
  return SOURCES.find((s) => s.language === 'en')!;
}

function topicMatch(topicFamilyKey: string, title: string, lead?: string, titleAlt?: string) {
  const fam = getTopicFamily(topicFamilyKey)!;
  return matchTopics({ title, lead, titleAlt }, fam);
}

function commodityMatch(familyKey: string, title: string, lead?: string) {
  const fam = getCommodityFamily(familyKey)!;
  return matchProductFamily({ title, lead }, fam);
}

function labels(res: { matches: { label: string }[] }): string[] {
  return res.matches.map((m) => m.label);
}

// ─── ۰) نمونه کوئری واقعی فارسی و انگلیسی (پایش A) ──────────
console.log('═'.repeat(72));
console.log('۰) نمونه کوئری واقعی (پایش A ـ بازار نفت خام و اوپک) از مسیر buildQueriesForSource');
{
  const req = {
    faKeyword: 'نفت خام',
    enKeyword: 'crude oil',
    synonyms: 'نفت برنت, قیمت برنت, نفت وست تگزاس, نفت سنگین, نفت سبک, تولید نفت, موجودی نفت خام, ذخایر نفت, اوپک, اوپک پلاس, اوپک‌پلاس, اوپک+, Brent crude, Brent oil prices, West Texas Intermediate, WTI crude, WTI futures, heavy crude, light crude, oil production, oil output, crude inventories, oil inventories, OPEC, OPEC+, OPEC Plus',
    exclude: 'فوتبال,صهیونیستی,صهیونیست,اسرائیل,بازیکن',
    timeRange: 'h24',
    customStart: null,
    customEnd: null,
    matchMode: 'phrase' as const,
    mode: 'quick' as const,
    sources: [],
    autoTranslate: false,
  };
  const faQueries: BuiltQuery[] = buildQueriesForSource(faSource(), req);
  const enQueries: BuiltQuery[] = buildQueriesForSource(enSource(), req);
  console.log(`  رسانه فارسی (${faSource().id}) — ${faQueries.length} کوئری:`);
  console.log(`    ${faQueries[0].q}`);
  console.log(`  رسانه انگلیسی (${enSource().id}) — ${enQueries.length} کوئری:`);
  console.log(`    ${enQueries[0].q}`);
  ok('کوئری فارسی چندکلمه‌ای کامل می‌ماند (نفت خام بدون شکست)', faQueries[0].q.includes('"نفت خام"'), faQueries[0].q);
  ok('کوئری فارسی مستثنی‌های سردبیر را دارد', faQueries[0].q.includes('-"فوتبال"'), faQueries[0].q);
  ok('عبارت OPEC+ بدون آسیب در کوئری انگلیسی', enQueries.some((q) => q.q.includes('"OPEC+"')), enQueries[0].q);
}

// ─── ۱) OPEC+ extends production targets ────────────────────
console.log('═'.repeat(72));
console.log('۱) «OPEC+ extends production targets» ← اوپک‌پلاس؛ بدون نیاز به محصول کالاداده');
{
  const r = topicMatch('A-crude-opec', 'OPEC+ extends production targets');
  ok('برچسب اوپک‌پلاس', labels(r).includes('اوپک‌پلاس'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  ok('برچسب اوپک ثبت نشد (داخل OPEC+)', !labels(r).includes('اوپک'), JSON.stringify(labels(r)));
  ok('بدون نیاز به محصول کالاداده — پذیرش موضوعی', r.matches.length >= 1, JSON.stringify(r.rejected));
}

// ─── ۲) LNG vs LPG ──────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۲) «LNG exports rise as LPG shipments fall» ← LNG و LPG دو برچسب مستقل');
{
  const t = topicMatch('B-gas-lng-energy', 'LNG exports rise as LPG shipments fall');
  ok('برچسب LNG در پایش موضوعی', labels(t).includes('گاز طبیعی مایع (LNG)'), JSON.stringify({ labels: labels(t), rejected: t.rejected }));
  const c = commodityMatch('03-lpg-condensate', 'LNG exports rise as LPG shipments fall');
  ok('LPG در پایش کالایی مستقل برچسب می‌گیرد (گاز مایع نفتی)', labels(c).includes('گاز مایع نفتی'), JSON.stringify({ labels: labels(c), rejected: c.rejected }));
  ok('LNG در واژه‌نامه کالایی LPG برچسب نمی‌گیرد', !JSON.stringify(c.matches).includes('LNG'), JSON.stringify(labels(c)));
}

// ─── ۳) اتان vs اتیلن ───────────────────────────────────────
console.log('─'.repeat(72));
console.log('۳) «Ethane exports rise» ← اتان؛ «Ethene prices rise» ← اتیلن');
{
  const e = topicMatch('B-gas-lng-energy', 'Ethane exports rise');
  ok('برچسب اتان', labels(e).includes('اتان'), JSON.stringify({ labels: labels(e), rejected: e.rejected }));
  ok('اتانول زیررشته تطبیق نمی‌شود', topicMatch('B-gas-lng-energy', 'Ethanol prices rise').matches.length === 0, JSON.stringify(labels(topicMatch('B-gas-lng-energy', 'Ethanol prices rise'))));
  const ethene = commodityMatch('04-naphtha-olefins', 'Ethene prices rise');
  ok('Ethene ← اتیلن در پایش کالایی', labels(ethene).includes('اتیلن'), JSON.stringify({ labels: labels(ethene), rejected: ethene.rejected }));
}

// ─── ۴) ذخایر گاز ───────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۴) «European gas storage levels fall» ← ذخایر گاز؛ «New gas reserves discovered at offshore field» بدون برچسب');
{
  const good = topicMatch('B-gas-lng-energy', 'European gas storage levels fall');
  ok('برچسب ذخایر گاز', labels(good).includes('ذخایر گاز'), JSON.stringify({ labels: labels(good), rejected: good.rejected }));
  const bad = topicMatch('B-gas-lng-energy', 'New gas reserves discovered at offshore field');
  ok('برچسب موجودی انبار ثبت نشد', !labels(bad).includes('ذخایر گاز'), JSON.stringify({ labels: labels(bad), rejected: bad.rejected }));
  // نمونه فارسی: ذخایر گاز میدانی → رد؛ سطح ذخایر انبار → پذیرش
  const geo = topicMatch('B-gas-lng-energy', 'ذخایر گاز میدان پارس جنوبی برآورد شد');
  ok('«ذخایر گاز میدان» (زمین‌شناسی) برچسب نمی‌گیرد', !labels(geo).includes('ذخایر گاز'), JSON.stringify({ labels: labels(geo), rejected: geo.rejected }));
  const storage = topicMatch('B-gas-lng-energy', 'موجودی انبارهای گاز اروپا کاهش یافت');
  ok('«موجودی انبارهای گاز» برچسب می‌گیرد', labels(storage).includes('ذخایر گاز'), JSON.stringify({ labels: labels(storage), rejected: storage.rejected }));
}

// ─── ۵) آروماتیک‌ها ─────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۵) «Asian aromatics margins weaken» ← آروماتیک‌ها؛ گرید مشخص بدون شاهد ثبت نشود');
{
  const r = commodityMatch('07-aromatics-styrene', 'Asian aromatics margins weaken');
  ok('برچسب آروماتیک‌ها', labels(r).includes('آروماتیک‌ها'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  ok('گرید/ماده مشخصی ثبت نشد', !labels(r).some((l) => ['بنزن', 'تولوئن', 'زایلین مخلوط', 'پارازایلین', 'ارتوزایلین', 'استایرن مونومر', 'زایلین'].includes(l)), JSON.stringify(labels(r)));
  const withoutCtx = commodityMatch('07-aromatics-styrene', 'Aromatics in urban air quality report');
  ok('بدون زمینه پتروشیمی/بازار برچسب آروماتیک‌ها رد شد', !labels(withoutCtx).includes('آروماتیک‌ها'), JSON.stringify({ labels: labels(withoutCtx), rejected: withoutCtx.rejected }));
  const xy = commodityMatch('07-aromatics-styrene', 'Xylene prices in Asia');
  ok('xylene عمومی ← برچسب زایلین', labels(xy).includes('زایلین'), JSON.stringify({ labels: labels(xy), rejected: xy.rejected }));
  const px = commodityMatch('07-aromatics-styrene', 'Paraxylene contract price agreed');
  ok('paraxylene ← پارازایلین (شاهد اختصاصی)', labels(px).includes('پارازایلین'), JSON.stringify({ labels: labels(px), rejected: px.rejected }));
  ok('p-xylene اختصاصی، برچسب زایلین عمومی نمی‌گیرد', !labels(px).includes('زایلین'), JSON.stringify(labels(px)));
}

// ─── ۶) کود نیتروژنی ────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۶) «کاهش تقاضای کود نیتروژنی» ← برچسب خانواده؛ اوره/آمونیاک بدون شاهد ثبت نشود');
{
  const r = commodityMatch('02-urea-ammonia', 'کاهش تقاضای کود نیتروژنی در آسیا');
  ok('برچسب خانواده «کود و آمونیاک»', labels(r).includes('کود و آمونیاک'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  ok('اوره بدون شاهد ثبت نشد', !labels(r).includes('اوره'), JSON.stringify(labels(r)));
  ok('آمونیاک بدون شاهد ثبت نشد', !labels(r).includes('آمونیاک'), JSON.stringify(labels(r)));
  const urea = commodityMatch('02-urea-ammonia', 'Urea prices fall in Egypt');
  ok('خبر اوره ← برچسب اوره', labels(urea).includes('اوره'), JSON.stringify({ labels: labels(urea), rejected: urea.rejected }));
}

// ─── ۷) HRC ─────────────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۷) «European steel mills raise HRC offers» ← ورق گرم');
{
  const r = commodityMatch('10-steel-mining', 'European steel mills raise HRC offers');
  ok('برچسب ورق گرم از مخفف HRC', labels(r).includes('ورق گرم'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  const noCtx = commodityMatch('10-steel-mining', 'HRC index updated');
  ok('HRC بدون نشانه فولادی رد شد', !labels(noCtx).includes('ورق گرم'), JSON.stringify({ labels: labels(noCtx), rejected: noCtx.rejected }));
  const crc = commodityMatch('10-steel-mining', 'Steel coil imports: CRC volumes up');
  ok('برچسب ورق سرد از مخفف CRC', labels(crc).includes('ورق سرد'), JSON.stringify({ labels: labels(crc), rejected: crc.rejected }));
}

// ─── ۸) PBR ─────────────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۸) «PBR producers cut rubber output» ← پلی‌بوتادین رابر');
{
  const r = commodityMatch('12-ps-rubber-abs', 'PBR producers cut rubber output');
  ok('برچسب پلی‌بوتادین رابر از مخفف PBR', labels(r).includes('پلی‌بوتادین رابر'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  const sr = commodityMatch('12-ps-rubber-abs', 'Synthetic rubber demand recovers in China');
  ok('برچسب لاستیک مصنوعی', labels(sr).includes('لاستیک مصنوعی'), JSON.stringify({ labels: labels(sr), rejected: sr.rejected }));
  const noCtx = commodityMatch('12-ps-rubber-abs', 'PBR listed among bond ratings');
  ok('PBR بدون زمینه لاستیک رد شد', !labels(noCtx).includes('پلی‌بوتادین رابر'), JSON.stringify({ labels: labels(noCtx), rejected: noCtx.rejected }));
}

// ─── ۹) نرخ خوراک ───────────────────────────────────────────
console.log('─'.repeat(72));
console.log('۹) «افزایش نرخ خوراک مجتمع‌های پتروشیمی» ← نرخ خوراک و پتروشیمی؛ «افزایش قیمت خوراک دام» وارد نشود');
{
  const r = topicMatch('C-petrochemical-industry', 'افزایش نرخ خوراک مجتمع‌های پتروشیمی');
  ok('برچسب نرخ خوراک', labels(r).includes('نرخ خوراک'), JSON.stringify({ labels: labels(r), rejected: r.rejected }));
  ok('برچسب پتروشیمی', labels(r).includes('پتروشیمی'), JSON.stringify(labels(r)));
  const bad = topicMatch('C-petrochemical-industry', 'افزایش قیمت خوراک دام');
  ok('خوراک دام وارد پایش نشد', bad.matches.length === 0, JSON.stringify({ labels: labels(bad), rejected: bad.rejected }));
}

// ─── ۱۰) اجرای دوباره — idempotency در سطح عبارت‌ها ─────────
console.log('─'.repeat(72));
console.log('۱۰) اجرای دوباره apply — بدون رکورد/مترادف تکراری (ساخت spec دو بار مقایسه می‌شود)');
{
  // در سطح موتور داده: دو بار buildPresetSpecs/buildTopicSpecs باید عیناً یکسان باشد
  const { buildPresetSpecs, COMMODITY_PRESET_KEY } = await import('../src/lib/news/commodity-preset');
  const { buildTopicSpecs, TOPICS_PRESET_KEY } = await import('../src/lib/news/topics-preset');
  const a1 = JSON.stringify(buildPresetSpecs().map((s) => [s.familyKey, s.faPhrases, s.enPhrases, s.intervalMin]));
  const a2 = JSON.stringify(buildPresetSpecs().map((s) => [s.familyKey, s.faPhrases, s.enPhrases, s.intervalMin]));
  const b1 = JSON.stringify(buildTopicSpecs().map((s) => [s.familyKey, s.faSynonyms, s.enSynonyms, s.intervalMin]));
  const b2 = JSON.stringify(buildTopicSpecs().map((s) => [s.familyKey, s.faSynonyms, s.enSynonyms, s.intervalMin]));
  ok('spec کالایی دو بار یکسان', a1 === a2, 'دو بار ساخت spec متفاوت بود');
  ok('spec موضوعی دو بار یکسان', b1 === b2, 'دو بار ساخت spec متفاوت بود');
  console.log(`  preset کلیدی: ${COMMODITY_PRESET_KEY} | preset موضوعی: ${TOPICS_PRESET_KEY}`);
  console.log('  (تأیید نهایی idempotency روی دیتابیس واقعی پس از apply دوم انجام می‌شود)');
}

// ─── ۱۱) خبر مشترک میان پایش کالایی و موضوعی ────────────────
console.log('─'.repeat(72));
console.log('۱۱) خبر مشترک: «Petrochemical exports: polyethylene cargoes rise»');
{
  const c = commodityMatch('05-polyethylene', 'Petrochemical exports: polyethylene cargoes rise');
  const t = topicMatch('C-petrochemical-industry', 'Petrochemical exports: polyethylene cargoes rise');
  ok('پایش کالایی برچسب پلی‌اتیلن می‌دهد', labels(c).includes('پلی‌اتیلن'), JSON.stringify({ labels: labels(c), rejected: c.rejected }));
  ok('پایش موضوعی برچسب صادرات پتروشیمی + پتروشیمی می‌دهد', labels(t).includes('صادرات پتروشیمی') && labels(t).includes('پتروشیمی'), JSON.stringify({ labels: labels(t), rejected: t.rejected }));
  console.log('  همه برچسب‌های مستند حفظ می‌شوند؛ حداکثر یک ارسال به هر مقصد:');
  console.log('  تضمین: unique(articleId, chatId) در TelegramDelivery + skip ردیف‌های غیر FAILED در deliverNewArticles');
}

// ─── پوشش ۳۲ موضوع به هر دو زبان ────────────────────────────
console.log('═'.repeat(72));
console.log('پوشش کشف ۳۲ موضوع به هر دو زبان:');
let covered = 0;
for (const fam of TOPIC_FAMILIES) {
  for (const t of fam.topics) {
    const faDetect = t.faForms.filter((f) => f.detect).length > 0;
    const enDetect = t.enForms.filter((f) => f.detect).length > 0;
    if (faDetect && enDetect) covered++;
    else console.log(`  ! موضوع بدون پوشش کشف دوزبانه: ${t.key} (fa=${faDetect ? '✓' : '✗'} en=${enDetect ? '✓' : '✗'})`);
  }
}
console.log(`  موضوعات با کشف فارسی + انگلیسی: ${covered}/۳۲`);

console.log('═'.repeat(72));
console.log(`نتیجه: ${pass} موفق | ${fail} ناموفق`);
process.exit(fail > 0 ? 1 : 0);
