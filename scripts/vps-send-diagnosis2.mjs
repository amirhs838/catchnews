// عیب‌یابی قطع ارسال خبر — نسخه ۲ (timestamps به‌صورت epoch millis)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time, datetime
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
now_ms = int(time.time()*1000)
def agem(ms):
    try: return f"{(now_ms-int(ms))/60000:.0f}m ago"
    except: return str(ms)
print('UTC now:', datetime.datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S'), '| epoch_ms:', now_ms)
print('Tehran now:', (datetime.datetime.utcnow()+datetime.timedelta(hours=3,minutes=30)).strftime('%Y-%m-%d %H:%M:%S'))
print()

def sec(title): print('\\n=== ' + title + ' ===')

def to_ms(v):
    # مقدار timestamp را به epoch ms تبدیل می‌کند (عدد یا رشته)
    if v is None: return None
    if isinstance(v, (int, float)): return int(v)
    s = str(v)
    try: return int(s)
    except: return None

sec('1) TelegramSettings')
try:
    r = db.execute("SELECT id, chatId, chatIds, threadId, groupName, autoSend, status, statusMessage, updatedAt FROM TelegramSettings WHERE id=1").fetchone()
    if r:
        print('  autoSend =', r['autoSend'], '| status =', r['status'], '| threadId =', r['threadId'])
        print('  chatId =', r['chatId'], '| chatIds =', r['chatIds'][:120])
        print('  statusMessage =', (r['statusMessage'] or '')[:120])
        print('  updatedAt =', agem(to_ms(r['updatedAt'])))
    else: print('  (no row!)')
except Exception as e: print('  ERR:', e)

sec('2) TelegramDelivery state distribution (rows created in last 12h)')
try:
    c12 = now_ms - 12*3600*1000
    for r in db.execute("SELECT state, COUNT(*) c FROM TelegramDelivery WHERE createdAt >= ? GROUP BY state ORDER BY c DESC", (c12,)):
        print(' ', r['state'], '=', r['c'])
    n = db.execute("SELECT COUNT(*) c FROM TelegramDelivery WHERE createdAt >= ?", (c12,)).fetchone()['c']
    print('  total rows created last 12h =', n)
except Exception as e: print('  ERR:', e)

sec('3) Monitors: lastRunAt age + lastResult summary')
try:
    rows = db.execute("SELECT id, name, intervalMin, active, baselineDone, sendMode, lastRunAt, lastResult FROM MonitoredKeyword ORDER BY lastRunAt DESC").fetchall()
    stale_count = 0
    for r in rows:
        lr_ms = to_ms(r['lastRunAt'])
        age = f"{(now_ms-lr_ms)/60000:.0f}m" if lr_ms else 'never'
        over = ''
        if lr_ms and (now_ms-lr_ms) > r['intervalMin']*2.5*60000:
            over = ' <<STALE'
            stale_count += 1
        note = ''
        try:
            res = json.loads(r['lastResult'] or '{}')
            note = f"news={res.get('newsCount')} valid={res.get('validCount')} matched={res.get('matchedCount')} sent={res.get('sentCount')} status={res.get('jobStatus')} issues={res.get('sourcesWithIssues')}"
        except Exception: pass
        print(f"  [{r['id']}] {(r['name'] or '')[:28]} iv={r['intervalMin']} act={r['active']} bl={r['baselineDone']} mode={r['sendMode']} lastRun={age}{over} | {note}")
    print('  STALE monitors (>2.5x interval):', stale_count)
except Exception as e: print('  ERR:', e)

sec('4) Articles discovered last 12h (firstSeenAt) — with delivery status')
try:
    c12 = now_ms - 12*3600*1000
    rows = db.execute("""
      SELECT a.id, a.firstSeenAt, a.matchedKeywords, a.sourceId,
        (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) nDel,
        (SELECT d.state FROM TelegramDelivery d WHERE d.articleId=a.id ORDER BY d.id DESC LIMIT 1) st,
        substr(a.titleOriginal,1,55) t
      FROM Article a WHERE a.firstSeenAt >= ? ORDER BY a.id DESC LIMIT 25""", (c12,)).fetchall()
    print('  count(last 12h) =', db.execute("SELECT COUNT(*) c FROM Article WHERE firstSeenAt >= ?", (c12,)).fetchone()['c'])
    for r in rows:
        kw = (r['matchedKeywords'] or '')
        kws = 'EMPTY' if kw in ('', '[]') else kw[:70]
        print(f"  art={r['id']} seen={agem(to_ms(r['firstSeenAt']))} dels={r['nDel']} st={r['st']} kw={kws} | {r['t']}")
except Exception as e: print('  ERR:', e)

sec('5) Recent articles with matchedKeywords but ZERO deliveries (smoking gun)')
try:
    c12 = now_ms - 24*3600*1000
    rows = db.execute("""
      SELECT a.id, a.firstSeenAt, a.matchedKeywords,
        (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) nDel,
        substr(a.titleOriginal,1,60) t
      FROM Article a
      WHERE a.matchedKeywords IS NOT NULL AND a.matchedKeywords != '[]'
        AND (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) = 0
        AND a.firstSeenAt >= ?
      ORDER BY a.id DESC LIMIT 15""", (c12,)).fetchall()
    if not rows: print('  (none — all matched articles have a delivery row)')
    for r in rows:
        print(f"  art={r['id']} seen={agem(to_ms(r['firstSeenAt']))} kw={(r['matchedKeywords'] or '')[:70]} | {r['t']}")
except Exception as e: print('  ERR:', e)

sec('6) RejectedResult reasons last 12h')
try:
    c12 = now_ms - 12*3600*1000
    for r in db.execute("SELECT reason, COUNT(*) c FROM RejectedResult WHERE createdAt >= ? GROUP BY reason ORDER BY c DESC LIMIT 8", (c12,)):
        print(' ', r['c'], 'x', (r['reason'] or '')[:90])
    if db.execute("SELECT COUNT(*) c FROM RejectedResult WHERE createdAt >= ?", (c12,)).fetchone()['c'] == 0:
        print('  (no rejections logged in 12h)')
except Exception as e: print('  ERR:', e)

sec('7) Search jobs last 12h (hourly buckets)')
try:
    c12 = now_ms - 12*3600*1000
    cols = [r[1] for r in db.execute('PRAGMA table_info(SearchQuery)').fetchall()]
    tcol = 'createdAt' if 'createdAt' in cols else ('startedAt' if 'startedAt' in cols else None)
    if not tcol:
        print('  SearchQuery cols:', ','.join(cols))
    else:
        for h in range(12, 0, -1):
            lo = now_ms - h*3600*1000
            hi = now_ms - (h-1)*3600*1000
            n = db.execute(f"SELECT COUNT(*) c FROM SearchQuery WHERE {tcol} >= ? AND {tcol} < ?", (lo, hi)).fetchone()['c']
            print(f"  hour -{h}h..-{h-1}h: {n} search jobs")
except Exception as e: print('  ERR:', e)
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF'
${PY}
PYEOF
echo
echo '=== journal last 6h: monitor run markers ==='
journalctl -u catchnews --since '6 hours ago' --no-pager 2>/dev/null | grep -iE 'monitor.*run|runMonitor|baseline|queued|sent|429|translate|translation' | grep -v 'prisma:query' | tail -30
echo
echo '=== journal last 6h: non-prisma warnings/errors ==='
journalctl -u catchnews --since '6 hours ago' --no-pager 2>/dev/null | grep -v 'prisma:query' | grep -iE 'error|warn|fail|exception|unhandled' | tail -30
echo
echo '=== journal last 90m: any non-prisma log lines (activity) ==='
journalctl -u catchnews --since '90 minutes ago' --no-pager 2>/dev/null | grep -v 'prisma:query' | tail -30
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST,
    port: 22,
    username: USER,
    password: PASS,
    readyTimeout: 30000,
  });
