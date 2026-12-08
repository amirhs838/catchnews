// دامپ کامل متن منبع و خروجی یک رکورد نیوزروم برای ریشه‌یابی ناسازگاری
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const ID = process.argv[2] || '63';

const PY = `
import sqlite3
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
r = db.execute("SELECT * FROM NewsroomArticle WHERE id=?", (${ID},)).fetchone()
print('== TITLE_ORIG ==')
print(r['titleOriginal'])
print('== FULLTEXT (numbered paragraphs) ==')
for i, p in enumerate((r['fullText'] or '').split(chr(10))):
    if p.strip():
        print(f'[{i:02d}] {p.strip()[:170]}')
print('== BODY (numbered blocks) ==')
for i, p in enumerate((r['body'] or '').split(chr(10))):
    if p.strip():
        print(f'({i:02d}) {p.strip()[:170]}')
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
