// بازگردانی دقیق رکوردهای MonitoredKeyword از دامپ JSON (خروجی vps-keywords-update.mjs)
// استفاده: node scripts/vps-keywords-restore.mjs <مسیر-فایل-دامپ-لوکال>
// ردیف‌های با همان id حذف و دوباره با همان مقادیر درج می‌شوند.
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const LOCAL_DUMP = process.argv[2];
const REMOTE_TMP = '/tmp/monitors-restore.json';

if (!LOCAL_DUMP || !fs.existsSync(LOCAL_DUMP)) {
  console.error('usage: node scripts/vps-keywords-restore.mjs <local-dump-json>');
  process.exit(1);
}

const PY = `
import sqlite3, json
rows = json.load(open('/tmp/monitors-restore.json'))
data = rows['rows']
db = sqlite3.connect('db/prod.db')
ids = [r['id'] for r in data]
q = ','.join('?' for _ in ids)
db.execute(f"DELETE FROM MonitoredKeyword WHERE id IN ({q})", ids)
for r in data:
    cols = list(r.keys())
    vals = [r[c] for c in cols]
    ph = ','.join('?' for _ in cols)
    db.execute(f"INSERT INTO MonitoredKeyword ({','.join(cols)}) VALUES ({ph})", vals)
db.commit()
n = db.execute("SELECT COUNT(*) FROM MonitoredKeyword").fetchone()[0]
print('RESTORED ids:', ids, '| total now:', n)
db.close()
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error(err); process.exit(1); }
      sftp.writeFile(REMOTE_TMP, fs.readFileSync(LOCAL_DUMP), (e) => {
        if (e) { console.error('sftp upload failed', e); process.exit(1); }
        console.log('dump uploaded to', REMOTE_TMP);
        conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err2, stream) => {
          if (err2) { console.error(err2); process.exit(1); }
          let out = '';
          stream.on('data', (d) => (out += d.toString()));
          stream.on('close', () => { console.log(out); conn.end(); });
        });
      });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
