// لاگ سرور تولید — خطاهای اخیر بازنویسی/ترجمه/تلگرام
import { Client } from 'ssh2';

const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `cd /home/debian/catchnews && tail -c 400000 server.log | grep -E "newsroom|editorial|rewrite|JSON|خطا|error|Error|truncat|429|telegram" | tail -80`;
    conn.exec(cmd, (e, s) => {
      if (e) { console.error(e); process.exit(1); }
      let o = '';
      s.setEncoding('utf8');
      s.on('data', (d) => (o += d));
      s.on('close', () => { console.log(o); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn:', e.message); process.exit(1); })
  .connect({
    host: '84.234.31.161', port: 22, username: 'debian',
    password: process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS', readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
