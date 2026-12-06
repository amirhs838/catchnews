// ─────────────────────────────────────────────────────────────
// Preset موضوعی پتروتایمز — petrotimes-topics-v1
// ابزار خط فرمان: پیش‌نمایش dry-run، اعمال، وضعیت
//
// اجرا (داخل ریشه پروژه):
//   bun scripts/topics-preset.ts --dry
//   bun scripts/topics-preset.ts --apply
//   bun scripts/topics-preset.ts --status
// ─────────────────────────────────────────────────────────────

import { topicFamilyStats } from '../src/lib/news/topic-glossary';
import { TOPICS_PRESET_KEY, topicsDryRun, topicsApply, topicsStatus } from '../src/lib/news/topics-preset';

const arg = process.argv[2] ?? '--dry';

function p(num: number | string): string {
  return String(num).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

async function printDry() {
  const report = await topicsDryRun();
  const stats = topicFamilyStats();
  console.log('═'.repeat(72));
  console.log(`Preset: ${TOPICS_PRESET_KEY}  |  پایش‌ها: ${p(stats.families)} | موضوعات: ${p(stats.topics)}`);
  console.log(`عبارت‌ها — فارسی: ${p(stats.faForms)} (کشف: ${p(stats.detectFa)}) | انگلیسی: ${p(stats.enForms)} (کشف: ${p(stats.detectEn)})`);
  console.log('═'.repeat(72));
  for (const r of report.rows) {
    console.log(`${r.title} | هر ${p(r.intervalMin)} دقیقه | ${r.action === 'create' ? 'ایجاد' : 'به‌روزرسانی'}${r.existingMonitorId ? ` (id=${r.existingMonitorId})` : ''}`);
    console.log(`   موضوعات: ${p(r.topics)} | عبارت fa/en: ${p(r.faPhrases.total)}/${p(r.enPhrases.total)} (کشف ${p(r.faPhrases.detect)}/${p(r.enPhrases.detect)}) | chunk fa/en: ${p(r.faChunks)}/${p(r.enChunks)}`);
    if (r.faAdded.length > 0) console.log(`   عبارت‌های جدید فارسی (${p(r.faAdded.length)}): ${r.faAdded.join('، ')}`);
    if (r.enAdded.length > 0) console.log(`   عبارت‌های جدید انگلیسی (${p(r.enAdded.length)}): ${r.enAdded.join('، ')}`);
    if (r.faAdded.length === 0 && r.enAdded.length === 0 && r.action === 'update') console.log('   عبارت جدیدی وجود ندارد — همه از قبل ثبت شده‌اند');
    for (const n of r.notes) console.log(`   توجه: ${n}`);
  }
  console.log('─'.repeat(72));
  console.log(`مجموع: ${p(report.totals.create)} ایجاد | ${p(report.totals.update)} به‌روزرسانی | ${p(report.totals.topics)} موضوع`);
  console.log(`بار preset موضوعی: ${p(report.totals.monitorRunsPerHourTopics)} اجرای پایش در ساعت`);
  console.log(`درخواست موتور در ساعت: ${p(report.totals.engineRequestsPerHourTopics)} (هر اجرا × رسانه‌ها × دو دسته news/general × chunk)`);
  if (report.totals.create > 0) {
    console.log('توجه: چهار پایش با آفست ۲ دقیقه‌ای شروع پلکانی می‌گیرند تا هم‌زمان شروع نشوند.');
  }
}

async function printApply() {
  const report = await topicsApply();
  console.log('═'.repeat(72));
  console.log(`اعمال preset موضوعی: ${p(report.created)} ایجاد | ${p(report.updated)} به‌روزرسانی | ${p(report.readbackVerified)} بازخوانی موفق`);
  for (const d of report.details) {
    console.log(`   - ${d.familyKey} | ${d.action} | monitorId=${d.monitorId} | فاصله نهایی ${p(d.intervalMin)} دقیقه${d.firstRunAt ? ` | اولین اجرا: ${d.firstRunAt}` : ''}`);
  }
  if (report.readbackErrors.length > 0) {
    console.log('خطای بازخوانی — ذخیره‌سازی کامل تأیید نشد:');
    for (const e of report.readbackErrors) console.log('   !', e);
    process.exitCode = 2;
  } else {
    console.log('بازخوانی همه عبارت‌ها با ورودی یکسان بود — هیچ عبارتی ناقص ذخیره نشده است.');
  }
}

async function printStatus() {
  const rows = await topicsStatus();
  console.log('═'.repeat(72));
  console.log(`وضعیت preset ${TOPICS_PRESET_KEY}: ${p(rows.length)} رکورد`);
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

(async () => {
  try {
    if (arg === '--dry') await printDry();
    else if (arg === '--apply') await printApply();
    else if (arg === '--status') await printStatus();
    else {
      console.log('استفاده: --dry | --apply | --status');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('خطا:', e);
    process.exitCode = 1;
  }
  process.exit(process.exitCode ?? 0);
})();
