# Task 4 — PetroTimes Telegram Editorial Workflow UI Panels

Agent: Z.ai Code — Task ID: 4
Status: COMPLETE (frontend). `bun run lint` passes clean. No browser testing performed (user will test).

## Files changed (frontend mission)

1. **`src/components/news/dialogs.tsx`** — MonitorDialog rewritten to v2 (same export name and props `{ open, onOpenChange }`).
   - Add form now has: نام موضوع، کلمه کلیدی فارسی، کلمه کلیدی انگلیسی، مترادف‌های فارسی، مترادف‌های انگلیسی، کلمات مستثنی، بازه زمانی جست‌وجو (select from `TIME_RANGES`)، ارسال به تلگرام Switch (default true), Thread ID تلگرام (optional numeric).
   - **فاصله زمانی بررسی — manual selection (core request)**: preset chips `۱ / ۳ / ۵ / ۱۰ / ۱۵ / ۳۰ / ۶۰ دقیقه` PLUS free numeric Input labeled «فاصله دستی (دقیقه)» (1..1440). Clicking a chip writes into the input; typing overrides; chip highlights when its value equals the input. Default 15. Sent as `intervalMin`, clamped client-side to 1..1440.
   - POST body: `{ name, faKeyword, enKeyword, faSynonyms, enSynonyms, exclude, timeRange, sources: [], intervalMin, telegramSend, threadId }` — verified end-to-end against the live API (created/read/deleted a smoke item successfully).
   - List items show: name (or keywords), fa/en keywords, «هر X دقیقه» badge, «تلگرام» badge when `telegramSend`, «پایه ثبت شد» badge when `baselineDone`, «غیرفعال» badge when inactive, lastRunAt / nextRunAt in Tehran time (`Intl.DateTimeFormat fa-IR / Asia/Tehran`), lastResult summary (منطبق/جدید/ارسال‌شده via `faNum`), active Switch, and per-item actions: «اجرای فوری» (POST `/api/monitor/run` `{ id }`), «ریست پایه» (PATCH `{ id, resetBaseline: true }`), delete (DELETE `/api/monitor?id=`). Toasts reflect baseline/newCount/sentCount per run result.
   - «بررسی همین حالا» button kept (POST `/api/monitor/run` without id). 30s auto-refresh kept. Removed unused `Power` icon import; added `Play`, `RotateCcw`.

2. **`src/components/news/editorial-dialogs.tsx`** (NEW) — three dialogs, same visual language as dialogs.tsx (text-[15px] titles, text-[12px] descriptions, text-[13px]/text-[10px] body, rounded-lg border cards, bg-muted/30 p-3 sections, ScrollArea + `news-scroll`, dir="rtl", sonner toasts, faNum everywhere, amber note boxes matching SettingsDialog pattern):
   - **`TelegramDialog`** — status row with colored dot (ok=emerald / error=red / untested=zinc) + statusMessage + @botUsername; botTokenMasked shown beside the token label; Bot Token (dir=ltr, type=password, placeholder «فقط اگر تغییر می‌دهید وارد کنید»), Chat ID, Thread ID (optional, numeric), نام گروه, شناسه‌های عددی مجاز (dir=ltr, comma separated; GET returns number[] → joined to string for the input, POST sends the string back), ارسال خودکار Switch. Save POST `/api/telegram/settings` (botToken only included when typed). «تست اتصال» / «ارسال پیام آزمایشی» POST `/api/telegram/test` `{ kind }`, result toasted, settings reloaded after. Security note verbatim: «کلید ربات فقط در سرور ذخیره می‌شود و به مرورگر کامل ارسال نمی‌شود.»
   - **`AiDialog`** — usage row (مصرف امروز/ماه + سقف‌ها + پیکربندی badge); OpenRouter API Key (dir=ltr, empty = keep existing, masked shown); Model ID as Input (dir=ltr) + «دریافت مدل‌ها» button loading `/api/ai/models` + a fill-on-change select over the fetched list; free models (promptPrice=0 && completionPrice=0) get «رایگان» badge next to the input and «— رایگان» suffix in options; مدل جایگزین select with «— بدون جایگزین —» (value ''); Temperature (step 0.1, 0..2), حداکثر توکن خروجی، مهلت درخواست (ms), تعداد Retry، سقف روزانه/ماهانه (دلار) — all numeric inputs in grid-cols-2; «تست اتصال» POST `/api/ai/test` renders sample/model/duration in a muted box; section «پرامپت سیستمی تحریریه»: GET `/api/prompt` → Textarea (rows 8, dir=rtl, text-[12px]), versions count badge, «ذخیره نسخه جدید» (POST `{ content }` → toast shows new version number) and «بازگشت به پیش‌فرض» (POST `{ reset: true }`); note verbatim: «هوش مصنوعی فقط پس از تأیید سردبیر در تلگرام فراخوانی می‌شود؛ پایش و جست‌وجو به آن وابسته نیستند.»
   - **`EditorialQueueDialog`** — loads `/api/editorial/queue?state=X` on open + filter change + every 30s; also fetches `/api/editorial/stats` for the summary row (زمان‌بند فعال/غیرفعال with dot، ارسال‌شده، تأییدشده، ردشده، فایل تولیدشده، هزینه AI دلار — all faNum) and «اجرای صف پردازش» POST `/api/editorial/run` (toasts `processed`); state chips from `response.stats` with Persian labels; filter select («همه وضعیت‌ها» + states present in stats, ordered); items show title link (target _blank, titlePersian fallback to title), sourceId, keywords joined « | », Tehran/Shamsi publish time (reuses `formatArticleTime`), statusNote muted, تأییدکننده/ردکننده when present, per-output download links `<a href="/api/editorial/output/{o.id}" download>` labeled fileName + «امتیاز کیفیت: faNum(qualityScore)»; badge variants: destructive for FAILED/REJECTED, secondary for DELIVERED/FILE_GENERATED, default for PENDING_REVIEW (and other active states), outline for BASELINE; baseline rows rendered muted with badge «پایه — ارسال نشد».

