// اجرای بک‌فیل لید از داخل پوشه پروژه catchnews (رزولوشن صحیح @prisma/client)
import { Client } from 'ssh2';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd = `
      export PATH="$HOME/.bun/bin:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
      B=/home/debian/catchnews
      cp /home/debian/lead-delete-deploy/backfill-lead.mjs "$B/backfill-lead-tmp.mjs"
      cd "$B"
      set -a; . ./.env 2>/dev/null; set +a
      bun backfill-lead-tmp.mjs 2>&1
      RC=$?
      rm -f "$B/backfill-lead-tmp.mjs"
      echo "backfill exit: $RC"
      bun -e "
        const { PrismaClient } = require('@prisma/client');
        const db = new PrismaClient();
        (async () => {
          const total = await db.newsroomArticle.count();
          const withLead = await db.newsroomArticle.count({ where: { NOT: { lead: null } } });
          const sample = await db.newsroomArticle.findMany({ where: { lead: { not: null } }, select: { id: true, lead: true }, take: 2 });
          console.log('rows: ' + total + ' | with lead: ' + withLead);
          for (const s of sample) console.log('  id ' + s.id + ' lead: ' + String(s.lead).slice(0, 70));
          await db.\\$disconnect();
        })().catch(e => { console.error('err: ' + e.message); process.exit(1); });
      " 2>&1
    `;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      stream.on('data', (d) => process.stdout.write(d.toString()));
      stream.stderr.on('data', (d) => process.stdout.write('[err] ' + d.toString()));
      stream.on('close', () => { conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('conn error:', e.message); process.exit(1); })
  .connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
