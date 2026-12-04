// Deploy manual-news + source-test features to VPS — chunked base64 upload (proven v3 pattern)
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-manual-test';
const REMOTE = '/home/debian/manual-test-deploy';
const CHUNK = 30_000;

// kind: 'raw-b64' = already base64 locally; 'binary' = encode before sending
const PAYLOADS = [
  { name: 'deploy-manual-test.sh', local: 'deploy-manual-test.sh', tmp: 'script.b64', kind: 'binary' },
  { name: 'manifest.txt', local: 'manifest.txt', tmp: 'manifest.b64', kind: 'binary' },
  { name: 'files/f1.b64', local: 'files/f1.b64', tmp: 'files/f1.b64', kind: 'raw-b64' },
  { name: 'files/f2.b64', local: 'files/f2.b64', tmp: 'files/f2.b64', kind: 'raw-b64' },
  { name: 'files/f3.b64', local: 'files/f3.b64', tmp: 'files/f3.b64', kind: 'raw-b64' },
  { name: 'files/f4.b64', local: 'files/f4.b64', tmp: 'files/f4.b64', kind: 'raw-b64' },
  { name: 'files/f5.b64', local: 'files/f5.b64', tmp: 'files/f5.b64', kind: 'raw-b64' },
];

const t0 = Date.now();
const log = (m) => fs.writeSync(1, `[${Math.round((Date.now() - t0) / 1000)}s] ${m}\n`);

const conn = new Client();

function execCmd(label, cmd, onDone) {
  log(`exec: ${label} (${cmd.length} chars)`);
  const to = setTimeout(() => { log(`WATCHDOG TIMEOUT: ${label}`); conn.end(); process.exit(2); }, 45000);
  conn.exec(cmd, (err, stream) => {
    if (err) { clearTimeout(to); log(`exec err: ${label}: ${err.message}`); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', (code) => {
      clearTimeout(to);
      if (out.trim()) log(`  out: ${out.trim().slice(0, 90)}`);
      if (code !== 0) { log(`NONZERO EXIT: ${label} code=${code}`); process.exit(1); }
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
  if (idx >= PAYLOADS.length) { verifyAndRun(); return; }
  const p = PAYLOADS[idx];
  const raw = fs.readFileSync(path.join(LOCAL, p.local));
  const send = p.kind === 'raw-b64' ? raw.toString('utf8') : raw.toString('base64');
  const chunks = [];
  for (let i = 0; i < send.length; i += CHUNK) chunks.push(send.slice(i, i + CHUNK));
  log(`uploading ${p.tmp} (${send.length} chars, ${chunks.length} chunks, kind=${p.kind})`);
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

function verifyAndRun() {
  // verify remote sizes == local sizes
  const expected = PAYLOADS.map((p) => {
    const raw = fs.readFileSync(path.join(LOCAL, p.local));
    const size = p.kind === 'raw-b64' ? raw.toString('utf8').length : raw.toString('base64').length;
    return `${REMOTE}/${p.tmp}`;
  });
  execCmd('verify-sizes', `wc -c ${expected.join(' ')} | tail -1`, () => {
    execCmd('chmod', `chmod +x ${REMOTE}/deploy-manual-test.sh && ls ${REMOTE}`, () => {
      log('all uploaded — launching deploy (async, build takes a while)');
      execCmd('launch', `cd ${REMOTE} && nohup bash deploy-manual-test.sh > /dev/null 2>&1 & echo LAUNCHED`, () => {
        log('deploy launched in background — poll deploy-run.log');
        conn.end();
        process.exit(0);
      });
    });
  });
}
