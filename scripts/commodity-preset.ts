// ─────────────────────────────────────────────────────────────
// Preset پایش بازار کالا — commodity-spot-v1
// ابزار خط فرمان: پیش‌نمایش dry-run، اعمال، بازگردانی، فعال‌سازی مجدد، وضعیت
//
// اجرا (داخل ریشه پروژه):
//   bun scripts/commodity-preset.mjs --dry
//   bun scripts/commodity-preset.mjs --apply
//   bun scripts/commodity-preset.mjs --rollback
//   bun scripts/commodity-preset.mjs --reactivate
//   bun scripts/commodity-preset.mjs --status
//   bun scripts/commodity-preset.mjs --glossary [مسیر خروجی]
// ─────────────────────────────────────────────────────────────

import { glossaryStats, COMMODITY_FAMILIES } from '../src/lib/news/commodity-glossary';
import {
  COMMODITY_PRESET_KEY,
  presetDryRun,
  presetApply,
  presetRollback,
  presetReactivate,
  presetStatus,
  buildPresetSpecs,
  familyDetectPhrases,
} from '../src/lib/news/commodity-preset';

const arg = process.argv[2] ?? '--dry';

function p(num: number | string): string {
  return String(num).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

async function printDry() {
  const report = await presetDryRun();
  const stats = glossaryStats();
  console.log('═'.repeat(72));
  console.log(`Preset: ${COMMODITY_PRESET_KEY}  |  خانواده‌ها: ${p(stats.families)} | موضوعات: ${p(stats.subjects)} (محصول ${p(stats.products)} / گرید ${p(stats.grades)})`);
  console.log(`عبارت‌ها — فارسی: ${p(stats.faForms)} (کشف: ${p(stats.detectFa)}) | انگلیسی: ${p(stats.enForms)} (کشف: ${p(stats.detectEn)})`);
  console.log('═'.repeat(72));
  console.log('گروه | فاصله | عمل | خانواده | عبارت fa/en (کشف) | جدید fa/en | chunk fa/en | شناسه پایش');
  for (const r of report.rows) {
    console.log(
      `${p(r.group).padStart(4)} | ${p(r.intervalMin + ' دقیقه').padStart(10)} | ${r.action === 'create' ? 'ایجاد' : 'به‌روزرسانی'} | ${r.title} | ${p(r.faPhrases.total)}/${p(r.enPhrases.total)} (${p(r.faPhrases.detect)}/${p(r.enPhrases.detect)}) | ${p(r.faAdded.length)}/${p(r.enAdded.length)} | ${p(r.faChunks)}/${p(r.enChunks)} | ${r.existingMonitorId ?? '—'}`,
    );
    if (r.faAdded.length > 0) console.log(`      + fa (${p(r.faAdded.length)}): ${r.faAdded.join('، ')}`);
    if (r.enAdded.length > 0) console.log(`      + en (${p(r.enAdded.length)}): ${r.enAdded.join('، ')}`);
    for (const n of r.notes) console.log(`      توجه: ${n}`);
  }
  console.log('─'.repeat(72));
  console.log(`مجموع preset: ${p(report.totals.create)} ایجاد | ${p(report.totals.update)} به‌روزرسانی`);
  console.log(`بار preset: ${p(report.totals.monitorRunsPerHourPreset)} اجرای پایش در ساعت`);
  console.log(`درخواست واقعی به موتور (SearXNG) در ساعت: ${p(report.totals.engineRequestsPerHourPreset)} (هر اجرا × رسانه‌ها × دو دسته news/general × تعداد chunk)`);
  console.log(`پایش‌های غیر-preset فعلی: ${p(report.existingNonPreset.count)} رکورد (${p(report.existingNonPreset.runsPerHour)} اجرا در ساعت برای فعال‌ها)`);
  for (const m of report.existingNonPreset.monitors) {
    console.log(`   - id=${m.id} | ${m.name} | هر ${p(m.intervalMin)} دقیقه | ${m.active ? 'فعال' : 'غیرفعال'}`);
  }
  console.log('─'.repeat(72));
  console.log(`شبیه‌سازی ۲۴ ساعت preset: مجموع ${p(report.budget24h.totalRuns)} اجرا | میانگین ${p(report.budget24h.avgRunsPerHour)}/ساعت | بیشترین اجرا در پنجره لغزان ۶۰ دقیقه‌ای: ${p(report.budget24h.maxRunsInSliding60)} (از ${report.budget24h.maxWindowStart})`);
  const budgetWithExisting = report.budget24h.avgRunsPerHour + report.existingNonPreset.runsPerHour;
  console.log(`بودجه ترکیبی (preset + پایش‌های فعلی این نمونه): ${p(Math.round(budgetWithExisting * 10) / 10)} اجرا در ساعت — هدف عملیاتی: زیر ۳۰`);
  if (report.totals.create > 0) {
    console.log('توجه: رکوردهای جدید با آفست ۲ دقیقه‌ای شروع پلکانی می‌گیرند تا ۱۶ پایش هم‌زمان سرریز نشوند.');
  }
}

async function printApply() {
  const report = await presetApply();
  console.log('═'.repeat(72));
  console.log(`اعمال preset: ${p(report.created)} ایجاد | ${p(report.updated)} به‌روزرسانی | ${p(report.readbackVerified)} بازخوانی موفق`);
  for (const d of report.details) {
    console.log(`   - ${d.familyKey} | ${d.action} | monitorId=${d.monitorId} | فاصله نهایی ${p(d.intervalMin)} دقیقه${d.intervalKeptManual ? ' (فاصله دستی حفظ شد)' : ''}${d.firstRunAt ? ` | اولین اجرا: ${d.firstRunAt}` : ''}`);
  }
  if (report.readbackErrors.length > 0) {
    console.log('خطای بازخوانی — ذخیره‌سازی کامل تأیید نشد:');
    for (const e of report.readbackErrors) console.log('   !', e);
    process.exitCode = 2;
  } else {
    console.log('بازخوانی همه عبارت‌ها با ورودی یکسان بود — هیچ عبارتی ناقص ذخیره نشده است.');
  }
}

async function printRollback() {
  const res = await presetRollback();
  console.log(`بازگردانی انجام شد: ${p(res.disabled)} پایش preset غیرفعال شد (رکوردها و تاریخچه حفظ شده‌اند).`);
  console.log('شناسه‌ها:', res.monitorIds.join('، '));
}

async function printReactivate() {
  const res = await presetReactivate();
  console.log(`فعال‌سازی مجدد: ${p(res.enabled)} پایش preset فعال شد.`);
}

async function printStatus() {
  const rows = await presetStatus();
  console.log('═'.repeat(72));
  console.log(`وضعیت preset ${COMMODITY_PRESET_KEY}: ${p(rows.length)} رکورد`);
  for (const r of rows) {
    const last = r.lastRunAt ? r.lastRunAt.toISOString() : '—';
    console.log(`   - id=${r.id} | ${r.name} | هر ${p(r.intervalMin)} دقیقه | ${r.active ? 'فعال' : 'غیرفعال'} | baseline: ${r.baselineDone ? 'ثبت‌شده' : 'هنوز ثبت نشده'} | ارسال: ${r.sendMode} | آخرین اجرا: ${last}`);
    if (r.lastResult) {
      try {
        const lr = JSON.parse(r.lastResult) as Record<string, unknown>;
        console.log(`     آخرین نتیجه: job=${lr.jobStatus ?? '—'} | اخبار=${p(Number(lr.newsCount ?? 0))} | منطبق=${p(Number(lr.matchedCount ?? 0))} | ارسال=${p(Number(lr.sentCount ?? 0))}`);
      } catch { /* ignore */ }
    }
  }
}

async function exportGlossary(outArg?: string) {
  const fs = await import('fs');
  const dir = outArg ?? 'docs';
  fs.mkdirSync(dir, { recursive: true });
  const specs = buildPresetSpecs();
  const jsonPath = `${dir}/commodity-glossary.json`;
  const csvPath = `${dir}/commodity-glossary.csv`;
  const json = COMMODITY_FAMILIES.map((f) => {
    const spec = specs.find((s) => s.familyKey === f.key)!;
    const detect = familyDetectPhrases(f);
    return {
      familyKey: f.key,
      no: f.no,
      title: f.title,
      shortLabel: f.shortLabel,
      group: f.group,
      intervalMin: spec.intervalMin,
      notes: f.notes ?? [],
      detectPhrases: { fa: detect.fa, en: detect.en },
      subjects: f.subjects.map((s) => ({
        key: s.key,
        fa: s.fa,
        kind: s.kind,
        parent: s.parent ?? null,
        familyGeneric: !!s.familyGeneric,
        contextTerms: s.contextTerms ?? null,
        patterns: s.patterns ?? null,
        faForms: s.faForms.map((x) => ({ p: x.p, role: x.detect ? 'detect' : 'precise', flags: [x.acronym && 'acronym', x.weak && 'weak', x.composite && 'composite', x.ctx && 'ctx', x.fa && 'fa-query'].filter(Boolean) })),
        enForms: s.enForms.map((x) => ({ p: x.p, role: x.detect ? 'detect' : 'precise', flags: [x.acronym && 'acronym', x.weak && 'weak', x.composite && 'composite', x.ctx && 'ctx', x.fa && 'fa-query'].filter(Boolean) })),
      })),
    };
  });
  fs.writeFileSync(jsonPath, JSON.stringify(json, null, 2), 'utf8');
  // CSV قابل ویرایش
  const csvRows: string[] = ['family_no,family_key,family_title,group,interval_min,subject_key,subject_fa,kind,parent,lang,phrase,role,flags'];
  for (const f of json) {
    for (const s of f.subjects) {
      for (const x of s.faForms) csvRows.push([f.no, f.familyKey, `"${f.title}"`, f.group, f.intervalMin, s.key, `"${s.fa}"`, s.kind, s.parent ?? '', 'fa', `"${x.p}"`, x.role, x.flags.join('+')].join(','));
      for (const x of s.enForms) csvRows.push([f.no, f.familyKey, `"${f.title}"`, f.group, f.intervalMin, s.key, `"${s.fa}"`, s.kind, s.parent ?? '', 'en', `"${x.p}"`, x.role, x.flags.join('+')].join(','));
    }
  }
  fs.writeFileSync(csvPath, '\uFEFF' + csvRows.join('\n'), 'utf8');
  console.log(`واژه‌نامه ذخیره شد: ${jsonPath} و ${csvPath}`);
}

(async () => {
  try {
    if (arg === '--dry') await printDry();
    else if (arg === '--apply') await printApply();
    else if (arg === '--rollback') await printRollback();
    else if (arg === '--reactivate') await printReactivate();
    else if (arg === '--status') await printStatus();
    else if (arg === '--glossary') await exportGlossary(process.argv[3]);
    else {
      console.log('استفاده: --dry | --apply | --rollback | --reactivate | --status | --glossary [dir]');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('خطا:', e);
    process.exitCode = 1;
  }
  process.exit(process.exitCode ?? 0);
})();
