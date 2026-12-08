// تشخیص جامع برای سه کار جاری:
// ۱) مقایسه sha فایل‌های محلی/ریموت (monitor-scheduler/telegram/editorial/newsroom/translation)
// ۲) خطاهای تلگرام در server.log (editMessageText / too long / 429 / parse entities)
// ۳) تست دسترسی Google Translate gtx از VPS (برای ترجمه رایگان تیتر/لید ربات)
// ۴) آخرین تحویل‌های تلگرام انگلیسی + FAILED ها
// ۵) PRAGMA MonitoredKeyword + شمارش کلیدواژه‌ها (برای کار بعدی)
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const FILES = [
  '/home/z/my-project/src/lib/news/monitor-scheduler.ts',
  '/home/z/my-project/src/lib/news/telegram.ts',
  '/home/z/my-project/src/lib/news/editorial.ts',
  '/home/z/my-project/src/lib/news/newsroom.ts',
  '/home/z/my-project/src/lib/news/translation.ts',
];

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

const conn = new Client();
conn.on('ready', () => {
  // ۱) مقایسه فایل‌ها با sftp
  conn.sftp((err, sftp) => {
    if (err) { console.error('sftp err', err); process.exit(1); }
    let idx = 0;
    const shaRow = {};
    const next = () => {
      if (idx >= FILES.length) { runShell(JSON.stringify(shaRow)); return; }
      const local = FILES[idx++];
      const remote = local.replace('/home/z/my-project', '/home/debian/catchnews');
      sftp.readFile(remote, (e, remoteBuf) => {
        const localBuf = fs.readFileSync(local);
        shaRow[local.split('/').pop()] = {
          local: sha(localBuf),
          remote: remoteBuf ? sha(remoteBuf) : 'MISSING',
          identical: remoteBuf ? sha(remoteBuf) === sha(localBuf) : false,
        };
        next();
      });
    };
    next();
  });

  // ۲) اجرای دستورات shell + python در یک اتصال exec
  function runShell(shaJson) {
    const PY = `
import sqlite3, json, subprocess
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
out = {}

# A) وضعیت sendMode پایش‌ها
out['sendModes'] = [dict(r) for r in db.execute("SELECT sendMode, COUNT(*) n FROM MonitoredKeyword WHERE active=1 GROUP BY sendMode").fetchall()]

# B) آخرین ۲۵ تحویل تلگرام (به‌جز baseline)
rows = db.execute("""
SELECT d.id, d.articleId, d.chatId, d.state, d.messageId, substr(d.statusNote,1,80) note, d.sentAt,
       a.language, substr(a.titleOriginal,1,70) title, a.titlePersian IS NOT NULL hasFaTitle
FROM TelegramDelivery d JOIN Article a ON a.id=d.articleId
WHERE d.chatId != 'baseline'
ORDER BY d.id DESC LIMIT 25
""").fetchall()
out['recentDeliveries'] = [dict(r) for r in rows]

# C) FAILEDهای اخیر
fails = db.execute("""
SELECT d.id, d.articleId, d.chatId, substr(d.statusNote,1,120) note, d.sentAt, a.language
FROM TelegramDelivery d JOIN Article a ON a.id=d.articleId
WHERE d.state='FAILED' ORDER BY d.id DESC LIMIT 12
""").fetchall()
out['failed'] = [dict(r) for r in fails]

# D) آخرین ۵ خبر انگلیسی: تیتر خام + آیا ترجمه‌ای داریم
en = db.execute("""
SELECT id, substr(titleOriginal,1,90) t, substr(description,1,90) d, titlePersian FROM Article
WHERE language='en' ORDER BY id DESC LIMIT 5
""").fetchall()
out['lastEn'] = [dict(r) for r in en]

# E) PRAGMA MonitoredKeyword
out['mkCols'] = [r['name'] for r in db.execute("PRAGMA table_info(MonitoredKeyword)").fetchall()]
out['mkTotal'] = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword").fetchone()['n']
out['mkActive'] = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword WHERE active=1").fetchone()['n']
# نمونه کلیدواژه‌های فارسی (برای حذف بعدی)
out['faKwSample'] = [dict(r) for r in db.execute("SELECT id, name, faKeyword, enKeyword, active FROM MonitoredKeyword WHERE faKeyword IS NOT NULL AND faKeyword != '' ORDER BY id LIMIT 30").fetchall()]
out['faKwCount'] = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword WHERE faKeyword IS NOT NULL AND faKeyword != ''").fetchone()['n']

# F) تست Google gtx از سرور
try:
    r = subprocess.run(['curl', '-s', '-m', '10', '-o', '/dev/null', '-w', '%{http_code}',
        'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&dj=1&q=Crude%20oil%20prices%20rose%20today'], capture_output=True, text=True, timeout=15)
    out['gtxHttp'] = r.stdout.strip()
except Exception as e:
    out['gtxHttp'] = 'ERR ' + str(e)
try:
    r2 = subprocess.run(['curl', '-s', '-m', '10',
        'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&dj=1&q=Oil%20prices'],
        capture_output=True, text=True, timeout=15)
    out['gtxSample'] = r2.stdout[:300]
except Exception as e:
    out['gtxSample'] = 'ERR ' + str(e)

print('@@JSON@@' + json.dumps(out, ensure_ascii=True, default=str))
`;
    const SHELL_PRE = `
echo '=== SERVER LOG (telegram errors, last 400 lines matching) ==='
grep -aiE 'telegram|editMessage|too long|parse entities|429|not modified' server.log 2>/dev/null | tail -40 || echo '(no matches)'
echo '=== SERVER LOG tail 15 ==='
tail -15 server.log 2>/dev/null
echo '=== SHAS ==='
echo '${shaJson}'
`;
    conn.exec(
      `${SHELL_PRE}\ncd /home/debian/catchnews && python3 - <<'PYEOF'\n${PY}\nPYEOF`,
      { pty: false },
      (err, stream) => {
        if (err) { console.error(err); process.exit(1); }
        let out = '';
        stream.setEncoding('utf8');
        stream.on('data', (d) => (out += d));
        stream.stderr.on('data', (d) => (out += d));
        stream.on('close', () => {
          const m = out.match(/@@JSON@@([\s\S]+)/);
          if (out) console.log('===== RAW SHELL =====\n' + out.slice(0, m ? out.indexOf('@@JSON@@') : 6000));
          if (m) {
            console.log('===== DB/NET JSON =====');
            console.log(JSON.stringify(JSON.parse(m[1]), null, 1));
          }
          conn.end();
        });
      },
    );
  }
})
.on('error', (e) => { console.error('[vps] conn error:', e.message); process.exit(1); })
.connect({
  host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
  algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
});
