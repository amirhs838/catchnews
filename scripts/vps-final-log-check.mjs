// بررسی نهایی لاگ journal پس از اجراها + خلاصه وضعیت
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
echo '=== service ==='
systemctl is-active catchnews
echo
echo '=== non-prisma errors last 25 min ==='
journalctl -u catchnews --since '25 minutes ago' --no-pager 2>/dev/null | grep -v 'prisma:query' | grep -iE 'error|exception|unhandled|fail|429' | grep -v 'Failed to find Server Action' | tail -10
echo '(empty = clean)'
echo
echo '=== non-prisma activity last 10 min (tail) ==='
journalctl -u catchnews --since '10 minutes ago' --no-pager 2>/dev/null | grep -v 'prisma:query' | tail -8
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST,
    port: 22,
    username: USER,
    password: PASS,
    readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
