// یافتن خبر «ذخیره‌سازی گاز طبیعی» در پروداکشن + مقایسه تیتر منبع و خروجی
import { Client } from 'ssh2';
const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const conn = new Client();
conn
  .on('ready', () => {
    const cmd =
      `export PATH=/home/debian/.bun/bin:$PATH && cd /home/debian/catchnews && bun -e "` +
      `const {Database}=require('bun:sqlite');` +
      `const db=new Database('db/prod.db',{readonly:true});` +
      `const rows=db.query(\"SELECT id, sourceName, sourceUrl, titleOriginal, substr(fullText,1,300) AS ft300, headline, substr(lead,1,220) AS lead220, language, status, createdAt FROM NewsroomArticle WHERE headline LIKE '%ذخیره%گاز%' OR titleOriginal LIKE '%storage%' ORDER BY id DESC LIMIT 5\").all();` +
      `console.log(JSON.stringify(rows,null,1));` +
      `" 2>&1`;
    conn.exec(cmd, (e, stream) => {
      if (e) { console.error(e); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); process.exit(0); });
    });
  })
  .on('error', (e) => { console.error('[vps]', e.message); process.exit(1); })
  .connect({ host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000, algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] } });
