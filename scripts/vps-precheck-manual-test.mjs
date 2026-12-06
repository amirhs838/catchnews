import { Client } from 'ssh2';
import { createHash } from 'crypto';
import fs from 'fs';

const FILES = [
  'src/lib/news/source-test.ts',
  'src/app/api/sources/test/route.ts',
  'src/app/api/newsroom/manual/route.ts',
  'src/components/news/source-dialog.tsx',
  'src/app/newsroom/page.tsx',
];

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`cd /home/debian/catchnews && echo '=== service ==='; systemctl is-active catchnews; echo '=== md5 of target files ==='; md5sum ${FILES.filter(f => !f.includes('source-test') && !f.includes('/test/') && !f.includes('/manual/')).join(' ')} 2>&1; echo '=== new files exist? ==='; ls -la src/lib/news/source-test.ts src/app/api/sources/test/route.ts src/app/api/newsroom/manual/route.ts 2>&1 | head -5; echo '=== previous deploy script ==='; tail -40 /home/debian/newsroom-deploy/deploy-newsroom.sh 2>/dev/null | head -40`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => {
        console.log(out);
        // local md5 for comparison
        for (const f of FILES) {
          try {
            const buf = fs.readFileSync('/home/z/my-project/' + f);
            console.log('LOCAL', createHash('md5').update(buf).digest('hex'), f);
          } catch { console.log('LOCAL MISSING', f); }
        }
        conn.end();
      });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000, keepaliveInterval: 10000 });
