// آپلود و اجرای پکیج دیپلوی نیوزروم روی VPS
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-newsroom';
const REMOTE = '/home/debian/newsroom-deploy';

const conn = new Client();
conn
  .on('ready', () => {
    console.log('[deploy] connected');
    conn.exec(`rm -rf ${REMOTE} && mkdir -p ${REMOTE}`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('close', () => {
        conn.sftp(async (err2, sftp) => {
          if (err2) { console.error(err2); process.exit(1); }
          const files = ['deploy-newsroom.sh', 'manifest.txt', ...fs.readdirSync(path.join(LOCAL, 'files')).map((f) => `files/${f}`)];
          files.push(''); // placeholder
          let done = 0;
          const finish = () => {
            done++;
            if (done === files.length) {
              console.log('[deploy] all uploaded — running script (this takes 3-6 min: build) ...');
              conn.exec(`cd ${REMOTE} && chmod +x deploy-newsroom.sh && bash deploy-newsroom.sh 2>&1`, (err3, s2) => {
                if (err3) { console.error(err3); process.exit(1); }
                s2.on('data', (d) => process.stdout.write(d.toString()));
                s2.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
                s2.on('close', (code) => {
                  console.log(`\n[deploy] exit code: ${code}`);
                  conn.end();
                  process.exit(code === 0 ? 0 : 1);
                });
              });
            }
          };
          for (const f of files) {
            if (!f) { finish(); continue; }
            const l = path.join(LOCAL, f);
            const r = `${REMOTE}/${f}`;
            await new Promise((res) => {
              sftp.fastPut(l, r, (e) => {
                if (e) { console.error('upload fail:', f, e.message); process.exit(1); }
                console.log('uploaded:', f);
                res();
              });
            });
            finish();
          }
        });
      });
    });
  })
  .on('error', (e) => { console.error('[deploy] connection error:', e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000 });
