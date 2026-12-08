// ─────────────────────────────────────────────────────────────
// AI Editorial Engine — OpenRouter Client (فقط Backend)
// مدل از پنل انتخاب می‌شود؛ هیچ مدل ثابتی در کد وجود ندارد.
// مصرف، سقف هزینه و لاگ کامل استفاده در دیتابیس ثبت می‌شود.
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

export interface AiSettingsData {
  apiKey: string;
  modelId: string;
  fallbackModelId: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  retries: number;
  dailyCapUsd: number;
  monthlyCapUsd: number;
}

export function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '••••';
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

export async function getAiSettings(): Promise<AiSettingsData> {
  let row = await db.aiSettings.findUnique({ where: { id: 1 } });
  if (!row) row = await db.aiSettings.create({ data: { id: 1 } });
  return {
    apiKey: row.apiKey,
    modelId: row.modelId,
    fallbackModelId: row.fallbackModelId,
    temperature: row.temperature,
    maxTokens: row.maxTokens,
    timeoutMs: row.timeoutMs,
    retries: row.retries,
    dailyCapUsd: row.dailyCapUsd,
    monthlyCapUsd: row.monthlyCapUsd,
  };
}

export async function getUsageTotals(): Promise<{ todayUsd: number; monthUsd: number }> {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const [day, month] = await Promise.all([
    db.aiUsageLog.aggregate({ _sum: { costUsd: true }, where: { createdAt: { gte: startOfDay }, status: { not: 'error' } } }),
    db.aiUsageLog.aggregate({ _sum: { costUsd: true }, where: { createdAt: { gte: startOfMonth }, status: { not: 'error' } } }),
  ]);
  return { todayUsd: day._sum.costUsd ?? 0, monthUsd: month._sum.costUsd ?? 0 };
}

export class BudgetExceededError extends Error {}

