// عیب‌یابی قطع ارسال خبر به تلگرام روی پروداکشن
// بررسی: صف ارسال، ردیف‌های FAILED، وضعیت مانیتورها، مقالات بدون ارسال، لاگ‌ها
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, datetime
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row

now_utc = datetime.datetime.utcnow()
print('UTC now:', now_utc.strftime('%Y-%m-%d %H:%M:%S'))
print('Tehran now:', (now_utc + datetime.timedelta(hours=3, minutes=30)).strftime('%Y-%m-%d %H:%M:%S'))
print()

# ستون‌های واقعی هر جدول (اسکیمای پروداکشن ممکن است قدیمی باشد)
for t in ('TelegramDelivery','MonitoredKeyword','Article'):
    cols = [r[1] for r in db.execute(f"PRAGMA table_info({t})").fetchall()]
    print(t, 'cols:', ','.join(cols))
print()

print('=== 1) TelegramDelivery: state distribution last 12h ===')
for r in db.execute("SELECT state, COUNT(*) c FROM TelegramDelivery WHERE createdAt >= datetime('now','-12 hours') GROUP BY state ORDER BY c DESC"):
    print(' ', r['state'], '=', r['c'])
print()

print('=== 2) Stuck QUEUED_FOR_TELEGRAM rows (any age, newest 10) ===')
rows = db.execute("SELECT id, articleId, chatId, state, statusNote, createdAt, sentAt FROM TelegramDelivery WHERE state='QUEUED_FOR_TELEGRAM' ORDER BY createdAt DESC LIMIT 10").fetchall()
if not rows: print('  (none)')
for r in rows:
    print(f"  id={r['id']} art={r['articleId']} chat={r['chatId']} created={r['createdAt']} note={r['statusNote'][:60]}")
print()

print('=== 3) FAILED rows last 12h (newest 15) ===')
rows = db.execute("SELECT id, articleId, chatId, statusNote, createdAt FROM TelegramDelivery WHERE state='FAILED' AND createdAt >= datetime('now','-12 hours') ORDER BY createdAt DESC LIMIT 15").fetchall()
if not rows: print('  (none)')
for r in rows:
    print(f"  id={r['id']} art={r['articleId']} chat={r['chatId']} created={r['createdAt']} note={r['statusNote'][:100]}")
print()

print('=== 4) Last 12 sent/deliveries (any state) newest 12 ===')
rows = db.execute("SELECT id, articleId, chatId, state, sentAt, createdAt FROM TelegramDelivery ORDER BY id DESC LIMIT 12").fetchall()
for r in rows:
    print(f"  id={r['id']} art={r['articleId']} chat={r['chatId']} state={r['state']} sent={r['sentAt']} created={r['createdAt']}")
print()

print('=== 5) Monitors: freshness + lastResult ===')
rows = db.execute("SELECT id, name, intervalMin, active, baselineDone, lastRunAt, lastResult FROM MonitoredKeyword ORDER BY lastRunAt DESC").fetchall()
stale = 0
for r in rows:
    lr = r['lastRunAt']
    age_min = ''
    if lr:
        lr2 = datetime.datetime.strptime(lr[:19], '%Y-%m-%d %H:%M:%S') if isinstance(lr, str) else lr
        age = (datetime.datetime.utcnow() - lr2).total_seconds()/60
        age_min = f"age={age:.0f}m"
        if age > r['intervalMin']*2.5: stale += 1
    note = ''
    try:
        res = json.loads(r['lastResult'] or '{}')
        note = f"news={res.get('newsCount')} matched={res.get('matchedCount')} sent={res.get('sentCount')} status={res.get('jobStatus')}"
    except Exception: pass
    print(f"  [{r['id']}] {r['name'][:30]} iv={r['intervalMin']} active={r['active']} baseline={r['baselineDone']} lastRun={lr} {age_min} | {note}")
print('stale monitors (>2.5x interval):', stale)
print()

print('=== 6) Articles inserted last 12h + their delivery state ===')
rows = db.execute("""
SELECT a.id, a.titleOriginal, a.createdAt,
  (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) nDel,
  (SELECT d.state FROM TelegramDelivery d WHERE d.articleId=a.id ORDER BY d.id DESC LIMIT 1) lastState,
  (SELECT d.createdAt FROM TelegramDelivery d WHERE d.articleId=a.id ORDER BY d.id DESC LIMIT 1) lastDelAt
FROM Article a WHERE a.createdAt >= datetime('now','-12 hours') ORDER BY a.id DESC LIMIT 30
""").fetchall()
for r in rows:
    print(f"  art={r['id']} created={r['createdAt']} dels={r['nDel']} lastState={r['lastState']} delAt={r['lastDelAt']} | {(r['titleOriginal'] or '')[:60]}")
print()

print('=== 7) matchedKeywords present on recent articles (was matched but not sent?) ===')
rows = db.execute("""
SELECT a.id, a.matchedKeywords, a.createdAt,
  (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) nDel
FROM Article a WHERE a.createdAt >= datetime('now','-12 hours') AND a.matchedKeywords IS NOT NULL AND a.matchedKeywords != '[]'
ORDER BY a.id DESC LIMIT 20
""").fetchall()
if not rows: print('  (no recent article with matchedKeywords)')
for r in rows:
    print(f"  art={r['id']} created={r['createdAt']} dels={r['nDel']} kw={(r['matchedKeywords'] or '')[:80]}")
print()

print('=== 8) rejectedResult reasons last 12h (top) ===')
try:
    for r in db.execute("SELECT reason, COUNT(*) c FROM RejectedResult WHERE createdAt >= datetime('now','-12 hours') GROUP BY reason ORDER BY c DESC LIMIT 8"):
        print(' ', r['c'], 'x', r['reason'][:90])
except Exception as e:
    print('  err:', e)
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF'
${PY}
PYEOF
echo
echo '=== service uptime / last restart ==='
systemctl show catchnews -p ActiveEnterTimestamp -p ActiveState -p MainPID 2>/dev/null
echo
echo '=== server.log: errors/warnings last lines ==='
tail -n 400 server.log 2>/dev/null | grep -iE 'error|fail|429|timeout|exception' | tail -25
echo
echo '=== server.log: last 15 lines (activity proof) ==='
tail -n 15 server.log 2>/dev/null
echo
echo '=== journal: app errors last 8h ==='
journalctl -u catchnews --since '8 hours ago' --no-pager 2>/dev/null | grep -iE 'error|exception|unhandled|ECONNREFUSED|rate.limit' | tail -20
echo
echo '=== journal: scheduler heartbeat last lines ==='
journalctl -u catchnews --since '2 hours ago' --no-pager 2>/dev/null | grep -iE 'monitor|telegram|scheduler' | tail -15
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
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
