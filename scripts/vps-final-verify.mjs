import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  const cmd = `
    echo '=== 1) API list (lead in items?) ==='
    curl -s "http://localhost:3000/api/newsroom?take=2" --max-time 15 | head -c 900
    echo
    echo '=== 2) DELETE on nonexistent id (expect 404) ==='
    curl -s -o /dev/null -w "%{http_code}\\n" -X DELETE "http://localhost:3000/api/newsroom/999999" --max-time 10
    echo '=== 3) /newsroom UI contains delete button? ==='
    curl -s http://localhost:3000/newsroom --max-time 15 | grep -c 'حذف'
    echo '=== 4) /newsroom/[id] editor contains lead field? ==='
    curl -s http://localhost:3000/newsroom/2 --max-time 15 | grep -o 'لید خبر' | head -1
    curl -s http://localhost:3000/newsroom/2 --max-time 15 | grep -o 'لید خبر — خلاصه مهم‌ترین اطلاعات' | head -1
    echo '=== 5) service journal (recent errors?) ==='
    journalctl -u catchnews -n 8 --no-pager 2>/dev/null | tail -8
    echo '=== 6) counts ==='
    curl -s "http://localhost:3000/api/newsroom?status=all&take=1" --max-time 10 | python3 -c "import sys,json;d=json.load(sys.stdin);print('counts:',d.get('counts'));print('first item lead present:', bool(d['items'][0].get('lead')) if d['items'] else 'no items')" 2>/dev/null || true
  `;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    stream.on('data', (d) => process.stdout.write(d.toString()));
    stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
    stream.on('close', () => { conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
