// تست حساسیت به حروف بزرگ/کوچک در تطبیق کلمات کلیدی — با توابع واقعی پروژه
// اجرا: bun scripts/test-case-insensitive.ts
import { articleMatchesKeywords } from '../src/lib/news/keyword-match';
import { scoreRelevance } from '../src/lib/news/relevance';
import { normalizeForMatch } from '../src/lib/news/normalize';

let pass = 0;
let fail = 0;
function check(label: string, actual: boolean, expected: boolean) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${label} → ${actual} (expected ${expected})`);
}

console.log('=== 1) normalizeForMatch ===');
check('lowercase "methanol" →', normalizeForMatch('methanol'), 'methanol');
check('UPPERCASE "METHANOL" →', normalizeForMatch('METHANOL'), 'methanol');
check('Capitalized "Methanol" →', normalizeForMatch('Methanol'), 'methanol');
check('MiXeD "MeThAnOl" →', normalizeForMatch('MeThAnOl'), 'methanol');

console.log('\n=== 2) articleMatchesKeywords — کلیدواژه انگلیسی ===');
const monitor = {
  faKeyword: 'متانول',
  enKeyword: 'methanol',
  faSynonyms: 'متانول خام',
  enSynonyms: 'MeOH, methyl alcohol',
};

// کلیدواژه: methanol (کوچک) — خبر: Methanol (بزرگ در ابتدای تیتر)
check(
  'keyword "methanol" vs title "Methanol Prices Rise in Asia"',
  articleMatchesKeywords(
    { titleOriginal: 'Methanol Prices Rise in Asia', titlePersian: null, description: 'spot methanol market' },
    monitor,
  ),
  true,
);
// کلیدواژه با حرف اول بزرگ — خبر کاملاً کوچک
check(
  'keyword "MeOH" vs title "meoh market weakens"',
  articleMatchesKeywords(
    { titleOriginal: 'meoh market weakens on low demand', titlePersian: null, description: null },
    monitor,
  ),
  true,
);
// برعکس: کلیدواژه بزرگ — خبر کوچک
check(
  'keyword "METHANOL" vs title "china methanol imports fall"',
  articleMatchesKeywords(
    { titleOriginal: 'china METHANOL imports fall', titlePersian: null, description: null },
    monitor,
  ),
  true,
);
// لید (description) با حروف مختلف
check(
  'keyword "methyl alcohol" vs description "METHYL ALCOHOL demand up"',
  articleMatchesKeywords(
    { titleOriginal: 'Chemicals weekly', titlePersian: null, description: 'METHYL ALCOHOL demand up' },
    monitor,
  ),
  true,
);
// نبود کلیدواژه → عدم تطبیق
check(
  'keyword "methanol" vs unrelated title "Steel output hits record"',
  articleMatchesKeywords(
    { titleOriginal: 'Steel output hits record', titlePersian: null, description: null },
    monitor,
  ),
  false,
);

console.log('\n=== 3) scoreRelevance — گیت relevance در اورکستراتور ===');
const rel = scoreRelevance({
  title: 'METHANOL Prices Climb',
  description: 'spot market',
  keywords: ['methanol', 'MeOH'],
  matchMode: 'phrase',
  excludeTerms: ['فوتبال', 'ISRAEL'],
});
check('relevance score > 0 for mixed-case keyword vs UPPER title', rel.score > 0, true);
check('relevance matched includes keyword', rel.matched.length > 0, true);

const relEx = scoreRelevance({
  title: 'methanol plant opens',
  description: '',
  keywords: ['methanol'],
  matchMode: 'phrase',
  excludeTerms: ['ISRAEL', 'Football'],
});
check('exclude term uppercase "ISRAEL" matches lowercase "israel" inside title', relEx.excluded, false);

const relEx2 = scoreRelevance({
  title: 'Methanol firm denies ISRAEL links',
  description: '',
  keywords: ['methanol'],
  matchMode: 'phrase',
  excludeTerms: ['israel'],
});
check('exclude "israel" catches "ISRAEL" in title', relEx2.excluded, true);

console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);
