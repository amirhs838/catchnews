// تست زنده موتورهای SearXNG پروداکشن — چند کوئری پشت سر هم برای بررسی 429/کپچا
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
echo '=== LIVE ENGINE CHECK ==='
for q in "methanol price" "LPG iran" "steel demand"; do
  echo "--- query: $q"
  curl -s "http://127.0.0.1:8888/search?q=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$q")&format=json&categories=news" --max-time 20 | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
    engs={}
    for r in d.get('results',[]):
        for e in (r.get('engines') or [r.get('engine','?')]):
            engs[e]=engs.get(e,0)+1
    print('  total results:', len(d.get('results',[])))
    print('  per-engine:', engs)
    print('  unresponsive:', d.get('unresponsive_engines', []))
except Exception as e:
    print('  api error:', e)
"
done
echo '=== SEARXNG SERVICE LOG (recent errors only) ==='
journalctl -u searxng --since '48 hours ago' --no-pager 2>/dev/null | grep -iE '429|rate.?limit|captcha|IP blocked|too many request' | tail -15 || echo '(no rate-limit errors in journal)'
echo '=== COUNT SEARXNG REQUESTS LAST HOUR (nginx access log, port 8888 goes via localhost) ==='
J=$(journalctl -u searxng --since '1 hour ago' --no-pager 2>/dev/null | grep -c 'GET /search' || true); echo "searxng journal /search hits last hour: $J"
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
