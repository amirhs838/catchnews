// ─────────────────────────────────────────────────────────────
// Monitor Scheduler — زمان‌بندی سمت سرور (مستقل از مرورگر)
// - با instrumentation روی شروع سرور فعال می‌شود
// - وضعیت در دیتابیس ذخیره می‌شود؛ پس از Restart خودکار ادامه می‌یابد
// - بار اول هر پایش فقط Baseline ثبت می‌کند (و فقط پس از اجرای موفق تکمیل می‌شود)
// - پنجره زمانی هم‌پوشان برای جبران تأخیر ایندکس موتورها
// - خبر تکراری هرگز دوباره ارسال نمی‌شود (unique constraint)
// - مترادف‌ها عبارت کامل می‌مانند («نفت گاز» هرگز به «نفت» و «گاز» نمی‌شکند)
// - پایش‌های Preset کالایی: برچسب محصول/گرید + شواهد + گیت تطبیق‌دهنده واژه‌نامه
// - حالت ارسال single: صف ارسال تکی با فاصله ۱ دقیقه و رعایت Retry-After در 429
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { startSearch } from './orchestrator';
import { getJob } from './job-store';
import { getTelegramSettings, getConfiguredChats, sendMessage, buildArticleMessage, approveKeyboard, getUpdates, buildDigestMessage, type DigestEntry } from './telegram';
import { handleTelegramCallback, processEditorialJob } from './editorial';
import { getBotPersian } from './bot-translate';
import { articleMatchesKeywords } from './keyword-match';
import { translateKeyword } from './translate';
import { splitPhraseList, joinPhraseList } from './normalize';
import { getGlobalExcludePhrases, findGlobalExcludeHit } from './global-exclude';
import { COMMODITY_PRESET_KEY } from './commodity-preset';
import { getCommodityFamily } from './commodity-glossary';
import { matchProductFamily, type ProductMatch } from './product-match';
import { TOPICS_PRESET_KEY } from './topics-preset';
import { getTopicFamily } from './topic-glossary';
import { matchTopics } from './topic-match';
import { SOURCE_BY_ID } from './sources';
import { TelegramError } from './telegram';
import type { ArticleDTO, SearchRequest } from './types';

const TICK_MS = 30_000; // هر ۳۰ ثانیه بررسی مانیتورهای سررسیدشده + تلگرام
const MAX_MONITOR_RUNS_PER_TICK = 2;
const MAX_TELEGRAM_SENDS_PER_TICK = 12; // حداکثر خبر جدید ارسالی به هر چت در هر تیک (حالت digest)
const MAX_SINGLE_QUEUE_PER_RUN = 60; // حداکثر صف ارسال تکی در هر اجرای پایش
// جبران تأخیر ایندکس موتورهای جست‌وجو برای رسانه‌های خارجی:
// اندازه‌گیری واقعی نشان داد Bing News RSS تازه‌ترین اخبار رویترز/بلومبرگ/WSJ را
// با تأخیر ۸ تا ۱۴ ساعت ایندکس می‌کند؛ پنجره‌های هم‌پوشان کوتاه (۲ تا ۴ ساعت)
// هرگز به این اخبار نمی‌رسند و خبر خارجی هیچ‌وقت ارسال نمی‌شود.
// حداقل پنجره جست‌وجو ۲۴ ساعت است (مطابق Baseline h24)؛ حذف تکرار توسط
// TelegramDelivery (unique per article+chat) انجام می‌شود، پس پنجره پهن امن است.
const ENGINE_LAG_COMPENSATION_MIN = 1440; // دقیقه — ۲۴ ساعت
// ارسال گروهی: وقتی خبرهای یک تیک از حد آستانه بیشتر شد، هر پیام
// ۲ یا ۳ خبر را با هم می‌فرستد تا تعداد پیام‌ها منفجر نشود
const DIGEST_THRESHOLD = 6; // بیش از ۶ خبر در یک تیک → پیام گروهی
const DIGEST_BATCH_SIZE = 3; // هر پیام گروهی حداکثر ۳ خبر
// ارسال تکی با فاصله زمانی (دستور ادمین — «خبرها با یک دقیقه فاصله ارسال شوند»):
// هر خبر به همه چت‌های مقصد پشت‌سرهم می‌رود و خبر بعدی پس از ۶۰ ثانیه
export const TELEGRAM_SEND_SPACING_MS = 60_000;

