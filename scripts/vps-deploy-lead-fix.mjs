// آپلود پکیج تک‌فایلی lead-fix (چانک exec) + اجرای detached
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-lead-fix';
const REMOTE = '/home/debian/lead-fix-deploy';
const CHUNK = 30_000;

const PAYLOADS = [
  { name: 'deploy-lead-fix.sh', local: 'deploy-lead-fix.sh', tmp: 'script.b64', kind: 'binary' },
  { name: 'manifest.txt', local: 'manifest.txt', tmp: 'manifest.b64', kind: 'binary' },
  { name: 'files/f1.b64', local: 'files/f1.b64', tmp: 'files/f1.b64', kind: 'raw-b64' },
];

const t0 = Date.now();
const log = (m) => fs.writeSync(1, `[${Math.round((Date.now() - t0) / 1000)}s] ${m}\n`);

const conn = new Client();

function execCmd(label, cmd, onDone) {
  log(`exec: ${label} (${cmd.length} chars)`);
  const to = setTimeout(() => { log(`WATCHDOG TIMEOUT: ${label} (اگر launch بود، احتمالاً اجرا شده — poll کن)`); conn.end(); process.exit(3); }, 30000);
  conn.exec(cmd, (err, stream) => {
    if (err) { clearTimeout(to); log(`exec err: ${label}: ${err.message}`); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', (code) => {
      clearTimeout(to);
      if (out.trim()) log(`  out: ${out.trim().slice(0, 90)}`);
      if (code !== 0 && label !== 'launch') { log(`NONZERO EXIT: ${label} code=${code}`); process.exit(1); }
      onDone();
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
  if (idx >= PAYLOADS.length) { launch(); return; }
  const p = PAYLOADS[idx];
  const raw = fs.readFileSync(path.join(LOCAL, p.local));
  const send = p.kind === 'raw-b64' ? raw.toString('utf8') : raw.toString('base64');
  const chunks = [];
  for (let i = 0; i < send.length; i += CHUNK) chunks.push(send.slice(i, i + CHUNK));
  log(`uploading ${p.tmp} (${send.length} chars, ${chunks.length} chunks)`);
  const push = (ci) => {
    if (ci >= chunks.length) {
      if (p.kind === 'binary') {
        execCmd(`decode:${p.name}`, `base64 -d '${REMOTE}/${p.tmp}' > '${REMOTE}/${p.name}'`, () => uploadPayload(idx + 1));
      } else {
        uploadPayload(idx + 1);
      }
      return;
    }
    execCmd(`chunk:${p.tmp}:${ci}`, `printf '%s' '${chunks[ci]}' >> '${REMOTE}/${p.tmp}'`, () => push(ci + 1));
  };
  push(0);
}

function launch() {
  // تأیید اندازه + اجرای detached (با </dev/null تا کانال بلافاصله بسته شود)
  const checks = PAYLOADS.map((p) => {
    const raw = fs.readFileSync(path.join(LOCAL, p.local));
    const target = p.kind === 'binary' ? p.name : p.tmp;
    const expected = p.kind === 'binary' ? raw.length : raw.toString('utf8').length;
    return `echo "$(wc -c < '${REMOTE}/${target}')/${expected}"`;
  }).join(';');
  execCmd('size-check', checks, () => {
    execCmd('launch', `cd ${REMOTE} && chmod +x deploy-lead-fix.sh && nohup bash deploy-lead-fix.sh > nohup.log 2>&1 < /dev/null & echo LAUNCHED`, () => {
      log('launched — poll deploy-run.log');
      conn.end();
      process.exit(0);
    });
  });
}
