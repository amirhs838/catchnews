// آپلود و اجرای اسکریپت بررسی خبر روی سرور
import { Client } from 'ssh2';
import fs from 'fs';
const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/scripts/server-check-article.js';
const REMOTE = '/tmp/server-check-article.js';
const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error(err); process.exit(1); }
      sftp.fastPut(LOCAL, REMOTE, (e) => {
        if (e) { console.error('put err', e); process.exit(1); }
        conn.exec(`export PATH=/home/debian/.bun/bin:$PATH && cd /home/debian/catchnews && bun ${REMOTE} 2>&1`, (e2, stream) => {
          if (e2) { console.error(e2); process.exit(1); }
          let out = '';
          stream.on('data', (d) => (out += d.toString()));
          stream.stderr.on('data', (d) => (out += d.toString()));
          stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
        });
      });
    });
  })
  .on('error', (e) => { console.error('[vps]', e.message); process.exit(1); })
  .connect({ host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000, algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] } });
