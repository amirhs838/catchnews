import { Client } from 'ssh2';
const conn = new Client();
conn.on('ready', () => {
  const cmd = `
    cd /home/debian/catchnews
    for f in prisma/schema.prisma src/lib/news/newsroom.ts 'src/app/api/newsroom/[id]/route.ts' src/app/api/newsroom/route.ts src/components/news/newsroom-editor.tsx src/app/newsroom/page.tsx; do
      md5sum "$f"
    done
    systemctl is-active catchnews
    curl -s -o /dev/null -w "health:%{http_code}\\n" http://localhost:3000/api/health --max-time 10
  `;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); process.exit(1); }
    stream.on('data', (d) => process.stdout.write(d.toString()));
    stream.on('close', () => { conn.end(); process.exit(0); });
  });
}).on('error', (e) => { console.error(e.message); process.exit(1); })
.connect({ host: '84.234.31.161', username: 'debian', password: 'xqPBDXSzEn4ImkLS', readyTimeout: 30000 });