interface SchedulerState {
  timer?: ReturnType<typeof setInterval>;
  drainTimer?: ReturnType<typeof setInterval>;
  ticking: boolean;
  polling: boolean;
  draining: boolean;
  telegramOffset: number | null;
  lastTelegramPollAt: number;
  lastSendAt: number;
  backoffUntil: number; // توقف ارسال تا این زمان (429 تلگرام)
  consecutive429: number;
  runningMonitors: Set<number>; // پایش‌های در حال اجرا — جلوگیری از اجرای موازی
}

const g = globalThis as unknown as { __petroMonitorScheduler?: SchedulerState };
const state: SchedulerState = (g.__petroMonitorScheduler ??= {
  ticking: false,
  polling: false,
  draining: false,
  telegramOffset: null,
  lastTelegramPollAt: 0,
  lastSendAt: 0,
  backoffUntil: 0,
  consecutive429: 0,
  runningMonitors: new Set(),
});

/** شروع Scheduler — فقط یک بار در هر پروسه */
export function startMonitorScheduler(): void {
  if (state.timer) return;
  state.timer = setInterval(() => {
    void tick().catch(() => {});
  }, TICK_MS);
  console.log('[monitor-scheduler] started — tick every 30s');
  // صف ارسال تکی تلگرام — مستقل از تیک، با فاصله زمانی ثابت بین پیام‌ها
  if (!state.drainTimer) {
    state.drainTimer = setInterval(() => {
      void drainQueuedTelegram().catch(() => {});
    }, 1000);
    console.log('[monitor-scheduler] telegram single-send queue drain started (spacing 60s)');
  }
}

export function stopMonitorScheduler(): void {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = undefined;
  }
  if (state.drainTimer) {
    clearInterval(state.drainTimer);
    state.drainTimer = undefined;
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
    // بازیابی jobهای صف بازنویسی (پس از Restart یا خطای موقت) — حداکثر ۲ در هر تیک
    await runQueuedEditorial(2).catch(() => {});
    return { monitorRuns, telegramPoll: true };
  } finally {
    state.ticking = false;
  }
}

