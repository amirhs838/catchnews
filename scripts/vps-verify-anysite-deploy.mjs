// تأیید نهایی دیپلوی: قاعده تیتر وفادار + اپشن anySite در باندل و API
import { Client } from 'ssh2';
const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const CMD = `
B=/home/debian/catchnews/.next/standalone/.next/server
echo '=== 1) faithful headline rule in bundle? ==='
grep -rl 'معادل فارسی همان تیتر منبع' $B 2>/dev/null | head -2
echo '=== 2) web-wide pseudo sources in bundle? ==='
grep -rl 'web-wide-fa' $B 2>/dev/null | head -2
echo '=== 3) anySite UI label in client bundle? ==='
grep -rl 'جست‌وجو در تمام سایت‌ها' /home/debian/catchnews/.next/standalone/.next/static 2>/dev/null | head -2
grep -rl 'جست‌وجو در تمام سایت‌ها' $B/static 2>/dev/null | head -2
echo '=== 4) monitor API anySite field ==='
curl -s http://127.0.0.1:3000/api/monitor --max-time 20 | head -c 600
echo
echo '=== 5) scheduler alive + recent errors? ==='
tail -6 /home/debian/catchnews/server.log 2>/dev/null
grep -iE 'error|unknown arg|no such column' /home/debian/catchnews/server.log 2>/dev/null | tail -4
echo '=== 6) HTTP ==='
curl -s -o /dev/null -w 'GET / -> %{http_code}\\n' http://127.0.0.1:3000/ --max-time 20
curl -s -o /dev/null -w 'GET /newsroom -> %{http_code}\\n' http://127.0.0.1:3000/newsroom --max-time 25
`;
const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (e, stream) => {
      if (e) { console.error(e); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('[vps]', e.message); process.exit(1); })
  .connect({ host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000, algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] } });
