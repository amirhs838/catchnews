// بروزرسانی کلمات کلیدی پایش پروداکشن — طبق درخواست ادمین:
// ۱) پاک‌کردن کلمات کلیدی فارسی از پایش‌های موجود (faKeyword=NULL, faSynonyms='')
// ۲) افزودن ۸ پایش موضوعی انگلیسی جدید (بخش‌های لیست ادمین)
// حالت‌ها: backup | apply | verify | restore
// ایمنی: در حالت apply ابتدا بکاپ کامل دیتابیس + دامپ JSON ساخته می‌شود.
import { Client } from 'ssh2';
import fs from 'fs';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';
const MODE = process.argv[2] || 'verify';
const OUT_DIR = '/home/z/my-project/scripts/out';

// ── ۸ پایش انگلیسی جدید — گروه‌بندی دقیقاً مطابق بخش‌های لیست ادمین ──
const STANDARD_EXCLUDE = 'فوتبال,صهیونیستی,صهیونیست,اسرائیل,بازیکن';

const NEW_MONITORS = [
  {
    name: 'E ـ LNG و زنجیره گاز — پایش انگلیسی',
    enKeyword: 'LNG export project approved',
    enSynonyms: 'European gas storage levels, Qatar LNG expansion project, US LNG export capacity, Asian LNG spot demand, gas pipeline supply halted, Russian gas transit Europe, LNG tanker rates surge, final investment decision LNG, natural gas price spike',
    intervalMin: 120,
  },
  {
    name: 'F ـ پالایش و پتروشیمی — پایش انگلیسی',
    enKeyword: 'refinery shutdown or closure',
    enSynonyms: 'refinery fire explosion reported, new refinery start-up, China refinery run rates, European refinery margins slump, petrochemical plant start-up, steam cracker closure announced, polypropylene demand weakens China, petrochemical feedstock cost surge, Middle East petrochemical expansion, refinery utilization rate, crack spread margins, refinery outage reported, diesel supply tightness, jet fuel demand, ethylene cracker margins, polyethylene price increase, methanol price trend, naphtha price surge, petrochemical capacity expansion',
    intervalMin: 120,
  },
  {
    name: 'G ـ شرکتی و معاملات — پایش انگلیسی',
    enKeyword: 'oil major earnings report',
    enSynonyms: 'oil company acquisition announced, upstream merger deal announced, Exxon Chevron Shell BP, Saudi Aramco Sinopec ADNOC, NOC IOC project partnership, oil producer cuts capex, shale producer buyback increase, offshore discovery announced, drilling contract awarded',
    intervalMin: 120,
  },
  {
    name: 'H ـ بازار و قیمت — پایش انگلیسی',
    enKeyword: 'Brent crude price',
    enSynonyms: 'WTI crude futures, oil price forecast, natural gas prices, Henry Hub gas, TTF gas price, LNG spot price, oil demand growth, oil supply surplus, crude inventory draw, OPEC output cut, oil market outlook',
    intervalMin: 120,
  },
  {
    name: 'I ـ ریسک و ژئوپلیتیک — پایش انگلیسی',
    enKeyword: 'oil sanctions impact',
    enSynonyms: 'Strait of Hormuz, Red Sea shipping, pipeline attack reported, tanker seizure reported, oil supply disruption, Russian oil exports, Iran oil exports, Libya oil output, shadow fleet tankers',
    intervalMin: 120,
  },
  {
    name: 'J ـ اوپک و عرضه — پایش انگلیسی',
    enKeyword: 'OPEC+ extends output cuts',
    enSynonyms: 'OPEC+ raises production quotas, Saudi Aramco raises prices, US shale output growth, US crude exports record, oil rig count falls, Russia crude export volumes, Iraq Kurdistan oil exports, Venezuela oil output rises, Kazakhstan oil production dispute',
    intervalMin: 120,
  },
  {
    name: 'K ـ عناوین رویدادی بازار — پایش انگلیسی',
    enKeyword: 'oil prices fall on demand fears',
    enSynonyms: 'oil prices jump on supply risk, OPEC+ agrees to extend cuts, refinery margins hit multi-year high, global oil demand forecast revised, IEA cuts oil demand forecast, EIA weekly crude inventory report, sanctions tighten on Iranian crude, petrochemical overcapacity weighs on margins, LNG supply glut expected soon',
    intervalMin: 120,
  },
  {
    name: 'L ـ واژه‌های عمومی بازار — پایش انگلیسی',
    enKeyword: 'oil prices',
    enSynonyms: 'natural gas, crude oil, refining margins, petrochemicals, LNG, OPEC+, oil inventories, Brent crude, oilfield services',
    intervalMin: 240,
  },
];

const payloadB64 = Buffer.from(JSON.stringify({ monitors: NEW_MONITORS, exclude: STANDARD_EXCLUDE }), 'utf8').toString('base64');

