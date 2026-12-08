// تست نوشتن anySite: روشن → تأیید → خاموش → تأیید (پایش ۵)
const base = 'http://127.0.0.1:3000/api/monitor';
const r1 = await fetch(base, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: 5, anySite: true }),
});
console.log('PATCH on:', r1.status, await r1.json());
const g1 = await fetch(base); const j1 = await g1.json();
console.log('after on:', JSON.stringify(j1.items.find((x) => x.id === 5)));
const r2 = await fetch(base, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: 5, anySite: false }),
});
console.log('PATCH off:', r2.status, await r2.json());
const g2 = await fetch(base); const j2 = await g2.json();
console.log('after off:', JSON.stringify(j2.items.find((x) => x.id === 5)));
