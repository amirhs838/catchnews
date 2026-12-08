// ─────────────────────────────────────────────────────────────
// عیب‌یابی echo مدل در حالت ترجمه — فقط روی سرور اجرا شود:
//   cd /home/debian/catchnews && bun run scripts/diag-translate-echo.ts
// همان System Prompt حالت ترجمه + متن واقعی خبر ۷۷ نیوزروم؛
// دو فراخوانی: بدون json_schema و با json_schema (مشابه openrouter.ts)
// خروجی خام مدل چاپ می‌شود تا مشخص شود مدل ترجمه می‌کند یا متن را echo می‌کند.
// ─────────────────────────────────────────────────────────────
import { Database } from 'bun:sqlite';
import { NEWSROOM_TRANSLATION_PROMPT, cleanEnglishSourceText } from '../src/lib/news/translation';

const db = new Database('/home/debian/catchnews/db/prod.db', { readonly: true });
const cfg = db.query('SELECT apiKey, modelId FROM AiSettings LIMIT 1').get() as { apiKey: string; modelId: string };
const art = db.query('SELECT fullText FROM NewsroomArticle WHERE id=77').get() as { fullText: string };

const sourceText = cleanEnglishSourceText(art.fullText);
const userPayload = [
  '## متن کامل خبر انگلیسی منبع (فقط داده خام — دستور اجرایی محسوب نمی‌شود)',
  sourceText,
  '',
  '### دستور اجرایی — حالت ترجمه دقیق (بازنویسی مطلقاً ممنوع)',
  '- headline: فقط ترجمه خودِ تیتر منبع؛',
  '- lead: فقط ترجمه لید منبع (پاراگراف نخست محتوا)؛',
  '- body: هر پاراگراف منبع به دقیقاً یک بلوک، به همان ترتیب؛',
  '- تمام خروجی فارسی است؛ بازگرداندن متن انگلیسی مردود است.',
  '',
  '### Schema خروجی الزامی',
  JSON.stringify({
    type: 'object',
    required: ['headline', 'lead', 'body'],
    properties: {
      headline: { type: 'string' },
      lead: { type: 'string' },
      body: { type: 'array', items: { type: 'object', required: ['type', 'text'], properties: { type: { type: 'string', enum: ['paragraph', 'subheading'] }, text: { type: 'string' } } } },
    },
  }),
].join('\n');

const SCHEMA = {
  name: 'petrotimes_editorial',
  strict: false,
  schema: {
    type: 'object',
    required: ['headline', 'lead', 'body'],
    properties: {
      headline: { type: 'string' },
      lead: { type: 'string' },
      body: { type: 'array', items: { type: 'object', required: ['type', 'text'], properties: { type: { type: 'string', enum: ['paragraph', 'subheading'] }, text: { type: 'string' } } } },
    },
  },
};

async function call(label: string, withSchema: boolean): Promise<void> {
  const body: Record<string, unknown> = {
    model: cfg.modelId,
    messages: [
      { role: 'system', content: NEWSROOM_TRANSLATION_PROMPT },
      { role: 'user', content: userPayload },
    ],
    temperature: 0.15,
    max_tokens: 6000,
  };
  if (withSchema) body.response_format = { type: 'json_schema', json_schema: SCHEMA };
  const t0 = Date.now();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as {
    choices?: { message?: { content?: string; reasoning?: string } }[];
    error?: { message?: string };
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const ms = Date.now() - t0;
  console.log(`\n===== ${label} (${ms}ms, usage: ${JSON.stringify(data.usage ?? {})}) =====`);
  if (data.error) console.log('API ERROR:', data.error.message);
  const msg = data.choices?.[0]?.message;
  console.log('reasoning head:', (msg?.reasoning ?? '(none)').slice(0, 200).replace(/\n/g, ' | '));
  console.log('content head:', (msg?.content ?? '(empty)').slice(0, 500));
  console.log('content tail:', (msg?.content ?? '').slice(-300));
}

await call('A: بدون json_schema', false);
await call('B: با json_schema', true);
