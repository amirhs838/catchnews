// بررسی لاگ سرور پروداکشن پس از ری‌استارت (خطاهای اخیر)
import { Client } from 'ssh2';
const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`systemctl is-active catchnews && echo '--- server.log (last 15) ---' && tail -15 /home/debian/catchnews/server.log 2>/dev/null && echo '--- errors? ---' && grep -iE 'error|unhandled|ECONNREFUSED' /home/debian/catchnews/server.log 2>/dev/null | tail -5; echo done`, (e, stream) => {
      if (e) { console.error(e); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('[vps]', e.message); process.exit(1); })
  .connect({ host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000, algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] } });
