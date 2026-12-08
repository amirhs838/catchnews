// دیپلوی فایل‌های تغییر یافته به پروداکشن (فهرست از argv یا لیست پیش‌فرض)
// usage: node scripts/vps-deploy-prompts-split.mjs check|push [file1 file2 ...]
import { Client } from 'ssh2';
import fs from 'fs';
import crypto from 'crypto';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const BASE = '/home/debian/catchnews';
const DEFAULT_FILES = [
  'src/lib/news/translation.ts',
  'src/lib/news/newsroom.ts',
  'src/lib/news/system-prompt.ts',
  'src/app/api/newsroom/[id]/route.ts',
  'prisma/schema.prisma',
  'src/lib/news/types.ts',
  'src/lib/news/query-builder.ts',
  'src/lib/news/orchestrator.ts',
  'src/lib/news/monitor-scheduler.ts',
  'src/app/api/monitor/route.ts',
  'src/components/news/dialogs.tsx',
];
const FILES = process.argv.slice(3).length ? process.argv.slice(3) : DEFAULT_FILES;
const MODE = process.argv[2] || 'check'; // check | push

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) { console.error('sftp err', err); process.exit(1); }

      const readRemote = (p) => new Promise((res, rej) => sftp.readFile(`${BASE}/${p}`, (e, b) => (e ? rej(e) : res(b))));
      const writeRemote = (p, buf) => new Promise((res, rej) => sftp.writeFile(`${BASE}/${p}`, buf, (e) => (e ? rej(e) : res())));
      const readLocal = (p) => fs.readFileSync(`/home/z/my-project/${p}`);

      const run = (cmd) => new Promise((res) => {
        conn.exec(cmd, (e, stream) => {
          if (e) { res(`EXEC_ERR ${e.message}`); return; }
          let out = '';
          stream.on('data', (d) => (out += d.toString()));
          stream.stderr.on('data', (d) => (out += d.toString()));
          stream.on('close', () => res(out));
        });
      });

      (async () => {
        try {
          console.log('=== remote file hashes ===');
          const remote = {};
          for (const f of FILES) {
            try { remote[f] = sha(await readRemote(f)); console.log(`${f}: ${remote[f]}`); }
            catch { remote[f] = null; console.log(`${f}: NOT FOUND`); }
          }
          console.log('=== local (new) hashes ===');
          for (const f of FILES) console.log(`${f}: ${sha(readLocal(f))}`);

          if (MODE === 'push') {
            console.log('=== backup remote files ===');
            const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            for (const f of FILES) {
              if (remote[f]) {
                await run(`cp ${BASE}/${f} ${BASE}/${f}.bak-${stamp} && echo backup ok: ${f}`);
              }
            }
            console.log('=== writing new files ===');
            for (const f of FILES) {
              await writeRemote(f, readLocal(f));
              const verify = sha(await readRemote(f));
              console.log(`${f}: write ${verify === sha(readLocal(f)) ? 'VERIFIED OK' : 'MISMATCH!'}`);
              if (verify !== sha(readLocal(f))) process.exit(1);
            }
          }

          // بررسی DB پروداکشن: PromptVersion (پرامپت فارسیِ فعال) + AiSettings (دمای پنل)
          console.log('=== production DB check (PromptVersion / AiSettings) ===');
          const dbOut = await run(
            `export PATH=/home/debian/.bun/bin:$PATH && cd ${BASE} && bun -e "` +
            `const {Database}=require('bun:sqlite');` +
            `const db=new Database('db/prod.db',{readonly:true});` +
            `let pv=[]; try{pv=db.query('SELECT version, length(content) AS len, substr(content,1,110) AS head, createdAt FROM PromptVersion ORDER BY version DESC LIMIT 5').all();}catch(e){pv=[{err:String(e)}];}` +
            `let ai=[]; try{ai=db.query('SELECT id, modelId, temperature, maxTokens FROM AiSettings').all();}catch(e){ai=[{err:String(e)}];}` +
            `console.log('PROMPT_VERSIONS:',JSON.stringify(pv,null,1));` +
            `console.log('AI_SETTINGS:',JSON.stringify(ai));` +
            `" 2>&1`
          );
          console.log(dbOut);
          conn.end();
          process.exit(0);
        } catch (e) {
          console.error('fatal:', e.message);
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
