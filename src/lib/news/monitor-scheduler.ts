// ─────────────────────────────────────────────────────────────
// Monitor Scheduler — زمان‌بندی سمت سرور (مستقل از مرورگر)
// - با instrumentation روی شروع سرور فعال می‌شود
// - وضعیت در دیتابیس ذخیره می‌شود؛ پس از Restart خودکار ادامه می‌یابد
// - بار اول هر پایش فقط Baseline ثبت می‌کند (گروه با اخبار قدیمی پر نمی‌شود)
// - پنجره زمانی هم‌پوشان برای جبران تأخیر ایندکس موتورها
// - خبر تکراری هرگز دوباره ارسال نمی‌شود (unique constraint)
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { startSearch } from './orchestrator';
import { getJob } from './job-store';
import { getTelegramSettings, sendMessage, buildArticleMessage, approveKeyboard, getUpdates } from './telegram';
import { handleTelegramCallback } from './editorial';
import { articleMatchesKeywords } from './keyword-match';
import { SOURCE_BY_ID } from './sources';
import type { ArticleDTO, SearchRequest } from './types';

const TICK_MS = 30_000; // هر ۳۰ ثانیه بررسی مانیتورهای سررسیدشده + تلگرام
const MAX_MONITOR_RUNS_PER_TICK = 2;
const MAX_TELEGRAM_SENDS_PER_TICK = 12;

interface SchedulerState {
  timer?: ReturnType<typeof setInterval>;
  ticking: boolean;
  polling: boolean;
  telegramOffset: number | null;
  lastTelegramPollAt: number;
  runningMonitors: Set<number>; // پایش‌های در حال اجرا — جلوگیری از اجرای موازی
}

const g = globalThis as unknown as { __petroMonitorScheduler?: SchedulerState };
const state: SchedulerState = (g.__petroMonitorScheduler ??= { ticking: false, polling: false, telegramOffset: null, lastTelegramPollAt: 0, runningMonitors: new Set() });

/** شروع Scheduler — فقط یک بار در هر پروسه */
export function startMonitorScheduler(): void {
  if (state.timer) return;
  state.timer = setInterval(() => {
    void tick().catch(() => {});
  }, TICK_MS);
  console.log('[monitor-scheduler] started — tick every 30s');
}

export function stopMonitorScheduler(): void {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = undefined;
  }
}

export function schedulerStatus(): { running: boolean; ticking: boolean } {
  return { running: !!state.timer, ticking: state.ticking };
}

/** یک تیک کامل: پردازش تلگرام + اجرای مانیتورهای سررسیدشده */
export async function tick(): Promise<{ monitorRuns: number; telegramPoll: boolean }> {
  // قفل هم‌زمانی: اگر تیک قبلی هنوز در حال اجراست، تیک جدید فقط صرف نظر می‌کند
  // (setInterval هر ۳۰ ثانیه فایر می‌شود؛ بدون این قفل دو تیک موازی پایش‌ها را دوبار اجرا می‌کنند)
  if (state.ticking) return { monitorRuns: 0, telegramPoll: false };
  state.ticking = true;
  try {
    let monitorRuns = 0;
    await pollTelegram().catch(() => {});
    const settings = await getTelegramSettings().catch(() => null);
    if (settings?.autoSend && settings.botToken && settings.chatId) {
      monitorRuns = await runDueMonitors();
    } else {
      // حتی بدون تلگرام، پایش اجرا می‌شود تا Baseline و تاریخچه کامل بماند
      monitorRuns = await runDueMonitors();
    }
    return { monitorRuns, telegramPoll: true };
  } finally {
    state.ticking = false;
  }
}

// ─── تلگرام: دریافت تصمیم‌های سردبیر (Long Polling، یک مصرف‌کننده) ──

async function pollTelegram(): Promise<void> {
  if (state.polling) return;
  if (Date.now() - state.lastTelegramPollAt < 8000) return; // حداکثر هر ۸ ثانیه
  try {
    state.polling = true;
    state.lastTelegramPollAt = Date.now();
    const settings = await getTelegramSettings();
    if (!settings.botToken) return;
    const updates = await getUpdates(state.telegramOffset);
    for (const u of updates) {
      state.telegramOffset = u.update_id + 1;
      await handleTelegramCallback(u);
    }
  } catch {
    // خطای موقت — تیک بعدی دوباره تلاش می‌کند
  } finally {
    state.polling = false;
  }
}

// ─── اجرای مانیتورهای سررسیدشده ─────────────────────────────

