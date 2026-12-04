import { Client } from 'ssh2';
import fs from 'fs';
const conn = new Client();
conn.on('ready', () => {
  console.log('[deploy] connected — uploading tar ...');
  conn.sftp((err, sftp) => {
    if (err) { console.error(err); process.exit(1); }
    const ws = sftp.createWriteStream('/home/debian/newsroom-deploy.tar.gz');
    const rs = fs.createReadStream('/tmp/newsroom-deploy.tar.gz');
    const t = setTimeout(() => { console.error('[deploy] upload stuck — timeout'); process.exit(1); }, 120000);
    rs.pipe(ws);
    ws.on('close', () => {
      clearTimeout(t);
      console.log('[deploy] tar uploaded — extracting and running ...');
      conn.exec(
        `cd /home/debian && rm -rf newsroom-deploy && mkdir -p newsroom-deploy && tar xzf newsroom-deploy.tar.gz -C newsroom-deploy && ls newsroom-deploy | head -5 && chmod +x newsroom-deploy/deploy-newsroom.sh && bash newsroom-deploy/deploy-newsroom.sh 2>&1`,
        (e2, s2) => {
          if (e2) { console.error(e2); process.exit(1); }
          s2.on('data', (d) => process.stdout.write(d.toString()));
          s2.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
          s2.on('close', (code) => { console.log(`\n[deploy] exit code: ${code}`); conn.end(); process.exit(code === 0 ? 0 : 1); });
        }
      );
    });
    ws.on('error', (e) => { console.error('ws err', e.message); process.exit(1); });
  });
}).on('error', (e) => { console.error('conn err:', e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
