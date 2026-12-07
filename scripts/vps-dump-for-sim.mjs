// خروجی کامل برای شبیه‌سازی لوکال: اسپک ۲۰ پایش + مقاله‌های ۸ ساعت اخیر
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
NOW_MS = int(time.time()*1000)

out = {}
out['now'] = NOW_MS
out['monitors'] = [dict(r) for r in db.execute("SELECT id, name, faKeyword, enKeyword, faSynonyms, enSynonyms, exclude, presetKey, familyKey, sendMode, active FROM MonitoredKeyword WHERE active=1").fetchall()]
out['articles'] = [dict(r) for r in db.execute("SELECT id, sourceId, titleOriginal, titlePersian, description, retrievedAt FROM Article WHERE retrievedAt >= ? ORDER BY retrievedAt DESC", (NOW_MS-8*3600*1000,)).fetchall()]
print(json.dumps(out, ensure_ascii=False))
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => {
        // خط‌های خروجی python فقط JSON است؛ خطاهای احتمالی قبلش چاپ می‌شوند
        const start = out.indexOf('{"now"');
        if (start < 0) { console.error('JSON not found in output:\n', out.slice(0, 500)); process.exit(1); }
        const jsonStr = out.slice(start);
        fs.writeFileSync('/tmp/prod-snapshot.json', jsonStr);
        console.log('saved /tmp/prod-snapshot.json —', jsonStr.length, 'bytes');
        console.log('monitors:', JSON.parse(jsonStr).monitors.length, '| articles:', JSON.parse(jsonStr).articles.length);
        conn.end();
      });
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
