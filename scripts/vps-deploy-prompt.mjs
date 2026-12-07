// مقایسه translation.ts سرور با نسخه لوکال + ارسال نسخه جدید (deploy)
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const REMOTE = '/home/debian/catchnews/src/lib/news/translation.ts';
const LOCAL = '/home/z/my-project/src/lib/news/translation.ts';
const HEAD = '/tmp/translation-head.ts';

const MODE = process.argv[2] || 'diff'; // diff | push

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }
      sftp.readFile(REMOTE, (e1, remoteBuf) => {
        if (e1) { console.error('remote read err', e1); process.exit(1); }
        console.log('remote translation.ts sha:', sha(remoteBuf), 'size:', remoteBuf.length);

        if (MODE === 'diff') {
          // نسخه committed لوکال (قبل از تغییرات امروز)
          const headBuf = fs.readFileSync(HEAD);
          console.log('local HEAD version sha:    ', sha(headBuf), 'size:', headBuf.length);
          console.log('identical to local HEAD:', sha(remoteBuf) === sha(headBuf));
          // خلاصه تفاوت
          const a = remoteBuf.toString('utf8');
          const b = headBuf.toString('utf8');
          if (a !== b) {
            console.log('--- remote is DIFFERENT from local HEAD ---');
            console.log('remote has CloseTranslation:', a.includes('Close Translation'));
            console.log('remote has EXACT mode title:', a.includes('EXACT TRANSLATION MODE'));
          }
          conn.end();
          return;
        }

        if (MODE === 'push') {
          const newBuf = fs.readFileSync(LOCAL);
          console.log('new local sha:             ', sha(newBuf), 'size:', newBuf.length);
          sftp.writeFile(REMOTE, newBuf, (e2) => {
            if (e2) { console.error('write err', e2); process.exit(1); }
            console.log('[deploy] file written to VPS');
            // تأیید با خواندن دوباره
            sftp.readFile(REMOTE, (e3, verifyBuf) => {
              const ok = sha(verifyBuf) === sha(newBuf);
              console.log('[deploy] verify after write:', ok ? 'OK — identical' : 'MISMATCH!');
              conn.end();
              process.exit(ok ? 0 : 1);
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