/** اجرای حداکثر n job از صف بازنویسی AI */
async function runQueuedEditorial(max: number): Promise<number> {
  const jobs = await db.editorialJob.findMany({ where: { state: 'QUEUED_FOR_AI' }, take: max, orderBy: { startedAt: 'asc' } });
  let ran = 0;
  for (const j of jobs) {
    try {
      await processEditorialJob(j.id);
      ran++;
    } catch {
      /* خطا در خودِ processEditorialJob ثبت می‌شود */
    }
  }
  return ran;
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

// ─── ارسال تکی تلگرام با فاصله زمانی (صف پایش‌های حالت single) ──

/** تراز صف: هر فراخوانی یک خبر (همه نسخه‌های چت‌های همان مقاله)؛ فاصله ۱ دقیقه بین خبرها؛
 *  در 429 زمان Retry-After + وقفه افزایشی رعایت می‌شود و بقیه نسخه‌ها در صف می‌مانند. */
export async function drainQueuedTelegram(): Promise<void> {
  if (state.draining) return;
  const now = Date.now();
  if (now < state.backoffUntil) return;
  if (state.lastSendAt > 0 && now - state.lastSendAt < TELEGRAM_SEND_SPACING_MS) return;
  state.draining = true;
  try {
    const monitors = await db.monitoredKeyword.findMany({ where: { sendMode: 'single', active: true }, select: { id: true } });
    if (monitors.length === 0) return;
    const monitorIds = monitors.map((m) => m.id);
    const row = await db.telegramDelivery.findFirst({
      where: { state: 'QUEUED_FOR_TELEGRAM', monitorId: { in: monitorIds } },
      orderBy: { createdAt: 'asc' },
    });
    if (!row) return;
    const settings = await getTelegramSettings();
    if (!settings.botToken || !settings.chatId) return;
    // همه ردیف‌های در انتظار همین مقاله (نسخه‌های چت‌های مقصد) — یک خبر = یک نوبت ارسال؛
    // همه نسخه‌های همان خبر پشت‌سرهم می‌روند و خبر بعدی پس از فاصله ۱ دقیقه‌ای ارسال می‌شود
    const siblings = await db.telegramDelivery.findMany({
      where: { state: 'QUEUED_FOR_TELEGRAM', articleId: row.articleId },
      orderBy: { createdAt: 'asc' },
    });
    if (siblings.length === 0) return;
    let sentAny = false;
    for (const sib of siblings) {
      const article = await db.article.findUnique({ where: { id: sib.articleId } });
      if (!article) {
        await db.telegramDelivery.delete({ where: { id: sib.id } }).catch(() => {});
        continue;
      }
      // برچسب‌ها و شواهد تازه خوانده می‌شوند — اگر خبر در چند خانواده مطابق شده باشد
      // همه برچسب‌های شناخته‌شده تا لحظه ارسال در یک پیام می‌آیند
      const labels = safeParse<string[]>(sib.keywords || '[]', []);
      const evidence = safeParse<ProductMatch[]>(article.labelEvidence || '[]', []);
      const dto = articleRowToDto(article);
      // ترجمه فارسی تیتر/لید برای پیام ربات — کش‌شده؛ هر خبر فقط بار اول ترجمه می‌شود
      const persian = await getBotPersian(article).catch(() => null);
      try {
        const msg = await sendMessage(
          sib.chatId,
          buildArticleMessage(dto, labels, evidence, persian),
          { replyMarkup: approveKeyboard(sib.id), threadId: sib.threadId ?? settings.threadId, replyTo: null },
        );
        await db.telegramDelivery.update({
          where: { id: sib.id },
          data: { messageId: msg.message_id, state: 'PENDING_REVIEW', sentAt: new Date(), statusNote: 'در انتظار تصمیم تحریریه' },
        });
        state.consecutive429 = 0;
        sentAny = true;
      } catch (e) {
        if (e instanceof TelegramError && e.code === 429) {
          // Retry-After تلگرام + وقفه افزایشی — بقیه نسخه‌های همین خبر و خبر بعدی پس از وقفه تلاش می‌شوند
          const m = e.description.match(/retry after (\d+)/i);
          const retryAfterSec = m ? Number(m[1]) : 5;
          state.consecutive429++;
          state.backoffUntil = Date.now() + (retryAfterSec + state.consecutive429 * 5) * 1000;
          console.log(`[monitor-scheduler] telegram 429 — retry after ${retryAfterSec}s (backoff until ${new Date(state.backoffUntil).toISOString()})`);
          break;
        }
        const note = (e as Error).message.slice(0, 180);
        await db.telegramDelivery.update({ where: { id: sib.id }, data: { state: 'FAILED', statusNote: note } }).catch(() => {});
      }
    }
    if (sentAny) state.lastSendAt = Date.now();
  } finally {
    state.draining = false;
  }
}

function articleRowToDto(article: {
  id: number; fingerprint: string; sourceId: string; sourceDomain: string; titleOriginal: string; titlePersian: string | null;
  description: string | null; url: string; canonicalUrl: string; language: string; publishedAtUtc: Date | null;
}): ArticleDTO {
  return {
    id: article.id,
    fingerprint: article.fingerprint,
    sourceId: article.sourceId,
    sourceName: SOURCE_BY_ID.get(article.sourceId)?.nameFa ?? article.sourceId,
    sourceNameEn: article.sourceId,
    sourceDomain: article.sourceDomain,
    titleOriginal: article.titleOriginal,
    titlePersian: article.titlePersian,
    description: article.description,
    url: article.url,
    canonicalUrl: article.canonicalUrl,
    language: article.language,
    publishedAtUtc: article.publishedAtUtc?.toISOString() ?? null,
    dateOnly: null,
    dateSource: null,
    datePrecision: null,
    dateConfidence: null,
    publicAccessStatus: 'public_verified',
    relevanceScore: 0,
    matchedKeywords: [],
    discoveredByEngines: [],
    thumbnailUrl: null,
    retrievedAt: new Date().toISOString(),
    isNew: false,
  } as ArticleDTO;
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

/** اجرای یک پایش: جست‌وجو → Baseline/تشخیص جدید → ارسال به تلگرام */
export async function runMonitor(monitorId: number): Promise<{ rawCount: number; newCount: number; sentCount: number; baseline: boolean; jobStatus?: string; labelCount?: number }> {
  const m = await db.monitoredKeyword.findUnique({ where: { id: monitorId } });
  if (!m) throw new Error('پایش یافت نشد');

  // پنجره زمانی هم‌پوشان: از (آخرین اجرا − overlap) تا الان
  // حداقل پنجره ۲۴ ساعته برای جبران تأخیر ایندکس موتورها (Bing News RSS با تأخیر ۸ تا ۱۴ ساعت ایندکس می‌کند)
  const now = new Date();
  const overlapMs = Math.max(0, m.overlapMin, ENGINE_LAG_COMPENSATION_MIN) * 60_000;
  const windowStart = m.lastRunAt ? new Date(m.lastRunAt.getTime() - overlapMs) : null;

  // مترادف‌ها به‌صورت «عبارت کامل» — روی فاصله شکسته نمی‌شوند
  const synonymPhrases = [...splitPhraseList(m.faSynonyms ?? ''), ...splitPhraseList(m.enSynonyms ?? '')];
  const synonyms = joinPhraseList(synonymPhrases);

  // عبارت‌های جست‌وجو (ریشه‌ها) — اگر ست شده باشد کوئری موتور فقط با همین‌ها ساخته می‌شود؛
  // امتیازدهی ارتباط و تطبیق نهایی همچنان با کلیدواژه+مترادف‌های کامل انجام می‌شود.
  const searchSynonyms = (m.searchTerms ?? '').trim();

  let request: SearchRequest;
  if (windowStart) {
    request = {
      faKeyword: m.faKeyword ?? '',
      enKeyword: m.enKeyword ?? '',
      synonyms,
      searchSynonyms: searchSynonyms || undefined,
      exclude: m.exclude ?? '',
      timeRange: 'custom',
      customStart: windowStart.toISOString(),
      customEnd: now.toISOString(),
      matchMode: 'phrase',
      mode: 'quick',
      sources: safeParse<string[]>(m.sources, []),
      anySite: m.anySite === true,
      autoTranslate: true,
      monitorId: m.id,
    };
  } else {
    request = {
      faKeyword: m.faKeyword ?? '',
      enKeyword: m.enKeyword ?? '',
      synonyms,
      searchSynonyms: searchSynonyms || undefined,
      exclude: m.exclude ?? '',
      timeRange: m.timeRange || 'h24',
      customStart: null,
      customEnd: null,
      matchMode: 'phrase',
      mode: 'quick',
      sources: safeParse<string[]>(m.sources, []),
      anySite: m.anySite === true,
      autoTranslate: true,
      monitorId: m.id,
    };
  }

  const { jobId } = await startSearch(request);
  await waitForJob(jobId, 100_000);

  const job = getJob(jobId);
  const results = job?.results ?? [];
  const jobStatus = job?.status ?? 'missing';

  // گیت پایش‌های Preset کالایی — برچسب محصول/گرید فقط با شاهد واقعی
  const presetFamily = m.presetKey === COMMODITY_PRESET_KEY ? getCommodityFamily(m.familyKey) : null;
  // پایش‌های موضوعی پتروتایمز — شاهد موضوعی در تیتر/لید برای پذیرش کافی است
  const topicFamily = m.presetKey === TOPICS_PRESET_KEY ? getTopicFamily(m.familyKey) : null;

  // پایش فقط-انگلیسی (کلمه کلیدی فارسی حذف شده): معادل فارسی کلمه اصلی برای
  // تطبیق اخبار رسانه‌های فارسی — ترجمه در حافظه کش می‌شود و هزینه تکراری ندارد.
  // جست‌وجوی رسانه‌های فارسی هم در orchestrator با همان معادل انجام می‌شود (مسیر enOnly).
  let faForMatch: string | null = m.faKeyword;
  if (!faForMatch?.trim() && m.enKeyword?.trim()) {
    faForMatch = (await translateKeyword(m.enKeyword, 'en', 'fa')) ?? '';
  }

  // ثبت مقالات و تطبیق با کلمات پایش
  // ── گیت مستثنی‌های سراسری: خبری که تیتر/لیدش یکی از عبارت‌های مستثنی را دارد
  //    هرگز ثبت/ارسال نمی‌شود (آگهی استخدام، دوره، تبلیغات، مطالب آکادمیک و...)
  const globalExcludePhrases = await getGlobalExcludePhrases().catch(() => []);
  let globalExcludeLogged = 0;
  const GLOBAL_EXCLUDE_LOG_LIMIT = 40;

  const matched: { articleId: number; keywords: string[]; evidence: ProductMatch[] }[] = [];
  for (const dto of results) {
    const row = await db.article.findUnique({ where: { fingerprint: dto.fingerprint } });
    if (!row) continue;

    const excludeHit = findGlobalExcludeHit(globalExcludePhrases, row.titleOriginal, row.description);
    if (excludeHit) {
      if (globalExcludeLogged < GLOBAL_EXCLUDE_LOG_LIMIT) {
        globalExcludeLogged++;
        await db.rejectedResult
          .create({
            data: {
              jobId,
              url: row.url.slice(0, 500),
              title: (row.titleOriginal || '').slice(0, 300) || null,
              sourceId: row.sourceId,
              reason: `عبارت مستثنی سراسری: «${excludeHit.slice(0, 80)}»`,
            },
          })
          .catch(() => {});
      }
      continue;
    }

    let keywords: string[];
    let evidenceRows: ProductMatch[] = [];

    if (topicFamily) {
      // مسیر موضوعی: برچسب هر موضوع فقط با شاهد همان موضوع در تیتر/لید
      const res = matchTopics(
        { title: row.titleOriginal, lead: row.description, titleAlt: row.titlePersian },
        topicFamily,
      );
      if (res.matches.length === 0) {
        await db.rejectedResult
          .create({
            data: {
              jobId,
              url: row.url.slice(0, 500),
              title: (row.titleOriginal || '').slice(0, 300) || null,
              sourceId: row.sourceId,
              reason: 'پایش موضوعی: شاهد موضوعی در تیتر/لید تأیید نشد' + (res.rejected.length > 0 ? ` — ${res.rejected.slice(0, 2).join(' | ')}` : ''),
            },
          })
          .catch(() => {});
        continue;
      }
      keywords = [...new Set(res.matches.map((x) => x.label))].slice(0, 12);
    } else {
      const ok = articleMatchesKeywords(
        { titleOriginal: row.titleOriginal, titlePersian: row.titlePersian, description: row.description },
        { faKeyword: faForMatch, enKeyword: m.enKeyword, faSynonyms: m.faSynonyms, enSynonyms: m.enSynonyms },
      );
      if (!ok) continue;

      if (presetFamily) {
        // برچسب‌گذاری واژه‌نامه‌ای — گیت نهایی برای پایش کالایی
        const res = matchProductFamily({ title: row.titleOriginal, lead: row.description }, presetFamily);
        if (res.matches.length === 0) {
          // شفافیت: دلیل رد ثبت می‌شود
          await db.rejectedResult
            .create({
              data: {
                jobId,
                url: row.url.slice(0, 500),
                title: (row.titleOriginal || '').slice(0, 300) || null,
                sourceId: row.sourceId,
                reason: 'پایش کالایی: برچسب محصول تأیید نشد' + (res.rejected.length > 0 ? ` — ${res.rejected.slice(0, 2).join(' | ')}` : ''),
              },
            })
            .catch(() => {});
          continue;
        }
        evidenceRows = res.matches;
        keywords = [...new Set(res.matches.map((x) => x.label))].slice(0, 12);
        await mergeLabelEvidence(row.id, evidenceRows, keywords);
      } else {
        keywords = [m.name || m.faKeyword || m.enKeyword || `monitor-${m.id}`];
        // ثبت کلمات مطابق‌شده در خود مقاله
        try {
          const existing = JSON.parse(row.matchedKeywords || '[]') as string[];
          const kwLabel = keywords[0];
          if (!existing.includes(kwLabel)) {
            await db.article.update({ where: { id: row.id }, data: { matchedKeywords: JSON.stringify([...existing, kwLabel]) } });
          }
        } catch { /* ignore */ }
      }
    }
    matched.push({ articleId: row.id, keywords, evidence: evidenceRows });
  }

  const settings = await getTelegramSettings();
  let sentCount = 0;
  let baseline = false;

  if (!m.baselineDone) {
    // Baseline: ثبت بدون ارسال — گروه با اخبار قدیمی پر نمی‌شود (برای همه چت‌های مقصد)
    const chats = getConfiguredChats(settings);
    for (const it of matched.slice(0, 50)) {
      const chatList = chats.length > 0 ? chats : ['baseline'];
      for (const chat of chatList) {
        await db.telegramDelivery.upsert({
          where: { articleId_chatId: { articleId: it.articleId, chatId: chat } },
          create: { articleId: it.articleId, monitorId: m.id, chatId: chat, keywords: JSON.stringify(it.keywords), state: 'BASELINE', statusNote: 'baseline' },
          update: {},
        });
      }
    }
    // Baseline فقط پس از نخستین اجرای موفق تکمیل می‌شود — اجرای ناقص دوباره تلاش می‌کند
    if (jobStatus === 'done') {
      baseline = true;
      await db.monitoredKeyword.update({ where: { id: m.id }, data: { baselineDone: true } });
    }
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
        excludedByGlobal: globalExcludeLogged,
        jobStatus, // done | stopped | error — نتیجه خالی موفق، خطا و اجرای ناقص جدا ثبت می‌شوند
        sourcesWithIssues: job ? [...job.sourceStatuses.values()].filter((s) => s.status === 'error' || s.status === 'limited' || s.status === 'partial').length : null,
        labelCount: presetFamily ? matched.reduce((s, it) => s + it.keywords.length, 0) : undefined,
      }),
    },
  });

  return { rawCount: results.length, newCount: matched.length, sentCount, baseline, jobStatus, labelCount: matched.reduce((s, it) => s + it.keywords.length, 0) };
}

