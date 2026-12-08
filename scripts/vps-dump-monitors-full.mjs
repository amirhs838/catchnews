// Dump کامل پایش‌های فعلی برای مقایسه با لیست ۹۲ کلمه انگلیسی
import { Client } from 'ssh2';

const conn = new Client();
conn.on('ready', () => {
  const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
rows = db.execute("""
SELECT id, name, faKeyword, enKeyword, faSynonyms, enSynonyms, exclude, timeRange, sources,
       intervalMin, telegramSend, threadId, baselineDone, overlapMin, presetKey, familyKey,
       sendMode, active, anySite, lastRunAt
FROM MonitoredKeyword ORDER BY id
""").fetchall()
print('@@JSON@@' + json.dumps([dict(r) for r in rows], ensure_ascii=True, default=str))
`;
  conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let o = '';
    stream.setEncoding('utf8');
    stream.on('data', (d) => (o += d));
    stream.on('close', () => {
      const m = o.match(/@@JSON@@([\s\S]+)/);
      if (!m) { console.error('raw:', o.slice(0, 2000)); process.exit(1); }
      console.log(m[1]);
      conn.end();
    });
  });
})
.on('error', (e) => { console.error('[vps] conn error:', e.message); process.exit(1); })
.connect({
  host: '84.234.31.161', port: 22, username: 'debian',
  password: process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS', readyTimeout: 30000,
  algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
});
