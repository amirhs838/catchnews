// تست فرضیه: آیا exec دوم در یک اتصال گیر می‌کند؟
import { Client } from 'ssh2';
const conn = new Client();
let step = 0;
const t0 = Date.now();
const log = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
conn
  .on('ready', () => {
    log('ready');
    const runExec = (label, cmd, cb) => {
      log(`exec start: ${label}`);
      conn.exec(cmd, (err, stream) => {
        if (err) { log(`exec err: ${label}: ${err.message}`); cb(); return; }
        let out = '';
        stream.on('data', (d) => (out += d.toString()));
        stream.stderr.on('data', (d) => (out += d.toString()));
        stream.on('close', (code) => {
          log(`exec close: ${label} (code=${code}) out=${out.trim().slice(0, 60)}`);
          cb();
        });
      });
    };
    runExec('step1', 'echo one && date +%s.%N', () => {
      runExec('step2', 'echo two && date +%s.%N', () => {
        runExec('step3-payload', "printf '%s' '" + 'A'.repeat(30000) + "' > /tmp/payload-test.txt && wc -c /tmp/payload-test.txt", () => {
          log('done');
          conn.end();
          process.exit(0);
        });
      });
    });
  })
  .on('error', (e) => { log('conn error: ' + e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
