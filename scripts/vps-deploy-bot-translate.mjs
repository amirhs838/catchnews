// دیپلوی ترجمه فارسی پیام ربات + اصلاح شماره دکمه‌ها:
// bot-translate.ts (جدید) + telegram.ts + monitor-scheduler.ts + editorial.ts
// حالت‌ها: diff (مقایسه) | push (ارسال)
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const FILES = [
  { local: '/home/z/my-project/src/lib/news/bot-translate.ts', remote: '/home/debian/catchnews/src/lib/news/bot-translate.ts' },
  { local: '/home/z/my-project/src/lib/news/telegram.ts', remote: '/home/debian/catchnews/src/lib/news/telegram.ts' },
  { local: '/home/z/my-project/src/lib/news/monitor-scheduler.ts', remote: '/home/debian/catchnews/src/lib/news/monitor-scheduler.ts' },
  { local: '/home/z/my-project/src/lib/news/editorial.ts', remote: '/home/debian/catchnews/src/lib/news/editorial.ts' },
];

const MODE = process.argv[2] || 'diff';
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }
      let idx = 0;
      const next = () => {
        if (idx >= FILES.length) { console.log('[deploy] all files processed'); conn.end(); return; }
        const f = FILES[idx++];
        sftp.readFile(f.remote, (e1, remoteBuf) => {
          if (MODE === 'diff') {
            const localBuf = fs.readFileSync(f.local);
            console.log(`[${f.local.split('/').pop()}] local=${sha(localBuf)} remote=${remoteBuf ? sha(remoteBuf) : 'MISSING'} identical=${remoteBuf ? sha(remoteBuf) === sha(localBuf) : false}`);
            next();
            return;
          }
          const newBuf = fs.readFileSync(f.local);
          console.log(`[push] ${f.remote} — sha ${sha(newBuf)} size=${newBuf.length}`);
          sftp.writeFile(f.remote, newBuf, (e2) => {
            if (e2) { console.error('write err', e2); process.exit(1); }
            sftp.readFile(f.remote, (e3, verifyBuf) => {
              const ok = sha(verifyBuf) === sha(newBuf);
              console.log(`[push] verify: ${ok ? 'OK' : 'MISMATCH!'}`);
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
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
