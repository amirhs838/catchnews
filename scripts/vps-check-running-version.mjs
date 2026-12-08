// بررسی اینکه پروسه در حال اجرا کدام نسخه است: journalctl startup + grep باندل standalone
import { Client } from 'ssh2';

const conn = new Client();
conn.on('ready', () => {
  const cmd = `
echo '=== service status ==='
systemctl status catchnews --no-pager -n 0 | head -12
echo '=== journal: startup logs of current process (last boot of service) ==='
SINCE=$(systemctl show catchnews -p ActiveEnterTimestamp --value)
echo "active since: $SINCE"
journalctl -u catchnews --since "$SINCE" --no-pager 2>/dev/null | grep -aE 'monitor-scheduler|spacing|drain|started' | head -20
echo '=== journal tail 30 ==='
journalctl -u catchnews --no-pager -n 30 2>/dev/null | tail -30
echo '=== bundle markers on disk ==='
cd /home/debian/catchnews
for s in 'spacing 60s' 'QUEUED_FOR_TELEGRAM' 'دسته خبری' 'تلاش مجدد ارسال' 'Close Translation' 'isPureEnglishSource'; do
  n=$(grep -rlF "$s" .next/standalone/.next/server 2>/dev/null | head -3 | tr '\\n' ' ')
  echo "[$s] -> \${n:-NOT FOUND}"
done
echo '=== uptime of node processes ==='
ps -eo pid,etime,cmd | grep -E 'server.js|standalone' | grep -v grep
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
