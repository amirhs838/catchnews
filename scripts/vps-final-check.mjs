import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`systemctl is-active catchnews; journalctl -u catchnews -n 12 --no-pager 2>/dev/null | grep -iE "error|fail" | tail -5; echo "---"; curl -s -o /dev/null -w "home:%{http_code} " http://localhost:3000/; curl -s -o /dev/null -w "newsroom:%{http_code} " http://localhost:3000/newsroom; curl -s -o /dev/null -w "health:%{http_code}\\n" http://localhost:3000/api/health`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out.trim()); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
