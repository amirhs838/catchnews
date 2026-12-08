import { Database } from 'bun:sqlite';
import fs from 'fs';
try { fs.copyFileSync('db/prod.db', '/tmp/prod-diag.db'); } catch (e) { console.log('copy err', e.message); }
try { if (fs.existsSync('db/prod.db-wal')) fs.copyFileSync('db/prod.db-wal', '/tmp/prod-diag.db-wal'); } catch {}
const db = new Database('/tmp/prod-diag.db', { readonly: true });

const r = db.query("SELECT id, rotitle, headline, substr(lead,1,400) AS l, substr(body,1,900) AS b900, metaTitle, substr(publishedPayload,1,700) AS pp, status, updatedAt FROM NewsroomArticle WHERE id=62").get();
console.log('=== article 62 ===');
console.log('rotitle   :', r.rotitle);
console.log('headline  :', JSON.stringify(r.headline));
console.log('lead      :', JSON.stringify(r.l));
console.log('metaTitle :', r.metaTitle);
console.log('body900   :', r.b900);
console.log('publishedPayload700:', r.pp);
console.log('status:', r.status, '| updatedAt:', r.updatedAt);

console.log('\n=== persian-source article search ===');
const rows2 = db
  .query("SELECT id, sourceName, titleOriginal, headline, language, status FROM NewsroomArticle WHERE fullText LIKE '%مطالعه%' OR fullText LIKE '%ایالات متحده%' ORDER BY id DESC LIMIT 6")
  .all();
for (const x of rows2) {
  console.log('id', x.id, '| lang:', x.language, '| src:', x.sourceName, '| tO:', x.titleOriginal, '| h:', x.headline, '| st:', x.status);
}
console.log('matched:', rows2.length);

console.log('\n=== last published (sent) articles ===');
const rows3 = db.query("SELECT id, headline, rotitle, status, publishedAt FROM NewsroomArticle WHERE status='published' ORDER BY id DESC LIMIT 5").all();
for (const x of rows3) console.log('id', x.id, '| publishedAt:', x.publishedAt, '| h:', x.headline);
