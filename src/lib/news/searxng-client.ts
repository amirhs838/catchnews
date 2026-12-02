// ─────────────────────────────────────────────────────────────
// SearXNG Client — اتصال واقعی به Search API رسمی
// Connection pooling + timeout + مدیریت خطای موتورها
// ─────────────────────────────────────────────────────────────

export interface SearxngResult {
  url: string;
  title: string;
  content?: string;
  engine: string;
  engines?: string[];
  publishedDate?: string | null;
  pubdate?: string;
  thumbnail?: string;
  img_src?: string;
  score?: number;
  parsed_url?: string[];
  category?: string;
}

export interface SearxngResponse {
  query: string;
  results: SearxngResult[];
  unresponsive_engines: [string, string][];
  number_of_results?: number;
}

const SEARXNG_BASE = process.env.SEARXNG_URL || 'http://127.0.0.1:8888';

export async function searxngSearch(params: {
  q: string;
  language?: string;
  categories?: string;
  timeRange?: 'day' | 'week' | 'month' | 'year' | null;
  pageno?: number;
  timeoutMs?: number;
}): Promise<{ ok: boolean; data: SearxngResponse | null; error?: string }> {
  const url = new URL('/search', SEARXNG_BASE);
  url.searchParams.set('q', params.q);
  url.searchParams.set('format', 'json');
  url.searchParams.set('categories', params.categories || 'news');
  if (params.language) url.searchParams.set('language', params.language);
  if (params.timeRange) url.searchParams.set('time_range', params.timeRange);
  url.searchParams.set('pageno', String(params.pageno ?? 1));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 15000);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        // شناسه سرویس داخلی؛ خطاهای موتورهای جست‌وجو جداگانه گزارش می‌شوند
        'User-Agent': 'news-intel-backend/1.0',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, data: null, error: `SearXNG HTTP ${res.status}` };
    }
    const data = (await res.json()) as SearxngResponse;
    return { ok: true, data };
  } catch (e) {
    const msg = e instanceof Error ? (e.name === 'AbortError' ? 'timeout' : e.message) : 'unknown error';
    return { ok: false, data: null, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export async function searxngHealth(): Promise<{ ok: boolean; latencyMs: number; version?: string }> {
  const started = Date.now();
  try {
    const res = await fetch(`${SEARXNG_BASE}/healthz`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({}))) as { version?: string };
    return { ok: true, latencyMs: Date.now() - started, version: body.version };
  } catch {
    return { ok: false, latencyMs: Date.now() - started };
  }
}
