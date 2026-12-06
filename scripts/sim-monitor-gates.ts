// شبیه‌سازی دقیق قیف پایش روی داده واقعی پروداکشن با کد واقعی پروژه
// برای هر مقاله × هر پایش: گیت کلیدواژه + گیت preset → آیا باید ارسال می‌شد؟
import fs from 'fs';
import { articleMatchesKeywords } from '../src/lib/news/keyword-match';
import { matchProductFamily } from '../src/lib/news/product-match';
import { getCommodityFamily } from '../src/lib/news/commodity-glossary';
import { COMMODITY_PRESET_KEY } from '../src/lib/news/commodity-preset';
import { matchTopics } from '../src/lib/news/topic-match';
import { getTopicFamily } from '../src/lib/news/topic-glossary';
import { TOPICS_PRESET_KEY } from '../src/lib/news/topics-preset';

interface Snapshot {
  now: number;
  monitors: {
    id: number; name: string; faKeyword: string | null; enKeyword: string | null;
    faSynonyms: string; enSynonyms: string; exclude: string;
    presetKey: string | null; familyKey: string | null; sendMode: string; active: number;
  }[];
  articles: {
    id: number; sourceId: string; titleOriginal: string; titlePersian: string | null;
    description: string | null; retrievedAt: number;
  }[];
}

const snap: Snapshot = JSON.parse(fs.readFileSync('/tmp/prod-snapshot.json', 'utf8'));

const WINDOW_CUT = snap.now - 5.6 * 3600 * 1000; // از آخرین ارسال واقعی (14:18 UTC) به بعد
console.log(`articles total=${snap.articles.length} | در بازه مشکل (۵.۶ ساعت اخیر): ${snap.articles.filter(a => a.retrievedAt >= WINDOW_CUT).length}`);
console.log(`monitors active=${snap.monitors.length}\n`);

const commodityFamilies = new Map<string, ReturnType<typeof getCommodityFamily>>();
const topicFamilies = new Map<string, ReturnType<typeof getTopicFamily>>();

interface Hit { articleId: number; sourceId: string; monitorId: number; monitorName: string; title: string; retrievedAt: number; }
const hits: Hit[] = [];

for (const m of snap.monitors) {
  let commodityFamily: ReturnType<typeof getCommodityFamily> = null;
  let topicFamily: ReturnType<typeof getTopicFamily> = null;
  if (m.presetKey === COMMODITY_PRESET_KEY) commodityFamily = getCommodityFamily(m.familyKey ?? '');
  if (m.presetKey === TOPICS_PRESET_KEY) topicFamily = getTopicFamily(m.familyKey ?? '');

  let keywordPass = 0;
  let finalPass = 0;
  for (const a of snap.articles) {
    // دقیقاً مثل runMonitor: پایش موضوعی مستقیم matchTopics؛ بقیه اول گیت کلیدواژه
    if (topicFamily) {
      const res = matchTopics({ title: a.titleOriginal, lead: a.description, titleAlt: a.titlePersian }, topicFamily);
      if (res.matches.length === 0) continue;
      finalPass++;
      hits.push({ articleId: a.id, sourceId: a.sourceId, monitorId: m.id, monitorName: m.name.slice(0, 30), title: a.titleOriginal.slice(0, 70), retrievedAt: a.retrievedAt });
      continue;
    }

    const ok = articleMatchesKeywords(
      { titleOriginal: a.titleOriginal, titlePersian: a.titlePersian, description: a.description },
      { faKeyword: m.faKeyword, enKeyword: m.enKeyword, faSynonyms: m.faSynonyms, enSynonyms: m.enSynonyms },
    );
    if (!ok) continue;
    keywordPass++;

    let pass = true;
    if (commodityFamily) {
      const res = matchProductFamily({ title: a.titleOriginal, lead: a.description }, commodityFamily);
      pass = res.matches.length > 0;
    }
    if (!pass) continue;
    finalPass++;
    hits.push({ articleId: a.id, sourceId: a.sourceId, monitorId: m.id, monitorName: m.name.slice(0, 30), title: a.titleOriginal.slice(0, 70), retrievedAt: a.retrievedAt });
  }
  const recentHits = hits.filter(h => h.monitorId === m.id && h.retrievedAt >= WINDOW_CUT).length;
  console.log(`mon=${m.id} ${m.name.slice(0, 34)} | keywordGate=${keywordPass} finalGate=${finalPass} | در بازه مشکل: ${recentHits}`);
}

console.log('\n=== مقاله‌هایی که باید ارسال می‌شدند (کل ۸ ساعت) ===');
const seen = new Set<number>();
for (const h of hits.sort((a, b) => b.retrievedAt - a.retrievedAt)) {
  const key = h.articleId;
  const flag = h.retrievedAt >= WINDOW_CUT ? ' ⚠️ در بازه مشکل' : '';
  if (seen.has(key)) { console.log(`   (تکراری — همان مقاله برای mon=${h.monitorId} هم)${flag}`); continue; }
  seen.add(key);
  console.log(`art=${h.articleId} [${h.sourceId}] mon=${h.monitorId}(${h.monitorName}) ret=${new Date(h.retrievedAt).toISOString().slice(11, 19)}${flag}`);
  console.log(`   ${h.title}`);
}
