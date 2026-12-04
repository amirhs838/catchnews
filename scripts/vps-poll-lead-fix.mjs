import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  const cmd = `tail -25 /home/debian/lead-fix-deploy/deploy-run.log 2>/dev/null || echo 'no log'; echo '--- build running? ---'; ps aux | grep -E 'next build' | grep -v grep | head -2`;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    stream.on('data', (d) => process.stdout.write(d.toString()));
    stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
    stream.on('close', () => { conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
