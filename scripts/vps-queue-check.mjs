// بررسی صف ارسال پس از دیپلوی: عناوین ارسال‌شده جدید + وضعیت صف
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
now_ms = int(time.time()*1000)
c30 = now_ms - 30*60*1000
print('=== deliveries created in last 30 min (grouped by state) ===')
for r in db.execute("SELECT state, COUNT(*) c FROM TelegramDelivery WHERE createdAt >= ? GROUP BY state", (c30,)):
    print(' ', r['state'], '=', r['c'])
print()
print('=== newest deliveries (deduped per article, newest 12) ===')
rows = db.execute("""
  SELECT d.articleId, d.state, d.sentAt, d.createdAt, d.statusNote,
    (SELECT substr(a.titleOriginal,1,70) FROM Article a WHERE a.id=d.articleId) t
  FROM TelegramDelivery d
  WHERE d.createdAt >= ? AND d.chatId='6650481592'
  ORDER BY d.id DESC LIMIT 12""", (c30,)).fetchall()
for r in rows:
    age = f"{(now_ms-int(r['createdAt']))/60000:.0f}m"
    sent = 'sent' if r['sentAt'] else 'not-sent'
    print(f"  art={r['articleId']} state={r['state']} created={age} ago {sent} | {r['t']}")
print()
print('=== stuck QUEUED rows ===')
rows = db.execute("SELECT id, articleId, createdAt FROM TelegramDelivery WHERE state='QUEUED_FOR_TELEGRAM' LIMIT 10").fetchall()
if not rows: print('  (none — queue drained)')
for r in rows:
    age_m = (now_ms - int(r['createdAt'])) / 60000
    print(f"  id={r['id']} art={r['articleId']} created={age_m:.0f}m ago")
print()
print('=== FAILED rows last 30m ===')
rows = db.execute("SELECT id, articleId, statusNote FROM TelegramDelivery WHERE state='FAILED' AND createdAt >= ?", (c30,)).fetchall()
if not rows: print('  (none)')
for r in rows: print(f"  id={r['id']} art={r['articleId']} note={r['statusNote'][:80]}")
`;

const CMD = `
cd /home/z/my-project/catchnews 2>/dev/null || cd /home/debian/catchnews
python3 - <<'PYEOF'
${PY}
PYEOF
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
