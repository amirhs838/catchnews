// دریافت فایل‌های کلیدی از VPS برای همگام‌سازی نسخه‌ها
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';

const OUT = '/home/z/vps-latest';
fs.mkdirSync(OUT, { recursive: true });

const FILES = [
  'prisma/schema.prisma',
  'src/lib/news/editorial.ts',
  'src/lib/news/telegram.ts',
  'src/lib/news/monitor-scheduler.ts',
  'package.json',
];

const conn = new Client();
conn
  .on('ready', () => {
    console.log('[vps] connected');
    // فهرست کامل ساختار src برای مقایسه
    conn.exec(`cd ${BASE} && find src prisma -type f | sort && echo '---GIT---' && git log --oneline -3 2>/dev/null | head -3`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let listing = '';
      stream.on('data', (d) => (listing += d.toString()));
      stream.on('close', () => {
        fs.writeFileSync(path.join(OUT, '_listing.txt'), listing);
        console.log('[vps] listing saved');
        let done = 0;
        for (const f of FILES) {
          conn.sftp((err2, sftp) => {
            if (err2) { console.error('sftp err', f, err2); return; }
            sftp.readFile(`${BASE}/${f}`, (err3, buf) => {
              if (err3) {
                console.log('[vps] missing:', f);
              } else {
                const dest = path.join(OUT, f.replace(/\//g, '__'));
                fs.writeFileSync(dest, buf);
                console.log('[vps] fetched:', f, buf.length, 'bytes');
              }
              done++;
              if (done === FILES.length) { conn.end(); console.log('[vps] done'); }
            });
          });
        }
      });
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
