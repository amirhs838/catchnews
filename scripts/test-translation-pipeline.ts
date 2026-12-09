// ─────────────────────────────────────────────────────────────
// تست محلی خط لوله ترجمه خبر انگلیسی — متن واقعی Indian Oil (ETEnergyWorld)
// اجرا: bun scripts/test-translation-pipeline.ts
// بررسی: تشخیص زبان، پاک‌سازی عناصر غیر خبری صفحه، شمارش پاراگراف، گیت خروجی فارسی
// ─────────────────────────────────────────────────────────────
import { isPureEnglishSource, detectSourceLanguage, cleanEnglishSourceText, NEWSROOM_TRANSLATION_PROMPT } from '../src/lib/news/translation';
import { newsroomOutputIsEnglish, dedupeSourceLines, headlineNumbersPreserved, headlineIsUntranslated } from '../src/lib/news/newsroom';

const INDIAN_OIL_TEXT = `Indian Oil approves ₹16,649 crore investment in green ammonia, refining and petrochemical projects
The four projects include a 5 lakh-tonne annual green ammonia plant in Tamil Nadu and capacity expansions at Paradip, Gujarat and Haldia refineries.
ETEnergyWorld Desk
ETEnergyWorld Desk
ETEnergyWorld
Published On Dec 05, 2026 at 07:36 PM IST
Read by 6329 Professionals
Google Preference icon
Share Icon
Bookmark
Comment
Indian Oil has also granted stage-I approval for a linear alkyl benzene (LAB) project with an annual capacity of 2.6 lakh tonnes at its Paradip refinery in Odisha.
Indian Oil has also granted stage-I approval for a linear alkyl benzene (LAB) project with an annual capacity of 2.6 lakh tonnes at its Paradip refinery in Odisha.

Indian Oil Corporation Ltd (IOC) on Saturday approved four projects with a combined estimated investment of ₹16,649 crore to expand its green ammonia, refining and petrochemical operations.
The largest investment is a proposed green ammonia plant with an annual capacity of 5 lakh tonnes in Nagapattinam, Tamil Nadu, for which the board has granted stage-I approval at an estimated cost of ₹10,071 crore.
The remaining three projects, with a combined estimated cost of ₹6,578 crore, will expand petrochemical and refining capabilities at the company's Paradip, Gujarat and Haldia facilities.

Petrochemical capacity to expand at Paradip, Gujarat
Indian Oil has also granted stage-I approval for a linear alkyl benzene (LAB) project with an annual capacity of 2.6 lakh tonnes at its Paradip refinery in Odisha.
At the Gujarat refinery, the company plans to set up an aromatics recovery unit with an extraction capacity of 2.5 lakh tonnes of toluene and 28,000 tonnes of benzene annually.
The board also approved investment in a second train for the sulphuric acid plant at Haldia refinery in West Bengal. The additional train will have a capacity of 375 tonnes per day.
The company said the projects are aimed at improving value realisation through refining-petrochemical integration, promoting import substitution and advancing its green energy initiatives.`;

let failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

// ۱) تشخیص زبان — متن باید کاملاً انگلیسی شناخته شود (شامل ₹ و اعداد لاتین)
check('detectSourceLanguage = en', detectSourceLanguage(INDIAN_OIL_TEXT) === 'en');
check('isPureEnglishSource = true', isPureEnglishSource(INDIAN_OIL_TEXT) === true);

// ۲) پاک‌سازی عناصر غیر خبری صفحه
const cleaned = cleanEnglishSourceText(INDIAN_OIL_TEXT);
const chromeFragments = [
  'ETEnergyWorld Desk',
  'Published On Dec 05',
  'Read by 6329 Professionals',
  'Google Preference icon',
  'Share Icon',
  'Bookmark',
  'Comment',
];
for (const frag of chromeFragments) {
  check(`chrome removed: «${frag}»`, !cleaned.includes(frag));
}

