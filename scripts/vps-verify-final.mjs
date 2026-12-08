// تأیید نهایی: پرامپت ترجمه اصلاح‌شده + پاک‌ساز منبع + وضعیت پایش‌های جدید
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMDS = `
echo '=== 1) service ==='
systemctl is-active catchnews
echo '=== 2) bundle: new prompt rules? ==='
grep -rl 'محدوده خبر' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
grep -rl 'cleanEnglishSourceText' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
grep -rl 'پوشش کامل بدنه' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
echo '=== 3) bundle: faForMatch compensation? ==='
grep -rl 'faForMatch' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
echo '=== 4) new monitors state (25-32) ==='
python3 - <<'PY'
import sqlite3
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
for r in db.execute("SELECT id, name, enKeyword, active, baselineDone, lastRunAt, lastResult FROM MonitoredKeyword WHERE id >= 25 ORDER BY id"):
    import json
    lr = {}
    try: lr = json.loads(r['lastResult'] or '{}')
    except Exception: pass
    print(r['id'], '|', (r['name'] or '')[:44], '| baseline:', r['baselineDone'], '| lastRun:', 'yes' if r['lastRunAt'] else 'NO', '| news:', lr.get('newsCount'), '| matched:', lr.get('matchedCount'), '| sent:', lr.get('sentCount'), '| err:', (lr.get('error') or '')[:60])
print('--- fa fields remaining:', db.execute("SELECT COUNT(*) FROM MonitoredKeyword WHERE faKeyword IS NOT NULL OR (faSynonyms IS NOT NULL AND faSynonyms != '')").fetchone()[0])
PY
echo '=== 5) server.log tail (errors?) ==='
tail -25 /home/debian/catchnews/server.log 2>/dev/null | grep -iE 'error|fail|429' | head -6 || true
echo '=== 6) HTTP ==='
curl -s -o /dev/null -w 'GET / -> %{http_code} in %{time_total}s\\n' http://127.0.0.1:3000/ --max-time 20
curl -s -o /dev/null -w 'GET /api/monitor -> %{http_code} in %{time_total}s\\n' http://127.0.0.1:3000/api/monitor --max-time 20
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMDS, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
