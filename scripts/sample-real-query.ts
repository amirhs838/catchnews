// ─────────────────────────────────────────────────────────────
// نمونه کوئری واقعی + دلیل پذیرش/رد نتیجه — از مسیر واقعی برنامه
// اجرا روی سرور: bun scripts/sample-real-query.ts [familyKey]
// پیش‌فرض: 09-gasoil-jet-fueloil
// ─────────────────────────────────────────────────────────────

import { buildQueriesForSource, relevanceKeywords } from '../src/lib/news/query-builder';
import { buildPresetSpecs } from '../src/lib/news/commodity-preset';
import { splitPhraseList, joinPhraseList } from '../src/lib/news/normalize';
import { scoreRelevance } from '../src/lib/news/relevance';
import { articleMatchesKeywords } from '../src/lib/news/keyword-match';
import { matchProductFamily } from '../src/lib/news/product-match';
import { getCommodityFamily } from '../src/lib/news/commodity-glossary';
import { SOURCES } from '../src/lib/news/sources';
import { searxngSearch } from '../src/lib/news/searxng-client';

const familyKey = process.argv[2] ?? '09-gasoil-jet-fueloil';
const spec = buildPresetSpecs().find((s) => s.familyKey === familyKey);
if (!spec) {
  console.error('خانواده یافت نشد:', familyKey);
  process.exit(1);
}
const family = getCommodityFamily(familyKey)!;

const req = {
  faKeyword: spec.faKeyword,
  enKeyword: spec.enKeyword,
  synonyms: joinPhraseList([...splitPhraseList(spec.faSynonyms), ...splitPhraseList(spec.enSynonyms)]),
  exclude: '',
  timeRange: 'h24',
  customStart: null,
  customEnd: null,
  matchMode: 'phrase' as const,
  mode: 'quick' as const,
  sources: [],
  autoTranslate: false,
};

const faSource = SOURCES.find((s) => s.id === 'irna')!;
const enSource = SOURCES.find((s) => s.id === 'reuters')!;

function explain(source: typeof SOURCES[number], result: { title: string; content?: string }) {
  const rel = scoreRelevance({
    title: result.title,
    description: result.content,
    keywords: relevanceKeywords(req, source.language),
    matchMode: 'phrase',
    excludeTerms: [],
  });
  const coarse = articleMatchesKeywords(
    { titleOriginal: result.title, titlePersian: null, description: result.content ?? null },
    { faKeyword: spec.faKeyword, enKeyword: spec.enKeyword, faSynonyms: spec.faSynonyms, enSynonyms: spec.enSynonyms },
  );
  const match = matchProductFamily({ title: result.title, lead: result.content ?? null }, family);
  return { relScore: rel.score, coarse, labels: [...new Set(match.matches.map((m) => `${m.label}`))], evidence: match.matches.slice(0, 3), rejected: match.rejected.slice(0, 3) };
}

async function run(source: typeof SOURCES[number]) {
  const queries = buildQueriesForSource(source, req);
  console.log(`\n── رسانه: ${source.nameFa} (${source.id}, ${source.language}) ──`);
  console.log(`تعداد کوئری (chunk): ${queries.length}`);
  for (const [i, b] of queries.entries()) {
    console.log(`کوئری ${i + 1}: ${b.q}`);
  }
  const res = await searxngSearch({ q: queries[0].q, language: queries[0].language, categories: 'news', timeoutMs: 20000 });
  if (!res.ok || !res.data) {
    console.log('دریافت نتیجه ناموفق:', res.error);
    return;
  }
  const results = res.data.results ?? [];
  console.log(`تعداد نتیجه خام: ${results.length} | موتورهای بی‌پاسخ: ${res.data.unresponsive_engines.length}`);
  let accepted = 0;
  let rejected = 0;
  for (const r of results.slice(0, 6)) {
    const ex = explain(source, { title: r.title || '', content: r.content });
    const verdict = ex.relScore > 0 && ex.coarse && ex.labels.length > 0 ? 'پذیرفته' : 'رد';
    if (verdict === 'پذیرفته') accepted++;
    else rejected++;
    console.log(`[${verdict}] ${r.url?.slice(0, 80)}`);
    console.log(`   تیتر: ${(r.title || '').slice(0, 90)}`);
    console.log(`   امتیاز ارتباط: ${ex.relScore} | گیت پایش: ${ex.coarse ? 'عبور' : 'رد'} | برچسب‌ها: ${JSON.stringify(ex.labels)}`);
    if (ex.evidence.length > 0) {
      console.log(`   شاهد: «${ex.evidence[0].phrase}» (${ex.evidence[0].field === 'title' ? 'تیتر' : 'لید'}، ${ex.evidence[0].lang === 'fa' ? 'فارسی' : 'انگلیسی'})`);
    }
    if (ex.rejected.length > 0) console.log(`   دلیل رد برچسب: ${ex.rejected.join(' | ')}`);
  }
  console.log(`خلاصه نمونه: ${accepted} پذیرفته / ${rejected} رد از ۶ نتیجه اول`);
}

(async () => {
  await run(faSource);
  await run(enSource);
  process.exit(0);
})();
