// اجرای دستی پایش موضوعی روی پروداکشن + مشاهده نتیجه (برای تأیید اصلاح ارسال)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const MONITOR_ID = process.argv[2] || '22';

const CMD = `
curl -s -X POST http://127.0.0.1:3000/api/monitor/run -H 'Content-Type: application/json' -d '{"id": ${MONITOR_ID}}' --max-time 180
echo
echo '=== monitor lastResult after run ==='
cd /home/debian/catchnews && python3 - <<'PYEOF'
import sqlite3, json, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
r = db.execute('SELECT id, name, lastRunAt, lastResult FROM MonitoredKeyword WHERE id=?', (${MONITOR_ID},)).fetchone()
print('monitor', r['id'], r['name'])
try:
    res = json.loads(r['lastResult'])
    print(json.dumps(res, ensure_ascii=False, indent=1))
except Exception as e:
    print('raw:', r['lastResult'])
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
