// اجرای دستور دلخواه روی VPS — برای dry-run/apply/status presetها
import { Client } from 'ssh2';

const CMD = process.argv[2] ?? 'echo no-cmd';
const conn = new Client();
conn.on('ready', () => {
  conn.exec(`cd /home/debian/catchnews && ${CMD}`, (e, s) => {
    if (e) { console.error('exec err', e.message); process.exit(1); }
    let out = '';
    s.on('data', (d) => (out += d.toString()));
    s.stderr.on('data', (d) => (out += d.toString()));
    s.on('close', (code) => { console.log(out); conn.end(); process.exit(code); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
