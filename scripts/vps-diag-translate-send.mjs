// تشخیص سه مسئله ادمین:
// ۱) ترجمه انگلیسی خراب شده — دامپ آخرین خبرهای نیوزروم انگلیسی (متن منبع + خروجی)
// ۲) فاصله ارسال خبرها — الگوی زمانی TelegramDelivery + sendMode مانیتورها
// ۳) غیب‌شدن دکمه‌ها — پیام‌های digest چند خبری و ویرایش‌های متوالی
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const OUT_DIR = '/home/z/my-project/scripts/out';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}

# ۱) sendMode مانیتورها
out['sendModes'] = [dict(r) for r in db.execute("SELECT sendMode, COUNT(*) n, GROUP_CONCAT(id) ids FROM MonitoredKeyword WHERE active=1 GROUP BY sendMode")]

# ۲) تنظیمات AI
out['ai'] = {k: r[k] for k in ('modelId','fallbackModelId','temperature','maxTokens','timeoutMs') for r in [db.execute("SELECT * FROM AiSettings WHERE id=1").fetchone()]}

# ۳) آخرین PromptVersion
pv = db.execute("SELECT id, version, createdAt FROM PromptVersion ORDER BY id DESC LIMIT 3").fetchall()
out['prompts'] = [dict(r) for r in pv]

# ۴) آخرین ۱۰ خبر نیوزروم — وضعیت و طول‌ها
rows = db.execute("""
SELECT id, articleId, language, sourceId, sourceName, status, createdAt, updatedAt,
       length(fullText) srcLen, length(headline) hlLen, length(lead) ldLen, length(body) bodyLen,
       substr(titleOriginal,1,90) srcTitle, substr(headline,1,90) outHeadline
FROM NewsroomArticle ORDER BY id DESC LIMIT 12
""").fetchall()
out['recent'] = [dict(r) for r in rows]

# ۵) دامپ کامل ۴ خبر انگلیسی آخر برای مقایسه منبع/خروجی
ids = [r['id'] for r in rows if r['language'] == 'en'][:4]
dump = []
for nid in ids:
    r = db.execute("SELECT * FROM NewsroomArticle WHERE id=?", (nid,)).fetchone()
    if r:
        d = dict(r)
        d['fullText'] = (d['fullText'] or '')[:6000]
        d['body'] = (d['body'] or '')[:6000]
        dump.append(d)
out['enDump'] = dump

# ۶) الگوی ارسال — آخرین ۳۰ تحویل ارسال‌شده با فاصله زمانی
dels = db.execute("""
SELECT id, articleId, chatId, state, sentAt, createdAt, statusNote
FROM TelegramDelivery WHERE sentAt IS NOT NULL ORDER BY sentAt DESC LIMIT 30
""").fetchall()
out['deliveries'] = [dict(r) for r in dels]

# ۷) پیام‌های digest — تحویل‌هایی که messageId مشترک دارند (چند خبر در یک پیام)
dig = db.execute("""
SELECT messageId, COUNT(*) n, GROUP_CONCAT(articleId) articles, MAX(sentAt) sentAt
FROM TelegramDelivery WHERE messageId IS NOT NULL AND chatId != 'baseline'
GROUP BY messageId, chatId HAVING n > 1 ORDER BY sentAt DESC LIMIT 10
""").fetchall()
out['digestMsgs'] = [dict(r) for r in dig]

# ۸) صف فعلی
out['queue'] = [dict(r) for r in db.execute("SELECT state, COUNT(*) n FROM TelegramDelivery GROUP BY state")]

print('@@JSON@@' + json.dumps(out, ensure_ascii=False, default=str))
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let o = '';
      stream.on('data', (d) => (o += d.toString()));
      stream.stderr.on('data', (d) => (o += d.toString()));
      stream.on('close', () => {
        const m = o.match(/@@JSON@@([\s\S]+)/);
        if (!m) { console.error('raw output:', o.slice(0, 2000)); process.exit(1); }
        fs.mkdirSync(OUT_DIR, { recursive: true });
        const path = `${OUT_DIR}/diag-translate-send.json`;
        fs.writeFileSync(path, m[1], 'utf8');
        const data = JSON.parse(m[1]);
        // خلاصه قابل خواندن
        console.log('=== sendMode مانیتورها ===');
        console.log(JSON.stringify(data.sendModes));
        console.log('\n=== AI settings ===', JSON.stringify(data.ai));
        console.log('\n=== PromptVersion ===', JSON.stringify(data.prompts));
        console.log('\n=== وضعیت صف TelegramDelivery ===');
        console.log(JSON.stringify(data.queue));
        console.log('\n=== پیام‌های digest (چند خبر در یک پیام) ===');
        console.log(JSON.stringify(data.digestMsgs));
        console.log('\n=== ۳۰ تحویل آخر (فاصله ارسال) ===');
        let prev = null;
        for (const d of data.deliveries) {
          let gap = '';
          if (prev) {
            const ms = new Date(prev.sentAt) - new Date(d.sentAt);
            gap = `  gap: ${Math.round(ms / 1000)}s`;
          }
          prev = d;
          console.log(`#${d.id} art:${d.articleId} ${d.state} sent:${d.sentAt}${gap}`);
        }
        console.log('\n=== ۱۲ خبر نیوزروم آخر ===');
        for (const r of data.recent) {
          console.log(`#${r.id} [${r.language}] ${r.sourceId} status:${r.status} | src:${r.srcLen}ch hl:${r.hlLen} ld:${r.ldLen} body:${r.bodyLen}`);
          console.log(`   SRC: ${r.srcTitle}`);
          console.log(`   OUT: ${r.outHeadline}`);
        }
        console.log(`\nfull dump saved: ${path}`);
        conn.end();
      });
    });
  })
  .on('error', (e) => { console.error('[vps] conn error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
