// دیپلوی گسترش کلیدواژه‌های پتروتایمز:
// واژه‌نامه کالاداده + موتور تطبیق + preset موضوعی + زمان‌بند + اسکریپت‌های CLI
// جریان: anchor check ← backup ← upload ← build (rollback در خطا) ← restart ← verify
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';

const FILES = [
  ['/home/z/my-project/src/lib/news/commodity-glossary.ts', '/tmp/pt-cglossary.ts'],
  ['/home/z/my-project/src/lib/news/product-match.ts', '/tmp/pt-pmatch.ts'],
  ['/home/z/my-project/src/lib/news/commodity-preset.ts', '/tmp/pt-cpreset.ts'],
  ['/home/z/my-project/src/lib/news/topic-glossary.ts', '/tmp/pt-tglossary.ts'],
  ['/home/z/my-project/src/lib/news/topic-match.ts', '/tmp/pt-tmatch.ts'],
  ['/home/z/my-project/src/lib/news/topics-preset.ts', '/tmp/pt-tpreset.ts'],
  ['/home/z/my-project/src/lib/news/monitor-scheduler.ts', '/tmp/pt-scheduler.ts'],
  ['/home/z/my-project/scripts/topics-preset.ts', '/tmp/pt-topics-cli.ts'],
  ['/home/z/my-project/scripts/commodity-preset.ts', '/tmp/pt-commodity-cli.ts'],
];

const REMOTE_SH = '/tmp/pt-deploy.sh';

