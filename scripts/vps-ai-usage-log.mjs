// لاگ مصرف AI — کدام مدل اخیراً ترجمه‌ها را اجرا کرده؟ خطا/فالبک کجا بوده؟
import { Client } from 'ssh2';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}
# ۳۰ رکورد آخر مصرف AI
rows = db.execute("SELECT id, articleId, model, requests, inputTokens, outputTokens, costUsd, durationMs, status, error, createdAt FROM AiUsageLog ORDER BY id DESC LIMIT 30").fetchall()
out['usage'] = [dict(r) for r in rows]
# خلاصه ۷ روز اخیر به تفکیک مدل
summ = db.execute("SELECT model, status, COUNT(*) n, SUM(costUsd) cost FROM AiUsageLog WHERE createdAt > (SELECT MAX(createdAt) FROM AiUsageLog) - 604800000 GROUP BY model, status").fetchall()
out['summary'] = [dict(r) for r in summ]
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
        console.log('=== ۳۰ رکورد آخر AiUsageLog ===');
        for (const r of data.usage) {
          console.log(`#${r.id} art:${r.articleId} ${r.model} req:${r.requests} in:${r.inputTokens} out:${r.outputTokens} cost:$${r.costUsd} ${r.durationMs}ms status:${r.status}${r.error ? ' ERR:' + r.error.slice(0, 120) : ''} at:${r.createdAt}`);
        }
        console.log('\n=== خلاصه هفته ===');
        for (const s of data.summary) console.log(JSON.stringify(s));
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
