// دریافت نسخه‌های کلیدی کد از VPS برای مقایسه با لوکال
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';
const OUT = '/tmp/vps-src';
fs.mkdirSync(OUT, { recursive: true });

const FILES = [
  'src/lib/news/monitor-scheduler.ts',
  'src/lib/news/keyword-match.ts',
  'src/lib/news/orchestrator.ts',
  'src/lib/news/telegram.ts',
  'src/lib/news/topics-preset.ts',
];

const conn = new Client();
conn
  .on('ready', () => {
    let done = 0;
    for (const f of FILES) {
      conn.sftp((err, sftp) => {
        if (err) { console.error('sftp err', err); process.exit(1); }
        sftp.readFile(`${BASE}/${f}`, (e, buf) => {
          if (e) {
            console.log('[vps] missing:', f);
          } else {
            const dest = path.join(OUT, f.replace(/\//g, '__'));
            fs.writeFileSync(dest, buf);
            console.log('[vps] fetched:', f, buf.length, 'bytes');
          }
          done++;
          if (done === FILES.length) { conn.end(); console.log('done'); }
        });
      });
    }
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
