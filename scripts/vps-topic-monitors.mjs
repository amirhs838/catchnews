// بررسی کلیدواژه‌های ذخیره‌شده مانیتورهای موضوعی A-D در پروداکشن
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF'
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
for r in db.execute("SELECT id, name, presetKey, familyKey, faKeyword, enKeyword, faSynonyms, enSynonyms, exclude FROM MonitoredKeyword WHERE presetKey='petrotimes-topics-v1' ORDER BY id"):
    print(f"--- [{r['id']}] {r['name']} | familyKey={r['familyKey']}")
    print(f"    faKeyword : {r['faKeyword']}")
    print(f"    enKeyword : {r['enKeyword']}")
    print(f"    faSynonyms: {(r['faSynonyms'] or '')[:200]}")
    print(f"    enSynonyms: {(r['enSynonyms'] or '')[:200]}")
    print(f"    exclude   : {(r['exclude'] or '')[:120]}")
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
  });