async function runDueMonitors(): Promise<number> {
  const monitors = await db.monitoredKeyword.findMany({ where: { active: true } });
  const now = Date.now();
  const due = monitors
    .filter((m) => !m.lastRunAt || now - m.lastRunAt.getTime() >= m.intervalMin * 60_000)
    .filter((m) => !state.runningMonitors.has(m.id)) // پایشی که هنوز در جریان است دوباره اجرا نمی‌شود
    .sort((a, b) => (a.lastRunAt?.getTime() ?? 0) - (b.lastRunAt?.getTime() ?? 0))
    .slice(0, MAX_MONITOR_RUNS_PER_TICK);

  let runs = 0;
  for (const m of due) {
    state.runningMonitors.add(m.id);
    try {
      await runMonitor(m.id);
      runs++;
    } catch (e) {
      await db.monitoredKeyword.update({
        where: { id: m.id },
        data: { lastRunAt: new Date(), lastResult: JSON.stringify({ ranAt: new Date().toISOString(), error: (e as Error).message }) },
      }).catch(() => {});
    } finally {
      state.runningMonitors.delete(m.id);
    }
  }
  return runs;
}

/** اجرای یک پایش: جست‌وجو → Baseline/تشخیص جدید → ارسال گروهی به تلگرام */
export async function runMonitor(monitorId: number): Promise<{ rawCount: number; newCount: number; sentCount: number; baseline: boolean }> {
  const m = await db.monitoredKeyword.findUnique({ where: { id: monitorId } });
  if (!m) throw new Error('پایش یافت نشد');

  // پنجره زمانی هم‌پوشان: از (آخرین اجرا − overlap) تا الان
  const now = new Date();
  const overlapMs = Math.max(0, m.overlapMin) * 60_000;
  const windowStart = m.lastRunAt ? new Date(m.lastRunAt.getTime() - overlapMs) : null;

  let request: SearchRequest;
  if (windowStart) {
    request = {
      faKeyword: m.faKeyword ?? '',
      enKeyword: m.enKeyword ?? '',
      synonyms: [...m.faSynonyms.split(/[\s،,;؛|]+/).filter(Boolean), ...m.enSynonyms.split(/[\s،,;؛|]+/).filter(Boolean)].join(', '),
      exclude: m.exclude ?? '',
      timeRange: 'custom',
      customStart: windowStart.toISOString(),
      customEnd: now.toISOString(),
      matchMode: 'phrase',
      mode: 'quick',
      sources: safeParse<string[]>(m.sources, []),
      autoTranslate: true,
      monitorId: m.id,
    };
  } else {
    request = {
      faKeyword: m.faKeyword ?? '',
      enKeyword: m.enKeyword ?? '',
      synonyms: [...m.faSynonyms.split(/[\s،,;؛|]+/).filter(Boolean), ...m.enSynonyms.split(/[\s،,;؛|]+/).filter(Boolean)].join(', '),
      exclude: m.exclude ?? '',
      timeRange: m.timeRange || 'h24',
      customStart: null,
      customEnd: null,
      matchMode: 'phrase',
      mode: 'quick',
      sources: safeParse<string[]>(m.sources, []),
      autoTranslate: true,
      monitorId: m.id,
    };
  }

  const { jobId } = await startSearch(request);
  await waitForJob(jobId, 100_000);

  const job = getJob(jobId);
  const results = job?.results ?? [];

  // ثبت مقالات و تطبیق با کلمات پایش
  const matched: { articleId: number; keywords: string[] }[] = [];
  for (const dto of results) {
    const row = await db.article.findUnique({ where: { fingerprint: dto.fingerprint } });
    if (!row) continue;
    const ok = articleMatchesKeywords(
      { titleOriginal: row.titleOriginal, titlePersian: row.titlePersian, description: row.description },
      { faKeyword: m.faKeyword, enKeyword: m.enKeyword, faSynonyms: m.faSynonyms, enSynonyms: m.enSynonyms },
    );
    if (!ok) continue;
    // ثبت کلمات مطابق‌شده در خود مقاله
    try {
      const existing = JSON.parse(row.matchedKeywords || '[]') as string[];
      const kwLabel = m.name || m.faKeyword || m.enKeyword || `monitor-${m.id}`;
      if (!existing.includes(kwLabel)) {
        await db.article.update({ where: { id: row.id }, data: { matchedKeywords: JSON.stringify([...existing, kwLabel]) } });
      }
    } catch { /* ignore */ }
    matched.push({ articleId: row.id, keywords: [m.name || m.faKeyword || m.enKeyword || `monitor-${m.id}`] });
  }

  const settings = await getTelegramSettings();
  let sentCount = 0;
  let baseline = false;

  if (!m.baselineDone) {
    // Baseline: ثبت بدون ارسال — گروه با اخبار قدیمی پر نمی‌شود
    for (const it of matched.slice(0, 50)) {
      await db.telegramDelivery.upsert({
        where: { articleId_chatId: { articleId: it.articleId, chatId: settings.chatId || 'baseline' } },
        create: { articleId: it.articleId, monitorId: m.id, chatId: settings.chatId || 'baseline', keywords: JSON.stringify(it.keywords), state: 'BASELINE', statusNote: 'baseline' },
        update: {},
      });
    }
    baseline = true;
    await db.monitoredKeyword.update({ where: { id: m.id }, data: { baselineDone: true } });
  } else if (settings.autoSend && settings.botToken && settings.chatId) {
    sentCount = await deliverNewArticles(m, matched, settings);
  }

  const after = await db.articleDiscovery.count({ where: { jobId } });
  const newCount = m.baselineDone && !baseline ? matched.length : 0;
  await db.monitoredKeyword.update({
    where: { id: m.id },
    data: {
      lastRunAt: now,
      lastResult: JSON.stringify({
        ranAt: now.toISOString(),
        newsCount: results.length,
        validCount: after,
        matchedCount: matched.length,
        newCount,
        sentCount,
        baseline,
      }),
    },
  });

  return { rawCount: results.length, newCount: matched.length, sentCount, baseline };
}

