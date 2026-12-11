// راستی‌آزمایی گروه‌های پایش بازار در برابر فهرست مرجع دستور سردبیر
// اجرا: bun scripts/verify-market-groups.mjs
import { readFileSync } from 'node:fs';

const ref = readFileSync('scripts/market-watch-reference.txt', 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

const norm = (s) =>
  s
    .normalize('NFC')
    .replace(/[«»"'`؛،؛:(){}\[\]?!.,\-]/g, ' ')
    .replace(/\+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const refSet = new Map(); // normalized → original
for (const line of ref) {
  const n = norm(line);
  if (!n) continue;
  if (refSet.has(n)) console.log(`⚠️  مرجع تکراری: ${line}`);
  refSet.set(n, line);
}

// بارگذاری MARKET_GROUPS از سورس TS (بدون نیاز به کامپایل — برش ساده)
const src = readFileSync('src/lib/news/market-watch.ts', 'utf8');
const groupsSrc = src.slice(src.indexOf('export const MARKET_GROUPS'));
const phrasesBlocks = [...groupsSrc.matchAll(/phrases:\s*\[([\s\S]*?)\],\n\s*searchTerms/g)];
const groupNames = [...groupsSrc.matchAll(/familyKey:\s*'([^']+)'/g)].map((m) => m[1]);

if (phrasesBlocks.length !== groupNames.length) {
  console.error(`❌ تعداد بلوک phrases (${phrasesBlocks.length}) با familyKey (${groupNames.length}) نمی‌خواند`);
  process.exit(1);
}

const assigned = new Map(); // normalized → familyKey
let total = 0;
const dupes = [];
for (let i = 0; i < phrasesBlocks.length; i++) {
  const block = phrasesBlocks[i][1];
  const phrases = [...block.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
  total += phrases.length;
  for (const p of phrases) {
    const n = norm(p);
    if (assigned.has(n)) dupes.push(`${p} — در ${assigned.get(n)} و ${groupNames[i]}`);
    assigned.set(n, groupNames[i]);
    if (!refSet.has(n)) console.log(`❌ خارج از مرجع: «${p}» (${groupNames[i]})`);
  }
}

const missing = [];
for (const [n, original] of refSet) {
  if (!assigned.has(n)) missing.push(original);
}

console.log('──────────────────────────────');
console.log(`مرجع: ${refSet.size} عبارت | گروه‌ها: ${groupNames.length} | تخصیص: ${total}`);
console.log(`تکرار داخل گروه‌ها: ${dupes.length}`);
dupes.forEach((d) => console.log(`  ⚠️  ${d}`));
console.log(`غایب از گروه‌ها: ${missing.length}`);
missing.forEach((m) => console.log(`  ❌ ${m}`));

// فهرست مستثنی‌ها
const exRef = readFileSync('scripts/market-watch-exclude-reference.txt', 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);
const gxSrc = readFileSync('src/lib/news/global-exclude.ts', 'utf8');
const gxList = [...gxSrc.slice(gxSrc.indexOf('DEFAULT_NEWS_EXCLUDE_PHRASES')).matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
const gxSet = new Set(gxList.map(norm));
const exMissing = exRef.filter((e) => !gxSet.has(norm(e)));
console.log(`مستثنی‌ها: مرجع ${exRef.length} | ماژول ${gxList.length} | غایب: ${exMissing.length}`);
exMissing.forEach((m) => console.log(`  ❌ ${m}`));

if (missing.length === 0 && dupes.length === 0 && exMissing.length === 0) {
  console.log('✅ پوشش کامل — همه عبارت‌ها دقیقاً یک‌بار تخصیص یافته‌اند');
}
