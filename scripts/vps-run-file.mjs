import { Client } from 'ssh2';
import fs from 'fs';
const LOCAL_FILE = process.argv[2];
const REMOTE_FILE = '/tmp/' + process.argv[3];
const RUN_CMD = process.argv[4];
const conn = new Client();
conn.on('ready', () => {
  conn.sftp((err, sftp) => {
    if (err) { console.error(err.message); process.exit(1); }
    sftp.fastPut(LOCAL_FILE, REMOTE_FILE, (e) => {
      if (e) { console.error('put fail:', e.message); process.exit(1); }
      conn.exec(RUN_CMD.replace('{FILE}', REMOTE_FILE), (e2, s2) => {
        let out = '';
        s2.on('data', (d) => (out += d.toString()));
        s2.stderr.on('data', (d) => (out += d.toString()));
        s2.on('close', (code) => { console.log(out.trim()); conn.end(); process.exit(code); });
      });
    });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
