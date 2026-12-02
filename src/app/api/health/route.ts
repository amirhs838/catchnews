import { NextResponse } from 'next/server';
import { searxngHealth } from '@/lib/news/searxng-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const health = await searxngHealth();
  return NextResponse.json({
    ok: health.ok,
    latencyMs: health.latencyMs,
    version: health.version ?? null,
    checkedAt: new Date().toISOString(),
  });
}
