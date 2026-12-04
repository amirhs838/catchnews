import { Client } from 'ssh2';
import fs from 'fs';
const FILES = ['src/components/news/header-bar.tsx', 'src/app/layout.tsx', 'src/app/page.tsx', 'src/components/news/editorial-dialogs.tsx'];
const conn = new Client();
conn.on('ready', () => {
  let done = 0;
  for (const f of FILES) {
    conn.sftp((err, sftp) => {
      sftp.readFile(`/home/debian/catchnews/${f}`, (e, buf) => {
        if (e) console.log('missing:', f);
        else { fs.writeFileSync(`/home/z/vps-latest/${f.replace(/\//g, '__')}`, buf); console.log('fetched:', f, buf.length); }
        if (++done === FILES.length) conn.end();
      });
    });
  }
}).on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
