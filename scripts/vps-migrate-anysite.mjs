// مهاجرت ایمن پروداکشن: افزودن ستون anySite به MonitoredKeyword (اضافه‌شونده — بدون db:push)
// + تولید Prisma Client جدید (برای شناخت فیلد در کد دیپلوی‌شده)
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const CMD = `
export PATH=/home/debian/.bun/bin:$PATH
cd /home/debian/catchnews
echo '=== ALTER TABLE (additive only) ==='
bun -e "
const {Database}=require('bun:sqlite');
const db=new Database('db/prod.db');
db.exec('PRAGMA busy_timeout=15000');
let has=false;
try{const cols=db.query('PRAGMA table_info(MonitoredKeyword)').all().map(c=>c.name); has=cols.includes('anySite'); console.log('existing cols:', cols.join(','));}catch(e){console.log('pragma err', e.message);}
if(!has){db.exec('ALTER TABLE MonitoredKeyword ADD COLUMN anySite BOOLEAN DEFAULT 0'); console.log('column anySite ADDED');}else{console.log('column anySite already exists');}
const check=db.query('PRAGMA table_info(MonitoredKeyword)').all().map(c=>c.name).includes('anySite');
console.log('verify anySite present:', check);
"
echo '=== prisma generate ==='
bun run db:generate 2>&1 | tail -4
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', (code) => { console.log(out); console.log('[vps] exit:', code); conn.end(); process.exit(code === 0 ? 0 : 1); });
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
