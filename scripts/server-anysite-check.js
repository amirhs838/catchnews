const r = await fetch('http://127.0.0.1:3000/api/monitor');
const j = await r.json();
const it = j.items ?? [];
console.log('monitors:', it.length);
console.log('anySite field present:', it.length > 0 ? 'anySite' in it[0] : 'n/a');
console.log('values:', JSON.stringify(it.map((x) => ({ id: x.id, anySite: x.anySite }))));