// ۳) محتوای واقعی خبر باید دست‌نخورده باقی بماند
const contentFragments = [
  'Indian Oil approves ₹16,649 crore investment in green ammonia',
  'The four projects include a 5 lakh-tonne annual green ammonia plant',
  'Indian Oil Corporation Ltd (IOC) on Saturday approved four projects',
  'Nagapattinam, Tamil Nadu',
  '₹10,071 crore',
  '₹6,578 crore',
  'Petrochemical capacity to expand at Paradip, Gujarat',
  'linear alkyl benzene (LAB) project',
  '2.5 lakh tonnes of toluene and 28,000 tonnes of benzene',
  '375 tonnes per day',
  'refining-petrochemical integration',
];
for (const frag of contentFragments) {
  check(`content kept: «${frag.slice(0, 50)}…»`, cleaned.includes(frag));
}

// ۴) شمارش پاراگراف (همان منطق هشدار newsroom)
const srcParas = cleaned.split('\n').map((l) => l.trim()).filter(Boolean).length;
console.log(`INFO — خطوط محتوایی پس از پاک‌سازی: ${srcParas} (انتظار بلوک بدنه: ${srcParas - 2})`);
check('cleanup did not delete real content lines', srcParas >= 10);

// ۵) متن فارسی نباید مسیر انگلیسی برود
check('persian text → fa (not translate)', isPureEnglishSource('نفت خام امروز افزایش یافت') === false);

// ۶) متن ترکیبی (یک حرف فارسی) → مسیر بازنویسی فارسی (سیاست ادمین)
check('mixed text → rewrite path', isPureEnglishSource('Indian Oil approved ₹16,649 crore خبر') === false);

// ۷) گیت قطعی خروجی فارسی — بازتولید رفتار واقعی مشاهده‌شده در خبر ۷۷ سرور:
//    مدل gemini-flash-lite به‌جای ترجمه، متن انگلیسی منبع را در فیلدها برگرداند
const echoedOutput = {
  headline: 'Indian Oil approves ₹16,649 crore investment in green ammonia, refining and petrochemical projects',
  lead: 'Indian Oil Corporation Ltd (IOC) on Saturday approved four projects with a combined estimated investment of ₹16,649 crore to expand its green ammonia, refining and petrochemical operations.',
  body: [
    { type: 'paragraph', text: 'The largest investment is a proposed green ammonia plant with an annual capacity of 5 lakh tonnes in Nagapattinam, Tamil Nadu, for which the board has granted stage-I approval at an estimated cost of ₹10,071 crore.' },
    { type: 'subheading', text: 'Petrochemical capacity to expand at Paradip, Gujarat' },
    { type: 'paragraph', text: 'The company said the projects are aimed at improving value realisation through refining-petrochemical integration.' },
  ],
};
check('gate: echoed English output → rejected', newsroomOutputIsEnglish(echoedOutput.headline, echoedOutput.lead, echoedOutput.body) === true);
check('gate: persian output → accepted', newsroomOutputIsEnglish(
  'هند اویل سرمایه‌گذاری ۱۶٬۶۴۹ کروره روپیه در پروژه‌های آمونیاک سبز تصویب کرد',
  'شرکت نفت هند (IOC) چهار پروژه با سرمایه‌گذاری ترکیبی ۱۶٬۶۴۹ کروره روپیه را تصویب کرد.',
  [{ type: 'paragraph', text: 'بزرگ‌ترین سرمایه‌گذاری، کارخانه آمونیاک سبز با ظرفیت سالانه ۵ لاک تُن در تامیل‌نادو است.' }],
) === false);
// خروجی خالی نباید گیت را فعال کند (مدیریت جداگانه دارد)
check('gate: empty output → not triggered', newsroomOutputIsEnglish('', '', []) === false);

// ۸) حذف خطوط تکراری پیست‌شده (dedupe مسیر دومرحله‌ای)
const deduped = dedupeSourceLines('Line A\nLine A\n\nLine B\nLine A\n\n\nLine C');
check('dedupe: exact dup lines removed, order kept', deduped === 'Line A\n\nLine B\n\nLine C');
check('dedupe: distinct lines preserved', dedupeSourceLines('X\nY\nZ') === 'X\nY\nZ');
check('dedupe: blank lines preserved', dedupeSourceLines('X\n\n\nY').includes('\n\n'));

