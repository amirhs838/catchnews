import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`echo '=== newsroom page markup ==='; curl -s http://localhost:3000/newsroom | grep -o 'ساخت خبر دستی' | head -2; echo '=== main page sources dialog ==='; curl -s http://localhost:3000/ | grep -oE 'مدیریت رسانهها' | head -1; echo '=== monitor keywords (prefill source) ==='; curl -s http://localhost:3000/api/monitor --max-time 10 | python3 -c "import json,sys; d=json.load(sys.stdin); [print(m['id'], m['name'], 'fa:', m['faKeyword'], 'en:', m['enKeyword'], 'active:', m['active'], 'sources:', len(m['sources'])) for m in d['items']]" 2>/dev/null || curl -s http://localhost:3000/api/monitor --max-time 10 | head -c 400; echo; echo '=== enabled source count ==='; curl -s http://localhost:3000/api/sources | python3 -c "import json,sys; d=json.load(sys.stdin); s=d['sources']; print('total:', len(s), 'enabled:', sum(1 for x in s if x['enabled']))"`, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', () => { console.log(out); conn.end(); });
  });
})
.on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
