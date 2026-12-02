// ─────────────────────────────────────────────────────────────
// Bootstrap سرور — شروع Scheduler پایش و پردازش تلگرام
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
}

