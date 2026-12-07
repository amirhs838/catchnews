// استخراج محتوای PromptVersion از DB پروداکشن برای مقایسه با MASTER_PROMPT_V2 لوکال
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const VERSIONS = process.argv.slice(2).length ? process.argv.slice(2) : ['3', '2', '1'];

const conn = new Client();
conn
  .on('ready', () => {
    const cmd =
      `export PATH=/home/debian/.bun/bin:$PATH && cd /home/debian/catchnews && bun -e "` +
      `const {Database}=require('bun:sqlite');` +
      `const db=new Database('db/prod.db',{readonly:true});` +
      `for(const v of [${VERSIONS.map((v) => `'${v}'`).join(',')}]){` +
      `  try{const r=db.query('SELECT version, content FROM PromptVersion WHERE version='+Number(v)).get();` +
      `  if(r) require('fs').writeFileSync('/tmp/pv-'+r.version+'.txt', r.content);` +
      `  }catch(e){console.log('ERR',v,e);}` +
      `}` +
      `console.log('dumped');` +
      `" 2>&1`;

    conn.exec(cmd, (e, stream) => {
      if (e) { console.error(e); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => {
        console.log(out);
        // دانلود فایل‌ها با sftp
        conn.sftp((e2, sftp) => {
          if (e2) { console.error(e2); process.exit(1); }
          let pending = VERSIONS.length;
          for (const v of VERSIONS) {
            sftp.fastGet(`/tmp/pv-${v}.txt`, `/tmp/pv-${v}.txt`, (e3) => {
              if (e3) console.log(`download v${v} err:`, e3.message);
              else console.log(`downloaded /tmp/pv-${v}.txt (${fs.statSync('/tmp/pv-' + v + '.txt').size} bytes)`);
              if (--pending === 0) { conn.end(); process.exit(0); }
            });
          }
        });
      });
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
