// آپلود چانک‌شده v2 — لاگ sync، watchdog per-exec، داده‌خوانی کامل
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-lead-delete';
const REMOTE = '/home/debian/lead-delete-deploy';
const CHUNK = 30_000;

const PAYLOADS = [
  { name: 'deploy-lead-delete.sh', local: 'deploy-lead-delete.sh', b64: 'script.b64' },
  { name: 'backfill-lead.mjs', local: 'backfill-lead.mjs', b64: 'backfill.b64' },
  { name: 'manifest.txt', local: 'manifest.txt', b64: 'manifest.b64' },
  { name: 'files/f1.b64', local: 'files/f1.b64', b64: 'files/f1.b64' },
  { name: 'files/f2.b64', local: 'files/f2.b64', b64: 'files/f2.b64' },
  { name: 'files/f3.b64', local: 'files/f3.b64', b64: 'files/f3.b64' },
  { name: 'files/f4.b64', local: 'files/f4.b64', b64: 'files/f4.b64' },
  { name: 'files/f5.b64', local: 'files/f5.b64', b64: 'files/f5.b64' },
  { name: 'files/f6.b64', local: 'files/f6.b64', b64: 'files/f6.b64' },
];

const t0 = Date.now();
const log = (m) => fs.writeSync(1, `[${Math.round((Date.now() - t0) / 1000)}s] ${m}\n`);

const conn = new Client();
let killed = false;
const guard = (label, stream, cb) => {
  const to = setTimeout(() => {
    killed = true;
    log(`WATCHDOG TIMEOUT: ${label}`);
    conn.end();
    process.exit(2);
  }, 45000);
  return () => { clearTimeout(to); cb(); };
};

function execCmd(label, cmd, onDone) {
  if (killed) return;
  log(`exec: ${label} (${cmd.length} chars)`);
  conn.exec(cmd, (err, stream) => {
    if (err) { log(`exec err: ${label}: ${err.message}`); process.exit(1); }
    const done = guard(label, stream, () => onDone(stream.exitCode));
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', (code) => {
      if (out.trim()) log(`  out: ${out.trim().slice(0, 100)}`);
      log(`  close: ${label} code=${code}`);
      done();
    });
  });
}

conn
  .on('ready', () => {
    log('ready');
    execCmd('mkdir', `rm -rf ${REMOTE} && mkdir -p ${REMOTE}/files`, () => uploadPayload(0));
  })
  .on('error', (e) => { log('conn error: ' + e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000, keepaliveInterval: 15000 });

function uploadPayload(idx) {
  if (idx >= PAYLOADS.length) { verifyAndRun(); return; }
  const p = PAYLOADS[idx];
  const b64 = fs.readFileSync(path.join(LOCAL, p.local)).toString('base64');
  const chunks = [];
  for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));
  log(`uploading ${p.b64} (${b64.length} b64 chars, ${chunks.length} chunks)`);
  const push = (ci) => {
    if (ci >= chunks.length) {
      if (p.b64 !== p.name) {
        execCmd(`decode:${p.name}`, `base64 -d '${REMOTE}/${p.b64}' > '${REMOTE}/${p.name}'`, () => uploadPayload(idx + 1));
      } else {
        uploadPayload(idx + 1);
      }
      return;
    }
    execCmd(`chunk:${p.b64}:${ci}`, `printf '%s' '${chunks[ci]}' >> '${REMOTE}/${p.b64}'`, () => push(ci + 1));
  };
  push(0);
}

function verifyAndRun() {
  const sizes = PAYLOADS.map((p) => {
    const b64 = fs.readFileSync(path.join(LOCAL, p.local)).toString('base64');
    const target = p.b64 !== p.name ? p.name : p.b64;
    const expected = p.b64 !== p.name ? Math.floor((b64.length * 3) / 4) : b64.length;
    return { target, expected };
  });
  const sizeCmd = sizes.map((s) => `echo "$(wc -c < '${REMOTE}/${s.target}' 2>/dev/null || echo 0)/${s.expected} ${s.target}"`).join('; ');
  execCmd('size-check', sizeCmd, () => {
    // نتیجه در خروجی size-check چاپ شده — اکنون اجرای detached
    execCmd('launch', `cd ${REMOTE} && chmod +x deploy-lead-delete.sh && nohup bash deploy-lead-delete.sh > nohup.log 2>&1 & echo LAUNCHED`, () => {
      log('deploy launched detached — poll /home/debian/lead-delete-deploy/deploy-run.log');
      conn.end();
      process.exit(0);
    });
  });
}