3. **`src/components/news/header-bar.tsx`** — added optional props `onOpenTelegram` / `onOpenAi` / `onOpenEditorial` and three tooltip icon buttons in the exact existing pattern (lucide `Send`, `Bot`, `Inbox`), placed between History and Settings.

4. **`src/app/page.tsx`** — purely additive: imported the three dialogs from `editorial-dialogs`, added `telegramOpen/aiOpen/editorialOpen` state, passed the three callbacks to `HeaderBar`, rendered the three dialogs. Nothing else touched (verified via git diff — only additive lines).

## Decisions made

- **timeRange select excludes `custom`** — the monitor backend has no customStart/customEnd handling, so offering «بازه سفارشی» would silently misbehave. All other 18 TIME_RANGES ids are offered.
- **Queue filter select options are dynamic** (`all` + states present in `response.stats`, ordered by a fixed STATE_ORDER list) instead of a hardcoded state list, because SENT_TO_TELEGRAM/PENDING_REVIEW, QUEUED_FOR_AI/AI_PROCESSING and FILE_GENERATED/DELIVERED share identical Persian labels per spec; listing absent states would create confusing duplicate-looking options. Badge/label mapping itself follows the spec exactly.
- **Added `QUALITY_CHECK: 'کنترل کیفیت'`** to the label map as a fallback — the state appears in the backend groupBy aggregation (stats route) but was not in the spec list; unknown states fall back to the raw state string.
- Queue item primary link text uses `titlePersian || title` (backend provides the translated title; falls back cleanly when null).
- API-key/token inputs use `type="password"` with the masked value shown as hint text (matches backend "empty = keep" contract; token/key never re-rendered in clear text).

## Backend repairs (constraint deviation — documented)

The task said backend is done and verified, but the dev server was hard-down (every route returned 500, including the pre-existing search UI) due to three objective backend defects flagged by `tsc` as well. I applied the smallest possible corrections, none of which change intended behavior:

1. `src/lib/news/monitor-scheduler.ts:11` — imported `getJob` from `./orchestrator`, but orchestrator does not export it (it imports it from `./job-store`). Turbopack failed the whole build: "Export getJob doesn't exist in target module". Fix: `import { startSearch } from './orchestrator'; import { getJob } from './job-store';` (signature `getJob(id): RunningJob | undefined` matches both usages: `.results`, `.status`).
2. `src/lib/news/system-prompt.ts` — used `db` without importing it → runtime `ReferenceError: db is not defined` crashed GET `/api/prompt` (which feeds AiDialog's prompt section). Fix: added `import { db } from '@/lib/db';`.
3. `src/app/api/editorial/stats/route.ts:20` — `db.editorialJob.aggregate({ _avg: { startedAt: true } })` is invalid Prisma (cannot `_avg` a DateTime; TS2353 confirmed it) → GET `/api/editorial/stats` 500ed (feeds EditorialQueueDialog summary row). The destructured `avgDuration` was never used in the response, so the aggregate was removed entirely; all other queries untouched.

I did NOT touch any other backend file; all other backend logic left exactly as delivered.

## Operational note (dev server)

The running dev server had compiled the broken instrumentation at boot and Turbopack keeps boot-time instrumentation compile errors until restart (HMR does not retry them; verified — fixing the file on disk did not clear the cached error). I stopped the wedged `bun run dev` and relaunched it with the platform's own command (`bun run dev`, logs to `dev.log`, via `start-stop-daemon --background` so it persists). Server is healthy now: `GET /` 200, and all dialog endpoints return 200 (`/api/monitor`, `/api/editorial/queue`, `/api/editorial/stats`, `/api/telegram/settings`, `/api/ai/settings`, `/api/ai/models`, `/api/prompt`). Monitor scheduler bootstrapped (tick every 30s) and recorded a baseline run for the existing monitor.

## Verification performed (API-level, not browser)

- `bun run lint` → clean, zero errors/warnings.
- `tsc --noEmit` → no errors in any file I created/edited (only pre-existing errors remain in backend libs and the pre-existing `<DropdownMenuContent dir="rtl">` line in page.tsx which I did not touch).
- POST/GET/DELETE `/api/monitor` round-trip with the exact v2 body → fields persisted correctly (intervalMin 7, timeRange h6, synonyms, exclude, telegramSend).
- POST `/api/monitor/run {id}` → `{ rawCount, newCount, sentCount, baseline }` shape consumed correctly by the per-item run handler.
- POST `/api/telegram/settings` with comma-separated IDs → parsed to `[11111111, 22222222]` (matches dialog input format); test connection returns `{ ok:false, error }` → toast path; settings reset to clean state afterwards.
- POST `/api/editorial/run` → `{ ok, processed }`; POST `/api/ai/test` without key → `{ ok:false, error }` → toast path.
