// ─────────────────────────────────────────────────────────────
// Preset قابل تکرار پایش بازار کالا — شناسه پایدار: commodity-spot-v1
//
// - هر خانواده واژه‌نامه یک رکورد MonitoredKeyword می‌سازد
//   (کلید پایدار: presetKey + familyKey) — اجرای دوم رکوردهای همین
//   preset را شناسایی و فقط محتوای عبارت‌ها را به‌روز می‌کند؛
//   تاریخچه، Baseline، مقصد تلگرام و تنظیمات دستی حفظ می‌شود.
// - گروه‌بندی زمانی: ۰۱-۰۴ هر ۶۰ دقیقه | ۰۵-۱۰ هر ۱۲۰ | ۱۱-۱۶ هر ۲۴۰
// - شروع پلکانی: رکوردهای جدید با آفست ۲ دقیقه‌ای اولین اجرا می‌گیرند
//   تا در راه‌اندازی اول ۱۶ پایش هم‌زمان سرریز نشوند.
// - ارسال تلگرام تکی با فاصله ۵ ثانیه (sendMode=single)
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { COMMODITY_FAMILIES, type GlossaryFamily } from './commodity-glossary';
import { joinPhraseList, splitPhraseList } from './normalize';
import { buildQueriesForSource } from './query-builder';
import { normalizeCommodityText } from './product-match';
import { SOURCES } from './sources';

export const COMMODITY_PRESET_KEY = 'commodity-spot-v1';
export const GROUP_INTERVAL_MIN: Record<number, number> = { 1: 60, 2: 120, 3: 240 };
export const TELEGRAM_SEND_SPACING_MS = 5000; // فاصله ارسال تکی به تلگرام
const STAGGER_OFFSET_MS = 2 * 60_000; // آفست شروع پلکانی هر خانواده

// مستثنی‌های فعلی سردبیر (از تنظیمات واقعی رکوردهای موجود خوانده شد) —
// در به‌روزرسانی، exclude موجود رکورد دست‌نخورده می‌ماند؛ فقط برای رکوردهای تازه همین پیش‌فرض می‌آید
export const EDITOR_DEFAULT_EXCLUDE = 'فوتبال,صهیونیستی,صهیونیست,اسرائیل,بازیکن';

// ─── استخراج عبارت‌ها از واژه‌نامه ───────────────────────────

