import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`cd /home/debian/catchnews
echo "--- where does monitor route live in build ---"
ls .next/standalone/.next/server/app/api/monitor/ 2>/dev/null
grep -rl "threadId" .next/standalone/.next/server/ 2>/dev/null | grep -i monitor | head -3
echo "--- runtime PATCH threadId test ---"
curl -s -X PATCH http://localhost:3000/api/monitor -H 'Content-Type: application/json' -d '{"id":16,"threadId":"12"}'; echo
curl -s http://localhost:3000/api/monitor | grep -o '"id":16[^}]*' | head -c 400; echo
curl -s -X PATCH http://localhost:3000/api/monitor -H 'Content-Type: application/json' -d '{"id":16,"threadId":null}'; echo
echo "--- service + health ---"
systemctl is-active catchnews
curl -s -o /dev/null -w "health:%{http_code}" http://localhost:3000/api/health; echo
curl -s -o /dev/null -w "page:%{http_code}" http://localhost:3000/; echo`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
