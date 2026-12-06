// قیف رد شدن: دلایل RejectedResult + وضعیت ردیف‌های REJECTED اخیر + اخبار کلیدی
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
NOW_MS = int(time.time()*1000)
H6 = NOW_MS - 6*3600*1000

print('=== REJECTED rows detail (created last 8h) ===')
for r in db.execute("SELECT id, monitorId, articleId, chatId, state, statusNote, approvedBy, rejectedBy, decidedAt, sentAt, createdAt FROM TelegramDelivery WHERE createdAt >= ? ORDER BY createdAt DESC LIMIT 20", (NOW_MS-8*3600*1000,)).fetchall():
    print(f"  id={r['id']} mon={r['monitorId']} art={r['articleId']} chat={r['chatId']} state={r['state']} approvedBy={r['approvedBy']} rejectedBy={r['rejectedBy']} sentAt={r['sentAt']} created={r['createdAt']}")

print()
print('=== RejectedResult reasons (last 6h, grouped by prefix) ===')
from collections import Counter
c = Counter()
for r in db.execute("SELECT reason, COUNT(*) c FROM RejectedResult WHERE createdAt >= ? GROUP BY reason ORDER BY c DESC LIMIT 40", (H6,)).fetchall():
    print(f"  {r['c']:5d}  {r['reason'][:110]}")

print()
print('=== TABLES available ===')
print([r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()])
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1
${PY}
PYEOF
date -u '+NOW: %Y-%m-%d %H:%M:%S UTC'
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
