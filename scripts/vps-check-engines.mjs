// بررسی وضعیت موتورهای SearXNG روی سرور پروداکشن + لاگ خطاها (فقط‌خواندنی)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
echo '=== SERVICES ==='
systemctl list-units --type=service --state=running 2>/dev/null | grep -iE 'searx|uwsgi|nginx|caddy|docker' || true
docker ps 2>/dev/null | head -5 || true
echo '=== FIND SETTINGS ==='
for p in /etc/searxng/settings.yml /home/debian/searxng/searxng/settings.yml /usr/local/searxng/searx/settings.yml /home/debian/catchnews/mini-services/searxng/etc/settings.yml /opt/searxng/settings.yml; do
  [ -f "$p" ] && echo "FOUND: $p" && cat "$p"
done
find /home/debian /etc /opt /usr/local -maxdepth 5 -name 'settings.yml' -path '*searx*' 2>/dev/null | head -10
echo '=== SEARXNG PROCESS ==='
ps aux | grep -i searx | grep -v grep | head -5
echo '=== RATE-LIMIT ERRORS (last 24h in searxng logs) ==='
LOGF=$(find /var/log /home/debian /opt -maxdepth 4 -name '*.log' -path '*searx*' 2>/dev/null | head -3)
for f in $LOGF; do echo "--- $f"; grep -iE '429|rate|captcha|blocked|timeout|HTTP 4' "$f" | tail -20; done
journalctl -u searxng --since '24 hours ago' 2>/dev/null | grep -iE '429|rate.limit|captcha|blocked' | tail -20 || true
echo '=== ENGINE ERRORS VIA API ==='
curl -s 'http://127.0.0.1:8888/search?q=oil&format=json&categories=news' | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
    print('results:', len(d.get('results',[])))
    print('unresponsive:', d.get('unresponsive_engines', []))
except Exception as e:
    print('api error:', e)
"
`;

const conn = new Client();
conn
  .on('ready', () => {
    console.log('[vps] connected');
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
