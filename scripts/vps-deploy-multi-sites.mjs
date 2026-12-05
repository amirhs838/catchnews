// Deploy two independent site instances (EcoTimes:3001 / BimeNews:3002) on the VPS
// Phase A: clone + fresh DB + AI settings copy → upload variants → Phase C: build + services + firewall + verify
// The CURRENT instance (catchnews:3000) is never modified.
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

const PHASE_A = `#!/usr/bin/env bash
set -u
export PATH="$HOME/.bun/bin:$PATH"
LOG=${REMOTE_STAGE}/phaseA.log
log(){ echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }
BASE=/home/debian/catchnews
H=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health --max-time 10 || echo 000)
log "current instance health: $H (untouched)"
for pair in "eco:/home/debian/catchnews-economy" "bim:/home/debian/catchnews-insurance"; do
  tag=\${pair%%:*}; dir=\${pair#*:}
  if [ -d "$dir" ]; then log "[$tag] dir exists — skip clone"; else
    log "[$tag] cloning $BASE → $dir (takes a while)..."
    cp -a "$BASE" "$dir" || { log "[$tag] CLONE FAILED"; exit 1; }
    log "[$tag] clone done"
  fi
  printf 'DATABASE_URL=file:%s/db/prod.db\\nSEARXNG_BASE_DIR=%s/mini-services/searxng\\n' "$dir" "$dir" > "$dir/.env"
  rm -f "$dir/db/prod.db" "$dir/db/prod.db-journal"
  log "[$tag] prisma db push (fresh empty DB)..."
  (cd "$dir" && bun run db:push >> "$LOG" 2>&1) || { log "[$tag] db:push failed — trying bunx prisma"; (cd "$dir" && bunx prisma db push >> "$LOG" 2>&1) || { log "[$tag] DB PUSH FAILED"; exit 1; }; }
  log "[$tag] db push ok"
  sqlite3 "$dir/db/prod.db" "ATTACH '/home/debian/catchnews/db/prod.db' AS src; INSERT OR REPLACE INTO main.AiSettings (id, apiKey, modelId, fallbackModelId, temperature, maxTokens, timeoutMs, retries, dailyCapUsd, monthlyCapUsd, updatedAt) SELECT s.id, s.apiKey, s.modelId, s.fallbackModelId, s.temperature, s.maxTokens, s.timeoutMs, s.retries, s.dailyCapUsd, s.monthlyCapUsd, datetime('now') FROM src.AiSettings s WHERE s.id = 1; DETACH src;" && log "[$tag] AI settings copied from current instance" || log "[$tag] AI copy failed (non-fatal)"
  mkdir -p "$dir/public/uploads/newsroom"
done
log "PHASE-A COMPLETE"
`;

