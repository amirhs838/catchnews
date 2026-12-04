// آپلود از طریق stdin کانال exec (جایگزین SFTP) + اجرای اسکریپت دیپلوی
import { Client } from 'ssh2';
import fs from 'fs';
import path from 'path';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const LOCAL = '/home/z/my-project/download/deploy-lead-delete';
const REMOTE = '/home/debian/lead-delete-deploy';

const FILES = ['deploy-lead-delete.sh', 'backfill-lead.mjs', 'manifest.txt', 'files/f1.b64', 'files/f2.b64', 'files/f3.b64', 'files/f4.b64', 'files/f5.b64', 'files/f6.b64'];

const conn = new Client();
conn
  .on('ready', () => {
    console.log('[deploy] connected');
    // ۱) پاک‌سازی و ساخت پوشه‌ها
    conn.exec(`rm -rf ${REMOTE} && mkdir -p ${REMOTE}/files`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('close', (code) => {
        if (code !== 0) { console.error('mkdir failed code', code); process.exit(1); }
        uploadNext(0);
      });
    });

    // ۲) آپلود ترتیبی با stdin
    function uploadNext(idx) {
      if (idx >= FILES.length) {
        console.log('[deploy] all uploaded via stdin — running script ...');
        return runScript();
      }
      const f = FILES[idx];
      const localPath = path.join(LOCAL, f);
      const remotePath = `${REMOTE}/${f}`;
      const data = fs.readFileSync(localPath);
      conn.exec(`cat > '${remotePath}'`, (err, s) => {
        if (err) { console.error('exec fail', f, err.message); process.exit(1); }
        s.on('close', (code) => {
          if (code !== 0) { console.error('write failed', f, 'code', code); process.exit(1); }
          console.log('uploaded:', f, `(${data.length} bytes)`);
          uploadNext(idx + 1);
        });
        s.stdin.end(data);
      });
    }

    // ۳) اجرای اسکریپت
    function runScript() {
      conn.exec(`cd ${REMOTE} && chmod +x deploy-lead-delete.sh && bash deploy-lead-delete.sh 2>&1`, (err3, s2) => {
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
  })
  .on('error', (e) => { console.error('[deploy] connection error:', e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000, keepaliveInterval: 15000 });
