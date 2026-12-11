// ─────────────────────────────────────────────────────────────
// پوش فایل به VPS از طریق exec + base64 — جایگزین SFTP وقتی
// نوشتن SFTP در شبکه خطای رمزگشایی می‌دهد (فقط خواندن کار می‌کند)
// اجرا: node scripts/vps-push-b64.mjs file1 file2 ...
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

const FILES = process.argv.slice(2);
if (!FILES.length) {
  console.error('usage: node scripts/vps-push-b64.mjs <file...>');
  process.exit(1);
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const stamp = new Date().toISOString().slice(0, 10);

const conn = new Client();
conn.on('ready', () => {
  const exec = (cmd) =>
    new Promise((res, rej) =>
      conn.exec(cmd, (e, s) => {
        if (e) return rej(e);
        let out = '';
        s.on('data', (d) => (out += d.toString()));
        s.stderr.on('data', (d) => (out += d.toString()));
        s.on('close', (code) => res({ code, out }));
      }),
    );

  (async () => {
    try {
      const backupCmd =
        `mkdir -p ${BASE_REMOTE}/.deploy-backup/${stamp} && ` +
        FILES.map((f) => `cp ${BASE_REMOTE}/${f} ${BASE_REMOTE}/.deploy-backup/${stamp}/$(basename ${f}).bak 2>/dev/null; true`).join(' && ');
      await exec(backupCmd);
      console.log(`[backup] ${BASE_REMOTE}/.deploy-backup/${stamp}/`);

      let allOk = true;
      for (const f of FILES) {
        const localBuf = fs.readFileSync(path.join(BASE_LOCAL, f));
        const b64 = localBuf.toString('base64');
        const remote = `${BASE_REMOTE}/${f}`;
        const dir = path.dirname(remote);
        const r = await exec(
          `mkdir -p '${dir}' && printf '%s' '${b64}' > /tmp/push-b64.tmp && base64 -d /tmp/push-b64.tmp > '${remote}' && rm -f /tmp/push-b64.tmp && sha256sum '${remote}' | cut -d' ' -f1`,
        );
        const remoteHash = r.out.trim().split('\n').pop().trim();
        const ok = remoteHash === sha256(localBuf);
        console.log(`${f}: ${ok ? 'PUSHED+VERIFIED' : 'HASH MISMATCH'} (${b64.length} b64 bytes)`);
        if (!ok) {
          allOk = false;
          console.log(`  remote=${remoteHash} local=${sha256(localBuf)}`);
        }
      }
      conn.end();
      process.exit(allOk ? 0 : 1);
    } catch (e) {
      console.error('push error', e.message);
      process.exit(1);
    }
  })();
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
  .connect({ host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000 });
