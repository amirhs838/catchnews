// بررسی روش دیپلوی قبلی روی VPS
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      ls /home/debian/ | head -20
      echo '=== previous deploy scripts ==='
      ls /home/debian/newsroom-deploy/ 2>/dev/null
      for f in /home/debian/newsroom-deploy/*.sh; do echo "--- $f ---"; head -60 "$f" 2>/dev/null; done
      echo '=== package.json scripts ==='
      grep -A8 '"scripts"' /home/debian/catchnews/package.json
      echo '=== next.config ==='
      head -30 /home/debian/catchnews/next.config.ts
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('data', (d) => process.stdout.write(d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', () => { conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
