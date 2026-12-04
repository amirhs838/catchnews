import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`which bun; ls -la ~/.bun/bin/ 2>/dev/null; cat /etc/systemd/system/catchnews.service 2>/dev/null | head -20; echo '--- bashrc path ---'; grep -i bun ~/.bashrc 2>/dev/null | head -3; ls /home/debian/catchnews/.next/BUILD_ID 2>/dev/null && cat /home/debian/catchnews/.next/BUILD_ID`, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    let out = '';
    stream.on('data', (d) => (out += d.toString()));
    stream.stderr.on('data', (d) => (out += d.toString()));
    stream.on('close', () => { console.log(out); conn.end(); });
  });
})
.on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