/** بررسی سقف مصرف قبل از فراخوانی مدل */
export async function assertBudget(): Promise<{ todayUsd: number; monthUsd: number }> {
  const s = await getAiSettings();
  const totals = await getUsageTotals();
  if (totals.todayUsd >= s.dailyCapUsd) throw new BudgetExceededError(`سقف مصرف روزانه (${s.dailyCapUsd} دلار) تکمیل شده است`);
  if (totals.monthUsd >= s.monthlyCapUsd) throw new BudgetExceededError(`سقف مصرف ماهانه (${s.monthlyCapUsd} دلار) تکمیل شده است`);
  return totals;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiCallResult {
  content: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd: number;
  durationMs: number;
  /** finish_reason از پاسخ مدل — «length» یعنی خروجی به سقف توکن خورد و قطع شده */
  finishReason?: string;
}

/** خطای قطع‌شدن خروجی مدل به‌دلیل سقف max_tokens — قابل retry با ارتقای سقف توکن */
export class TruncatedOutputError extends Error {}

interface OpenRouterModelPricing {
  prompt?: string;
  completion?: string;
}

async function callOnce(model: string, messages: ChatMessage[], settings: AiSettingsData, jsonSchema?: unknown, articleId?: number, plainText?: boolean): Promise<AiCallResult> {
  // سقف ایمن — از مقدار تنظیم‌شده پنل یا override صداکننده استفاده می‌شود
  const EFFECTIVE_MAX_TOKENS = settings.maxTokens;
  const started = Date.now();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${settings.apiKey}`,
  };
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: settings.temperature,
    max_tokens: settings.maxTokens,
  };
  if (jsonSchema) {
    body.response_format = {
      type: 'json_schema',
      json_schema: { name: 'petrotimes_editorial', strict: false, schema: jsonSchema },
    };
  } else if (!plainText) {
    // حالت پیش‌فرض صداکننده‌های JSON؛ ترجمه متن ساده (plainText) بدون response_format
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  let ok = false;
  let err: string | null = null;
  try {
    const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as
      | {
          choices?: { message?: { content?: string }; finish_reason?: string }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          error?: { message?: string };
        }
      | null;
    if (!res.ok || !data) {
      err = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(err);
    }
    const finishReason = data.choices?.[0]?.finish_reason ?? '';
    const content = data.choices?.[0]?.message?.content ?? '';
    if (!content) {
      err = 'پاسخ خالی از مدل';
      throw new Error(err);
    }
    // خروجی به سقف توکن خورد و JSON وسط آرایه قطع شده — با خطای قابل retry اعلام می‌شود
    if (finishReason === 'length') {
      err = `output truncated by max_tokens limit (${EFFECTIVE_MAX_TOKENS})`;
      throw new TruncatedOutputError('خروجی مدل به سقف توکن برخورد کرد و ناقص ماند');
    }
    const inputTokens = data.usage?.prompt_tokens ?? 0;
    const outputTokens = data.usage?.completion_tokens ?? 0;
    const totalTokens = data.usage?.total_tokens ?? inputTokens + outputTokens;
    ok = true;
    return {
      content,
      model,
      inputTokens,
      outputTokens,
      totalTokens,
      costUsd: 0, // در ادامه با قیمت‌گذاری مدل محاسبه می‌شود
      durationMs: Date.now() - started,
      finishReason,
    };
  } catch (e) {
    err = err ?? (e as Error).message;
    throw e;
  } finally {
    clearTimeout(timer);
    await db.aiUsageLog.create({
      data: {
        articleId: articleId ?? null,
        model,
        requests: 1,
        status: ok ? 'ok' : 'error',
        error: err,
        durationMs: Date.now() - started,
      },
    }).catch(() => {});
  }
}

function estimateCost(model: string, pricing: OpenRouterModelPricing | undefined, inputTokens: number, outputTokens: number): number {
  try {
    const p = Number(pricing?.prompt ?? 0);
    const c = Number(pricing?.completion ?? 0);
    if (!p && !c) return 0;
    return (inputTokens / 1_000_000) * p + (outputTokens / 1_000_000) * c;
  } catch {
    return 0;
  }
}

/** سقف ایمنی ارتقای توکن — تا این مقدار در صورت قطع خروجی خودکار بالا می‌رویم */
const MAX_TOKEN_CEILING = 16000;

/**
 * فراخوانی مدل اصلی با fallback و retry با Exponential Backoff.
 * - خطاهای موقت شبکه/نرخ → retry با backoff
 * - قطع‌شدن خروجی به‌دلیل سقف توکن → ارتقای خودکار maxTokens (تا سقف ایمن) و تلاش مجدد
 * - opts.maxTokens: سقف توکن صداکننده (حالت‌هایی که خروجی طولانی JSON دارند)
 * - opts.temperature: override دما برای صداکننده‌های خاص (مثلاً بازنویسی مجدد برای تنوع خروجی)
 */
export async function chatCompletion(
  messages: ChatMessage[],
  opts: { jsonSchema?: unknown; articleId?: number; usage?: { inputTokens: number; outputTokens: number }; maxTokens?: number; temperature?: number; plainText?: boolean } = {},
): Promise<AiCallResult> {
  const settings = await getAiSettings();
  if (!settings.apiKey) throw new Error('کلید OpenRouter تنظیم نشده است');
  if (!settings.modelId) throw new Error('مدل هوش مصنوعی انتخاب نشده است');
  await assertBudget();

  const models = [settings.modelId, settings.fallbackModelId].filter(Boolean);
  let lastError: Error | null = null;
  let maxTokens = Math.min(Math.max(256, opts.maxTokens ?? settings.maxTokens), MAX_TOKEN_CEILING);

  for (const model of models) {
    let attempt = 0;
    while (attempt <= settings.retries) {
      try {
        const result = await callOnce(
          model,
          messages,
          { ...settings, maxTokens, temperature: opts.temperature ?? settings.temperature },
          opts.jsonSchema,
          opts.articleId,
          opts.plainText,
        );
        // محاسبه هزینه تخمینی از قیمت‌گذاری OpenRouter
        const cost = await estimateFromCatalog(model, result.inputTokens, result.outputTokens);
        result.costUsd = cost;
        if (opts.articleId != null) {
          const log = await db.aiUsageLog.findFirst({ where: { articleId: opts.articleId, model, status: 'ok' }, orderBy: { createdAt: 'desc' } });
          if (log) {
            await db.aiUsageLog.update({
              where: { id: log.id },
              data: {
                inputTokens: result.inputTokens,
                outputTokens: result.outputTokens,
                totalTokens: result.totalTokens,
                costUsd: cost,
              },
            });
          }
        }
        return result;
      } catch (e) {
        lastError = e as Error;
        // قطع خروجی → ارتقای سقف توکن و تلاش مجدد (بودجه retry معمولی را مصرف نمی‌کند)
        if (e instanceof TruncatedOutputError) {
          if (maxTokens < MAX_TOKEN_CEILING) {
            maxTokens = Math.min(maxTokens * 2, MAX_TOKEN_CEILING);
            continue;
          }
          break;
        }
        const msg = lastError.message.toLowerCase();
        // خطاهای دائمی مدل → مدل بعدی؛ خطاهای موقت → retry با backoff
        if (msg.includes('rate limit') || msg.includes('timeout') || msg.includes('502') || msg.includes('503')) {
          await new Promise((r) => setTimeout(r, Math.min(2000 * Math.pow(2, attempt), 8000)));
          attempt++;
          continue;
        }
        break;
      }
    }
  }
  throw lastError ?? new Error('خطای ناشناخته OpenRouter');
}

async function estimateFromCatalog(model: string, inputTokens: number, outputTokens: number): Promise<number> {
  try {
    const res = await fetch(`${OPENROUTER_BASE}/models`, { signal: AbortSignal.timeout(10000) });
    const data = (await res.json()) as { data?: { id: string; pricing?: OpenRouterModelPricing }[] };
    const m = data.data?.find((x) => x.id === model);
    return estimateCost(model, m?.pricing, inputTokens, outputTokens);
  } catch {
    return 0;
  }
}

export interface OpenRouterModelInfo {
  id: string;
  name: string;
  promptPrice: number;
  completionPrice: number;
}

/** فهرست مدل‌های موجود برای انتخاب در پنل */
export async function listModels(): Promise<OpenRouterModelInfo[]> {
  const res = await fetch(`${OPENROUTER_BASE}/models`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`دریافت فهرست مدل‌ها ناموفق بود (HTTP ${res.status})`);
  const data = (await res.json()) as { data?: { id: string; name?: string; pricing?: OpenRouterModelPricing }[] };
  const models = (data.data ?? []).map((m) => ({
    id: m.id,
    name: m.name ?? m.id,
    promptPrice: Number(m.pricing?.prompt ?? 0),
    completionPrice: Number(m.pricing?.completion ?? 0),
  }));
  // مدل‌های رایگان در اولویت نمایش
  models.sort((a, b) => {
    const af = a.promptPrice === 0 && a.completionPrice === 0 ? 0 : 1;
    const bf = b.promptPrice === 0 && b.completionPrice === 0 ? 0 : 1;
    return af - bf || a.id.localeCompare(b.id);
  });
  return models;
}

/** تست کیفیت خروجی مدل */
export async function testModel(samplePrompt: string): Promise<AiCallResult> {
  return chatCompletion([{ role: 'user', content: samplePrompt }]);
}