/** ادغام شواهد برچسب‌گذاری در مقاله — برچسب‌های همه خانواده‌ها جمع می‌شوند */
async function mergeLabelEvidence(articleId: number, matches: ProductMatch[], labels: string[]): Promise<void> {
  try {
    const row = await db.article.findUnique({ where: { id: articleId }, select: { labelEvidence: true, matchedKeywords: true } });
    const existing = safeParse<ProductMatch[]>(row?.labelEvidence || '[]', []);
    const sig = (e: ProductMatch) => `${e.subjectKey}|${e.lang}|${e.field}|${e.phrase}`;
    const seen = new Set(existing.map(sig));
    const merged = [...existing];
    for (const mm of matches) {
      if (!seen.has(sig(mm))) {
        merged.push(mm);
        seen.add(sig(mm));
      }
    }
    const kw = safeParse<string[]>(row?.matchedKeywords || '[]', []);
    const kwSet = new Set(kw);
    for (const l of labels) kwSet.add(l);
    await db.article.update({
      where: { id: articleId },
      data: {
        labelEvidence: JSON.stringify(merged.slice(0, 80)),
        matchedKeywords: JSON.stringify([...kwSet].slice(0, 40)),
      },
    });
  } catch { /* ignore */ }
}

/** ارسال اخبار جدید به همه چت‌های مقصد — یک خبر با چند کلمه فقط یک‌بار با همه کلمات
 *  حالت digest: اگر تعداد خبرهای تیک از آستانه بگذرد، پیام‌ها گروهی ارسال می‌شوند.
 *  حالت single: خبرها در صف قرار می‌گیرند و با فاصله ۵ ثانیه تکی تکی ارسال می‌شوند. */
