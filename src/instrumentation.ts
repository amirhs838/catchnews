// ─────────────────────────────────────────────────────────────
// Bootstrap سرور — شروع Scheduler پایش + نگهبان SearXNG
// مستقل از مرورگر کاربر؛ پس از Restart سرور خودکار ادامه می‌یابد.
// ─────────────────────────────────────────────────────────────

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const { startMonitorScheduler } = await import('./lib/news/monitor-scheduler');
    startMonitorScheduler();
  } catch (e) {
    console.error('[instrumentation] scheduler bootstrap failed', e);
  }
  try {
    // موتور جست‌وجوی SearXNG را بالا می‌آورد و زیر نظر می‌گیرد
    const { startSearxngSupervisor } = await import('./lib/news/searxng-supervisor');
    startSearxngSupervisor();
  } catch (e) {
    console.error('[instrumentation] searxng supervisor bootstrap failed', e);
  }
}

