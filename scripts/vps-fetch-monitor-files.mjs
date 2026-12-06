import { Client } from 'ssh2';
import fs from 'fs';
const conn = new Client();
conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error(err.message); process.exit(1); }
    const jobs = [
      ['/home/debian/catchnews/src/components/news/dialogs.tsx', '/tmp/vps-dialogs.tsx'],
      ['/home/debian/catchnews/src/app/api/monitor/route.ts', '/tmp/vps-route.ts'],
    ];
    let done = 0;
    for (const [r, l] of jobs) {
      sftp.fastGet(r, l, (e) => {
        if (e) { console.error('get fail:', r, e.message); process.exit(1); }
        console.log('fetched:', l, fs.statSync(l).size, 'bytes');
        done++;
        if (done === jobs.length) { conn.end(); process.exit(0); }
      });
    }
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
