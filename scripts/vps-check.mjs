import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`tail -30 /home/debian/newsroom-deploy/deploy-run.log 2>/dev/null; echo "---BUILDLOG---"; tail -5 /home/debian/newsroom-deploy/build.log 2>/dev/null; echo "---SVC---"; systemctl is-active catchnews 2>/dev/null; curl -s -o /dev/null -w "health:%{http_code}" http://localhost:3000/api/health 2>/dev/null; echo; curl -s -o /dev/null -w "newsroom:%{http_code}" http://localhost:3000/newsroom 2>/dev/null; echo`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
