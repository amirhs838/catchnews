// تأیید نهایی پس از دیپلوی: کد جدید در باندل + اولین اجرای پایش موضوعی با واژه‌نامه جدید
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
echo '=== new glossary strings in built bundle ==='
grep -rl 'استخراج نفت' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
grep -rl 'oil-ministry' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
grep -rl 'گازرسانی' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -2
echo
echo '=== service ==='
systemctl is-active catchnews
journalctl -u catchnews --since '10 minutes ago' --no-pager | grep -E 'Ready in|scheduler|Ready' | tail -4
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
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
