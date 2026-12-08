// مقایسه کامل متن منبع و خروجی خبر انگلیسی #67 + فیلدهای کامل — با خروجی ASCII-safe (ضد خرابی چانک SSH)
import { Client } from 'ssh2';
import fs from 'fs';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}
r = db.execute("SELECT * FROM NewsroomArticle WHERE id=67").fetchone()
d = dict(r)
d['createdAt'] = str(d['createdAt']); d['updatedAt'] = str(d['updatedAt']); d['publishedAtUtc'] = str(d['publishedAtUtc'])
print('@@JSON@@' + json.dumps(d, ensure_ascii=True, default=str))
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
        const art = JSON.parse(m[1]); // ensure_ascii → \uXXXX هایی که JSON.parse درست دیکود می‌کند
        fs.writeFileSync('/home/z/my-project/scripts/out/article67.json', JSON.stringify(art, null, 1), 'utf8');
        console.log('headline:', art.headline);
        console.log('rotitle:', art.rotitle);
        console.log('category:', art.category, '| qualityScore:', art.qualityScore, '| aiNotes:', (art.aiNotes || '').slice(0, 200));
        console.log('tags:', art.tags);
        console.log('metaTitle:', art.metaTitle);
        console.log('slug:', art.slug, '| focusKeyword:', art.focusKeyword);
        console.log('--- fullText length:', (art.fullText || '').length, '| body length:', (art.body || '').length);
        console.log('SOURCE PARAGRAPHS:', (art.fullText || '').split(/\n{2,}/).length, ' BODY BLOCKS:', (art.body || '').split(/\n{2,}/).length);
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
