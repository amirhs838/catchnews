// آپلود چانک‌شده از طریق دستور exec (printf) + اجرای detached اسکریپت دیپلوی
// هر فایل → base64 → چانک‌های ~30KB → printf '%s' '<chunk>' >> remote.b64 → base64 -d
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-lead-delete';
const REMOTE = '/home/debian/lead-delete-deploy';
const CHUNK = 30_000;

// فایل‌هایی که باید روی VPS نوشته شوند (نام نهایی | مسیر محلی)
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

const conn = new Client();
conn
  .on('ready', () => {
    console.log('[deploy] connected');
    conn.exec(`rm -rf ${REMOTE} && mkdir -p ${REMOTE}/files`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('close', (code) => {
        if (code !== 0) { console.error('mkdir failed', code); process.exit(1); }
        uploadPayload(0);
      });
    });

    function uploadPayload(idx) {
      if (idx >= PAYLOADS.length) { verifyAndRun(); return; }
      const p = PAYLOADS[idx];
      const b64 = fs.readFileSync(path.join(LOCAL, p.local)).toString('base64');
      const chunks = [];
      for (let i = 0; i < b64.length; i += CHUNK) chunks.push(b64.slice(i, i + CHUNK));
      console.log(`uploading ${p.b64} (${b64.length} b64 chars, ${chunks.length} chunks)`);
      pushChunk(p, chunks, 0);

      function pushChunk(payload, list, ci) {
        if (ci >= list.length) {
          // decode: فایل‌های متن از b64 ساخته می‌شوند؛ فایل‌های files/*.b64 همان نام می‌مانند
          const target = payload.name;
          if (payload.b64 !== payload.name) {
            conn.exec(`base64 -d '${REMOTE}/${payload.b64}' > '${REMOTE}/${target}'`, (e, s) => {
              if (e) { console.error(e); process.exit(1); }
              s.on('close', (c) => { if (c !== 0) { console.error('decode fail', target, c); process.exit(1); } uploadPayload(idx + 1); });
            });
          } else {
            uploadPayload(idx + 1);
          }
          return;
        }
        conn.exec(`printf '%s' '${list[ci]}' >> '${REMOTE}/${payload.b64}'`, (e, s) => {
          if (e) { console.error('chunk exec fail', payload.b64, e.message); process.exit(1); }
          s.on('close', (c) => {
            if (c !== 0) { console.error('chunk fail', payload.b64, 'chunk', ci, 'code', c); process.exit(1); }
            process.stdout.write('.');
            pushChunk(payload, list, ci + 1);
          });
        });
      }
    }

    function verifyAndRun() {
      // بررسی اندازه فایل‌ها و سپس اجرای detached
      const sizes = PAYLOADS.map((p) => {
        const b64 = fs.readFileSync(path.join(LOCAL, p.local)).toString('base64');
        const target = p.b64 !== p.name ? p.name : p.b64;
        // اگر target از b64 ساخته شده، اندازه فایل اصلی = b64/4*3؛ برای files/*.b64 اندازه = b64 طول
        const expected = p.b64 !== p.name ? Math.floor((b64.length * 3) / 4) : b64.length;
        return { target, expected };
      });
      const sizeCmd = sizes.map((s) => `echo "$(wc -c < '${REMOTE}/${s.target}' 2>/dev/null || echo 0)/${s.expected} ${s.target}"`).join('; ');
      conn.exec(sizeCmd, (e, s) => {
        if (e) { console.error(e); process.exit(1); }
        let out = '';
        s.on('data', (d) => (out += d.toString()));
        s.stderr.on('data', (d) => (out += d.toString()));
        s.on('close', () => {
          console.log('\n[size check]\n' + out.trim());
          const bad = out.trim().split('\n').some((line) => {
            const m = line.match(/^(\d+)\/(\d+) /);
            return !m || m[1] !== m[2];
          });
          if (bad) { console.error('SIZE MISMATCH — abort'); conn.end(); process.exit(1); }
          console.log('[deploy] sizes OK — launching detached deploy ...');
          conn.exec(`cd ${REMOTE} && chmod +x deploy-lead-delete.sh && nohup bash deploy-lead-delete.sh > nohup.log 2>&1 & echo launched`, (e2, s2) => {
            if (e2) { console.error(e2); process.exit(1); }
            s2.on('data', (d) => process.stdout.write(d.toString()));
            s2.on('close', () => {
              console.log('[deploy] launched — safe to disconnect (poll nohup.log / deploy-run.log)');
              conn.end();
              process.exit(0);
            });
          });
        });
      });
    }
  })
  .on('error', (e) => { console.error('[deploy] connection error:', e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000, keepaliveInterval: 15000 });
