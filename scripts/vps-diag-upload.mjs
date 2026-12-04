// بررسی عمق مشکل آپلود: پروسه‌های معلق، وضعیت پوشه، تست نوشتن فایل کوچک
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      echo '=== dir state ==='
      ls -la /home/debian/lead-delete-deploy/ 2>&1
      stat -c '%y %n' /home/debian/lead-delete-deploy 2>/dev/null
      echo '=== lingering processes ==='
      ps aux | grep -E '(cat|printf|lead-delete)' | grep -v grep | head
      echo '=== sshd sessions ==='
      who 2>/dev/null | head
      echo '=== write test via exec stdin ==='
      (echo "test-data-123" > /tmp/vps-write-test.txt) && cat /tmp/vps-write-test.txt
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('data', (d) => process.stdout.write(d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', () => { conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
