// Continuation: wait for phase-A completion → upload variants → run phase C
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const VARIANTS = '/home/z/my-project/download/variants';
const REMOTE_STAGE = '/home/debian/multi-sites-deploy';
const CHUNK = 30_000;

const INSTANCES = [
  { tag: 'eco', folder: 'ecotimes', dir: '/home/debian/catchnews-economy' },
  { tag: 'bim', folder: 'bimenews', dir: '/home/debian/catchnews-insurance' },
];

const t0 = Date.now();
const log = (m) => fs.writeSync(1, `[${Math.round((Date.now() - t0) / 1000)}s] ${m}\n`);

const conn = new Client();

function execCmd(label, cmd, onDone, timeoutMs = 45000) {
  log(`exec: ${label} (${cmd.length} chars)`);
  const to = setTimeout(() => { log(`WATCHDOG TIMEOUT: ${label}`); conn.end(); process.exit(2); }, timeoutMs);
  conn.exec(cmd, (err, stream) => {
    if (err) { clearTimeout(to); log(`exec err: ${label}: ${err.message}`); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', (code) => {
      clearTimeout(to);
      if (out.trim()) log(`  out: ${out.trim().slice(0, 110)}`);
      if (code !== 0) { log(`NONZERO EXIT: ${label} code=${code}`); process.exit(1); }
      onDone();
    });
  });
}

function pollPhase(label, logFile, doneWord, onDone, attempt = 0) {
  if (attempt > 200) { log(`POLL GAVE UP: ${label}`); process.exit(2); }
  setTimeout(() => {
    conn.exec(`cat ${REMOTE_STAGE}/${logFile} 2>/dev/null`, (err, stream) => {
      if (err) { log(`poll err: ${err.message}`); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.on('close', () => {
        if (out.includes(doneWord)) { log(`${label} finished`); onDone(); return; }
        if (out.includes('FAILED')) { log(`${label} FAILED:\n${out.slice(-1000)}`); process.exit(1); }
        log(`${label} still running (${attempt + 1})...`);
        pollPhase(label, logFile, doneWord, onDone, attempt + 1);
      });
    });
  }, 20000);
}

function collectVariantFiles(folder) {
  const base = path.join(VARIANTS, folder);
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(path.join(base, 'src'));
  return files;
}

function uploadFiles(list, idx) {
  if (idx >= list.length) { log('ALL VARIANT FILES UPLOADED (md5 verified)'); runPhaseC(); return; }
  const { local, remote } = list[idx];
  const buf = fs.readFileSync(local);
  const b64 = buf.toString('base64');
  const expected = createHash('md5').update(buf).digest('hex');
  const chunks = [];
  for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));
  log(`uploading ${remote} (${chunks.length} chunks)`);
  execCmd('rm-tmp', `rm -f ${REMOTE_STAGE}/tmp.b64`, () => {
    const push = (ci) => {
      if (ci >= chunks.length) {
        execCmd(
          `decode:${path.basename(remote)}`,
          `mkdir -p "$(dirname '${remote}')" && base64 -d ${REMOTE_STAGE}/tmp.b64 > '${remote}' && [ "$(md5sum '${remote}' | awk '{print $1}')" = "${expected}" ] && echo MD5_OK`,
          () => uploadFiles(list, idx + 1),
        );
        return;
      }
      execCmd(`chunk:${ci}`, `printf '%s' '${chunks[ci]}' >> ${REMOTE_STAGE}/tmp.b64`, () => push(ci + 1));
    };
    push(0);
  });
}

function runPhaseC() {
  execCmd('upload-phaseC', `base64 -d ${REMOTE_STAGE}/phaseC.b64 > ${REMOTE_STAGE}/phaseC.sh && chmod +x ${REMOTE_STAGE}/phaseC.sh && ls ${REMOTE_STAGE}`, () => {
    execCmd('launch-phaseC', `cd ${REMOTE_STAGE} && rm -f phaseC.log && nohup bash phaseC.sh > /dev/null 2>&1 < /dev/null & echo LAUNCHED`, () => {
      log('phase C launched — polling...');
      pollPhase('phaseC', 'phaseC.log', 'PHASE-C SUCCESS', () => { log('ALL DONE'); conn.end(); process.exit(0); });
    }, 60000);
  });
}

conn
  .on('ready', () => {
    log('ready — waiting for phase A');
    pollPhase('phaseA', 'phaseA.log', 'PHASE-A COMPLETE', () => {
      const list = [];
      for (const inst of INSTANCES) {
        for (const f of collectVariantFiles(inst.folder)) {
          const rel = path.relative(path.join(VARIANTS, inst.folder), f);
          list.push({ local: f, remote: `${inst.dir}/${rel}` });
        }
      }
      log(`variant files to upload: ${list.length}`);
      uploadFiles(list, 0);
    });
  })
  .on('error', (e) => { log('conn error: ' + e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000, keepaliveInterval: 15000 });
