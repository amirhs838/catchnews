// ردیابی مقاله 23442: کدام job آن را کشف کرد؟ و ران‌های پایش ۲۳ در آن بازه
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
NOW_MS = int(time.time()*1000)

print('=== ArticleDiscovery for art 23442 ===')
for r in db.execute("SELECT * FROM ArticleDiscovery WHERE articleId=23442").fetchall():
    print(' ', dict(r))

print()
print('=== those jobs ===')
for r in db.execute("SELECT sq.id, sq.faKeyword, sq.enKeyword, sq.startedAt, sq.finishedAt, sq.resultCount FROM SearchQuery sq WHERE sq.id IN (SELECT jobId FROM ArticleDiscovery WHERE articleId=23442)").fetchall():
    print(f"  job={r['id'][:12]} fa={r['faKeyword']} en={r['enKeyword']} started={r['startedAt']} results={r['resultCount']}")

print()
print('=== article 23442 full row (key fields) ===')
r = db.execute("SELECT id, titleOriginal, description, matchedKeywords, firstSeenAt, retrievedAt FROM Article WHERE id=23442").fetchone()
print('  title:', r['titleOriginal'])
print('  desc :', (r['description'] or '')[:300])
print('  kw   :', r['matchedKeywords'])

print()
print('=== monitor 23 keyword spec ===')
m = db.execute("SELECT faKeyword, enKeyword, faSynonyms, enSynonyms FROM MonitoredKeyword WHERE id=23").fetchone()
for k in ('faKeyword','enKeyword','faSynonyms','enSynonyms'):
    print(f"  {k}: {m[k]}")

print()
print('=== deliveries for 23442 ===')
print(' ', [dict(r) for r in db.execute("SELECT id, state, monitorId FROM TelegramDelivery WHERE articleId=23442").fetchall()])
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1
${PY}
PYEOF
date -u '+NOW: %Y-%m-%d %H:%M UTC'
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
