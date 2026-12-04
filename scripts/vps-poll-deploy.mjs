// poll وضعیت دیپلوی detached روی VPS
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      echo '=== deploy-run.log ==='
      tail -25 /home/debian/lead-delete-deploy/deploy-run.log 2>/dev/null || echo '(no log yet)'
      echo '=== nohup.log tail ==='
      tail -5 /home/debian/lead-delete-deploy/nohup.log 2>/dev/null
      echo '=== build running? ==='
      ps aux | grep -E 'next build|prisma' | grep -v grep | head -3 || true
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
