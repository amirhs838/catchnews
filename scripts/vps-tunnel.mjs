import { Client } from 'ssh2';
import net from 'net';

const conn = new Client();
conn.on('ready', () => {
  console.log('[tunnel] ssh ready — listening on 127.0.0.1:13000');
  const server = net.createServer((local) => {
    conn.forwardOut('127.0.0.1', 0, '127.0.0.1', 3000, (err, stream) => {
      if (err) { local.destroy(); return; }
      local.pipe(stream).pipe(local);
      stream.on('close', () => local.destroy());
      local.on('close', () => stream.end());
      stream.on('error', () => local.destroy());
      local.on('error', () => stream.end());
    });
  });
  server.listen(13000, '127.0.0.1');
})
.on('error', (e) => { console.error('[tunnel] ssh error:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000, keepaliveInterval: 10000 });
