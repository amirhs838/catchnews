// دیپلوی چندفایلی اصلاح ارسال خبر: relevance.ts + topic-glossary.ts
// حالت‌ها: diff (مقایسه) | push (ارسال فایل‌ها) | sync-monitors (به‌روزرسانی کلیدواژه‌های ذخیره‌شده پایش‌های موضوعی)
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const FILES = [
  { local: '/home/z/my-project/src/lib/news/relevance.ts', remote: '/home/debian/catchnews/src/lib/news/relevance.ts' },
  { local: '/home/z/my-project/src/lib/news/topic-glossary.ts', remote: '/home/debian/catchnews/src/lib/news/topic-glossary.ts' },
];

const MODE = process.argv[2] || 'diff'; // diff | push | sync-monitors

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

// عبارات جدید — باید با detect phrases واژه‌نامه هم‌خوان باشد
const MONITOR_UPDATES = [
  {
    id: 21, // A ـ بازار نفت خام و اوپک
    faAdd: ['استخراج نفت', 'نفتکش'],
    enAdd: ['oil extraction', 'oil tanker'],
  },
  {
    id: 22, // B ـ گاز، LNG، اتان و قیمت انرژی
    faAdd: ['سی‌ان‌جی', 'سی ان جی', 'گاز فشرده', 'تأمین سوخت', 'تامین سوخت', 'تولید گاز'],
    enAdd: ['CNG', 'compressed natural gas', 'fuel supply', 'gas production'],
  },
  {
    id: 24, // D ـ تأسیسات و نهادهای صنعت
    faAdd: ['وزارت نفت', 'وزیر نفت', 'صنعت نفت', 'گازرسانی', 'شبکه گاز'],
    enAdd: ['Ministry of Petroleum', 'oil ministry', 'oil industry', 'petroleum industry', 'gas distribution', 'gas grid'],
  },
];

const conn = new Client();
conn
  .on('ready', () => {
    if (MODE === 'sync-monitors') {
      const py = `
import sqlite3, time
db = sqlite3.connect('/home/debian/catchnews/db/prod.db')
db.row_factory = sqlite3.Row
updates = ${JSON.stringify(MONITOR_UPDATES)};
for u in updates:
    r = db.execute('SELECT id, faSynonyms, enSynonyms FROM MonitoredKeyword WHERE id=?', (u['id'],)).fetchone()
    if not r:
        print('monitor', u['id'], 'not found — skip'); continue
    fa = (r['faSynonyms'] or '')
    en = (r['enSynonyms'] or '')
    fa_parts = [p.strip() for p in fa.replace('"', '').split(',') if p.strip()]
    en_parts = [p.strip() for p in en.replace('"', '').split(',') if p.strip()]
    added_fa = [p for p in u['faAdd'] if p not in fa_parts]
    added_en = [p for p in u['enAdd'] if p not in en_parts]
    fa_parts += added_fa
    en_parts += added_en
    db.execute('UPDATE MonitoredKeyword SET faSynonyms=?, enSynonyms=? WHERE id=?', (', '.join(fa_parts), ', '.join(en_parts), u['id']))
    print(f"monitor {u['id']}: +fa {added_fa} | +en {added_en}")
db.commit()
# نمایش نهایی
for u in updates:
    r = db.execute('SELECT id, faSynonyms, enSynonyms FROM MonitoredKeyword WHERE id=?', (u['id'],)).fetchone()
    print('---', r['id'])
    print('  fa:', r['faSynonyms'])
    print('  en:', r['enSynonyms'])
db.close()
print('DONE sync-monitors')
`;
      conn.exec(
        `cd /home/debian/catchnews && python3 - <<'PYEOF'\n${py}\nPYEOF`,
        (err, stream) => {
          if (err) { console.error(err); process.exit(1); }
          let out = '';
          stream.on('data', (d) => (out += d.toString()));
          stream.stderr.on('data', (d) => (out += d.toString()));
          stream.on('close', () => { console.log(out); conn.end(); });
        },
      );
      return;
    }

    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }
      let idx = 0;
      const next = () => {
        if (idx >= FILES.length) { console.log('[deploy] all files processed'); conn.end(); return; }
        const f = FILES[idx++];
        sftp.readFile(f.remote, (e1, remoteBuf) => {
          if (MODE === 'diff') {
            const localBuf = fs.readFileSync(f.local);
            console.log(`\n[${f.local.split('/').pop()}]`);
            console.log('  remote sha:', remoteBuf ? sha(remoteBuf) : '(missing)', remoteBuf ? `size=${remoteBuf.length}` : '');
            console.log('  local  sha:', sha(localBuf), `size=${localBuf.length}`);
            console.log('  identical:', remoteBuf ? sha(remoteBuf) === sha(localBuf) : false);
            next();
            return;
          }
          // push
          const newBuf = fs.readFileSync(f.local);
          console.log(`\n[push] ${f.remote} — new sha ${sha(newBuf)} size=${newBuf.length}`);
          sftp.writeFile(f.remote, newBuf, (e2) => {
            if (e2) { console.error('write err', e2); process.exit(1); }
            sftp.readFile(f.remote, (e3, verifyBuf) => {
              const ok = sha(verifyBuf) === sha(newBuf);
              console.log(`[push] verify after write: ${ok ? 'OK — identical' : 'MISMATCH!'}`);
              if (!ok) process.exit(1);
              next();
            });
          });
        });
      };
      next();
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
