// تست endpointهای رایگان ترجمه en→fa از داخل VPS
import { Client } from 'ssh2';

const conn = new Client();
conn.on('ready', () => {
  const cmd = `
T1="Crude oil prices rose sharply on Tuesday after OPEC+ agreed to extend production cuts through next year."
T2="TWO US-sanctioned tankers linked to Iranian liquefied petroleum gas shipments were attacked in the Gulf of Oman, officials said."
echo '=== 1) clients5 dict-chrome-ex ==='
curl -s -m 10 "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=fa&q=$(python3 -c "import urllib.parse;print(urllib.parse.quote('$T1'))")" | head -c 400
echo ''
echo '=== 2) clients5 gtx variant ==='
curl -s -m 10 -o /dev/null -w 'http=%{http_code}\\n' "https://clients5.google.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&dj=1&q=test"
echo '=== 3) MyMemory ==='
curl -s -m 12 "https://api.mymemory.translated.net/get?q=$(python3 -c "import urllib.parse;print(urllib.parse.quote('$T2'))")&langpair=en|fa" | python3 -c "import sys,json;d=json.load(sys.stdin);print('status:',d.get('responseStatus'),'| text:',(d.get('responseData') or {}).get('translatedText','')[:300]);print('matches:',[ (m.get('translation') or '')[:100] for m in (d.get('matches') or [])[:3]])"
echo '=== 4) Lingva (lingva.ml) ==='
curl -s -m 10 -o /dev/null -w 'http=%{http_code}\\n' "https://lingva.ml/api/v1/en/fa/Oil%20prices%20rose" || true
echo '=== 5) translate.googleapis.com plain (baseline) ==='
curl -s -m 10 -o /dev/null -w 'http=%{http_code}\\n' "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&q=test"
`;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let out = '';
    stream.setEncoding('utf8');
    stream.on('data', (d) => (out += d));
    stream.stderr.on('data', (d) => (out += d));
    stream.on('close', () => { console.log(out); conn.end(); });
  });
})
.on('error', (e) => { console.error('[vps] conn error:', e.message); process.exit(1); })
.connect({
  host: '84.234.31.161', port: 22, username: 'debian',
  password: process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS', readyTimeout: 30000,
  algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
});