export function familyAllPhrases(family: GlossaryFamily): { fa: string[]; en: string[] } {
  const fa: string[] = [];
  const en: string[] = [];
  for (const s of family.subjects) {
    for (const f of s.faForms) fa.push(f.p);
    for (const f of s.enForms) en.push(f.p);
  }
  for (const f of family.familyForms?.fa ?? []) fa.push(f.p);
  for (const f of family.familyForms?.en ?? []) en.push(f.p);
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

export function familyDetectPhrases(family: GlossaryFamily): { fa: string[]; en: string[] } {
  const fa: string[] = [];
  const en: string[] = [];
  for (const s of family.subjects) {
    for (const f of s.faForms) if (f.detect) fa.push(f.p);
    for (const f of s.enForms) if (f.detect) en.push(f.p);
  }
  for (const f of family.familyForms?.fa ?? []) if (f.detect) fa.push(f.p);
  for (const f of family.familyForms?.en ?? []) if (f.detect) en.push(f.p);
  return { fa: [...new Set(fa)], en: [...new Set(en)] };
}

export interface PresetFamilySpec {
  familyKey: string;
  title: string;
  group: 1 | 2 | 3;
  intervalMin: number;
  name: string;
  faKeyword: string;
  enKeyword: string;
  faSynonyms: string;
  enSynonyms: string;
  faPhrases: string[];
  enPhrases: string[];
  faDetect: string[];
  enDetect: string[];
}

export function buildPresetSpecs(): PresetFamilySpec[] {
  return COMMODITY_FAMILIES.map((family) => {
    const all = familyAllPhrases(family);
    const detect = familyDetectPhrases(family);
    const faKeyword = detect.fa[0] ?? all.fa[0] ?? '';
    const enKeyword = detect.en[0] ?? all.en[0] ?? '';
    const faSyn = all.fa.filter((p) => p !== faKeyword);
    const enSyn = all.en.filter((p) => p !== enKeyword);
    return {
      familyKey: family.key,
      title: family.title,
      group: family.group,
      intervalMin: GROUP_INTERVAL_MIN[family.group],
      name: `${family.title} — پایش کالاداده`,
      faKeyword,
      enKeyword,
      faSynonyms: joinPhraseList(faSyn),
      enSynonyms: joinPhraseList(enSyn),
      faPhrases: all.fa,
      enPhrases: all.en,
      faDetect: detect.fa,
      enDetect: detect.en,
    };
  });
}

// ─── تخمین بار: chunk کوئری و درخواست موتور ─────────────────

function sourceByLang(lang: 'fa' | 'en') {
  return SOURCES.find((s) => s.language === lang) ?? SOURCES[0];
}

export function estimateFamilyEngineLoad(spec: PresetFamilySpec, sources: { fa: number; en: number }): { faChunks: number; enChunks: number; engineRequestsPerRun: number } {
  const req = {
    faKeyword: spec.faKeyword,
    enKeyword: spec.enKeyword,
    synonyms: [spec.faSynonyms, spec.enSynonyms].filter(Boolean).join(', '),
    exclude: '',
    timeRange: 'h24',
    customStart: null,
    customEnd: null,
    matchMode: 'phrase' as const,
    mode: 'quick' as const,
    sources: [],
    autoTranslate: false,
  };
  const faChunks = buildQueriesForSource(sourceByLang('fa'), req).length;
  const enChunks = buildQueriesForSource(sourceByLang('en'), req).length;
  // هر کوئری در دو دسته news و general اجرا می‌شود
  const engineRequestsPerRun = faChunks * sources.fa * 2 + enChunks * sources.en * 2;
  return { faChunks, enChunks, engineRequestsPerRun };
}

// ─── شبیه‌سازی بودجه ۲۴ ساعته ───────────────────────────────

export interface BudgetSimulation {
  totalRuns: number;
  avgRunsPerHour: number;
  maxRunsInSliding60: number;
  maxWindowStart: string;
  perFamily: { familyKey: string; intervalMin: number; runs: number }[];
}

export function simulateBudget24h(offsetsMs?: number[]): BudgetSimulation {
  const specs = buildPresetSpecs();
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  const horizon = 24 * 3600_000;
  const runTimes: { at: number; familyKey: string; intervalMin: number }[] = [];
  const perFamily: BudgetSimulation['perFamily'] = [];
  specs.forEach((spec, i) => {
    const offset = offsetsMs?.[i] ?? i * STAGGER_OFFSET_MS;
    let runs = 0;
    for (let at = t0 + offset; at < t0 + horizon; at += spec.intervalMin * 60_000) {
      runTimes.push({ at, familyKey: spec.familyKey, intervalMin: spec.intervalMin });
      runs++;
    }
    perFamily.push({ familyKey: spec.familyKey, intervalMin: spec.intervalMin, runs });
  });
  // بیشترین تعداد اجرا در هر پنجره لغوان ۶۰ دقیقه‌ای (گام اسکن: ۱ دقیقه)
  const WINDOW_MS = 60 * 60_000; // پنجره ۶۰ دقیقه
  let maxCount = 0;
  let maxStart = t0;
  for (let w = t0; w <= t0 + horizon - 60_000; w += 60_000) {
    const count = runTimes.filter((r) => r.at >= w && r.at < w + WINDOW_MS).length;
    if (count > maxCount) {
      maxCount = count;
      maxStart = w;
    }
  }
  const totalRuns = runTimes.length;
  return {
    totalRuns,
    avgRunsPerHour: Math.round((totalRuns / 24) * 10) / 10,
    maxRunsInSliding60: maxCount,
    maxWindowStart: new Date(maxStart).toISOString(),
    perFamily,
  };
}

// ─── Dry-run / Apply / Rollback ─────────────────────────────

export interface DryRunRow {
  familyKey: string;
  title: string;
  group: number;
  intervalMin: number;
  action: 'create' | 'update' | 'unchanged';
  existingMonitorId?: number;
  faPhrases: { total: number; detect: number };
  enPhrases: { total: number; detect: number };
  faAdded: string[]; // عبارت‌های واقعاً جدید نسبت به رکورد فعلی
  enAdded: string[];
  faSynonymsChars: number;
  enSynonymsChars: number;
  faChunks: number;
  enChunks: number;
  notes: string[];
}

export interface DryRunReport {
  presetKey: string;
  rows: DryRunRow[];
  totals: {
    families: number;
    create: number;
    update: number;
    unchanged: number;
    faPhrasesTotal: number;
    enPhrasesTotal: number;
    monitorRunsPerHourPreset: number;
    engineRequestsPerHourPreset: number;
  };
  existingNonPreset: { count: number; runsPerHour: number; monitors: { id: number; name: string; intervalMin: number; active: boolean }[] };
  budget24h: BudgetSimulation;
}

async function currentSourceCounts(): Promise<{ fa: number; en: number }> {
  const enabled = await db.source.findMany({ where: { enabled: true }, select: { language: true } });
  return {
    fa: enabled.filter((s) => s.language === 'fa').length,
    en: enabled.filter((s) => s.language === 'en').length,
  };
}

/** مقایسه عبارت‌های spec با رکورد فعلی — خروجی: عبارت‌های واقعاً جدید (نرمال‌شده، بدون تکرار) */
function addedPhrases(specPhrases: string[], current: { keyword: string | null; synonyms: string }): string[] {
  const existing = new Set(
    splitPhraseList(`${current.keyword ?? ''},${current.synonyms}`).map((p) => normalizeCommodityText(p)),
  );
  existing.delete('');
  const seen = new Set<string>();
  const added: string[] = [];
  for (const p of specPhrases) {
    const n = normalizeCommodityText(p);
    if (!n || existing.has(n) || seen.has(n)) continue;
    seen.add(n);
    added.push(p);
  }
  return added;
}

export async function presetDryRun(): Promise<DryRunReport> {
  const specs = buildPresetSpecs();
  const existing = await db.monitoredKeyword.findMany({ where: { presetKey: COMMODITY_PRESET_KEY } });
  const byFamily = new Map(existing.map((m) => [m.familyKey ?? '', m]));
  const sourceCounts = await currentSourceCounts();

  const rows: DryRunRow[] = [];
  let faTotal = 0;
  let enTotal = 0;
  let enginePerHour = 0;
  for (const spec of specs) {
    const cur = byFamily.get(spec.familyKey);
    const action: DryRunRow['action'] = !cur ? 'create' : 'update';
    const load = estimateFamilyEngineLoad(spec, sourceCounts);
    enginePerHour += (load.engineRequestsPerRun * 60) / spec.intervalMin;
    faTotal += spec.faPhrases.length;
    enTotal += spec.enPhrases.length;
    const notes: string[] = [];
    if (cur && ![60, 120, 240].includes(cur.intervalMin)) notes.push(`فاصله دستی فعلی (${cur.intervalMin} دقیقه) حفظ می‌شود`);
    if (cur && cur.sendMode !== 'single') notes.push('حالت ارسال فعلی حفظ می‌شود');
    if (cur && cur.exclude && cur.exclude !== EDITOR_DEFAULT_EXCLUDE) notes.push('مستثنی‌های دستی سردبیر حفظ می‌شود');
    rows.push({
      familyKey: spec.familyKey,
      title: spec.title,
      group: spec.group,
      intervalMin: spec.intervalMin,
      action,
      existingMonitorId: cur?.id,
      faPhrases: { total: spec.faPhrases.length, detect: spec.faDetect.length },
      enPhrases: { total: spec.enPhrases.length, detect: spec.enDetect.length },
      faAdded: cur ? addedPhrases(spec.faPhrases, { keyword: cur.faKeyword, synonyms: cur.faSynonyms }) : [...spec.faPhrases],
      enAdded: cur ? addedPhrases(spec.enPhrases, { keyword: cur.enKeyword, synonyms: cur.enSynonyms }) : [...spec.enPhrases],
      faSynonymsChars: spec.faSynonyms.length,
      enSynonymsChars: spec.enSynonyms.length,
      faChunks: load.faChunks,
      enChunks: load.enChunks,
      notes,
    });
  }

  const others = await db.monitoredKeyword.findMany({ where: { presetKey: null } });
  const othersActive = others.filter((m) => m.active);
  const othersLoad = othersActive.reduce((sum, m) => sum + 60 / Math.max(1, m.intervalMin), 0);

  return {
    presetKey: COMMODITY_PRESET_KEY,
    rows,
    totals: {
      families: specs.length,
      create: rows.filter((r) => r.action === 'create').length,
      update: rows.filter((r) => r.action === 'update').length,
      unchanged: rows.filter((r) => r.action === 'unchanged').length,
      faPhrasesTotal: faTotal,
      enPhrasesTotal: enTotal,
      monitorRunsPerHourPreset: Math.round(rows.reduce((s, r) => s + 60 / r.intervalMin, 0) * 10) / 10,
      engineRequestsPerHourPreset: Math.round(enginePerHour),
    },
    existingNonPreset: {
      count: others.length,
      runsPerHour: Math.round(othersLoad * 10) / 10,
      monitors: others.map((m) => ({ id: m.id, name: m.name || `monitor-${m.id}`, intervalMin: m.intervalMin, active: m.active })),
    },
    budget24h: simulateBudget24h(),
  };
}

export interface ApplyReport {
  created: number;
  updated: number;
  readbackVerified: number;
  readbackErrors: string[];
  details: { familyKey: string; action: string; monitorId: number; firstRunAt?: string; intervalMin: number; intervalKeptManual?: boolean }[];
}

/** اعمال preset — idempotent؛ اجرای دوم رکوردهای موجود را به‌روز می‌کند (بدون رکورد تکراری) */
export async function presetApply(): Promise<ApplyReport> {
  const specs = buildPresetSpecs();
  const existing = await db.monitoredKeyword.findMany({ where: { presetKey: COMMODITY_PRESET_KEY } });
  const byFamily = new Map(existing.map((m) => [m.familyKey ?? '', m]));

  const report: ApplyReport = { created: 0, updated: 0, readbackVerified: 0, readbackErrors: [], details: [] };
  let index = 0;
  for (const spec of specs) {
    const cur = byFamily.get(spec.familyKey);
    let monitorId: number;
    let firstRunAt: string | undefined;
    let intervalKeptManual = false;

    if (!cur) {
      // شروع پلکانی — اولین اجرای هر خانواده بلافاصله پس از اعمال، با آفست ۲ دقیقه‌ای
      // (lastRunAt = اکنون − فاصله + آفست → سررسید اولین اجرا = اکنون + آفست)
      const intervalMs = spec.intervalMin * 60_000;
      const lastRunAt = new Date(Date.now() - intervalMs + index * STAGGER_OFFSET_MS);
      const firstRunDueAt = new Date(lastRunAt.getTime() + intervalMs);
      const row = await db.monitoredKeyword.create({
        data: {
          name: spec.name,
          faKeyword: spec.faKeyword || null,
          enKeyword: spec.enKeyword || null,
          faSynonyms: spec.faSynonyms,
          enSynonyms: spec.enSynonyms,
          exclude: EDITOR_DEFAULT_EXCLUDE, // مستثنی فعلی سردبیر برای رکوردهای تازه
          timeRange: 'h24',
          sources: '[]',
          intervalMin: spec.intervalMin,
          telegramSend: true,
          threadId: null,
          baselineDone: false,
          overlapMin: 120,
          presetKey: COMMODITY_PRESET_KEY,
          familyKey: spec.familyKey,
          sendMode: 'single',
          active: true,
          lastRunAt, // در آینده → تا لحظه سررسید پلکانی اجرا نمی‌شود
        },
      });
      monitorId = row.id;
      firstRunAt = firstRunDueAt.toISOString();
      report.created++;
      index++;
    } else {
      // حفظ تاریخچه/Baseline/مقصد تلگرام/وضعیت/مستثنی‌های سردبیر — فقط محتوای عبارت‌ها به‌روز می‌شود
      const keepManualInterval = ![60, 120, 240].includes(cur.intervalMin);
      intervalKeptManual = keepManualInterval;
      await db.monitoredKeyword.update({
        where: { id: cur.id },
        data: {
          name: spec.name,
          faKeyword: spec.faKeyword || null,
          enKeyword: spec.enKeyword || null,
          faSynonyms: spec.faSynonyms,
          enSynonyms: spec.enSynonyms,
          exclude: cur.exclude, // مستثنی‌های دستی سردبیر هرگز بازنویسی نمی‌شود
          ...(keepManualInterval ? {} : { intervalMin: spec.intervalMin }),
        },
      });
      monitorId = cur.id;
      report.updated++;
    }

    // ── تأیید بازخوانی: هیچ عبارتی نباید بی‌صدا ناقص ذخیره شده باشد ──
    const back = await db.monitoredKeyword.findUnique({ where: { id: monitorId } });
    const checks: [string, string, string][] = [
      ['faKeyword', spec.faKeyword, back?.faKeyword ?? ''],
      ['enKeyword', spec.enKeyword, back?.enKeyword ?? ''],
      ['faSynonyms', spec.faSynonyms, back?.faSynonyms ?? ''],
      ['enSynonyms', spec.enSynonyms, back?.enSynonyms ?? ''],
    ];
    const mismatch = checks.filter(([, expected, actual]) => expected !== actual);
    if (mismatch.length === 0) {
      report.readbackVerified++;
    } else {
      for (const [field] of mismatch) {
        report.readbackErrors.push(`خانواده ${spec.familyKey} — فیلد ${field} پس از بازخوانی با ورودی یکسان نیست`);
      }
    }
    report.details.push({ familyKey: spec.familyKey, action: cur ? 'update' : 'create', monitorId, firstRunAt, intervalMin: back?.intervalMin ?? spec.intervalMin, intervalKeptManual });
  }
  return report;
}

/** بازگردانی: همه پایش‌های preset غیرفعال می‌شوند (رکوردها و تاریخچه حفظ می‌شود) */
export async function presetRollback(): Promise<{ disabled: number; monitorIds: number[] }> {
  const rows = await db.monitoredKeyword.findMany({ where: { presetKey: COMMODITY_PRESET_KEY }, select: { id: true } });
  await db.monitoredKeyword.updateMany({ where: { presetKey: COMMODITY_PRESET_KEY }, data: { active: false } });
  return { disabled: rows.length, monitorIds: rows.map((r) => r.id) };
}

/** فعال‌سازی مجدد پس از بازگردانی */
export async function presetReactivate(): Promise<{ enabled: number }> {
  const res = await db.monitoredKeyword.updateMany({ where: { presetKey: COMMODITY_PRESET_KEY }, data: { active: true } });
  return { enabled: res.count };
}

export async function presetStatus() {
  const rows = await db.monitoredKeyword.findMany({
    where: { presetKey: COMMODITY_PRESET_KEY },
    orderBy: { id: 'asc' },
    select: { id: true, familyKey: true, name: true, intervalMin: true, active: true, baselineDone: true, sendMode: true, lastRunAt: true, lastResult: true },
  });
  return rows;
}
