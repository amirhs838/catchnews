import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`ls -la /home/debian/newsroom-deploy/ 2>/dev/null | head -25; echo "---FILES---"; ls -la /home/debian/newsroom-deploy/files/ 2>/dev/null | head -20; echo "---SIZES---"; du -sh /home/debian/newsroom-deploy 2>/dev/null`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
