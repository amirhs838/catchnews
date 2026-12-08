// خواندن کامل رکوردهای MonitoredKeyword پروداکشن (فقط‌خواندنی)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
cols = [c['name'] for c in db.execute("PRAGMA table_info(MonitoredKeyword)").fetchall()]
print('COLUMNS:', cols)
print('===')
rows = db.execute("SELECT * FROM MonitoredKeyword ORDER BY id").fetchall()
for r in rows:
    print(json.dumps({k: r[k] for k in cols}, ensure_ascii=False))
print('===TOTAL', len(rows))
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
