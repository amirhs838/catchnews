// ─────────────────────────────────────────────────────────────
// تست ترجمه پاراگراف‌به‌پاراگراف (متن ساده، بدون JSON) — اجرا روی سرور:
//   bun run scripts/diag-translate-paragraphs.ts
// فرضیه: مدل ضعف اِکو فقط در ساختار JSON طولانی است؛ پاراگراف تکیِ متن ساده ترجمه می‌شود
// ─────────────────────────────────────────────────────────────
import { Database } from 'bun:sqlite';
import { cleanEnglishSourceText } from '../src/lib/news/translation';

const db = new Database('/home/debian/catchnews/db/prod.db', { readonly: true });
const cfg = db.query('SELECT apiKey, modelId FROM AiSettings LIMIT 1').get() as { apiKey: string; modelId: string };
const art = db.query('SELECT fullText FROM NewsroomArticle WHERE id=77').get() as { fullText: string };

const lines = cleanEnglishSourceText(art.fullText).split('\n').map((l) => l.trim()).filter(Boolean);
console.log(`source content lines: ${lines.length}`);

const PARA_PROMPT = `تو مترجم دقیق خبری رسانه پتروتایمز (petrotimes.ir) هستی.
وظیفه: فقط ترجمه دقیق (Close Translation) متن زیر از انگلیسی به فارسی — بدون بازنویسی، بدون کم یا زیاد کردن.
قواعد:
- اعداد، درصدها، قیمت‌ها، واحدها، تاریخ‌ها، نام اشخاص/شرکت‌ها/کشورها عیناً حفظ شود؛ رُند کردن و تبدیل واحد ممنوع.
- اصطلاح‌ها بر اساس «معنای واقعی» ترجمه شوند نه لفظی؛ مثلاً feel the heat = «فشار را احساس کردن» (هرگز «گرما» نه)؛ on the brink of = «در آستانه‌ی».
- واژه‌گزینی: نزدیک‌ترین معادل ممکن؛ disruption=«اختلال»، outage=«از کار افتادن»، capacity=«ظرفیت»، forecast=«پیش‌بینی».
- فقط نام‌های خاص اشخاص/برندها/شرکت‌ها، نمادهای بورسی و اصطلاحات بی‌معادل همان انگلیسی بمانند.
- هیچ توضیح، مقدمه یا جمله اضافه ننویس؛ خروجی فقط ترجمه فارسی باشد.`;

async function translatePart(label: string, text: string): Promise<string> {
  const t0 = Date.now();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.modelId,
      messages: [
        { role: 'system', content: PARA_PROMPT },
        { role: 'user', content: text },
      ],
      temperature: 0.15,
      max_tokens: 2000,
    }),
  });
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  const out = (data.choices?.[0]?.message?.content ?? '').trim();
  const ms = Date.now() - t0;
  const hasFa = /[\u0600-\u06FF]/.test(out);
  const hasEn = /[A-Za-z]{3,}/.test(out.replace(/Indian Oil|IOC|LAB|Tamil Nadu|Nagapattinam|Paradip|Gujarat|Haldia|Odisha|West Bengal|ETEnergyWorld|crore|lakh|tonne/g, ''));
  console.log(`\n--- ${label} (${ms}ms) fa=${hasFa} residual-latin=${hasEn}`);
  console.log(out.slice(0, 400));
  return out;
}

// خط ۱ (تیتر)، خط ۲ (خلاصه)، خط ۴ (لید واقعی)، یک پاراگراف بدنه بلند، میان‌تیتر
await translatePart('TITLE', lines[0]);
await translatePart('SUMMARY-PARA', lines[1]);
await translatePart('REAL-LEAD', lines[3]);
await translatePart('BODY-LONG', lines[4]);
await translatePart('SUBHEAD?', lines.find((l) => l.length < 60 && !l.endsWith('.')) ?? '(none)');
