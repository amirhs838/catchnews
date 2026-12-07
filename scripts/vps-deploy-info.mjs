// بررسی زیرساخت دیپلوی روی VPS: git، اسکریپت‌های build، سرویس اجرا (فقط‌خواندنی)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';

const CMD = `
echo '=== GIT STATE ==='
cd ${BASE} && git remote -v 2>/dev/null && git branch --show-current && git log --oneline -5 && echo '--- status ---' && git status --short | head -20
echo '=== PACKAGE SCRIPTS ==='
python3 -c "import json; s=json.load(open('package.json'))['scripts']; [print(k,'=',v) for k,v in s.items()]"
echo '=== SERVICE UNITS ==='
systemctl list-units --all 2>/dev/null | grep -iE 'catchnews|next|petro' || echo '(no systemd unit matched)'
ls ~/.config/systemd/user/ 2>/dev/null || true
/etc/init.d/ 2>/dev/null; ls /etc/systemd/system/ | grep -iE 'catch|news|petro' || true
echo '=== HOW APP RUNS ==='
ps aux | grep -E 'server.js' | grep -v grep | head -4
echo '=== CRONTAB ==='
crontab -l 2>/dev/null | head -10 || echo '(no crontab)'
echo '=== DISK / MEMORY ==='
df -h / | tail -1; free -m | head -2
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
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
