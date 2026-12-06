import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`cat /home/debian/newsroom-deploy/deploy-newsroom.sh 2>/dev/null | head -80; echo "====PKG===="; cat /home/debian/catchnews/package.json | grep -A8 '"scripts"'`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
