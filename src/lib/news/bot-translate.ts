// ─────────────────────────────────────────────────────────────
// Bot Persian Translation — ترجمه فارسی تیتر/لید فقط برای پیام‌های
// تأیید/رد ربات تلگرام. ترجمه پنل (نیوزروم) کاملاً جدا و دست‌نخورده است.
//
// ترتیب روش‌ها (دستور ادمین: «ترجیحاً بدون هزینه»)؛
//   ۱) Google Translate رایگان — endpoint clients5 (dict-chrome-ex)
//      که از IP سرور تست شده و کار می‌کند (endpoint گوگل gtx از سرور 429 می‌دهد)
//   ۲) MyMemory API — رایگان
//   ۳) مدل ارزان هوش مصنوعی از طریق OpenRouter — فقط اگر هر دو روش رایگان شکست بخورند
//
// الزام ادمین: «عیناً دقیقاً همان باید ترجمه شود، چیزی عوض نشود» —
// همه روش‌ها ترجمه لفظی کامل هستند؛ هیچ محتوایی اضافه/حذف/خلاصه نمی‌شود.
//
// نتیجه در جدول BotTranslationCache کش می‌شود تا هر خبر فقط یک‌بار ترجمه شود
// و متن فارسی در ویرایش‌های بعدی پیام (تأیید/رد/پردازش) ثابت بماند.
// اگر هیچ روشی جواب نداد، پیام مثل قبل انگلیسی می‌ماند (رفتار فعلی).
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { chatCompletion, BudgetExceededError } from './openrouter';

export interface BotPersian {
  titleFa: string;
  leadFa: string;
}

interface TranslateInput {
  id?: number | null;
  language: string;
  titleOriginal: string;
  description: string | null;
}

const MEM_TTL_MS = 6 * 60 * 60 * 1000; // کش حافظه ۶ ساعت
const memCache = new Map<string, { p: BotPersian; at: number }>();

let tableEnsured = false;

/** جدول کش ترجمه — additive و idempotent؛ نیازی به db push ندارد */
async function ensureTable(): Promise<void> {
  if (tableEnsured) return;
  await db.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "BotTranslationCache" (
       "articleId" INTEGER NOT NULL PRIMARY KEY,
       "titleFa"   TEXT NOT NULL,
       "leadFa"    TEXT NOT NULL DEFAULT '',
       "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`,
  );
  tableEnsured = true;
}

/** پاک‌سازی entityهای HTML که در RSS باقی می‌مانند تا ترجمه تمیز باشد */
function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => {
      try {
        return String.fromCodePoint(Number(n));
      } catch {
        return ' ';
      }
    })
    .trim();
}

/** ۱) Google Translate رایگان — clients5 dict-chrome-ex (از سرور تست شده: OK) */
async function googleClients5(text: string): Promise<string | null> {
  try {
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=fa&q=${encodeURIComponent(text.slice(0, 2000))}`;
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36' },
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const data: unknown = await res.json();
    // فرم‌های ممکن پاسخ: ["ترجمه"] | [["ترجمه"],...] | {sentences:[{trans}]}
    if (Array.isArray(data)) {
      const parts: string[] = [];
      const walk = (v: unknown): void => {
        if (typeof v === 'string') {
          if (v.trim()) parts.push(v);
          return;
        }
        if (Array.isArray(v)) v.forEach(walk);
      };
      walk(data);
      return parts.join('').trim() || null;
    }
    if (data && typeof data === 'object') {
      const sentences = (data as { sentences?: { trans?: string }[] }).sentences;
      return (sentences ?? []).map((s) => s.trans ?? '').join('').trim() || null;
    }
    return null;
  } catch {
    return null;
  }
}

/** ۲) MyMemory — رایگان (fallback دوم) */
async function myMemory(text: string): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 900))}&langpair=en|fa`;
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const data = (await res.json()) as { responseStatus?: number | string; responseData?: { translatedText?: string } };
    const out = (data.responseData?.translatedText ?? '').trim();
    if (!out || /MYMEMORY WARNING/i.test(out)) return null;
    return out;
  } catch {
    return null;
  }
}

