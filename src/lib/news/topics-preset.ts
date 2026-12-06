// ─────────────────────────────────────────────────────────────
// Preset موضوعی نسخه پتروتایمز — شناسه پایدار: petrotimes-topics-v1
//
// - چهار خانواده موضوعی (A/B/C/D) هرکدام یک رکورد MonitoredKeyword می‌سازند
//   (کلید پایدار: presetKey + familyKey) — اجرای مجدد فقط عبارت‌ها را به‌روز
//   می‌کند؛ تاریخچه، Baseline، مقصد تلگرام، مستثنی‌های سردبیر و تنظیمات دستی حفظ است
// - مترادف‌های رکورد = فقط عبارت‌های کشف (detect) هر موضوع؛ بقیه صورت‌ها
//   در واژه‌نامه موضوعی برای تطبیق محلی و برچسب‌گذاری می‌مانند
// - شروع پلکانی: آفست ۲ دقیقه‌ای بین چهار پایش (پخش بار)
// - مستثنی سردبیر: پیش‌فرض از EDITOR_DEFAULT_EXCLUDE (خوانده از تنظیمات واقعی)
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { EDITOR_DEFAULT_EXCLUDE } from './commodity-preset';
import { TOPIC_FAMILIES, topicDetectPhrases, type TopicFamily } from './topic-glossary';
import { joinPhraseList, splitPhraseList } from './normalize';
import { buildQueriesForSource } from './query-builder';
import { normalizeCommodityText } from './product-match';
import { SOURCES } from './sources';

export const TOPICS_PRESET_KEY = 'petrotimes-topics-v1';
const STAGGER_OFFSET_MS = 2 * 60_000; // آفست شروع پلکانی هر پایش

export interface TopicFamilySpec {
  familyKey: string;
  letter: string;
  title: string;
  name: string;
  intervalMin: number;
  faKeyword: string;
  enKeyword: string;
  faSynonyms: string;
  enSynonyms: string;
  faPhrases: string[];
  enPhrases: string[];
  faDetect: string[];
  enDetect: string[];
  topics: { key: string; fa: string }[];
}

export function buildTopicSpecs(): TopicFamilySpec[] {
  return TOPIC_FAMILIES.map((family: TopicFamily) => {
    const all = {
      fa: family.topics.flatMap((t) => t.faForms.map((f) => f.p)),
      en: family.topics.flatMap((t) => t.enForms.map((f) => f.p)),
    };
    const detect = topicDetectPhrases(family);
    const faKeyword = detect.fa[0] ?? '';
    const enKeyword = detect.en[0] ?? '';
    // فقط عبارت‌های کشف در رکورد ذخیره می‌شود — بقیه برای تطبیق محلی
    const faSyn = detect.fa.filter((p) => p !== faKeyword);
    const enSyn = detect.en.filter((p) => p !== enKeyword);
    return {
      familyKey: family.key,
      letter: family.letter,
      title: family.title,
      name: family.name,
      intervalMin: family.intervalMin,
      faKeyword,
      enKeyword,
      faSynonyms: joinPhraseList(faSyn),
      enSynonyms: joinPhraseList(enSyn),
      faPhrases: [...new Set(all.fa)],
      enPhrases: [...new Set(all.en)],
      faDetect: detect.fa,
      enDetect: detect.en,
      topics: family.topics.map((t) => ({ key: t.key, fa: t.fa })),
    };
  });
}

// ─── تخمین بار ───────────────────────────────────────────────

function sourceByLang(lang: 'fa' | 'en') {
  return SOURCES.find((s) => s.language === lang) ?? SOURCES[0];
}

export function estimateTopicEngineLoad(spec: TopicFamilySpec, sources: { fa: number; en: number }): { faChunks: number; enChunks: number; engineRequestsPerRun: number } {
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
  const engineRequestsPerRun = faChunks * sources.fa * 2 + enChunks * sources.en * 2;
  return { faChunks, enChunks, engineRequestsPerRun };
}

// ─── Dry-run ────────────────────────────────────────────────

export interface TopicDryRunRow {
  familyKey: string;
  title: string;
  intervalMin: number;
  action: 'create' | 'update';
  existingMonitorId?: number;
  topics: number;
  faPhrases: { total: number; detect: number };
  enPhrases: { total: number; detect: number };
  faAdded: string[];
  enAdded: string[];
  faChunks: number;
  enChunks: number;
  notes: string[];
}

export interface TopicDryRunReport {
  presetKey: string;
  rows: TopicDryRunRow[];
  totals: {
    families: number;
    topics: number;
    create: number;
    update: number;
    faPhrasesTotal: number;
    enPhrasesTotal: number;
    monitorRunsPerHourTopics: number;
    engineRequestsPerHourTopics: number;
  };
}

async function currentSourceCounts(): Promise<{ fa: number; en: number }> {
  const enabled = await db.source.findMany({ where: { enabled: true }, select: { language: true } });
  return {
    fa: enabled.filter((s) => s.language === 'fa').length,
    en: enabled.filter((s) => s.language === 'en').length,
  };
}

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

