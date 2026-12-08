// تأیید نهایی دیپلوی: مارکرهای ترجمه ربات در باندل + لاگ استارت پروسه جدید
import { Client } from 'ssh2';

const conn = new Client();
conn.on('ready', () => {
  const cmd = `
SINCE=$(systemctl show catchnews -p ActiveEnterTimestamp --value)
echo "=== active since: $SINCE ==="
journalctl -u catchnews --since "$SINCE" --no-pager 2>/dev/null | grep -aE 'monitor-scheduler|searxng-supervisor] started|error|Error' | head -10
echo '=== bundle markers ==='
cd /home/debian/catchnews
for s in 'BotTranslationCache' 'clients5.google.com' 'mymemory.translated.net' 'bot-translate' 'قبول خبر' 'dict-chrome-ex'; do
  n=$(grep -rlF "$s" .next/standalone/.next/server 2>/dev/null | head -2 | tr '\\n' ' ')
  echo "[$s] -> \${n:-NOT FOUND}"
done
echo '=== http ==='
curl -s -o /dev/null -w 'GET / -> %{http_code}\\n' http://127.0.0.1:3000/ --max-time 20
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
