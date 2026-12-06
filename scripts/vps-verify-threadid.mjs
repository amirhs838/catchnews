import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`cd /home/debian/catchnews
grep -c "threadId" .next/standalone/.next/server/app/api/monitor/route/route.js 2>/dev/null || echo 0
echo "--- set threadId=12 on id 16 ---"
curl -s -X PATCH http://localhost:3000/api/monitor -H 'Content-Type: application/json' -d '{"id":16,"threadId":"12"}'; echo
echo "--- read back threadId field ---"
curl -s http://localhost:3000/api/monitor | python3 -c "import json,sys; d=json.load(sys.stdin); print([(i['id'],i['threadId']) for i in d['items'] if i['id']==16])"
echo "--- clear threadId ---"
curl -s -X PATCH http://localhost:3000/api/monitor -H 'Content-Type: application/json' -d '{"id":16,"threadId":null}'; echo
curl -s http://localhost:3000/api/monitor | python3 -c "import json,sys; d=json.load(sys.stdin); print([(i['id'],i['threadId']) for i in d['items'] if i['id']==16])"`, (e, s) => {
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', () => { console.log(out); conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