export async function topicsDryRun(): Promise<TopicDryRunReport> {
  const specs = buildTopicSpecs();
  const existing = await db.monitoredKeyword.findMany({ where: { presetKey: TOPICS_PRESET_KEY } });
  const byFamily = new Map(existing.map((m) => [m.familyKey ?? '', m]));
  const sourceCounts = await currentSourceCounts();

  const rows: TopicDryRunRow[] = [];
  let enginePerHour = 0;
  let faTotal = 0;
  let enTotal = 0;
  for (const spec of specs) {
    const cur = byFamily.get(spec.familyKey);
    const load = estimateTopicEngineLoad(spec, sourceCounts);
    enginePerHour += (load.engineRequestsPerRun * 60) / spec.intervalMin;
    faTotal += spec.faPhrases.length;
    enTotal += spec.enPhrases.length;
    const notes: string[] = [];
    if (cur && cur.intervalMin !== spec.intervalMin) notes.push(`فاصله دستی فعلی (${cur.intervalMin} دقیقه) حفظ می‌شود`);
    if (cur && cur.exclude && cur.exclude !== EDITOR_DEFAULT_EXCLUDE) notes.push('مستثنی‌های دستی سردبیر حفظ می‌شود');
    rows.push({
      familyKey: spec.familyKey,
      title: spec.title,
      intervalMin: spec.intervalMin,
      action: !cur ? 'create' : 'update',
      existingMonitorId: cur?.id,
      topics: spec.topics.length,
      faPhrases: { total: spec.faPhrases.length, detect: spec.faDetect.length },
      enPhrases: { total: spec.enPhrases.length, detect: spec.enDetect.length },
      // diff بر پایه عبارت‌های کشف است (همان چیزی که در رکورد ذخیره می‌شود)؛
      // بقیه صورت‌ها عمداً فقط در واژه‌نامه موضوعی برای تطبیق محلی می‌مانند
      faAdded: cur ? addedPhrases(spec.faDetect, { keyword: cur.faKeyword, synonyms: cur.faSynonyms }) : [...spec.faDetect],
      enAdded: cur ? addedPhrases(spec.enDetect, { keyword: cur.enKeyword, synonyms: cur.enSynonyms }) : [...spec.enDetect],
      faChunks: load.faChunks,
      enChunks: load.enChunks,
      notes,
    });
  }

  return {
    presetKey: TOPICS_PRESET_KEY,
    rows,
    totals: {
      families: specs.length,
      topics: rows.reduce((s, r) => s + r.topics, 0),
      create: rows.filter((r) => r.action === 'create').length,
      update: rows.filter((r) => r.action === 'update').length,
      faPhrasesTotal: faTotal,
      enPhrasesTotal: enTotal,
      monitorRunsPerHourTopics: Math.round(rows.reduce((s, r) => s + 60 / r.intervalMin, 0) * 100) / 100,
      engineRequestsPerHourTopics: Math.round(enginePerHour),
    },
  };
}

// ─── Apply / Rollback / Status ──────────────────────────────

export interface TopicApplyReport {
  created: number;
  updated: number;
  readbackVerified: number;
  readbackErrors: string[];
  details: { familyKey: string; action: string; monitorId: number; firstRunAt?: string; intervalMin: number }[];
}

/** اعمال idempotent — اجرای مجدد صفر رکورد و صفر مترادف تکراری می‌سازد */
export async function topicsApply(): Promise<TopicApplyReport> {
  const specs = buildTopicSpecs();
  const existing = await db.monitoredKeyword.findMany({ where: { presetKey: TOPICS_PRESET_KEY } });
  const byFamily = new Map(existing.map((m) => [m.familyKey ?? '', m]));

  const report: TopicApplyReport = { created: 0, updated: 0, readbackVerified: 0, readbackErrors: [], details: [] };
  let index = 0;
  for (const spec of specs) {
    const cur = byFamily.get(spec.familyKey);
    let monitorId: number;
    let firstRunAt: string | undefined;

    if (!cur) {
      // شروع پلکانی — اولین اجرای هر پایش با آفست ۲ دقیقه‌ای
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
          exclude: EDITOR_DEFAULT_EXCLUDE, // مستثنی فعلی سردبیر
          timeRange: 'h24',
          sources: '[]',
          intervalMin: spec.intervalMin,
          telegramSend: true,
          threadId: null,
          baselineDone: false,
          overlapMin: 120,
          presetKey: TOPICS_PRESET_KEY,
          familyKey: spec.familyKey,
          sendMode: 'single',
          active: true,
          lastRunAt, // سررسید اولین اجرا = اکنون + آفست پلکانی
        },
      });
      monitorId = row.id;
      firstRunAt = firstRunDueAt.toISOString();
      report.created++;
      index++;
    } else {
      // حفظ تاریخچه/Baseline/مقصد تلگرام/مستثنی‌های سردبیر — فقط عبارت‌ها
      const keepManualInterval = cur.intervalMin !== spec.intervalMin;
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
        report.readbackErrors.push(`پایش ${spec.familyKey} — فیلد ${field} پس از بازخوانی با ورودی یکسان نیست`);
      }
    }
    report.details.push({ familyKey: spec.familyKey, action: cur ? 'update' : 'create', monitorId, firstRunAt, intervalMin: back?.intervalMin ?? spec.intervalMin });
  }
  return report;
}

export async function topicsStatus() {
  const rows = await db.monitoredKeyword.findMany({
    where: { presetKey: TOPICS_PRESET_KEY },
    orderBy: { id: 'asc' },
    select: { id: true, familyKey: true, name: true, intervalMin: true, active: true, baselineDone: true, sendMode: true, lastRunAt: true, lastResult: true },
  });
  return rows;
}