async function deliverNewArticles(
  m: { id: number; sendMode: string },
  matched: { articleId: number; keywords: string[]; evidence: ProductMatch[] }[],
  settings: { chatId: string; chatIds: string[]; threadId: number | null; botToken: string },
): Promise<number> {
  // تجمیع کلمات: یک مقاله ممکن است در چند پایش هم‌زمان مطابق باشد
  const byArticle = new Map<number, { keywords: Set<string>; evidence: ProductMatch[] }>();
  for (const it of matched) {
    const entry = byArticle.get(it.articleId) ?? { keywords: new Set<string>(), evidence: [] };
    for (const k of it.keywords) entry.keywords.add(k);
    if (entry.evidence.length === 0 && it.evidence.length > 0) entry.evidence = it.evidence;
    byArticle.set(it.articleId, entry);
  }

  const chats = getConfiguredChats(settings);

  // ── حالت ارسال تکی: فقط صف‌گذاری؛ ارسال با فاصله ۵ ثانیه در drainQueuedTelegram ──
  if (m.sendMode === 'single') {
    let queued = 0;
    for (const chat of chats) {
      for (const [articleId, entry] of byArticle) {
        if (queued >= MAX_SINGLE_QUEUE_PER_RUN) break;
        const existing = await db.telegramDelivery.findUnique({
          where: { articleId_chatId: { articleId, chatId: chat } },
        });
        if (existing && existing.state !== 'FAILED') continue; // قبلاً رفته یا رد شده — یک ارسال برای هر مقصد
        if (existing && existing.state === 'FAILED') {
          // تلاش مجدد: ردیف ناموفق به صف برمی‌گردد
          await db.telegramDelivery.update({ where: { id: existing.id }, data: { state: 'QUEUED_FOR_TELEGRAM', statusNote: 'تلاش مجدد ارسال' } }).catch(() => {});
          queued++;
          continue;
        }
        await db.telegramDelivery.create({
          data: { articleId, monitorId: m.id, chatId: chat, threadId: settings.threadId, keywords: JSON.stringify([...entry.keywords]), state: 'QUEUED_FOR_TELEGRAM' },
        });
        queued++;
      }
    }
    if (queued > 0) void drainQueuedTelegram().catch(() => {});
    return queued;
  }

  // ── حالت گروهی (رفتار قبلی) ──
  const deliveredIds = new Set<number>(); // مقاله‌هایی که این تیک برای حداقل یک چت رفتند
  let totalSent = 0;

  for (const chat of chats) {
    // لیست خبرهای در انتظار این چت (بدون تکرار ارسال قبلی)
    const pending: PreparedArticle[] = [];
    for (const [articleId, entry] of byArticle) {
      if (pending.length + deliveredIds.size >= MAX_TELEGRAM_SENDS_PER_TICK) break;
      const article = await db.article.findUnique({ where: { id: articleId } });
      if (!article) continue;
      const existing = await db.telegramDelivery.findUnique({
        where: { articleId_chatId: { articleId, chatId: chat } },
      });
      if (existing && existing.state !== 'FAILED') continue; // قبلاً رفته یا رد شده
      const dto = articleRowToDto(article);
      pending.push({ articleId, keywords: [...entry.keywords], evidence: entry.evidence, article, existing, dto });
    }
    if (pending.length === 0) continue;

    if (pending.length > DIGEST_THRESHOLD) {
      // ── ارسال گروهی: هر پیام حداکثر ۳ خبر با دکمه مستقل برای هر خبر ──
      for (let i = 0; i < pending.length; i += DIGEST_BATCH_SIZE) {
        const batch = pending.slice(i, i + DIGEST_BATCH_SIZE);
        const okIds = await sendDigestBatch(chat, batch, m.id, settings);
        for (const id of okIds) {
          if (!deliveredIds.has(id)) {
            deliveredIds.add(id);
            totalSent++;
          }
        }
      }
    } else {
      // ── ارسال تک‌خبری (رفتار قبلی) ──
      for (const p of pending) {
        const ok = await sendSingleArticle(chat, p, m.id, settings);
        if (ok && !deliveredIds.has(p.articleId)) {
          deliveredIds.add(p.articleId);
          totalSent++;
        }
      }
    }
  }
  return totalSent;
}

