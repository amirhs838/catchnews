// بررسی ابزارهای اجرایی VPS (node/bun/npx) و تعریف سرویس
import { Client } from 'ssh2';

const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      echo '=== runtimes ==='
      which bun node npx npm 2>&1
      ls ~/.bun/bin 2>/dev/null | head
      echo '=== service unit ==='
      cat /etc/systemd/system/catchnews.service 2>/dev/null || systemctl cat catchnews 2>/dev/null | head -30
      echo '=== db file ==='
      grep '^DATABASE_URL' /home/debian/catchnews/.env
      ls -la /home/debian/catchnews/db/ 2>/dev/null | head
      echo '=== prisma cli ==='
      ls /home/debian/catchnews/node_modules/.bin/ 2>/dev/null | grep -E '^(prisma|next)$'
      echo '=== newsroom count via bun ==='
      cd /home/debian/catchnews && bun -e "
        const {PrismaClient}=require('@prisma/client');
        const db=new PrismaClient();
        (async()=>{
          const c=await db.newsroomArticle.count();
          const s=await db.newsroomArticle.groupBy({by:['status'],_count:{_all:true}});
          console.log('rows:',c,JSON.stringify(s.map(x=>({st:x.status,n:x._count._all}))));
          await db.\\$disconnect();
        })().catch(e=>{console.error('dberr',e.message);process.exit(1)});
      " 2>&1 | tail -2
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('data', (d) => process.stdout.write(d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', (code) => { console.log(`\n[check2] exit ${code}`); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('[check2] conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
