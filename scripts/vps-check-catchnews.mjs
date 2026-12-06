import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`systemctl is-active catchnews; echo "---UNIT---"; systemctl cat catchnews 2>/dev/null | grep -E "ExecStart|WorkingDirectory|Environment=" ; echo "---DIR---"; ls /home/debian/catchnews | head; echo "---GIT---"; cd /home/debian/catchnews && git log --oneline -3 2>/dev/null || echo "no git"; echo "---HEALTH---"; curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/health; echo; echo "---BUN---"; which bun node; bun --version 2>/dev/null`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
