// خبر Article 32378 — زبان، تیتر، EditorialJob و خروجی TXT آن
import { Client } from 'ssh2';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}
a = db.execute("SELECT id, language, sourceId, sourceDomain, substr(titleOriginal,1,120) t, publishedAtUtc, substr(description,1,200) d FROM Article WHERE id=32378").fetchone()
out['article'] = dict(a) if a else None
dels = db.execute("SELECT id, state, statusNote, chatId, keywords FROM TelegramDelivery WHERE articleId=32378").fetchall()
out['deliveries'] = [dict(r) for r in dels]
jobs = db.execute("SELECT id, deliveryId, state, attempts, lastError, startedAt, finishedAt FROM EditorialJob WHERE deliveryId IN (SELECT id FROM TelegramDelivery WHERE articleId=32378)").fetchall()
out['jobs'] = [dict(r) for r in jobs]
outs = db.execute("""
SELECT o.id, o.deliveryId, o.fileName, o.qualityScore, o.createdAt, substr(o.fileContent,1,1200) content
FROM EditorialOutput o WHERE o.deliveryId IN (SELECT id FROM TelegramDelivery WHERE articleId=32378)
""").fetchall()
out['outputs'] = [dict(r) for r in outs]

# همچنین کل EditorialJob های اخیر — چند خبر از مسیر تلگرام پردازش شده‌اند؟
recentJobs = db.execute("""
SELECT j.id, j.deliveryId, j.state, j.attempts, j.lastError, j.startedAt, d.articleId, a.language, substr(a.titleOriginal,1,70) t
FROM EditorialJob j JOIN TelegramDelivery d ON d.id=j.deliveryId JOIN Article a ON a.id=d.articleId
ORDER BY j.id DESC LIMIT 10
""").fetchall()
out['recentJobs'] = [dict(r) for r in recentJobs]
print('@@JSON@@' + json.dumps(out, ensure_ascii=True, default=str))
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let o = '';
      stream.setEncoding('utf8');
      stream.on('data', (d) => (o += d));
      stream.on('close', () => {
        const m = o.match(/@@JSON@@([\s\S]+)/);
        if (!m) { console.error('raw:', o.slice(0, 800)); process.exit(1); }
        const data = JSON.parse(m[1]);
        console.log('ARTICLE 32378:', JSON.stringify(data.article, null, 1));
        console.log('\nDELIVERIES:', JSON.stringify(data.deliveries, null, 1));
        console.log('\nJOBS:', JSON.stringify(data.jobs, null, 1));
        console.log('\nOUTPUTS:', JSON.stringify(data.outputs, null, 1));
        console.log('\nRECENT EDITORIAL JOBS:', JSON.stringify(data.recentJobs, null, 1));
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