const PY_APPLY = `
import sqlite3, json, base64, os, time
payload = json.loads(base64.b64decode('${payloadB64}').decode('utf-8'))
ts = time.strftime('%Y%m%d-%H%M%S')
os.makedirs('db/backups', exist_ok=True)
bak = f'db/backups/prod-before-keyword-update-{ts}.db'
import shutil
shutil.copy2('db/prod.db', bak)
size = os.path.getsize(bak)
print(f'BACKUP OK: {bak} ({size} bytes)')

db = sqlite3.connect('db/prod.db')
db.row_factory = sqlite3.Row
before = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword").fetchone()['n']
# ۱) پاک‌کردن کلمات کلیدی فارسی از همه پایش‌ها
db.execute("UPDATE MonitoredKeyword SET faKeyword = NULL, faSynonyms = '' WHERE faKeyword IS NOT NULL OR faSynonyms != ''")
print('FA FIELDS CLEARED — rows updated:', db.total_changes)
# ۲) درج ۸ پایش انگلیسی جدید
now_ms = int(time.time() * 1000)
inserted = 0
for m in payload['monitors']:
    cur = db.execute(
        "INSERT INTO MonitoredKeyword (name, faKeyword, enKeyword, faSynonyms, enSynonyms, exclude, timeRange, sources, anySite, intervalMin, telegramSend, threadId, baselineDone, overlapMin, presetKey, familyKey, sendMode, active, lastRunAt, lastResult, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (m['name'], None, m['enKeyword'], '', m['enSynonyms'], payload['exclude'], 'h24', '[]', 1, m['intervalMin'], 1, None, 0, 120, None, None, 'single', 1, None, None, now_ms),
    )
    inserted += cur.rowcount
db.commit()
after = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword").fetchone()['n']
print(f'INSERTED: {inserted} | total before: {before} | total after: {after}')
fa_left = db.execute("SELECT COUNT(*) n FROM MonitoredKeyword WHERE faKeyword IS NOT NULL OR (faSynonyms IS NOT NULL AND faSynonyms != '')").fetchone()['n']
print('monitors still having Persian keywords:', fa_left)
print('=== FINAL STATE ===')
for r in db.execute("SELECT id, name, faKeyword, enKeyword, active, intervalMin, anySite, baselineDone FROM MonitoredKeyword ORDER BY id"):
    print(r['id'], '|', r['name'][:50], '| fa:', r['faKeyword'], '| en:', (r['enKeyword'] or '')[:40], '| active:', r['active'], '| iv:', r['intervalMin'], '| anySite:', r['anySite'], '| baseline:', r['baselineDone'])
db.close()
`;

const PY_VERIFY = `
import sqlite3
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
rows = db.execute("SELECT id, name, faKeyword, enKeyword, faSynonyms, enSynonyms, active, intervalMin, anySite, baselineDone, lastRunAt FROM MonitoredKeyword ORDER BY id").fetchall()
fa_left = [r['id'] for r in rows if r['faKeyword'] or (r['faSynonyms'] or '').strip()]
print('TOTAL:', len(rows), '| monitors with Persian keywords:', fa_left)
for r in rows:
    en_syn_count = len([s for s in (r['enSynonyms'] or '').split(',') if s.strip()])
    print(r['id'], '|', r['name'][:52], '| en:', (r['enKeyword'] or '')[:38], '| enSyns:', en_syn_count, '| active:', r['active'], '| iv:', r['intervalMin'], '| baseline:', r['baselineDone'], '| lastRun:', 'yes' if r['lastRunAt'] else 'no')
`;

const PY_DUMP = `
import sqlite3, json
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
cols = [c['name'] for c in db.execute("PRAGMA table_info(MonitoredKeyword)").fetchall()]
rows = db.execute("SELECT * FROM MonitoredKeyword ORDER BY id").fetchall()
out = {'columns': cols, 'rows': [{k: r[k] for k in cols} for r in rows]}
print('@@JSON@@' + json.dumps(out, ensure_ascii=False))
`;

const conn = new Client();
let out = '';
conn
  .on('ready', () => {
    const runPy = (py, done) => {
      conn.exec(`cd /home/debian/catchnews && python3 - <<'PYEOF'\n${py}\nPYEOF`, (err, stream) => {
        if (err) { console.error(err); process.exit(1); }
        let o = '';
        stream.on('data', (d) => (o += d.toString()));
        stream.on('close', () => done(o));
      });
    };

    if (MODE === 'backup' || MODE === 'apply') {
      runPy(PY_DUMP, (dumpOut) => {
        const m = dumpOut.match(/@@JSON@@([\s\S]+)/);
        if (!m) { console.error('dump failed:', dumpOut.slice(0, 500)); process.exit(1); }
        fs.mkdirSync(OUT_DIR, { recursive: true });
        const dumpPath = `${OUT_DIR}/monitors-backup-${Date.now()}.json`;
        fs.writeFileSync(dumpPath, m[1], 'utf8');
        console.log('local JSON dump saved:', dumpPath);
        if (MODE === 'backup') { console.log('(backup only — no changes made)'); conn.end(); return; }
        runPy(PY_APPLY, (applyOut) => { console.log(applyOut); conn.end(); });
      });
    } else if (MODE === 'verify') {
      runPy(PY_VERIFY, (v) => { console.log(v); conn.end(); });
    } else {
      console.error('mode must be: backup | apply | verify');
      conn.end();
    }
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    algorithms: { server_host_key: ['ssh-ed25519', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa'] },
  });