/** ارسال اخبار جدید — یک خبر با چند کلمه فقط یک‌بار با همه کلمات */
async function deliverNewArticles(
  m: { id: number },
  matched: { articleId: number; keywords: string[] }[],
  settings: { chatId: string; threadId: number | null; botToken: string },
): Promise<number> {
  // تجمیع کلمات: یک مقاله ممکن است در چند پایش هم‌زمان مطابق باشد
  const byArticle = new Map<number, Set<string>>();
  for (const it of matched) {
    const set = byArticle.get(it.articleId) ?? new Set<string>();
    for (const k of it.keywords) set.add(k);
    byArticle.set(it.articleId, set);
  }

  let sent = 0;
  for (const [articleId, kwSet] of byArticle) {
    if (sent >= MAX_TELEGRAM_SENDS_PER_TICK) break;
    const keywords = [...kwSet];
    const article = await db.article.findUnique({ where: { id: articleId } });
    if (!article) continue;

    // ردِ قبلی → دوباره ارسال نمی‌شود؛ ارسال قبلی → تکرار نمی‌شود
    const existing = await db.telegramDelivery.findUnique({
      where: { articleId_chatId: { articleId, chatId: settings.chatId } },
    });
    if (existing && existing.state !== 'FAILED') continue;

    const dto = {
      fingerprint: article.fingerprint,
      sourceId: article.sourceId,
      sourceName: sourceNameFa(article.sourceId),
      sourceNameEn: article.sourceId,
      sourceDomain: article.sourceDomain,
      titleOriginal: article.titleOriginal,
      titlePersian: article.titlePersian,
      description: article.description,
      url: article.url,
      canonicalUrl: article.canonicalUrl,
      language: article.language,
      publishedAtUtc: article.publishedAtUtc?.toISOString() ?? null,
    } as unknown as ArticleDTO;

    try {
      let deliveryRow = existing;
      if (!deliveryRow) {
        deliveryRow = await db.telegramDelivery.create({
          data: { articleId, monitorId: m.id, chatId: settings.chatId, threadId: settings.threadId, keywords: JSON.stringify(keywords), state: 'QUEUED_FOR_TELEGRAM' },
        });
      }
      const msg = await sendMessage(
        settings.chatId,
        buildArticleMessage(dto, keywords),
        { replyMarkup: approveKeyboard(deliveryRow.id), threadId: settings.threadId, replyTo: null },
      );
      await db.telegramDelivery.update({
        where: { id: deliveryRow.id },
        data: { messageId: msg.message_id, state: 'PENDING_REVIEW', sentAt: new Date(), statusNote: 'در انتظار تصمیم تحریریه' },
      });
      sent++;
    } catch (e) {
      // خطای موقت/دائمی تلگرام — ثبت برای بررسی
      if (existing) {
        await db.telegramDelivery.update({
          where: { id: existing.id },
          data: { state: 'FAILED', statusNote: (e as Error).message },
        });
      } else {
        await db.telegramDelivery.create({
          data: { articleId, monitorId: m.id, chatId: settings.chatId, threadId: settings.threadId, keywords: JSON.stringify(keywords), state: 'FAILED', statusNote: (e as Error).message },
        }).catch(() => {});
      }
    }
  }
  return sent;
}

function sourceNameFa(id: string): string {
  return SOURCE_BY_ID.get(id)?.nameFa ?? id;
}

function safeParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

async function waitForJob(jobId: string, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const job = getJob(jobId);
    if (!job || job.status !== 'running') return;
    await new Promise((r) => setTimeout(r, 1200));
  }
}

