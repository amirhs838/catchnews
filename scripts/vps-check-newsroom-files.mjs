// بررسی وضعیت فایل‌های نیوزروم روی VPS قبل از تغییر — مقایسه md5 با نسخه محلی
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = 'xqPBDXSzEn4ImkLS';
const REMOTE_DIR = '/home/debian/catchnews';

const FILES = [
  'prisma/schema.prisma',
  'src/lib/news/newsroom.ts',
  'src/app/api/newsroom/[id]/route.ts',
  'src/app/api/newsroom/route.ts',
  'src/components/news/newsroom-editor.tsx',
  'src/app/newsroom/page.tsx',
  'src/app/api/newsroom/[id]/rewrite/route.ts',
];

const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      cd ${REMOTE_DIR} || exit 9
      echo '=== git ==='
      git log --oneline -3 2>/dev/null | head -5
      git status --porcelain 2>/dev/null | head -20
      echo '=== md5 ==='
      for f in ${FILES.map((f) => `'${f}'`).join(' ')}; do
        if [ -f "$f" ]; then md5sum "$f"; else echo "MISSING: $f"; fi
      done
      echo '=== env ==='
      grep -E '^DATABASE_URL' .env 2>/dev/null | sed 's|=.*/|=…/|'
      echo '=== service ==='
      systemctl is-active catchnews
      echo '=== newsroom rows ==='
      node -e "
        require('dotenv').config();
        const {PrismaClient}=require('@prisma/client');
        const db=new PrismaClient();
        (async()=>{
          const c=await db.newsroomArticle.count();
          const s=await db.newsroomArticle.groupBy({by:['status'],_count:{_all:true}});
          const pv=await db.promptVersion.count();
          console.log('newsroom rows:',c,JSON.stringify(s),'promptVersions:',pv);
          await db.\\$disconnect();
        })().catch(e=>{console.error('dberr',e.message);process.exit(1)});
      " 2>&1 | tail -3
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => { out += d.toString(); process.stdout.write(d.toString()); });
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', (code) => { console.log(`\n[check] exit ${code}`); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('[check] conn error:', e.message); process.exit(1); })
  .connect({ host: HOST, username: USER, password: PASS, readyTimeout: 30000 });
