// دیپلوی ویرایش پایش: dialogs.tsx + api/monitor/route.ts → VPS
// جریان: anchor check ← backup ← upload ← build (rollback در خطا) ← restart ← verify
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';

const FILES = [
  ['/home/z/my-project/src/components/news/dialogs.tsx', '/tmp/monedit-dialogs.tsx'],
  ['/home/z/my-project/src/app/api/monitor/route.ts', '/tmp/monedit-route.ts'],
];

const REMOTE_SH = '/tmp/monedit-deploy.sh';

const DEPLOY_SH = `#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
command -v bun >/dev/null 2>&1 || { echo "bun not found in PATH"; exit 1; }

BASE=/home/debian/catchnews
TS=$(date +%Y%m%d-%H%M%S)
BACKUP="$BASE/.backup-monitor-edit-$TS"

log() { echo "[$(date +%H:%M:%S)] $*"; }
log "=== monitor-edit deploy start ==="

# 0) anchor checks — نسخه فعلی سرور باید همین پایه باشد
grep -q "پایش خودکار کلمات کلیدی — نسخه ۲" "$BASE/src/components/news/dialogs.tsx" || { log "ANCHOR FAIL: dialogs.tsx (base mismatch)"; exit 1; }
grep -q "resetBaseline" "$BASE/src/app/api/monitor/route.ts" || { log "ANCHOR FAIL: route.ts"; exit 1; }
grep -q "threadId !== undefined" /tmp/monedit-route.ts || { log "NEW FILE BAD: route.ts"; exit 1; }
grep -q "MonitorFields" /tmp/monedit-dialogs.tsx || { log "NEW FILE BAD: dialogs.tsx"; exit 1; }
log "anchor checks OK"

# 1) backup
mkdir -p "$BACKUP/src/components/news" "$BACKUP/src/app/api/monitor"
cp "$BASE/src/components/news/dialogs.tsx" "$BACKUP/src/components/news/" || exit 1
cp "$BASE/src/app/api/monitor/route.ts" "$BACKUP/src/app/api/monitor/" || exit 1
log "backup at $BACKUP"

# 2) install
cp /tmp/monedit-dialogs.tsx "$BASE/src/components/news/dialogs.tsx" || { log "COPY FAIL dialogs"; exit 1; }
cp /tmp/monedit-route.ts "$BASE/src/app/api/monitor/route.ts" || { log "COPY FAIL route"; exit 1; }
log "files installed (dialogs: $(wc -c < "$BASE/src/components/news/dialogs.tsx") bytes, route: $(wc -c < "$BASE/src/app/api/monitor/route.ts") bytes)"

# 3) build — در خطا rollback
cd "$BASE"
if bun run build > /tmp/monedit-build.log 2>&1; then
  log "BUILD OK"
else
  log "BUILD FAILED — rollback:"
  tail -30 /tmp/monedit-build.log
  cp "$BACKUP/src/components/news/dialogs.tsx" "$BASE/src/components/news/dialogs.tsx"
  cp "$BACKUP/src/app/api/monitor/route.ts" "$BASE/src/app/api/monitor/route.ts"
  bun run build > /tmp/monedit-build-rollback.log 2>&1 && log "ROLLBACK BUILD OK" || log "ROLLBACK BUILD FAILED — manual check needed"
  exit 1
fi

# 4) restart
echo 'xqPBDXSzEn4ImkLS' | sudo -S systemctl restart catchnews > /dev/null 2>&1 || sudo systemctl restart catchnews > /dev/null 2>&1
sleep 5
H=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health)
if [ "$H" != "200" ]; then sleep 8; H=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health); fi
log "health: $H"

# 5) verify — نشان نسخه جدید در بیلد
grep -c "threadId" "$BASE/.next/standalone/.next/server/app/api/monitor/route.js" > /tmp/monedit-vroute.txt 2>/dev/null
VR=$(cat /tmp/monedit-vroute.txt 2>/dev/null || echo 0)
log "route.js threadId occurrences: $VR"
VD=$(grep -rl "max-w-\\\\[860px\\\\]" "$BASE/.next/static/chunks" 2>/dev/null | head -1 | wc -l)
log "client chunk contains 860px dialog marker: $VD"

if [ "$H" = "200" ] && [ "$VR" -ge 1 ]; then
  log "=== DEPLOY SUCCESS ==="
  exit 0
else
  log "=== DEPLOY VERIFY FAILED ==="
  exit 1
fi
`;

const conn = new Client();
conn.on('ready', () => {
  conn.sftp(async (err, sftp) => {
    if (err) { console.error('sftp err:', err.message); process.exit(1); }

    // write deploy script
    await new Promise((res, rej) => {
      const ws = sftp.createWriteStream(REMOTE_SH);
      ws.end(DEPLOY_SH, 'utf8', res);
      ws.on('error', rej);
    });
    console.log('[deploy] script uploaded');

    for (const [local, remote] of FILES) {
      await new Promise((res, rej) => {
        sftp.fastPut(local, remote, (e) => (e ? rej(e) : res()));
      });
      console.log('[deploy] uploaded:', remote, fs.statSync(local).size, 'bytes');
    }

    console.log('[deploy] running deploy (build takes ~2-5 min) ...');
    conn.exec(`bash ${REMOTE_SH} 2>&1`, (e2, s2) => {
      if (e2) { console.error(e2); process.exit(1); }
      s2.on('data', (d) => process.stdout.write(d.toString()));
      s2.stderr.on('data', (d) => process.stdout.write(d.toString()));
      s2.on('close', (code) => {
        console.log(`\n[deploy] exit code: ${code}`);
        conn.end();
        process.exit(code === 0 ? 0 : 1);
      });
    });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000 });