interface PreparedArticle {
  articleId: number;
  keywords: string[];
  evidence: ProductMatch[];
  article: { id: number };
  existing: { id: number; state: string } | null;
  dto: ArticleDTO;
}

/** ارسال یک خبر با پیام مستقل + دکمه تأیید/رد */
async function sendSingleArticle(chat: string, p: PreparedArticle, monitorId: number, settings: { threadId: number | null }): Promise<boolean> {
  let deliveryRow = p.existing;
  try {
    if (!deliveryRow) {
      deliveryRow = await db.telegramDelivery.create({
        data: { articleId: p.articleId, monitorId, chatId: chat, threadId: settings.threadId, keywords: JSON.stringify(p.keywords), state: 'QUEUED_FOR_TELEGRAM' },
      });
    }
    const persian = await getBotPersian(p.dto).catch(() => null);
    const msg = await sendMessage(
      chat,
      buildArticleMessage(p.dto, p.keywords, p.evidence, persian),
      { replyMarkup: approveKeyboard(deliveryRow.id), threadId: settings.threadId, replyTo: null },
    );
    await db.telegramDelivery.update({
      where: { id: deliveryRow.id },
      data: { messageId: msg.message_id, state: 'PENDING_REVIEW', sentAt: new Date(), statusNote: 'در انتظار تصمیم تحریریه' },
    });
    return true;
  } catch (e) {
    // خطای موقت/دائمی یک چت — بقیه بدون وقفه ادامه می‌دهند
    const note = (e as Error).message.slice(0, 180);
    const id = deliveryRow?.id ?? p.existing?.id;
    if (id) {
      await db.telegramDelivery.update({ where: { id }, data: { state: 'FAILED', statusNote: note } }).catch(() => {});
    }
    return false;
  }
}