// ۹) عناصر بی‌ربط جدید صفحات خبری — جعبه‌های مرتبط/ترند و نوارهای سایت حذف می‌شوند
const withBoxes = `Trending Now
Most Read
Also Read: Oil prices steady amid demand concerns
Don't Miss: OPEC+ meets this week
More From ETEnergyWorld
Sponsored Content
All rights reserved
Follow us on Twitter
Indian Oil Corporation Ltd (IOC) on Saturday approved four projects.`;
const cleanedBoxes = cleanEnglishSourceText(withBoxes);
for (const frag of ['Trending Now', 'Most Read', 'Also Read:', "Don't Miss:", 'More From', 'Sponsored Content', 'All rights reserved', 'Follow us on']) {
  check(`irrelevant box removed: «${frag}»`, !cleanedBoxes.includes(frag));
}
check('irrelevant cleanup keeps real content', cleanedBoxes.includes('Indian Oil Corporation Ltd (IOC) on Saturday approved four projects.'));

// ۱۰) گیت تیتر — تیتر باید ترجمه شود و همه اعداد تیتر منبع را داشته باشد
check('headline gate: English headline untranslated → detected', headlineIsUntranslated('Indian Oil approves ₹16,649 crore investment') === true);
check('headline gate: Persian headline → OK', headlineIsUntranslated('Indian Oil سرمایه‌گذاری ۱۶٬۶۴۹ کرور روپیه را تصویب کرد') === false);
check('headline gate: empty → not triggered', headlineIsUntranslated('') === false);

const SRC_TITLE = 'Indian Oil approves ₹16,649 crore investment in 5 lakh-tonne green ammonia plant';
check('headline numbers: faithful Persian headline → preserved', headlineNumbersPreserved(SRC_TITLE, 'Indian Oil سرمایه‌گذاری ۱۶٬۶۴۹ کرور روپیه در کارخانه آمونیاک سبز ۵ لاک تُنی را تصویب کرد') === true);
check('headline numbers: Persian digits with dot decimal → preserved', headlineNumbersPreserved(SRC_TITLE, 'Indian Oil سرمایه‌گذاری 16,649 کرور روپیه در کارخانه 2.6 لاک تُنی را تصویب کرد') === false); // 5 نیست → مردود
check('headline numbers: compressed headline (number dropped) → flagged', headlineNumbersPreserved(SRC_TITLE, 'Indian Oil سرمایه‌گذاری در آمونیاک سبز را تصویب کرد') === false);
check('headline numbers: Arabic decimal separator ٫ → accepted', headlineNumbersPreserved('capacity of 2.6 lakh tonnes', 'ظرفیت ۲٫۶ لاک تُن') === true);
check('headline numbers: no numbers in source → always ok', headlineNumbersPreserved('Rivals feel the heat', 'رقبا فشار را احساس می‌کنند') === true);

// ۱۱) باندل قواعد جدید پرامپت ترجمه — همه الزام‌های ادمین باید داخل پرامپت باشد
const promptRules: [string, string[]][] = [
  ['headline exact rule', ['## تیتر — معادل فارسی دقیق خودِ تیتر منبع', 'خلاصه‌سازی، فشرده‌سازی، حذف جزئیات و گسترش مطلقاً ممنوع', 'feel the heat', 'هرگز «گرما» نه']],
  ['proper-noun Latin rule', ['## نام‌های خاص — همیشه همان شکل اصلی (لاتین)، هرگز آوانگاری فارسی', 'Indian Oil هرگز «ایندین اویل» نمی‌شود', 'Reliance هرگز «رلاینس» نمی‌شود']],
  ['units rule', ['## واحدهای اندازه‌گیری — عدد و واحد دقیق، به شکل صحیح فارسی', 'bbl/d و bpd = «بشکه در روز»', '₹16,649 crore = «۱۶٬۶۴۹ کرور روپیه»', 'crore = «کرور»', 'lakh = «لاک»']],
  ['irrelevant content rule', ['## محتوای بی‌ربط — تشخیص بده و حذف کن', 'بخشی از خبر است و باید ترجمه شود']],
  ['idiom rule', ['## اصطلاحات و تعبیرهای مجازی — معنای واقعی، نه معنای لفظی', 'فشار را احساس کردن']],
];
for (const [name, phrases] of promptRules) {
  for (const p of phrases) {
    check(`prompt bundle [${name}]: «${p.slice(0, 44)}…»`, NEWSROOM_TRANSLATION_PROMPT.includes(p));
  }
}

console.log(failed === 0 ? '\nALL TESTS PASSED ✓' : `\n${failed} TEST(S) FAILED ✗`);
process.exit(failed === 0 ? 0 : 1);
