// بررسی دقیق: آخرین مقالات ارسالی، مقالات مرتبط اخیر از سورس‌های انرژی، و علت رد آن‌ها
import { Client } from 'ssh2';

const HOST = '84.234.31.161';
const USER = 'debian';
const PASS = process.env.VPS_PASS || 'xqPBDXSzEn4ImkLS';

const PY = `
import sqlite3, json, time, datetime
db = sqlite3.connect('file:db/prod.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
now_ms = int(time.time()*1000)
def agem(ms):
    try: return f"{(now_ms-int(ms))/60000:.0f}m"
    except: return str(ms)
def sec(t): print('\\n=== ' + t + ' ===')

sec('A) Last 3 delivered articles: are they re-matched in windows? (lastSeenAt age)')
for aid in (22439, 23112, 21405):
    r = db.execute("SELECT id, titleOriginal, lastSeenAt, firstSeenAt, matchedKeywords, sourceId FROM Article WHERE id=?", (aid,)).fetchone()
    if r:
        print(f"  art={r['id']} src={r['sourceId']} lastSeen={agem(r['lastSeenAt'])} ago firstSeen={agem(r['firstSeenAt'])} ago kw={(r['matchedKeywords'] or '')[:60]}")
        print(f"      title: {(r['titleOriginal'] or '')[:80]}")

sec('B) Article count last 6h per sourceId (top 20) — where do results come from?')
c6 = now_ms - 6*3600*1000
for r in db.execute("SELECT sourceId, COUNT(*) c FROM Article WHERE firstSeenAt >= ? GROUP BY sourceId ORDER BY c DESC LIMIT 20", (c6,)):
    print(f"  {r['sourceId']}: {r['c']}")

sec('C) Sample titles last 4h from energy sources (reuters/oilprice/shana/argus/spglobal/bloomberg/ft/platts/mehr/naftnews/...)')
rows = db.execute("""
  SELECT id, sourceId, firstSeenAt, substr(titleOriginal,1,90) t, matchedKeywords
  FROM Article WHERE firstSeenAt >= ? ORDER BY id DESC LIMIT 120""", (now_ms - 4*3600*1000,)).fetchall()
energy_kw = ('oil','gas','opec','crude','lng','petro','refin','energy','barrel','نفت','گاز','اوپک','پالایش','انرژی','بهره','میعان','پترو','میدان','خام')
shown = 0
for r in rows:
    t = (r['t'] or '').lower()
    if any(k in t for k in energy_kw):
        print(f"  art={r['id']} [{r['sourceId']}] seen={agem(r['firstSeenAt'])}m kw={(r['matchedKeywords'] or '')[:50]}")
        print(f"      {r['t']}")
        shown += 1
        if shown >= 25: break
if shown == 0: print('  (no obviously-energy titles in last 4h sample)')

sec('D) Topic/product gate rejections last 6h — sample 25 (false-negative candidates)')
c6 = now_ms - 6*3600*1000
rows = db.execute("SELECT url, title, reason, createdAt FROM RejectedResult WHERE createdAt >= ? AND (reason LIKE 'پایش%' ) ORDER BY id DESC LIMIT 25", (c6,)).fetchall()
for r in rows:
    print(f"  {agem(r['createdAt'])}m | {(r['reason'] or '')[:45]} | {(r['title'] or '')[:85]}")

sec('E) Deliveries created per hour last 12h')
c12 = now_ms - 12*3600*1000
for h in range(12, 0, -1):
    lo = now_ms - h*3600*1000; hi = now_ms - (h-1)*3600*1000
    n = db.execute("SELECT COUNT(*) c FROM TelegramDelivery WHERE createdAt >= ? AND createdAt < ?", (lo, hi)).fetchone()['c']
    print(f"  hour -{h}h..-{h-1}h: {n} delivery rows")

sec('F) journal: service restart/failure timeline today (UTC)')
`;
const CMD = `
cd /home/debian/catchnews && python3 - <<'PYEOF'
${PY}
PYEOF
echo
echo '=== G) systemd state changes today ==='
journalctl -u catchnews --since '12 hours ago' --no-pager 2>/dev/null | grep -E 'systemd\[1\]' | grep -E 'Started|Stopped|Failed|activating|deactivated|Scheduled restart' | tail -30
echo
echo '=== H) When did each PID start logging? ==='
journalctl -u catchnews --since '12 hours ago' --no-pager 2>/dev/null | grep -E 'Ready in|Starting\.\.\.|monitor-scheduler\] started' | tail -10
`;

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(CMD, (err, stream) => {
      if (err) { console.error(err); process.exit(1); }
      let out = '';
      stream.on('data', (d) => (out += d.toString()));
      stream.stderr.on('data', (d) => (out += d.toString()));
      stream.on('close', () => { console.log(out); conn.end(); });
    });
  })
  .on('error', (e) => { console.error('[vps] connection error:', e.message); process.exit(1); })
  .connect({
    host: HOST,
    port: 22,
    username: USER,
    password: PASS,
    readyTimeout: 30000,
  });
