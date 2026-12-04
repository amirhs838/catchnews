// Poll deploy progress on VPS
import { Client } from 'ssh2';

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(`tail -40 /home/debian/manual-test-deploy/deploy-run.log 2>/dev/null || echo 'no log yet'; echo '--- build? ---'; ps aux | grep -E 'bun run build|next build' | grep -v grep | head -3 || true`, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000, keepaliveInterval: 10000 });
