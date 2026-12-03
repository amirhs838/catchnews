// Production diagnosis: simulate the exact monitor request against the VPS
// and collect per-source statuses via SSE to see why foreign news = 0.
const VPS = 'http://84.234.31.161';

const now = Date.now();
const windowStart = new Date(now - 2 * 3600_000).toISOString(); // 2h window like monitor overlapMin=120
const windowEnd = new Date(now).toISOString();

const body = {
  faKeyword: '',
  enKeyword: 'Oil',
  synonyms: '',
  exclude: '',
  timeRange: 'custom',
  customStart: windowStart,
  customEnd: windowEnd,
  matchMode: 'phrase',
  mode: 'quick',
  sources: [],
  autoTranslate: true,
};

console.log(`Window: ${windowStart} -> ${windowEnd}`);

const post = await fetch(`${VPS}/api/search`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const { jobId } = (await post.json()) as { jobId: string };
console.log('jobId:', jobId);
if (!jobId) { console.log('no jobId — response:', await post.text()); process.exit(1); }

// watch SSE
const res = await fetch(`${VPS}/api/search/stream?jobId=${jobId}`);
const reader = res.body!.getReader();
const decoder = new TextDecoder();
let buf = '';
const sourceStatus: Record<string, any> = {};
const results: any[] = [];
let done = false;

const timeout = setTimeout(() => { console.log('\n[timeout 90s]'); done = true; }, 90_000);

while (!done) {
  const { value, done: fin } = await reader.read();
  if (fin) break;
  buf += decoder.decode(value, { stream: true });
  let idx;
  while ((idx = buf.indexOf('\n\n')) >= 0) {
    const chunk = buf.slice(0, idx);
    buf = buf.slice(idx + 2);
    const line = chunk.split('\n').find((l) => l.startsWith('data: '));
    if (!line) continue;
    try {
      const ev = JSON.parse(line.slice(6));
      if (ev.type === 'source') {
        sourceStatus[ev.status.id] = ev.status;
        process.stdout.write(`${ev.status.id}: ${ev.status.status} raw=${ev.status.rawCount} valid=${ev.status.validCount}${ev.status.error ? ' ERR=' + ev.status.error.slice(0, 100) : ''}\n`);
      } else if (ev.type === 'result') {
        results.push(ev.article);
        console.log(`  RESULT [${ev.article.sourceId}] ${ev.article.titleOriginal.slice(0, 70)} | pub=${ev.article.publishedAtUtc ?? ev.article.dateOnly}`);
      } else if (ev.type === 'summary') {
        console.log(`SUMMARY: total=${ev.summary.totalResults} checked=${ev.summary.checkedSources}/${ev.summary.selectedSources} withResults=${ev.summary.sourcesWithResults} issues=${ev.summary.sourcesWithIssues}`);
      } else if (ev.type === 'done' || ev.type === 'error' || ev.type === 'stopped') {
        console.log(`DONE: ${ev.type} ${JSON.stringify(ev)}`);
        done = true;
        clearTimeout(timeout);
      }
    } catch { /* ignore malformed */ }
  }
}

console.log('\n===== FINAL SOURCE STATES =====');
for (const [id, st] of Object.entries(sourceStatus)) {
  console.log(`${id.padEnd(14)} ${String(st.status).padEnd(10)} raw=${String(st.rawCount).padEnd(3)} valid=${String(st.validCount).padEnd(3)} latest=${st.latestAtUtc ?? '-'}${st.error ? '\n   err: ' + st.error : ''}`);
}
console.log(`\nTotal accepted results: ${results.length}`);
for (const r of results) console.log(`- [${r.sourceId}] rel=${r.relevanceScore} pub=${r.publishedAtUtc ?? r.dateOnly} :: ${r.titleOriginal.slice(0, 80)}`);
