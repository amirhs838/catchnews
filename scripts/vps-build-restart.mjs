// Build + restart سرویس catchnews روی VPS
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const MODE = process.argv[2] || 'build'; // build | restart | verify

const CMDS = {
  build: `export PATH=/home/debian/.bun/bin:$PATH && cd /home/debian/catchnews && bun run build 2>&1 | tail -30`,
  restart: `echo '${PASS}' | sudo -S systemctl restart catchnews && sleep 3 && systemctl is-active catchnews && systemctl status catchnews --no-pager | head -6`,
  verify: `
echo '=== service ==='
systemctl is-active catchnews
echo '=== server.log tail ==='
tail -12 /home/debian/catchnews/server.log 2>/dev/null
echo '=== built bundle contains new prompt? ==='
grep -rl 'Close Translation' /home/debian/catchnews/.next/standalone/.next/server/ 2>/dev/null | head -3
grep -c 'Close Translation' /home/debian/catchnews/.next/standalone/.next/server/app/api/newsroom/route.js 2>/dev/null || true
echo '=== local HTTP check ==='
curl -s -o /dev/null -w 'GET / -> %{http_code} in %{time_total}s\\n' http://127.0.0.1:3000/ --max-time 20
curl -s -o /dev/null -w 'GET /api/monitor -> %{http_code} in %{time_total}s\\n' http://127.0.0.1:3000/api/monitor --max-time 20
`,
};

const conn = new Client();
conn
  .on('ready', () => {
    console.log(`[vps] running: ${MODE}`);
    conn.exec(CMDS[MODE], (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', (code) => {
        console.log(out);
        console.log(`[vps] exit code: ${code}`);
        conn.end();
        process.exit(code === 0 ? 0 : 1);
      });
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
