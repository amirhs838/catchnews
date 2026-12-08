// ارسال یک فایل تکی به VPS + تأیید sha256
// استفاده: node scripts/vps-push-file.mjs <local-path> <remote-path>
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const [LOCAL, REMOTE] = [process.argv[2], process.argv[3]];
if (!LOCAL || !REMOTE) { console.error('usage: node scripts/vps-push-file.mjs <local> <remote>'); process.exit(1); }

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
const localBuf = fs.readFileSync(LOCAL);
console.log('local :', LOCAL, sha(localBuf), localBuf.length, 'bytes');

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }
      sftp.writeFile(REMOTE, localBuf, (e) => {
        if (e) { console.error('write err', e); process.exit(1); }
        sftp.readFile(REMOTE, (e2, remoteBuf) => {
          const ok = sha(remoteBuf) === sha(localBuf);
          console.log('remote:', REMOTE, sha(remoteBuf), remoteBuf.length, 'bytes');
          console.log('verify:', ok ? 'OK — identical' : 'MISMATCH!');
          conn.end();
          process.exit(ok ? 0 : 1);
        });
      });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