const DEPLOY_SH = `#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
command -v bun >/dev/null 2>&1 || { echo "bun not found in PATH"; exit 1; }

BASE=${BASE}
TS=$(date +%Y%m%d-%H%M%S)
BACKUP="$BASE/.backup-topics-expansion-$TS"

log() { echo "[$(date +%H:%M:%S)] $*"; }
log "=== topics-expansion deploy start ==="

# 0) anchor checks — نسخه فعلی سرور باید همین پایه باشد
grep -q "commodity-spot-v1" "$BASE/src/lib/news/commodity-preset.ts" || { log "ANCHOR FAIL: commodity-preset.ts"; exit 1; }
grep -q "COMMODITY_FAMILIES" "$BASE/src/lib/news/commodity-glossary.ts" || { log "ANCHOR FAIL: commodity-glossary.ts"; exit 1; }
grep -q "runMonitor" "$BASE/src/lib/news/monitor-scheduler.ts" || { log "ANCHOR FAIL: monitor-scheduler.ts"; exit 1; }
# فایل‌های جدید باید نشانه درست داشته باشند
grep -q "TOPIC_FAMILIES" /tmp/pt-tglossary.ts || { log "NEW FILE BAD: topic-glossary.ts"; exit 1; }
grep -q "matchTopics" /tmp/pt-tmatch.ts || { log "NEW FILE BAD: topic-match.ts"; exit 1; }
grep -q "petrotimes-topics-v1" /tmp/pt-tpreset.ts || { log "NEW FILE BAD: topics-preset.ts"; exit 1; }
grep -q "TOPICS_PRESET_KEY" /tmp/pt-scheduler.ts || { log "NEW FILE BAD: monitor-scheduler.ts"; exit 1; }
grep -q "acronymContextTerms" /tmp/pt-pmatch.ts || { log "NEW FILE BAD: product-match.ts"; exit 1; }
grep -q "EDITOR_DEFAULT_EXCLUDE" /tmp/pt-cpreset.ts || { log "NEW FILE BAD: commodity-preset.ts"; exit 1; }
grep -q "topicFamilyStats" /tmp/pt-topics-cli.ts || { log "NEW FILE BAD: topics-cli.ts"; exit 1; }
grep -q "faAdded" /tmp/pt-commodity-cli.ts || { log "NEW FILE BAD: commodity-cli.ts"; exit 1; }
log "anchor checks OK"

# 1) backup
mkdir -p "$BACKUP/src/lib/news" "$BACKUP/scripts"
for f in commodity-glossary.ts product-match.ts commodity-preset.ts monitor-scheduler.ts; do
  cp "$BASE/src/lib/news/$f" "$BACKUP/src/lib/news/" || exit 1
done
cp "$BASE/scripts/commodity-preset.ts" "$BACKUP/scripts/" 2>/dev/null || true
log "backup at $BACKUP"

# 2) install
cp /tmp/pt-cglossary.ts "$BASE/src/lib/news/commodity-glossary.ts" || { log "COPY FAIL glossary"; exit 1; }
cp /tmp/pt-pmatch.ts "$BASE/src/lib/news/product-match.ts" || { log "COPY FAIL product-match"; exit 1; }
cp /tmp/pt-cpreset.ts "$BASE/src/lib/news/commodity-preset.ts" || { log "COPY FAIL commodity-preset"; exit 1; }
cp /tmp/pt-tglossary.ts "$BASE/src/lib/news/topic-glossary.ts" || { log "COPY FAIL topic-glossary"; exit 1; }
cp /tmp/pt-tmatch.ts "$BASE/src/lib/news/topic-match.ts" || { log "COPY FAIL topic-match"; exit 1; }
cp /tmp/pt-tpreset.ts "$BASE/src/lib/news/topics-preset.ts" || { log "COPY FAIL topics-preset"; exit 1; }
cp /tmp/pt-scheduler.ts "$BASE/src/lib/news/monitor-scheduler.ts" || { log "COPY FAIL scheduler"; exit 1; }
cp /tmp/pt-topics-cli.ts "$BASE/scripts/topics-preset.ts" || { log "COPY FAIL topics-cli"; exit 1; }
cp /tmp/pt-commodity-cli.ts "$BASE/scripts/commodity-preset.ts" || { log "COPY FAIL commodity-cli"; exit 1; }
log "files installed"

# 3) build — در خطا rollback
cd "$BASE"
if bun run build > /tmp/pt-build.log 2>&1; then
  log "BUILD OK"
else
  log "BUILD FAILED — rollback:"
  tail -30 /tmp/pt-build.log
  cp "$BACKUP/src/lib/news/commodity-glossary.ts" "$BASE/src/lib/news/commodity-glossary.ts"
  cp "$BACKUP/src/lib/news/product-match.ts" "$BASE/src/lib/news/product-match.ts"
  cp "$BACKUP/src/lib/news/commodity-preset.ts" "$BASE/src/lib/news/commodity-preset.ts"
  cp "$BACKUP/src/lib/news/monitor-scheduler.ts" "$BASE/src/lib/news/monitor-scheduler.ts"
  rm -f "$BASE/src/lib/news/topic-glossary.ts" "$BASE/src/lib/news/topic-match.ts" "$BASE/src/lib/news/topics-preset.ts" "$BASE/scripts/topics-preset.ts"
  bun run build > /tmp/pt-build-rollback.log 2>&1 && log "ROLLBACK BUILD OK" || log "ROLLBACK BUILD FAILED — manual check needed"
  exit 1
fi

# 4) restart
echo '${PASS}' | sudo -S systemctl restart catchnews > /dev/null 2>&1 || sudo systemctl restart catchnews > /dev/null 2>&1
sleep 5
H=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health)
if [ "$H" != "200" ]; then sleep 8; H=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health); fi
log "health: $H"

# 5) verify — نشان نسخه جدید در بیلد و سرویس
VG=$(grep -rl "synthetic-rubber" "$BASE/.next/standalone/.next/server" 2>/dev/null | head -1 | wc -l)
log "server bundle contains topic/synthetic-rubber markers: $VG"
CL=$(curl -s http://localhost:3000/api/monitor | grep -c "petrotimes-topics-v1" || true)
log "api/monitor petrotimes-topics-v1 occurrences (قبل از apply باید ۰ باشد): $CL"

if [ "$H" = "200" ]; then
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
