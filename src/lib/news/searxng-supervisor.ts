// ─────────────────────────────────────────────────────────────
// SearXNG Supervisor — نگهداری موتور جست‌وجو در همه شرایط
// - با هر بوت سرور (instrumentation) فعال می‌شود
// - اگر پورت ۸۸۸۸ پاسخگو نباشد، runner را به‌صورت detached اجرا می‌کند
// - هر ۶۰ ثانیه سلامت را بررسی و در صورت نیاز دوباره بالا می‌آورد
// - نصب داخل پوشه پروژه است تا پس از ری‌استارت محیط باقی بماند
// - مسیر نصب با SEARXNG_BASE_DIR قابل تغییر است (دیپلوی روی هر سروری)
// ─────────────────────────────────────────────────────────────

import { spawn } from 'child_process';
import { existsSync } from 'fs';

const BASE = process.env.SEARXNG_BASE_DIR || '/home/z/my-project/mini-services/searxng';
const RUNNER = `${BASE}/run.sh`;
const LOG = `${BASE}/searxng.log`;
const HEALTH_URL = 'http://127.0.0.1:8888/';
const CHECK_INTERVAL_MS = 60_000;
const BOOT_WAIT_TIMEOUT_MS = 30_000;

interface SupervisorState {
  timer?: ReturnType<typeof setInterval>;
  spawning: boolean;
  lastSpawnAt: number;
  lastCheckAt: number;
  healthy: boolean;
  startedAt: number | null;
}

const g = globalThis as unknown as { __searxngSupervisor?: SupervisorState };
const state: SupervisorState = (g.__searxngSupervisor ??= { spawning: false, lastSpawnAt: 0, lastCheckAt: 0, healthy: false, startedAt: null });

async function ping(): Promise<boolean> {
  try {
    const res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(4000) });
    return res.status < 500;
  } catch {
    return false;
  }
}

function spawnRunner(): boolean {
  if (state.spawning) return false;
  // جلوگیری از spawn مکرر — حداقل ۱۵ ثانیه بین هر spawn
  if (Date.now() - state.lastSpawnAt < 15_000) return false;
  if (!existsSync(RUNNER)) {
    console.error('[searxng-supervisor] runner script missing:', RUNNER);
    return false;
  }
  try {
    state.spawning = true;
    state.lastSpawnAt = Date.now();
    const child = spawn('bash', [RUNNER], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, PATH: process.env.PATH ?? '/usr/bin:/bin' },
    });
    child.unref();
    child.on('error', (e) => console.error('[searxng-supervisor] spawn error', e));
    console.log('[searxng-supervisor] runner spawned (pid', child.pid, ') — log:', LOG);
    return true;
  } catch (e) {
    console.error('[searxng-supervisor] spawn failed', e);
    return false;
  } finally {
    state.spawning = false;
  }
}

/** یک بررسی سلامت + ترمیم در صورت نیاز */
export async function superviseOnce(): Promise<boolean> {
  const ok = await ping();
  state.lastCheckAt = Date.now();
  state.healthy = ok;
  if (ok) return true;
  const spawned = spawnRunner();
  if (spawned) {
    // منتظر بالا آمدن می‌مانیم
    const started = Date.now();
    while (Date.now() - started < BOOT_WAIT_TIMEOUT_MS) {
      await new Promise((r) => setTimeout(r, 1500));
      if (await ping()) {
        state.healthy = true;
        console.log('[searxng-supervisor] searxng is up after', Date.now() - started, 'ms');
        return true;
      }
    }
    console.error('[searxng-supervisor] searxng did not come up within', BOOT_WAIT_TIMEOUT_MS / 1000, 's — will retry next check');
  }
  return false;
}

/** شروع supervisor — فقط یک بار در هر پروسه */
export function startSearxngSupervisor(): void {
  if (state.timer) return;
  state.startedAt = Date.now();
  console.log('[searxng-supervisor] started — checking searxng every 60s');
  void superviseOnce().catch(() => {});
  state.timer = setInterval(() => {
    void superviseOnce().catch(() => {});
  }, CHECK_INTERVAL_MS);
}

export function searxngSupervisorStatus(): { healthy: boolean; lastCheckAt: number; lastSpawnAt: number } {
  return { healthy: state.healthy, lastCheckAt: state.lastCheckAt, lastSpawnAt: state.lastSpawnAt };
}
