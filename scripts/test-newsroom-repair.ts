// ─────────────────────────────────────────────────────────────
// تست ترمیم JSON قطع‌شده و تشخیص تیتر کپی — بدون فراخوانی شبکه
// اجرا: DATABASE_URL="file:./db/dev.db" bun run scripts/test-newsroom-repair.ts
// ─────────────────────────────────────────────────────────────

import { repairTruncatedJson, parseNewsroomJson, headlineIsNearCopy } from '../src/lib/news/newsroom';

let pass = 0;
let fail = 0;
function t(name: string, cond: boolean): void {
  if (cond) {
    pass++;
    console.log(`PASS — ${name}`);
  } else {
    fail++;
    console.error(`FAIL — ${name}`);
  }
}

// ─── ۱) ترمیم JSON قطع‌شده در میانه رشته داخل آرایه body ───
const truncatedMidString = '{"editorial_status":"ready","headline":"عنوان آزمایشی خبر","body":[{"type":"paragraph","text":"پاراگراف اول کامل است"},{"type":"paragraph","text":"پاراگراف دوم که در میانه قطع شد';
const repaired1 = repairTruncatedJson(truncatedMidString);
t('repair: JSON قطع‌شده ترمیم شد', repaired1 !== null && (() => { try { JSON.parse(repaired1); return true; } catch { return false; } })());
const parsed1 = parseNewsroomJson(truncatedMidString);
t('parse: خروجی قطع‌شده با پرچم repaired پارس شد', parsed1.repaired === true && parsed1.obj.body.length === 2 && parsed1.obj.headline === 'عنوان آزمایشی خبر');

// ─── ۲) ترمیم JSON قطع‌شده بعد از کاما ───
const truncatedAfterComma = '{"editorial_status":"ready","headline":"تیتر","body":[{"type":"paragraph","text":"متن"},';
const parsed2 = parseNewsroomJson(truncatedAfterComma);
t('parse: قطع بعد از کاما ترمیم شد', parsed2.repaired === true && parsed2.obj.body.length === 1);

// ─── ۳) ترمیم کلید بی‌مقدار معلق ───
const danglingKey = '{"editorial_status":"ready","headline":"تیتر","body":[{"type":"paragraph","text":"متن"}],"meta_title';
const parsed3 = parseNewsroomJson(danglingKey);
t('parse: کلید بی‌مقدار معلق حذف و ترمیم شد', parsed3.repaired === true && Array.isArray(parsed3.obj.body) && parsed3.obj.body.length === 1);

// ─── ۴) JSON سالم داخل code fence — بدون ترمیم ───
const validFenced = '```json\n{"editorial_status":"ready","headline":"تیتر سالم","lead":"لید","body":[{"type":"paragraph","text":"متن"}],"tags":["t"]}\n```';
const parsed4 = parseNewsroomJson(validFenced);
t('parse: JSON سالم fenced بدون ترمیم', parsed4.repaired === false && parsed4.obj.headline === 'تیتر سالم');

// ─── ۵) JSON سالم بدون ترمیم ───
const validPlain = '{"editorial_status":"ready","headline":"تیتر","body":[{"type":"paragraph","text":"متن"}]}';
const parsed5 = parseNewsroomJson(validPlain);
t('parse: JSON سالم بدون ترمیم', parsed5.repaired === false);

// ─── ۶) متن خروجی قطع‌شده خیلی زود (قبل از body) → خطای فارسی واضح (نه خطای خام JSON Parse) ───
const tooEarly = '{"editorial_status":"ready","headline":"تیتر","bo';
let threw6 = false;
try {
  parseNewsroomJson(tooEarly);
} catch (e) {
  const msg = (e as Error).message;
  threw6 = msg.includes('فیلدهای ضروری') || msg.includes('JSON معتبر نبود');
}
t('parse: خرابی جدی → خطای فارسی واضح', threw6);

// ─── ۷) خروجی بدون body → خطای فیلد ضروری ───
let threw7 = false;
try {
  parseNewsroomJson('{"editorial_status":"ready","headline":"تیتر"}');
} catch (e) {
  threw7 = (e as Error).message.includes('فیلدهای ضروری');
}
t('parse: نبود بدنه → خطای فیلد ضروری', threw7);

// ─── ۸) تشخیص تیتر کپی ───
const srcFa = 'شرکتی جدید در پالایشگاه آبادان افتتاح شد';
t('nearcopy: عین تیتر منبع → true', headlineIsNearCopy('شرکتی جدید در پالایشگاه آبادان افتتاح شد', srcFa));
t('nearcopy: جابه‌جایی واژه‌ها → true', headlineIsNearCopy('در پالایشگاه آبادان شرکتی جدید افتتاح شد', srcFa));
t('nearcopy: تفاوت نشانه‌گذاری/اعراب → true', headlineIsNearCopy('شرکتی جدید در پالایشگاه آبادان افتتاح شد!', srcFa));
t('nearcopy: بازنویسی واقعی → false', headlineIsNearCopy('افتتاح واحد جدید پالایشی در آبادان با هدف افزایش ظرفیت', srcFa) === false);
t('nearcopy: فارسی در برابر انگلیسی → false', headlineIsNearCopy('افتتاح واحد جدید پالایشی در آبادان', 'New refining unit inaugurated in Abadan refinery') === false);

const srcEn = 'OPEC extends oil output cuts into second quarter';
t('nearcopy: انگلیسی عین تیتر → true', headlineIsNearCopy(srcEn, srcEn));
t('nearcopy: انگلیسی بازنویسی‌شده → false', headlineIsNearCopy('OPEC+ prolongs supply curbs through Q2 amid market balancing', srcEn) === false);

console.log(`\nنتیجه: ${pass} پاس / ${fail} شکست`);
if (fail > 0) process.exit(1);
