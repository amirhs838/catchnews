// خواندن فقط-خواندنی لیست کامل پایش‌ها از دیتابیس سرور تولیدی
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';

const cmd = `cd ${BASE} && python3 - <<'PY'
import sqlite3, json, glob, os, re
env = open('.env').read()
m = re.search(r'DATABASE_URL\\s*=\\s*"?([^"\\n\\r]+)"?', env)
path = m.group(1).replace('file:', '').strip() if m else ''
if path and not os.path.isabs(path):
    path = os.path.join('${BASE}', path)
if not path or not os.path.exists(path):
    cands = sorted(glob.glob('db/*.db') + glob.glob('prisma/*.db') + glob.glob('*.db'))
    path = cands[0] if cands else ''
print('DB_FILE=' + path)
con = sqlite3.connect(path)
con.row_factory = sqlite3.Row
tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
if 'MonitoredKeyword' not in tables:
    print(json.dumps({'error': 'no table', 'tables': tables}, ensure_ascii=False))
else:
    rows = con.execute('SELECT * FROM MonitoredKeyword ORDER BY id').fetchall()
    print(json.dumps([dict(r) for r in rows], ensure_ascii=False, default=str))
PY`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error('exec err', err.message); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => console.error('[stderr]', d.toString()));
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
