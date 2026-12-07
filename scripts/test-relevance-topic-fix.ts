// تست اصلاح برچسب جعلی (نیم‌فاصله/زیررشته) + حفره‌های واژه‌نامه موضوعی — با توابع واقعی پروژه
// اجرا: bun scripts/test-relevance-topic-fix.ts
import { scoreRelevance } from '../src/lib/news/relevance';
import { matchTopics } from '../src/lib/news/topic-match';
import { TOPIC_FAMILIES } from '../src/lib/news/topic-glossary';
import { topicFamilyStats } from '../src/lib/news/topic-glossary';

let pass = 0;
let fail = 0;
function check(label: string, actual: boolean, expected: boolean) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${label} → ${actual} (expected ${expected})`);
}

const fam = (k: string) => TOPIC_FAMILIES.find((f) => f.key === k)!;

// ─── سناریوهای واقعی پروداکشن (عناوین جعلی که قبلاً برچسب می‌گرفتند) ───
console.log('=== 1) scoreRelevance — برچسب جعلی نیم‌فاصله باید حذف شود ===');
check(
  'بوتادی‌ان vs «قائم‌پناه: ۱۶ آذر تجلی ایثار دانشجویان در سپهر سیاسی»',
  scoreRelevance({ title: 'قائم‌پناه: ۱۶ آذر تجلی ایثار دانشجویان در سپهر سیاسی این مرز و بوم', keywords: ['بوتادی‌ان'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'ال‌پی‌جی vs «برگزیدگان رشته‌های همخوانی قرآن کریم معرفی شدند»',
  scoreRelevance({ title: 'برگزیدگان رشته‌های همخوانی قرآن کریم در رده سنی زیر ۱۸ سال معرفی شدند', keywords: ['ال‌پی‌جی', 'ال پی جی', 'ال‌پی‌جی سرد'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'بوتادی‌ان vs «واکسیناسیون ۷۱۰ زن باردار پرخطر در میناب علیه آنفلوآنزا»',
  scoreRelevance({ title: 'واکسیناسیون ۷۱۰ زن باردار پرخطر در میناب علیه آنفلوآنزا', keywords: ['بوتادی‌ان'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'ال‌پی‌جی سرد vs «فرماندار انزلی: شبانه‌روز پیگیر وضعیت خانواده‌های مفقودان»',
  scoreRelevance({ title: 'فرماندار انزلی: شبانه‌روز پیگیر وضعیت خانواده‌های مفقودان کشتی گzado', keywords: ['ال‌پی‌جی سرد'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'دی‌آمونیوم فسفات vs «معاون استاندار زنجان: دانشگاه کانون پرورش اندیشه و مسئولان»',
  scoreRelevance({ title: 'معاون استاندار زنجان: دانشگاه، کانون پرورش اندیشه و مسئولان', keywords: ['دی آمونیوم فسفات', 'دی‌آمونیوم فسفات'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'اوره گرانوله vs «انگلیس به شرکت‌های خصوصی اجازه حمله به زیردریایی‌های روسیه را می‌دهد»',
  scoreRelevance({ title: 'انگلیس به شرکت‌های خصوصی اجازه حمله به زیردریایی‌های روسیه را می‌دهد', keywords: ['اوره', 'کود اوره', 'اوره پریل', 'اوره گرانوله'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);

console.log('\n=== 2) scoreRelevance — تطبیق واقعی باید حفظ شود ===');
check(
  'بوتادی‌ان vs «قیمت بوتادی‌ان در بازار آسیا افزایش یافت»',
  scoreRelevance({ title: 'قیمت بوتادی‌ان در بازار آسیا افزایش یافت', keywords: ['بوتادی‌ان'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  1,
);
check(
  'ال‌پی‌جی سرد vs «واردات ال‌پی‌جی سرد در زمستان افزایش یافت»',
  scoreRelevance({ title: 'واردات ال‌پی‌جی سرد در زمستان افزایش یافت', keywords: ['ال‌پی‌جی سرد'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  1,
);
check(
  'methanol vs "Methanol Prices Rise in Asia"',
  scoreRelevance({ title: 'Methanol Prices Rise in Asia', keywords: ['methanol'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  1,
);
check(
  'urea vs "Supreme Court ruling on elections" (باید صفر باشد)',
  scoreRelevance({ title: 'Supreme Court ruling on elections', keywords: ['urea'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);
check(
  'نفت گاز (دوواژه‌ای) vs «پالایشگاه نفت گاز شهرک صنعتی افتتاح شد»',
  scoreRelevance({ title: 'پالایشگاه نفت گاز شهرک صنعتی افتتاح شد', keywords: ['نفت گاز'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  1,
);
check(
  'نفت گاز (دوواژه‌ای) vs «توزیع نفت در فصل زمستان» (پوشش نیم — آستانه طراحی‌شده: پذیرش)',
  scoreRelevance({ title: 'توزیع نفت در فصل زمستان', keywords: ['نفت گاز'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  1,
);
check(
  'نفت گاز (دوواژه‌ای) vs «فروشگاه زمستانی مدرسه» (پوشش صفر — باید صفر باشد)',
  scoreRelevance({ title: 'فروشگاه زمستانی مدرسه افتتاح شد', keywords: ['نفت گاز'], matchMode: 'phrase', excludeTerms: [] }).matched.length,
  0,
);

console.log('\n=== 3) گیت موضوعی — عناوین مرتبطی که قبلاً رد می‌شدند باید قبول شوند ===');
const D = fam('D-facilities-institutions');
const B = fam('B-gas-lng-energy');
const A = fam('A-crude-opec');
const C = fam('C-petrochemical-industry');

check(
  'D: «اقدام‌های گسترده وزارت نفت برای تأمین سوخت زمستانی»',
  matchTopics({ title: 'اقدام‌های گسترده وزارت نفت برای تأمین سوخت زمستانی', lead: null, titleAlt: null }, D).matches.length > 0,
  true,
);
check(
  'D: «روایت عملکرد صنعت نفت در شرایط جنگ ترکیبی»',
  matchTopics({ title: 'روایت عملکرد صنعت نفت در شرایط جنگ ترکیبی', lead: null, titleAlt: null }, D).matches.length > 0,
  true,
);
check(
  'D: «پایش هوشمند تأسیسات گازرسانی خوزستان برای مقابله با تخلفات»',
  matchTopics({ title: 'پایش هوشمند تأسیسات گازرسانی خوزستان برای مقابله با تخلفات', lead: null, titleAlt: null }, D).matches.length > 0,
  true,
);
check(
  'B: «رشد ۶ درصدی مصرف سی‌ان‌جی در منطقه زنجان»',
  matchTopics({ title: 'رشد ۶ درصدی مصرف سی‌ان‌جی در منطقه زنجان', lead: null, titleAlt: null }, B).matches.length > 0,
  true,
);
check(
  'B: «آمادگی ۴ استان شمالی برای تأمین سوخت جایگزین در زمستان افزایش می‌یابد»',
  matchTopics({ title: 'آمادگی ۴ استان شمالی برای تأمین سوخت جایگزین در زمستان افزایش می‌یابد', lead: null, titleAlt: null }, B).matches.length > 0,
  true,
);
check(
  'B: «سهم ۷۶ درصدی بخش خانگی از گاز تولیدی کشور»',
  matchTopics({ title: 'سهم ۷۶ درصدی بخش خانگی از گاز تولیدی کشور', lead: null, titleAlt: null }, B).matches.length > 0,
  true,
);
check(
  'A: «کنیا پس از حدود ۱۵ سال استخراج نفت را آغاز کرد»',
  matchTopics({ title: 'کنیا پس از حدود ۱۵ سال استخراج نفت را آغاز کرد', lead: null, titleAlt: null }, A).matches.length > 0,
  true,
);
check(
  'A: «انفجار و آتش‌سوزی نفتکش متخلف در شرق تنگه هرمز»',
  matchTopics({ title: 'انفجار و آتش‌سوزی نفتکش متخلف در شرق تنگه هرمز', lead: null, titleAlt: null }, A).matches.length > 0,
  true,
);
check(
  'D: «سرپرست وزارت نفت مهمان امشب گفتگوی ویژه خبری»',
  matchTopics({ title: 'سرپرست وزارت نفت مهمان امشب گفتگوی ویژه خبری', lead: null, titleAlt: null }, D).matches.length > 0,
  true,
);

console.log('\n=== 4) گیت موضوعی — نگهبان‌های منفی باید رد شوند ===');
check(
  'D: «برگزیدگان رشته‌های همخوانی قرآن کریم معرفی شدند» (بدون شاهد)',
  matchTopics({ title: 'برگزیدگان رشته‌های همخوانی قرآن کریم معرفی شدند', lead: null, titleAlt: null }, D).matches.length,
  0,
);
check(
  'A: «قائم‌پناه: ۱۶ آذر تجلی ایثار دانشجویان در سپهر سیاسی» (بدون شاهد)',
  matchTopics({ title: 'قائم‌پناه: ۱۶ آذر تجلی ایثار دانشجویان در سپهر سیاسی این مرز و بوم', lead: null, titleAlt: null }, A).matches.length,
  0,
);
check(
  'C: «استقلال با دو گل باریک‌لینگ پیروز شد» (بدون شاهد)',
  matchTopics({ title: 'استقلال با دو گل باریک‌لینگ پیروز شد', lead: null, titleAlt: null }, C).matches.length,
  0,
);

console.log('\n=== 5) گیت موضوعی — رگرسیون: قبول‌های قبلی باید بمانند ===');
check(
  'A: «قیمت نفت خام برنت در لندن کاهش یافت»',
  matchTopics({ title: 'قیمت نفت خام برنت در لندن کاهش یافت', lead: null, titleAlt: null }, A).matches.length > 0,
  true,
);
check(
  'B: "Qatar boosts LNG exports to Europe"',
  matchTopics({ title: 'Qatar boosts LNG exports to Europe', lead: null, titleAlt: null }, B).matches.length > 0,
  true,
);
check(
  'B: «قیمت گاز طبیعی در بازار هاربر افزایش یافت»',
  matchTopics({ title: 'قیمت گاز طبیعی در بازار هاربر افزایش یافت', lead: null, titleAlt: null }, B).matches.length > 0,
  true,
);
check(
  'C: «ظرفیت تولید پتروشیمی کشور افزایش یافت»',
  matchTopics({ title: 'ظرفیت تولید پتروشیمی کشور افزایش یافت', lead: null, titleAlt: null }, C).matches.length > 0,
  true,
);
check(
  'D: «پالایشگاه نفت آبادان ظرفیت پالایش خود را افزایش می‌دهد»',
  matchTopics({ title: 'پالایشگاه نفت آبادان ظرفیت پالایش خود را افزایش می‌دهد', lead: null, titleAlt: null }, D).matches.length > 0,
  true,
);

console.log('\n=== 6) آمار واژه‌نامه ===');
const stats = topicFamilyStats();
console.log('families:', stats.families, '| topics:', stats.topics, '| faForms:', stats.faForms, '| enForms:', stats.enForms);
check('تعداد خانواده‌ها ۴ باشد', stats.families === 4, true);
check('تعداد موضوعات ۳۹ باشد', stats.topics === 39, true);

console.log(`\n────────────────────\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
