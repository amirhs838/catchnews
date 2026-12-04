// بررسی محتوای پوشه دیپلوی روی VPS
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`ls -la /home/debian/lead-delete-deploy/ 2>&1; ls -la /home/debian/lead-delete-deploy/files/ 2>&1`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('data', (d) => process.stdout.write(d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', () => { conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
