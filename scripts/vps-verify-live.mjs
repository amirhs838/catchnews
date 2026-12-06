import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`echo '=== sources/test (shana + نفت) ==='; curl -s -X POST -H 'content-type: application/json' -d '{"id":"shana","faKeyword":"نفت"}' http://localhost:3000/api/sources/test --max-time 90 | head -c 600; echo; echo '=== manual newsroom status field check ==='; curl -s http://localhost:3000/api/newsroom?status=all --max-time 10 | head -c 150; echo`, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', () => { console.log(out); conn.end(); });
  });
})
.on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
