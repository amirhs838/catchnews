// قبل/بعد اصلاح relevance روی snapshot واقعی پروداکشن
// ۱) چند مقاله از ۵۵۸ مقالهٔ ۸ ساعت اخیر با منطق قدیم قبول می‌شدند؟ (همه — چون در DB هستند)
// ۲) با منطق جدید چندتا قبول می‌شوند؟
// ۳) ایمنی: هیچ مقاله‌ای که «عبارت کامل» یک پایش را دارد نباید رد شود
import fs from 'fs';
import { scoreRelevance } from '../src/lib/news/relevance';
import { normalizeForMatch, tokenize } from '../src/lib/news/normalize';
import { relevanceKeywords } from '../src/lib/news/query-builder';
import type { SearchRequest } from '../src/lib/news/types';

interface Snapshot {
  now: number;
  monitors: { id: number; name: string; faKeyword: string | null; enKeyword: string | null; faSynonyms: string; enSynonyms: string; exclude: string; presetKey: string | null; familyKey: string | null }[];
  articles: { id: number; sourceId: string; titleOriginal: string; titlePersian: string | null; description: string | null; retrievedAt: number }[];
}

const snap: Snapshot = JSON.parse(fs.readFileSync('/tmp/prod-snapshot.json', 'utf8'));

// منطق قدیم (برای مقایسه) — همان کد قبلی scoreRelevance
function oldScore(input: { title: string; description?: string; keywords: string[]; matchMode: 'phrase' | 'all' | 'any'; excludeTerms: string[] }): { score: number; matched: string[]; excluded: boolean } {
  const title = normalizeForMatch(input.title || '');
  const desc = normalizeForMatch(input.description || '');
  const both = `${title} ${desc}`;
  let best = 0;
  const matched: string[] = [];
  for (const kw of input.keywords) {
    const kwN = normalizeForMatch(kw);
    if (!kwN) continue;
    const kwWords = tokenize(kw);
    if (kwWords.length === 0) continue;
    let s = 0;
    if (title.includes(kwN)) s += 10;
    else if (both.includes(kwN)) s += 5;
    const inTitleWords = kwWords.filter((w) => title.includes(w));
    const inDescWords = kwWords.filter((w) => desc.includes(w));
    const coverage = (inTitleWords.length + inDescWords.length) / kwWords.length;
    if (kwWords.length > 1) {
      s += coverage * 4;
      if (inTitleWords.length === kwWords.length) s += 3;
    } else {
      s += (inTitleWords.length > 0 ? 4 : 0) + (inDescWords.length > 0 ? 1.5 : 0);
    }
    if (s > 0) {
      matched.push(kw);
      best = Math.max(best, s);
    }
  }
  return { score: Math.round(best * 10) / 10, matched, excluded: false };
}

let acceptedOld = 0;
let acceptedNew = 0;
let safetyViolation = 0;
const samplesNewRejected: { id: number; title: string; kw: string }[] = [];

for (const a of snap.articles) {
  // برای هر مقاله: کلمات همه پایش‌های فعال (هر زبانی) — مثل جمعِ relevance گیت همه ران‌ها
  let oldHit = false;
  let newHit = false;
  let fullPhraseHit = false;

  for (const m of snap.monitors) {
    for (const lang of ['fa', 'en'] as const) {
      const req: SearchRequest = {
        faKeyword: m.faKeyword ?? '',
        enKeyword: m.enKeyword ?? '',
        synonyms: [m.faSynonyms, m.enSynonyms].filter(Boolean).join(', '),
        exclude: m.exclude ?? '',
        timeRange: 'h24', customStart: null, customEnd: null,
        matchMode: 'phrase', mode: 'quick', sources: [], autoTranslate: false,
      };
      const kws = relevanceKeywords(req, lang, null);
      if (kws.length === 0) continue;
      const excl = (m.exclude ?? '').split(/[\s،,;؛]+/).filter(Boolean);
      const input = { title: a.titleOriginal, description: a.description ?? '', keywords: kws, matchMode: 'phrase' as const, excludeTerms: excl };

      const o = oldScore(input);
      if (o.score > 0) oldHit = true;

      const n = scoreRelevance(input);
      if (n.score > 0) newHit = true;

      // ایمنی: اگر عبارت کامل یکی از کلیدواژه‌ها واقعاً در تیتر/لید هست باید جدید هم قبول کند
      const t = normalizeForMatch(a.titleOriginal);
      const d = normalizeForMatch(a.description ?? '');
      const bd = `${t} ${d}`;
      if (kws.some((k) => { const kN = normalizeForMatch(k); return kN.length >= 2 && (t.includes(kN) || d.includes(kN)); })) {
        fullPhraseHit = true;
        if (n.score <= 0 && n.excluded === false) {
          safetyViolation++;
          if (samplesNewRejected.length < 8) samplesNewRejected.push({ id: a.id, title: a.titleOriginal.slice(0, 60), kw: kws[0] });
        }
      }
    }
  }

  if (oldHit) acceptedOld++;
  if (newHit) acceptedNew++;
  void fullPhraseHit;
}

console.log(`مقالات بررسی‌شده: ${snap.articles.length}`);
console.log(`قبول با منطق قدیم: ${acceptedOld}`);
console.log(`قبول با منطق جدید: ${acceptedNew}  (جunk حذف‌شده: ${acceptedOld - acceptedNew})`);
console.log(`نقض ایمنی (عبارت کامل دارد ولی رد شده): ${safetyViolation}`);
for (const s of samplesNewRejected) console.log(`  ⚠ art=${s.id} "${s.title}" kw="${s.kw}"`);

// چند نمونه از برچسب‌های جعلی قدیم که حالا رد می‌شوند
console.log('\n=== نمونه‌های برچسب جعلی که منطق جدید رد می‌کند ===');
let shown = 0;
for (const a of snap.articles) {
  if (shown >= 6) break;
  const m = snap.monitors.find(x => x.id === 6)!; // کود و آمونیاک — همان که خبر فوتبالی را برچسب خورده بود
  const kws = [m.faKeyword ?? '', ...m.faSynonyms.split(/,\s*/)].filter(k => k.length >= 2);
  const excl = (m.exclude ?? '').split(/[\s،,;؛]+/).filter(Boolean);
  const o = oldScore({ title: a.titleOriginal, description: a.description ?? '', keywords: kws, matchMode: 'phrase', excludeTerms: excl });
  const n = scoreRelevance({ title: a.titleOriginal, description: a.description ?? '', keywords: kws, matchMode: 'phrase', excludeTerms: excl });
  if (o.score > 0 && n.score === 0) {
    shown++;
    console.log(`art=${a.id} old=${o.score} new=${n.score} | ${a.titleOriginal.slice(0, 55)}`);
    console.log(`   برچسب جعلی قدیم: ${o.matched.slice(0, 2).join(' | ')}`);
  }
}