/** ارسال دسته‌ای ۲-۳ خبری در یک پیام — هر خبر با دکمه‌های خودش */
async function sendDigestBatch(
  chat: string,
  batch: PreparedArticle[],
  monitorId: number,
  settings: { threadId: number | null },
): Promise<number[]> {
  const entries: DigestEntry[] = [];
  const rows: { id: number }[] = [];
  for (const p of batch) {
    let row = p.existing;
    if (!row) {
      row = await db.telegramDelivery.create({
        data: { articleId: p.articleId, monitorId, chatId: chat, threadId: settings.threadId, keywords: JSON.stringify(p.keywords), state: 'QUEUED_FOR_TELEGRAM' },
      });
    }
    rows.push({ id: row.id });
    const persian = await getBotPersian(p.dto).catch(() => null);
    entries.push({ deliveryId: row.id, article: p.dto, keywords: p.keywords, evidence: p.evidence, persian });
  }
  try {
    const { text, keyboard } = buildDigestMessage(entries);
    const msg = await sendMessage(chat, text, { replyMarkup: keyboard, threadId: settings.threadId, replyTo: null });
    for (const r of rows) {
      await db.telegramDelivery.update({
        where: { id: r.id },
        data: { messageId: msg.message_id, state: 'PENDING_REVIEW', sentAt: new Date(), statusNote: 'دسته خبری — در انتظار تصمیم تحریریه' },
      }).catch(() => {});
    }
    return batch.map((p) => p.articleId);
  } catch (e) {
    const note = (e as Error).message.slice(0, 180);
    for (const r of rows) {
      await db.telegramDelivery.update({ where: { id: r.id }, data: { state: 'FAILED', statusNote: note } }).catch(() => {});
    }
    return [];
  }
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
