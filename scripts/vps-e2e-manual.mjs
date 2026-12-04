import { Client } from 'ssh2';
const text = 'شرکت ملی پخش فراورده‌های نفتی ایران امروز اعلام کرد سهمیه گازوئیل تابستان با رشد ۱۲ درصدی تامین شده است. بر اساس این گزارش، بیش از ۹۵ میلیون لیتر گازوئیل در روز در شبکه توزیع عرضه شد. مدیرعامل شرکت گفت: با هماهنگی وزارت نفت، صادرات گازوئیل نیز بدون وقفه ادامه دارد. این خبر صرفا برای تست سامانه ساخته شده است.';
const conn = new Client();
conn.on('ready', () => {
  const cmd = `echo '=== create manual ==='; RESP=$(curl -s -X POST -H 'content-type: application/json' -d '{"title":"تست خبر دستی تولیدی","rawText":"${text.replace(/"/g, '\\"')}"}' http://localhost:3000/api/newsroom/manual --max-time 120); echo "$RESP" | head -c 300; echo; ID=$(echo "$RESP" | python3 -c "import json,sys; print(json.load(sys.stdin).get('id',''))" 2>/dev/null); echo "created id: $ID"; echo '=== verify fields ==='; curl -s "http://localhost:3000/api/newsroom?status=all" --max-time 10 | python3 -c "
import json,sys
d=json.load(sys.stdin)
for it in d['items']:
    if it.get('titleOriginal')=='تست خبر دستی تولیدی':
        print('id:', it['id'])
        print('status:', it['status'])
        print('lead:', (it.get('lead') or '')[:120])
        print('headline:', (it.get('headline') or '')[:120])
        print('hasFullText:', it['hasFullText'])
        print('sourceName:', it['sourceName'])
"; echo '=== cleanup ==='; curl -s -X DELETE "http://localhost:3000/api/newsroom/$ID" --max-time 10; echo; curl -s "http://localhost:3000/api/newsroom?status=all" --max-time 10 | python3 -c "import json,sys; print('remaining all:', json.load(sys.stdin)['counts'])"`;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', () => { console.log(out); conn.end(); });
  });
})
.on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
