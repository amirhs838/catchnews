// بررسی دقیق: ۱) خرابی کاراکتر (U+FFFD) در خروجی‌های انگلیسی ۲) پیام‌های digest مشترک هنوز در انتظار ۳) FAILED ها
import { Client } from 'ssh2';

const PY = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}

# ۱) جستجوی U+FFFD (کاراکتر خراب) در فیلدهای خروجی نیوزروم
bad = db.execute("""
SELECT id, language, status,
       (headline LIKE '%' || char(0xFFFD) || '%') badHl,
       (lead LIKE '%' || char(0xFFFD) || '%') badLd,
       (body LIKE '%' || char(0xFFFD) || '%') badBody,
       (rotitle LIKE '%' || char(0xFFFD) || '%') badRot,
       headline, substr(lead,1,120) leadCut
FROM NewsroomArticle
WHERE language='en' AND (headline LIKE '%' || char(0xFFFD) || '%'
   OR lead LIKE '%' || char(0xFFFD) || '%'
   OR body LIKE '%' || char(0xFFFD) || '%'
   OR rotitle LIKE '%' || char(0xFFFD) || '%')
ORDER BY id DESC LIMIT 20
""").fetchall()
out['corrupted'] = [dict(r) for r in bad]

# ۱-ب) mojibake کلاسیک (UTF-8 دوبار انکود شده) — کاراکترهای Ø Ù â €
bad2 = db.execute("""
SELECT id, headline, substr(lead,1,80) leadCut FROM NewsroomArticle
WHERE language='en' AND (headline LIKE '%Ø%' OR headline LIKE '%Ù%' OR headline LIKE '%â€%' OR lead LIKE '%Ø%' OR lead LIKE '%â€%')
ORDER BY id DESC LIMIT 10
""").fetchall()
out['mojibake'] = [dict(r) for r in bad2]

# ۲) hex تیتر خبر 62 برای بررسی بایت‌ها
h62 = db.execute("SELECT hex(substr(headline, -24)) hx, headline FROM NewsroomArticle WHERE id=62").fetchone()
out['h62'] = dict(h62) if h62 else None

# ۳) پیام‌های هنوز در انتظار که messageId مشترک دارند (digest قدیمی)
shared = db.execute("""
SELECT d.chatId, d.messageId, COUNT(*) n, GROUP_CONCAT(d.id) deliveryIds,
       GROUP_CONCAT(d.articleId) articleIds,
       GROUP_CONCAT(d.state) states
FROM TelegramDelivery d
WHERE d.messageId IS NOT NULL AND d.chatId != 'baseline'
GROUP BY d.chatId, d.messageId HAVING COUNT(*) > 1
ORDER BY MAX(d.sentAt) DESC LIMIT 15
""").fetchall()
out['sharedMsg'] = [dict(r) for r in shared]

# ۳-ب) از بین مشترک‌ها، کدام‌ها هنوز PENDING هستند؟
pendingShared = db.execute("""
SELECT d.chatId, d.messageId, GROUP_CONCAT(d.id) deliveryIds, GROUP_CONCAT(d.articleId) articleIds, GROUP_CONCAT(d.state) states
FROM TelegramDelivery d
WHERE d.messageId IS NOT NULL AND d.chatId != 'baseline'
  AND EXISTS (SELECT 1 FROM TelegramDelivery d2 WHERE d2.chatId=d.chatId AND d2.messageId=d.messageId AND d2.state IN ('SENT_TO_TELEGRAM','PENDING_REVIEW'))
GROUP BY d.chatId, d.messageId HAVING COUNT(*) > 1
LIMIT 15
""").fetchall()
out['pendingSharedMsg'] = [dict(r) for r in pendingShared]

# ۴) تحویل‌های FAILED اخیر + یادداشت
fails = db.execute("""
SELECT id, articleId, chatId, state, statusNote, sentAt FROM TelegramDelivery
WHERE state='FAILED' ORDER BY id DESC LIMIT 10
""").fetchall()
out['failed'] = [dict(r) for r in fails]

# ۵) چند چت مقصد داریم؟
chats = db.execute("SELECT chatId, COUNT(*) n FROM TelegramDelivery WHERE chatId != 'baseline' GROUP BY chatId").fetchall()
out['chats'] = [dict(r) for r in chats]

# ۶) آخرین ۵ خبر نیوزروم انگلیسی — hex انتهای headline برای چک خرابی
lastEn = db.execute("""
SELECT id, substr(headline, -30) hlTail, status FROM NewsroomArticle WHERE language='en' AND headline IS NOT NULL ORDER BY id DESC LIMIT 8
""").fetchall()
out['lastEnHl'] = [dict(r) for r in lastEn]

print('@@JSON@@' + json.dumps(out, ensure_ascii=True, default=str))
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let o = '';
      stream.setEncoding('utf8'); // StringDecoder — ایمن برای کاراکترهای چندبایتی بین چانک‌ها
      stream.on('data', (d) => (o += d));
      stream.on('close', () => {
        const m = o.match(/@@JSON@@([\s\S]+)/);
        if (!m) { console.error('raw:', o.slice(0, 1500)); process.exit(1); }
        console.log(JSON.stringify(JSON.parse(m[1]), null, 1));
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
