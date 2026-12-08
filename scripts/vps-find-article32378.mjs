// کدام خبر نیوزروم به Article 32378 لینک است؟ خروجی آخرین بازنویسی‌هایش چیست؟
import { Client } from 'ssh2';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}

# خبر نیوزروم متصل به articleId=32378
nw = db.execute("SELECT id, articleId, language, sourceId, sourceName, status, substr(titleOriginal,1,100) t, substr(headline,1,100) h, length(fullText) srcLen, textSubmittedAt, createdAt, updatedAt FROM NewsroomArticle WHERE articleId=32378").fetchall()
out['nw32378'] = [dict(r) for r in nw]

# آخرین خبرهای نیوزروم با articleId
rows = db.execute("SELECT id, articleId, language, sourceId, status, substr(titleOriginal,1,70) t, length(fullText) srcLen, createdAt FROM NewsroomArticle ORDER BY id DESC LIMIT 8").fetchall()
out['recentNw'] = [dict(r) for r in rows]

# اگر nw32378 موجود است، دامپ کامل متن منبع و خروجی
ids = [r['id'] for r in nw]
dump = []
for nid in ids:
    r = db.execute("SELECT id, fullText, headline, lead, body, rotitle, category, tags, metaTitle, metaDescription, slug, focusKeyword, qualityScore, aiNotes FROM NewsroomArticle WHERE id=?", (nid,)).fetchone()
    if r:
        dump.append(dict(r))
out['dump'] = dump

# همچنین خبرهای انگلیسی نیوزروم که articleId دارند و متن کامل ثبت شده — برای ردیابی ترجمه اخیر
en = db.execute("""
SELECT id, articleId, sourceId, status, substr(titleOriginal,1,70) t, length(fullText) srcLen, length(body) bodyLen, textSubmittedAt, updatedAt
FROM NewsroomArticle WHERE language='en' AND fullText IS NOT NULL AND length(fullText)>80 ORDER BY updatedAt DESC LIMIT 6
""").fetchall()
out['recentEnWithText'] = [dict(r) for r in en]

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
        console.log('NW rows for Article 32378:', JSON.stringify(data.nw32378, null, 1));
        console.log('\nRecent newsroom rows:', JSON.stringify(data.recentNw, null, 1));
        console.log('\nRecent EN with full text:', JSON.stringify(data.recentEnWithText, null, 1));
        for (const d of data.dump) {
          console.log(`\n===== NW#${d.id} fullText (${(d.fullText || '').length}ch) =====`);
          console.log((d.fullText || '').slice(0, 3000));
          console.log(`--- headline: ${d.headline}`);
          console.log(`--- rotitle: ${d.rotitle}`);
          console.log(`--- lead: ${d.lead}`);
          console.log(`--- body (${(d.body || '').length}ch) first 1500:`);
          console.log((d.body || '').slice(0, 1500));
        }
        fs0: conn.end();
      });
    });
  })
  .on('error', (e) => { console.error('[vps] conn error:', e.message); process.exit(1); })
  .connect({
    host: '84.234.31.161', port: 22, username: 'debian',
    password: process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS', readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
