// بررسی ناسازگاری ترجمه اخبار انگلیسی نیوزروم — مقایسه متن منبع با خروجی AI
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
rows = db.execute("SELECT id, language, sourceId, sourceName, status, titleOriginal, fullText, headline, lead, body, rotitle, qualityScore, aiNotes, updatedAt, createdAt FROM NewsroomArticle ORDER BY id DESC LIMIT 12").fetchall()
for r in rows:
    ft = (r['fullText'] or '')
    print('='*100)
    print(f"ID {r['id']} | lang={r['language']} | src={r['sourceId']} | status={r['status']} | updated={r['updatedAt']}")
    print('TITLE_ORIG :', (r['titleOriginal'] or '')[:110])
    print('HEADLINE   :', (r['headline'] or '—')[:110])
    print('ROTITLE    :', (r['rotitle'] or '—')[:90])
    print('LEAD       :', (r['lead'] or '—')[:180])
    ft_head = ft[:200].replace(chr(10),' / ')
    print('FULLTEXT HEAD (200c):', ft_head)
    print('FULLTEXT len:', len(ft), '| paragraphs:', len([p for p in ft.split(chr(10)) if p.strip()]))
    body = (r['body'] or '')
    print('BODY len:', len(body), '| blocks:', len([b for b in body.split(chr(10)) if b.strip()]))
    print('BODY HEAD (160c):', body[:160].replace(chr(10),' / '))
    print('QSCORE:', r['qualityScore'], '| NOTES:', (r['aiNotes'] or '')[:150])
    # عدد‌های کلیدی منبع vs خروجی — ساده‌ترین سنجه ناسازگاری
    import re
    nums_src = set(re.findall(r'\\d[\\d,.]*\\d|\\d+', ft)) - {''}
    nums_out = set(re.findall(r'\\d[\\d,.]*\\d|\\d+', (r['headline'] or '') + ' ' + (r['lead'] or ''))) - {''}
    missing = [n for n in list(nums_src)[:40] if n not in nums_out][:12]
    print('NUMS in source not in headline+lead (first 12):', missing)
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
