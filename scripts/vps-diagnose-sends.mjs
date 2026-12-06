// عیب‌یابی توقف ارسال تلگرام روی پروداکشن — دیتابیس + لاگ (فقط‌خواندنی)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row

print('=== TELEGRAM SETTINGS ===')
for r in db.execute("SELECT * FROM TelegramSettings LIMIT 3").fetchall():
    d = dict(r)
    if 'botToken' in d and d['botToken']: d['botToken'] = d['botToken'][:12] + '...'
    print(json.dumps(d, ensure_ascii=False, default=str)[:800])

print()
print('=== DELIVERY STATE COUNTS (all time) ===')
for r in db.execute("SELECT state, COUNT(*) c FROM TelegramDelivery GROUP BY state").fetchall():
    print(f"  {r['state']}: {r['c']}")

print()
print('=== LAST 10 SENT (sentAt) ===')
for r in db.execute("SELECT id, state, chatId, threadId, sentAt, createdAt FROM TelegramDelivery WHERE sentAt IS NOT NULL ORDER BY sentAt DESC LIMIT 10").fetchall():
    print(f"  id={r['id']} state={r['state']} chat={r['chatId']} thread={r['threadId']} sentAt={r['sentAt']} created={r['createdAt']}")

print()
print('=== QUEUED rows (stuck?) ===')
rows = db.execute("SELECT id, articleId, monitorId, chatId, threadId, state, statusNote, createdAt FROM TelegramDelivery WHERE state='QUEUED_FOR_TELEGRAM' ORDER BY createdAt ASC LIMIT 15").fetchall()
print('  count queued:', db.execute("SELECT COUNT(*) FROM TelegramDelivery WHERE state='QUEUED_FOR_TELEGRAM'").fetchone()[0])
for r in rows:
    print(f"  id={r['id']} art={r['articleId']} mon={r['monitorId']} chat={r['chatId']} thread={r['threadId']} note={r['statusNote']} created={r['createdAt']}")

print()
print('=== FAILED rows (recent 10) ===')
print('  count failed:', db.execute("SELECT COUNT(*) FROM TelegramDelivery WHERE state='FAILED'").fetchone()[0])
for r in db.execute("SELECT id, monitorId, chatId, threadId, statusNote, createdAt, sentAt FROM TelegramDelivery WHERE state='FAILED' ORDER BY id DESC LIMIT 10").fetchall():
    print(f"  id={r['id']} mon={r['monitorId']} chat={r['chatId']} thread={r['threadId']} sentAt={r['sentAt']} created={r['createdAt']}")
    print(f"      note: {r['statusNote']}")

print()
print('=== PENDING_REVIEW last 8 (sent but waiting review) ===')
for r in db.execute("SELECT id, monitorId, chatId, threadId, sentAt FROM TelegramDelivery WHERE state='PENDING_REVIEW' ORDER BY sentAt DESC LIMIT 8").fetchall():
    print(f"  id={r['id']} mon={r['monitorId']} chat={r['chatId']} thread={r['threadId']} sentAt={r['sentAt']}")

print()
print('=== MONITOR lastRun timeline (active) ===')
for r in db.execute("SELECT id, name, lastRunAt, lastResult FROM MonitoredKeyword WHERE active=1 ORDER BY lastRunAt DESC LIMIT 8").fetchall():
    lr = json.loads(r['lastResult'] or '{}')
    print(f"  id={r['id']} {r['name'][:30]} lastRun={r['lastRunAt']} job={lr.get('jobStatus')} matched={lr.get('matchedCount')} sent={lr.get('sentCount')} raw={lr.get('newsCount')}")

print()
print('=== ARTICLES discovered last 12h ===')
for r in db.execute("SELECT COUNT(*) c, MIN(createdAt), MAX(createdAt) FROM Article WHERE createdAt >= datetime('now','-12 hours')").fetchall():
    print(f"  articles: {r['c']}  (from {r['MIN(createdAt)']} to {r['MAX(createdAt)']})")
print('=== DELIVERIES created last 12h (any state) ===')
for r in db.execute("SELECT state, COUNT(*) c FROM TelegramDelivery WHERE createdAt >= datetime('now','-12 hours') GROUP BY state").fetchall():
    print(f"  {r['state']}: {r['c']}")
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1
${PY}
PYEOF
echo '=== JOURNAL: telegram/send errors last 7h ==='
journalctl -u catchnews --since '7 hours ago' --no-pager 2>/dev/null | grep -iE 'telegram|sendMessage|429|flood|bad request|not found|thread' | grep -viE 'prisma:query' | tail -25
echo '=== JOURNAL: scheduler heartbeat last 7h ==='
journalctl -u catchnews --since '7 hours ago' --no-pager 2>/dev/null | grep -iE 'monitor-scheduler|tick|drain|429' | tail -15
echo '=== NOW ==='
date '+%Y-%m-%d %H:%M:%S %Z'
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
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
