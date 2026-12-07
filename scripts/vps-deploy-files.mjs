// ─────────────────────────────────────────────────────────────
// دیپلوی چندفایلی به VPS — diff/push با بکاپ و تأیید hash
// اجرا: node scripts/vps-deploy-files.mjs diff|push file1 file2 ...
// مسیرها نسبت به ریشه پروژه؛ مثال:
//   node scripts/vps-deploy-files.mjs diff src/lib/news/newsroom.ts
//   node scripts/vps-deploy-files.mjs push src/lib/news/newsroom.ts src/lib/news/openrouter.ts
// ─────────────────────────────────────────────────────────────
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE_REMOTE = '/home/debian/catchnews';
const BASE_LOCAL = '/home/z/my-project';

const MODE = process.argv[2] || 'diff';
const FILES = process.argv.slice(3);
if (!FILES.length) {
  console.error('usage: node scripts/vps-deploy-files.mjs diff|push <file...>');
  process.exit(1);
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
const stamp = new Date().toISOString().slice(0, 10);

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }

      const readRemote = (p) => new Promise((res, rej) => sftp.readFile(p, (e, b) => (e ? rej(e) : res(b))));
      const writeRemote = (p, buf) => new Promise((res, rej) => sftp.writeFile(p, buf, (e) => (e ? rej(e) : res())));

      (async () => {
        try {
          if (MODE === 'push') {
            // بکاپ روی سرور قبل از هر تغییر
            const cmd = `mkdir -p ${BASE_REMOTE}/.deploy-backup/${stamp} && ` + FILES.map((f) => `cp ${BASE_REMOTE}/${f} ${BASE_REMOTE}/.deploy-backup/${stamp}/$(basename ${f}).bak 2>/dev/null; true`).join(' && ');
            await new Promise((res, rej) => conn.exec(cmd, (e) => (e ? rej(e) : res())));
            console.log(`[backup] ${BASE_REMOTE}/.deploy-backup/${stamp}/`);
          }
          for (const f of FILES) {
            const remote = `${BASE_REMOTE}/${f}`;
            const local = path.join(BASE_LOCAL, f);
            const localBuf = fs.readFileSync(local);
            let remoteBuf = null;
            try { remoteBuf = await readRemote(remote); } catch { console.log(`${f}: REMOTE MISSING (new file)`); }
            const same = remoteBuf && sha(remoteBuf) === sha(localBuf);
            console.log(`${f}: remote=${remoteBuf ? sha(remoteBuf) : '—'} local=${sha(localBuf)} ${same ? 'IDENTICAL' : 'DIFFERENT'}`);
            if (MODE === 'push') {
              await writeRemote(remote, localBuf);
              const verify = await readRemote(remote);
              console.log(`  [push] written + verify: ${sha(verify) === sha(localBuf) ? 'OK' : 'MISMATCH!'}`);
              if (sha(verify) !== sha(localBuf)) process.exitCode = 1;
            }
          }
          conn.end();
        } catch (e) {
          console.error('deploy error', e);
          process.exit(1);
        }
      })();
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
