// ترکیب زبانی جریان اخبار اخیر پروداکشن — برای تصمیم حذف/نگه‌داشت پایش‌های فارسی
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row

print('=== Article language distribution (last 7 days) ===')
for r in db.execute("SELECT language, COUNT(*) n FROM Article WHERE firstSeenAt > ? GROUP BY language", (int(__import__('time').time()*1000) - 7*86400*1000,)):
    print(r['language'], r['n'])

print('=== TelegramDelivery last 48h by state ===')
for r in db.execute("SELECT state, COUNT(*) n FROM TelegramDelivery WHERE sentAt > ? GROUP BY state", (int(__import__('time').time()*1000) - 48*3600*1000,)):
    print(r['state'], r['n'])

print('=== NewsroomArticle: source language mix (last 10) ===')
for r in db.execute("SELECT id, language, sourceId, status, substr(titleOriginal,1,50) t FROM NewsroomArticle ORDER BY id DESC LIMIT 10"):
    print(r['id'], r['language'], r['sourceId'], r['status'], '|', r['t'])

print('=== EditorialOutput recent count (24h) ===')
r = db.execute("SELECT COUNT(*) n FROM EditorialOutput WHERE createdAt > ?", (int(__import__('time').time()*1000) - 24*3600*1000,)).fetchone()
print('outputs_24h:', r['n'])

print('=== Articles discovered per monitor last 24h (delivery count by monitor) ===')
for r in db.execute("SELECT m.id, m.name, COUNT(d.id) n FROM MonitoredKeyword m LEFT JOIN TelegramDelivery d ON d.monitorId=m.id AND d.sentAt > ? WHERE m.active=1 GROUP BY m.id ORDER BY n DESC", (int(__import__('time').time()*1000) - 24*3600*1000,)):
    print(r['id'], '|', r['name'][:40], '| deliveries_24h:', r['n'])
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
