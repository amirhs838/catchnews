// تأیید نهایی محتوای باندل پروداکشن: پرامپت جدید انگلیسی + حذف مکانیزم‌های برداشته‌شده
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMDS = `
B=/home/debian/catchnews/.next/standalone/.next/server
echo '=== 1) new EN prompt header present? ==='
grep -rl 'ENGLISH-SOURCE CLOSE TRANSLATION' $B 2>/dev/null | head -3
echo '=== 2) faithful-lead rule present? ==='
grep -rl 'فقط ترجمه خودِ لید منبع' $B 2>/dev/null | head -3
echo '=== 3) keep-English rule present? ==='
grep -rl 'همان صورت انگلیسی بماند' $B 2>/dev/null | head -3
echo '=== 4) removed variation block gone? (expect nothing) ==='
grep -rl 'الزام تغییر نسبت به نسخه قبلی' $B 2>/dev/null | head -3 || echo 'OK — variation block removed'
echo '=== 5) temperature floor gone? (expect nothing) ==='
grep -rl 'Math.max(ai.temperature, 0.65)' $B 2>/dev/null | head -3 || echo 'OK — temperature floor removed'
echo '=== 6) rotitle attribution rule present? ==='
grep -rl 'فعل نقل‌گفتار متناسب با لحن منبع' $B 2>/dev/null | head -3
echo '=== 7) rotitle value-warrant wording present? ==='
grep -rl 'در صورت ارزش خبری واقعی روتیتر بده' $B 2>/dev/null | head -3
echo '=== 8) HTTP ==='
curl -s -o /dev/null -w 'GET / -> %{http_code}\\n' http://127.0.0.1:3000/ --max-time 20
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMDS, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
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
