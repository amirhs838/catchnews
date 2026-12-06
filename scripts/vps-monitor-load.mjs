// فاصله زمانی و تعداد سورس‌های پایش‌های فعال پروداکشن (فقط‌خواندنی)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
rows = db.execute("SELECT id, name, intervalMin, sources FROM MonitoredKeyword WHERE active=1").fetchall()
total = 0
from collections import Counter
c = Counter()
for r in rows:
    srcs = json.loads(r['sources'] or '[]')
    c[r['intervalMin']] += 1
    total += len(srcs)
    print(r['id'], '|', r['name'][:40], '| interval=', r['intervalMin'], 'min | sources=', len(srcs), srcs)
print('---')
print('TOTAL active:', len(rows), '| total sources per full cycle:', total)
print('interval distribution:', dict(c))
# بار هر ساعت: هر پایش 60/interval بار در ساعت اجرا می‌شود
hourly_runs = sum(60.0/r['intervalMin'] for r in rows)
print('monitor runs per hour:', round(hourly_runs, 1))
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
    host: HOST,
    port: 22,
    username: USER,
    password: PASS,
    readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
