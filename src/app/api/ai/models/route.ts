import { NextResponse } from 'next/server';
import { getAiSettings, listModels } from '@/lib/news/openrouter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** فهرست مدل‌های موجود OpenRouter (رایگان‌ها در اولویت) */
export async function GET() {
  try {
    const s = await getAiSettings();
    if (!s.apiKey) {
      return NextResponse.json({ models: [], error: 'ابتدا کلید OpenRouter را ذخیره کنید' });
    }
    const models = await listModels();
    return NextResponse.json({ models: models.slice(0, 300) });
  } catch (e) {
    return NextResponse.json({ models: [], error: (e as Error).message });
  }
}