const PHASE_C = `#!/usr/bin/env bash
set -u
export PATH="$HOME/.bun/bin:$PATH"
LOG=${REMOTE_STAGE}/phaseC.log
log(){ echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG"; }
for pair in "eco:3001:catchnews-economy:/home/debian/catchnews-economy" "bim:3002:catchnews-insurance:/home/debian/catchnews-insurance"; do
  tag=$(echo "$pair" | cut -d: -f1); port=$(echo "$pair" | cut -d: -f2); svc=$(echo "$pair" | cut -d: -f3); dir=$(echo "$pair" | cut -d: -f4)
  log "[$tag] building $dir ..."
  (cd "$dir" && bun run build > "${REMOTE_STAGE}/build-$tag.log" 2>&1) || { log "[$tag] BUILD FAILED"; tail -30 "${REMOTE_STAGE}/build-$tag.log" >> "$LOG"; exit 1; }
  log "[$tag] BUILD OK"
done
for pair in "eco:3001:catchnews-economy:/home/debian/catchnews-economy" "bim:3002:catchnews-insurance:/home/debian/catchnews-insurance"; do
  tag=$(echo "$pair" | cut -d: -f1); port=$(echo "$pair" | cut -d: -f2); svc=$(echo "$pair" | cut -d: -f3); dir=$(echo "$pair" | cut -d: -f4)
  echo 'xqPBDXSzEn4ImkLS' | sudo -S tee /etc/systemd/system/$svc.service > /dev/null <<UNIT
[Unit]
Description=News Intelligence \${svc} (Next.js)
After=network.target searxng.service

[Service]
Type=simple
User=debian
WorkingDirectory=$dir
EnvironmentFile=$dir/.env
Environment=NODE_ENV=production
Environment=PORT=$port
Environment=HOSTNAME=0.0.0.0
ExecStart=/home/debian/.bun/bin/bun $dir/.next/standalone/server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
  log "[$tag] service file written: $svc"
done
echo 'xqPBDXSzEn4ImkLS' | sudo -S systemctl daemon-reload > /dev/null 2>&1
echo 'xqPBDXSzEn4ImkLS' | sudo -S systemctl enable catchnews-economy catchnews-insurance > /dev/null 2>&1
echo 'xqPBDXSzEn4ImkLS' | sudo -S systemctl start catchnews-economy catchnews-insurance > /dev/null 2>&1 || { log "SERVICE START FAILED"; exit 1; }
log "services started"
echo 'xqPBDXSzEn4ImkLS' | sudo -S ufw allow 3001/tcp > /dev/null 2>&1
echo 'xqPBDXSzEn4ImkLS' | sudo -S ufw allow 3002/tcp > /dev/null 2>&1
log "ufw allowed 3001/tcp 3002/tcp"
sleep 10
E=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/api/health --max-time 15 || echo 000)
I=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3002/api/health --max-time 15 || echo 000)
EN=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/newsroom --max-time 15 || echo 000)
IN=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3002/newsroom --max-time 15 || echo 000)
H0=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health --max-time 10 || echo 000)
log "eco health:$E newsroom:$EN | bime health:$I newsroom:$IN | CURRENT(3000) health:$H0"
if [ "$E" = "200" ] && [ "$I" = "200" ] && [ "$EN" = "200" ] && [ "$IN" = "200" ] && [ "$H0" = "200" ]; then
  log "=== PHASE-C SUCCESS ==="
else
  log "=== PHASE-C VERIFY FAILED ==="
  exit 1
fi
`;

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
  }, 15000);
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
  execCmd('upload-phaseC', `base64 -d ${REMOTE_STAGE}/phaseC.b64 > ${REMOTE_STAGE}/phaseC.sh && chmod +x ${REMOTE_STAGE}/phaseC.sh`, () => {
    execCmd('launch-phaseC', `cd ${REMOTE_STAGE} && rm -f phaseC.log && nohup bash phaseC.sh > /dev/null 2>&1 < /dev/null & echo LAUNCHED`, () => {
      log('phase C launched — polling...');
      pollPhase('phaseC', 'phaseC.log', 'PHASE-C SUCCESS', () => { log('ALL DONE'); conn.end(); process.exit(0); });
    }, 60000);
  });
}

conn
  .on('ready', () => {
    log('ready');
    execCmd('mkdir-stage', `rm -rf ${REMOTE_STAGE} && mkdir -p ${REMOTE_STAGE}`, () => {
      const aB64 = Buffer.from(PHASE_A).toString('base64');
      const cB64 = Buffer.from(PHASE_C).toString('base64');
      execCmd('push-scripts', `printf '%s' '${aB64}' > ${REMOTE_STAGE}/phaseA.b64 && base64 -d ${REMOTE_STAGE}/phaseA.b64 > ${REMOTE_STAGE}/phaseA.sh && chmod +x ${REMOTE_STAGE}/phaseA.sh && printf '%s' '${cB64}' > ${REMOTE_STAGE}/phaseC.b64`, () => {
        execCmd('launch-phaseA', `cd ${REMOTE_STAGE} && nohup bash phaseA.sh > /dev/null 2>&1 < /dev/null & echo LAUNCHED`, () => {
          log('phase A launched — polling...');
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
        }, 60000);
      });
    });
  })
  .on('error', (e) => { log('conn error: ' + e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000, keepaliveInterval: 15000 });
