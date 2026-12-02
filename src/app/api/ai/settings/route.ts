import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getAiSettings, getUsageTotals } from '@/lib/news/openrouter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * تنظیمات هوش مصنوعی (OpenRouter)
 * GET: کلید فقط ماسک‌شده برمی‌گردد + مصرف امروز/ماه
 * POST: ذخیره تنظیمات (کلید فقط اگر مقدار جدید فرستاده شود)
 */
export async function GET() {
  const s = await getAiSettings();
  const usage = await getUsageTotals();
  return NextResponse.json({
    configured: !!(s.apiKey && s.modelId),
    hasApiKey: !!s.apiKey,
    apiKeyMasked: s.apiKey ? s.apiKey.slice(0, 6) + '••••••' : '',
    modelId: s.modelId,
    fallbackModelId: s.fallbackModelId,
    temperature: s.temperature,
    maxTokens: s.maxTokens,
    timeoutMs: s.timeoutMs,
    retries: s.retries,
    dailyCapUsd: s.dailyCapUsd,
    monthlyCapUsd: s.monthlyCapUsd,
    usageTodayUsd: Math.round(usage.todayUsd * 10000) / 10000,
    usageMonthUsd: Math.round(usage.monthUsd * 10000) / 10000,
  });
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    if (b.apiKey !== undefined && String(b.apiKey).trim() !== '') data.apiKey = String(b.apiKey).trim();
    if (b.modelId !== undefined) data.modelId = String(b.modelId).slice(0, 120);
    if (b.fallbackModelId !== undefined) data.fallbackModelId = String(b.fallbackModelId).slice(0, 120);
    if (b.temperature !== undefined) {
      const t = Number(b.temperature);
      data.temperature = Number.isFinite(t) ? Math.max(0, Math.min(2, t)) : 0.3;
    }
    if (b.maxTokens !== undefined) {
      const t = Number(b.maxTokens);
      data.maxTokens = Number.isFinite(t) ? Math.max(200, Math.min(16000, Math.floor(t))) : 2500;
    }
    if (b.timeoutMs !== undefined) {
      const t = Number(b.timeoutMs);
      data.timeoutMs = Number.isFinite(t) ? Math.max(10000, Math.min(300000, Math.floor(t))) : 120000;
    }
    if (b.retries !== undefined) {
      const t = Number(b.retries);
      data.retries = Number.isFinite(t) ? Math.max(0, Math.min(5, Math.floor(t))) : 2;
    }
    if (b.dailyCapUsd !== undefined) {
      const t = Number(b.dailyCapUsd);
      data.dailyCapUsd = Number.isFinite(t) ? Math.max(0, Math.min(10000, t)) : 5;
    }
    if (b.monthlyCapUsd !== undefined) {
      const t = Number(b.monthlyCapUsd);
      data.monthlyCapUsd = Number.isFinite(t) ? Math.max(0, Math.min(100000, t)) : 50;
    }
    await db.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/ai/settings] error', e);
    return NextResponse.json({ error: 'خطا در ذخیره تنظیمات هوش مصنوعی' }, { status: 500 });
  }
}
