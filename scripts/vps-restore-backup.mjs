// بازگردانی فایل‌های هدف از بکاپ + تأیید md5 قدیمی
import { Client } from 'ssh2';
const conn = new Client();
const OLD = {
  'prisma/schema.prisma': '159c20c37d456fb4c23859a723512a71',
  'src/lib/news/newsroom.ts': 'b553af5f090fa8793086fd35260d77fb',
  'src/app/api/newsroom/[id]/route.ts': '5a7a752b2fdbea36d838b0a595fbb8f0',
  'src/app/api/newsroom/route.ts': 'f705ba4e09fb42ce4e4d0f6aa4c16383',
  'src/components/news/newsroom-editor.tsx': 'c94ddd19422ff0ac7eb731d0cb9730d7',
  'src/app/newsroom/page.tsx': '549b08d9651e7dfbf39aa96a27cada4a',
};
conn
  .on('ready', () => {
    const cmd = `
      B=/home/debian/catchnews
      BK=$(ls -d $B/.backup-lead-delete-* 2>/dev/null | tail -1)
      echo "backup: $BK"
      if [ -n "$BK" ]; then cp -a "$BK/." "$B/"; fi
      for f in ${Object.keys(OLD).map((k) => `'${k}'`).join(' ')}; do
        m=$(md5sum "$B/$f" 2>/dev/null | cut -d' ' -f1)
        echo "$m $f"
      done
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', () => {
        console.log(out.trim());
        const lines = out.trim().split('\n').filter((l) => /^[0-9a-f]{32} / .test(l));
        let ok = true;
        for (const line of lines) {
          const [md5, ...rest] = line.split(' ');
          const file = rest.join(' ');
          const expected = OLD[file.replace(/^B\//, '')];
          if (expected && md5 !== expected) { console.log(`MISMATCH: ${file}`); ok = false; }
        }
        console.log(ok ? 'RESTORE OK — all old md5 match' : 'RESTORE FAILED');
        conn.end();
        process.exit(ok ? 0 : 1);
      });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
