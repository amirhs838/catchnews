// بررسی وضعیت استقرار روی VPS
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      echo '=== deploy log ==='
      tail -30 /home/debian/lead-delete-deploy/deploy-run.log 2>/dev/null || echo 'no log yet'
      echo '=== running processes ==='
      ps aux | grep -E '(next|bun|prisma)' | grep -v grep | head -8
      echo '=== service ==='
      systemctl is-active catchnews
      echo '=== endpoints ==='
      curl -s -o /dev/null -w "health:%{http_code}\\n" http://localhost:3000/api/health --max-time 10 || true
      curl -s -o /dev/null -w "newsroom:%{http_code}\\n" http://localhost:3000/newsroom --max-time 15 || true
      curl -s "http://localhost:3000/api/newsroom?take=1" --max-time 10 | head -c 200 || true
      echo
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