/** ۳) مدل ارزان هوش مصنوعی — فقط وقتی هر دو روش رایگان شکست خورده‌اند */
async function aiTranslate(text: string, articleId: number | null): Promise<string | null> {
  try {
    const result = await chatCompletion(
      [
        {
          role: 'system',
          content:
            'You are a strict literal news translator. Translate the user text from English to Persian EXACTLY as written: add nothing, omit nothing, do not summarize or rephrase. Keep all numbers, names and company names intact. Reply ONLY with a JSON object {"t": "<the Persian translation>"} and nothing else.',
        },
        { role: 'user', content: text.slice(0, 3000) },
      ],
      {
        jsonSchema: { type: 'object', required: ['t'], properties: { t: { type: 'string' } } },
        maxTokens: 1200,
        temperature: 0.2,
        articleId: articleId ?? undefined,
      },
    );
    const parsed = JSON.parse(result.content) as { t?: string };
    return (parsed.t ?? '').trim() || null;
  } catch (e) {
    if (e instanceof BudgetExceededError) return null; // سقف مصرف — پیام انگلیسی می‌ماند
    return null;
  }
}

/** ترجمه یک متن با زنجیره رایگان→رایگان→مدل ارزان */
async function translateOne(text: string, articleId: number | null): Promise<{ text: string; via: string } | null> {
  const clean = decodeEntities(text);
  if (!clean) return null;
  const g = await googleClients5(clean);
  if (g) return { text: g, via: 'google' };
  const m = await myMemory(clean);
  if (m) return { text: m, via: 'mymemory' };
  const a = await aiTranslate(clean, articleId);
  if (a) return { text: a, via: 'ai' };
  return null;
}

/**
 * ترجمه فارسی تیتر/لید برای پیام ربات — فقط برای منبع انگلیسی.
 * اگر ترجمه ممکن نشود null برمی‌گردد (پیام انگلیسی می‌ماند — رفتار فعلی).
 * نتیجه کش می‌شود (حافظه + دیتابیس) تا هر خبر فقط یک‌بار ترجمه شود.
 */
export async function getBotPersian(article: TranslateInput): Promise<BotPersian | null> {
  if (article.language !== 'en') return null;
  const title = (article.titleOriginal ?? '').trim();
  if (!title) return null;
  const lead = (article.description ?? '').trim();
  const cacheKey = article.id != null ? `id:${article.id}` : `t:${title.slice(0, 120)}`;
  const hit = memCache.get(cacheKey);
  if (hit && Date.now() - hit.at < MEM_TTL_MS) return hit.p;

  if (article.id != null) {
    try {
      await ensureTable();
      const rows = await db.$queryRaw<{ titleFa: string; leadFa: string }[]>`
        SELECT "titleFa", "leadFa" FROM "BotTranslationCache" WHERE "articleId" = ${article.id} LIMIT 1`;
      if (rows.length > 0) {
        const p = { titleFa: rows[0].titleFa, leadFa: rows[0].leadFa ?? '' };
        memCache.set(cacheKey, { p, at: Date.now() });
        return p;
      }
    } catch {
      // کش دیتابیسی در دسترس نیست — مستقیم ترجمه می‌کنیم
    }
  }

  const t = await translateOne(title, article.id ?? null);
  if (!t) return null; // هیچ روشی جواب نداد — پیام انگلیسی می‌ماند
  const l = lead ? await translateOne(lead, article.id ?? null) : null;
  const p: BotPersian = { titleFa: t.text, leadFa: l?.text ?? '' };
  console.log(`[bot-translate] article ${article.id ?? '?'} translated via ${t.via}${l ? `+${l.via}` : ''}`);

  memCache.set(cacheKey, { p, at: Date.now() });
  if (article.id != null) {
    try {
      await ensureTable();
      await db.$executeRaw`
        INSERT OR REPLACE INTO "BotTranslationCache" ("articleId", "titleFa", "leadFa")
        VALUES (${article.id}, ${p.titleFa}, ${p.leadFa})`;
    } catch {
      // کش دیتابیسی اختیاری است
    }
  }
  return p;
}
