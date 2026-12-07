// برایeforensic: مقاله‌های ۱۲ ساعت اخیر + تطبیق پایش‌ها + وضعیت دلیوری هرکدام
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row

print('=== SCHEMAS ===')
for t in ('Article','ArticleDiscovery','TelegramDelivery'):
    cols = [r[1] for r in db.execute(f'PRAGMA table_info({t})').fetchall()]
    print(t, '->', cols)

print()
print('=== SEARCH ACTIVITY per hour (last 12h UTC) ===')
for r in db.execute("SELECT strftime('%H', startedAt) h, COUNT(*) c, SUM(resultCount) res FROM SearchQuery WHERE startedAt >= datetime('now','-12 hours') GROUP BY h ORDER BY h").fetchall():
    print(f"  hour {r['h']}: jobs={r['c']} results={r['res']}")

print()
print('=== DELIVERIES created per hour (last 12h UTC) ===')
for r in db.execute("SELECT strftime('%H', datetime(createdAt/1000,'unixepoch')) h, state, COUNT(*) c FROM TelegramDelivery WHERE createdAt >= (strftime('%s','now')-12*3600)*1000 GROUP BY h, state ORDER BY h").fetchall():
    print(f"  hour {r['h']} UTC: {r['state']} x{r['c']}")

print()
print('=== ARTICLES last 8h + their delivery status ===')
# ستون زمانی مقاله را از اسکیما می‌گیریم
cols = [r[1] for r in db.execute('PRAGMA table_info(Article)').fetchall()]
tcol = 'retrievedAt' if 'retrievedAt' in cols else ('publishedAtUtc' if 'publishedAtUtc' in cols else None)
print('  time column:', tcol)
q = f"""
SELECT a.id, a.sourceId, substr(a.titleOriginal,1,60) t, a.matchedKeywords, a.{tcol} ts,
       (SELECT COUNT(*) FROM TelegramDelivery d WHERE d.articleId=a.id) n_del,
       (SELECT GROUP_CONCAT(DISTINCT d.state) FROM TelegramDelivery d WHERE d.articleId=a.id) states
FROM Article a
WHERE a.{tcol} >= datetime('now','-8 hours')
ORDER BY a.{tcol} DESC LIMIT 40
"""
for r in db.execute(q).fetchall():
    kw = (r['matchedKeywords'] or '[]')[:70]
    print(f"  id={r['id']} [{r['sourceId']}] del={r['n_del']} states={r['states']} | {r['ts']} | {r['t']}")
    print(f"      kw: {kw}")
`;

const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF' 2>&1
${PY}
PYEOF
echo '=== current UTC time ==='
date -u '+%Y-%m-%d %H:%M:%S UTC'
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
