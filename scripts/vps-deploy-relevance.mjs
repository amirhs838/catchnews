// دیپلوی relevance.ts روی پروداکشن + build + restart با انتظار مناسب + verify
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/src/lib/news/relevance.ts';
const REMOTE = '/home/debian/catchnews/src/lib/news/relevance.ts';
const BUN = '/home/debian/.bun/bin/bun';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const mode = process.argv[2] || 'push';

const conn = new Client();
conn.on('ready', () => {
  const run = (cmd, timeoutMs = 480000) => new Promise((resolve) => {
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error('exec err', err); resolve({ code: 1, out: String(err) }); return; }
      let out = '';
      const to = setTimeout(() => stream.close(), timeoutMs);
      stream.on('data', (d) => { out += d.toString(); process.stdout.write(d.toString()); });
      stream.stderr.on('data', (d) => { out += d.toString(); process.stdout.write(d.toString()); });
      stream.on('close', (code) => { clearTimeout(to); resolve({ code, out }); });
    });
  });

  const sftpPush = () => new Promise((resolve) => {
    conn.sftp((err, sftp) => {
      if (err) { resolve(false); return; }
      const newBuf = fs.readFileSync(LOCAL);
      sftp.writeFile(REMOTE, newBuf, async () => {
        sftp.readFile(REMOTE, (e, buf) => {
          const ok = !e && sha(buf) === sha(newBuf);
          console.log(`[push] new sha=${sha(newBuf)} remote=${e ? 'ERR' : sha(buf)} → ${ok ? 'OK' : 'MISMATCH'}`);
          resolve(ok);
        });
      });
    });
  });

  (async () => {
    if (mode === 'push' || mode === 'all') {
      const ok = await sftpPush();
      if (!ok) { console.error('push failed'); process.exit(1); }
    }
    if (mode === 'build' || mode === 'all') {
      console.log('\n[build] starting…');
      const r = await run(`export PATH=${BUN}:/usr/local/bin:/usr/bin:/bin:$PATH && cd /home/debian/catchnews && ${BUN} run build 2>&1 | tail -8`, 480000);
      console.log(`[build] exit=${r.code}`);
      if (r.code !== 0) { conn.end(); process.exit(1); }
    }
    if (mode === 'restart' || mode === 'all') {
      console.log('\n[restart]…');
      await run(`echo '${PASS}' | sudo -S systemctl restart catchnews`, 60000);
      // انتظار تا active (حداکثر ۱۲۰ ثانیه)
      let active = false;
      for (let i = 0; i < 24; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const r2 = await run(`systemctl is-active catchnews`, 15000);
        if (r2.out.trim() === 'active') { active = true; console.log(`[restart] active after ~${(i + 1) * 5}s`); break; }
        console.log(`[restart] waiting… state=${r2.out.trim()}`);
      }
      if (!active) { console.error('[restart] service did not become active in 120s'); conn.end(); process.exit(1); }
    }
    if (mode === 'verify' || mode === 'all') {
      console.log('\n[verify]…');
      const r = await run(`
systemctl is-active catchnews
grep -rl 'amid' /home/debian/catchnews/.next/standalone/.next/server/chunks/ 2>/dev/null | head -2
grep -rc 'سوی' /home/debian/catchnews/.next/standalone/.next/server/chunks/ 2>/dev/null | grep -v ':0' | head -2
curl -s -o /dev/null -w 'GET / -> %{http_code}\\n' http://127.0.0.1:3000/ --max-time 20
curl -s -o /dev/null -w 'GET /api/monitor -> %{http_code}\\n' http://127.0.0.1:3000/api/monitor --max-time 20
journalctl -u catchnews --since '3 minutes ago' --no-pager | grep -iE 'error|fatal' | grep -v prisma | head -5
`, 60000);
      console.log(`[verify] done exit=${r.code}`);
    }
    conn.end();
  })();
}).on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); }).connect({
  host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
  algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
});
