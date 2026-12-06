// بررسی آخرین اجرای پایش‌ها و حجم جست‌وجوی واقعی ۲۴ ساعت گذشته روی پروداکشن
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
print('=== lastRunAt / nextRunAt of active monitors (Tehran now) ===')
rows = db.execute("SELECT id, name, intervalMin, lastRunAt, nextRunAt, active FROM MonitoredKeyword WHERE active=1 ORDER BY lastRunAt DESC").fetchall()
for r in rows:
    print(r['id'], '|', r['name'][:35], '| iv=', r['intervalMin'], '| lastRun=', r['lastRunAt'], '| nextRun=', r['nextRunAt'])
print()
print('=== SearchQuery volume last 24h / 1h ===')
for label, hours in (('24h', 24), ('1h', 1)):
    n = db.execute("SELECT COUNT(*) FROM SearchQuery WHERE createdAt >= datetime('now', ?)", (f'-{hours} hours',)).fetchone()[0]
    print(f'search jobs last {label}:', n)
print()
print('=== Article inserts last 24h ===')
n = db.execute("SELECT COUNT(*) FROM Article WHERE createdAt >= datetime('now', '-24 hours')").fetchone()[0]
print('articles inserted last 24h:', n)
print()
print('=== Telegram sends last 24h ===')
try:
    n = db.execute("SELECT COUNT(*) FROM TelegramSend WHERE createdAt >= datetime('now', '-24 hours')").fetchone()[0]
    print('telegram sends last 24h:', n)
except Exception as e:
    print('telegram table err:', e)
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF'
${PY}
PYEOF
echo '=== app process ==='
ps aux | grep -E 'next|node.*server' | grep -v grep | head -5
echo '=== google CAPTCHA frequency last 7 days (journal) ==='
journalctl -u searxng --since '7 days ago' --no-pager 2>/dev/null | grep -c 'CAPTCHA' || true
echo '=== first & last CAPTCHA timestamps ==='
journalctl -u searxng --since '7 days ago' --no-pager 2>/dev/null | grep 'CAPTCHA' | head -2 | awk '{print $1, $2, $3}'
journalctl -u searxng --since '7 days ago' --no-pager 2>/dev/null | grep 'CAPTCHA' | tail -2 | awk '{print $1, $2, $3}'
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
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
