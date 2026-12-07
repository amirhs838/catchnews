// نسخه اصلاح‌شده با مقایسه epoch — مقاله‌های جدید، فعالیت جست‌وجو، و وضعیت دلیوری
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
NOW_MS = int(time.time()*1000)

print('=== FORMAT SAMPLES ===')
r = db.execute("SELECT retrievedAt, firstSeenAt, publishedAtUtc FROM Article ORDER BY id DESC LIMIT 1").fetchone()
print('  Article.retrievedAt =', dict(r))
r = db.execute("SELECT startedAt, finishedAt FROM SearchQuery ORDER BY startedAt DESC LIMIT 1").fetchone()
print('  SearchQuery.startedAt =', dict(r))
r = db.execute("SELECT discoveredAt FROM ArticleDiscovery ORDER BY discoveredAt DESC LIMIT 1").fetchone()
print('  ArticleDiscovery.discoveredAt =', dict(r))

print()
print('=== SEARCH JOBS per hour (last 12h) ===')
for r in db.execute("SELECT strftime('%H', datetime(startedAt/1000,'unixepoch')) h, COUNT(*) c, SUM(resultCount) res FROM SearchQuery WHERE startedAt >= ? GROUP BY h ORDER BY h", (NOW_MS-12*3600*1000,)).fetchall():
    print(f"  {r['h']} UTC: jobs={r['c']} results={r['res']}")

print()
print('=== ARTICLES retrieved last 8h ===')
rows = db.execute("SELECT a.id, a.sourceId, substr(a.titleOriginal,1,58) t, substr(a.titlePersian,1,40) tp, a.matchedKeywords, a.retrievedAt, (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) n_del, (SELECT GROUP_CONCAT(DISTINCT d.state) FROM TelegramDelivery d WHERE d.articleId=a.id) states FROM Article a WHERE a.retrievedAt >= ? ORDER BY a.retrievedAt DESC LIMIT 50", (NOW_MS-8*3600*1000,)).fetchall()
print('  count(last 8h):', len(rows), '(shown up to 50)')
for r in rows:
    kw = (r['matchedKeywords'] or '[]').strip()
    print(f"  id={r['id']} [{r['sourceId']}] del={r['n_del']}({r['states']}) ret={r['retrievedAt']}")
    print(f"     EN: {r['t']}")
    print(f"     FA: {r['tp']}")
    print(f"     kw: {kw[:90]}")

print()
print('=== DISCOVERY per hour (last 12h) ===')
for r in db.execute("SELECT strftime('%H', datetime(discoveredAt/1000,'unixepoch')) h, COUNT(*) c FROM ArticleDiscovery WHERE discoveredAt >= ? GROUP BY h ORDER BY h", (NOW_MS-12*3600*1000,)).fetchall():
    print(f"  {r['h']} UTC: discovered={r['c']}")
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1
${PY}
PYEOF
date -u '+NOW: %Y-%m-%d %H:%M:%S UTC'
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
