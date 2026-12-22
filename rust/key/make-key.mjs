// The answer key for a port of the folder source: folders, requests, and what `folderFetch` in this package
// answers to each, its status and its body byte for byte. Two folders: the practice world, read once from the
// live server, and a made one whose files are odd on purpose.
//
//   npm run build && node rust/key/make-key.mjs --practice <practice.json> --seed 1 --out rust/key
//   (a second run finds <out>/practice.folder.json and reads nothing live)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OwV2Client, ELEMENT_TYPES, FIELD_SCHEMA } from '../../dist/index.js';
import { worldFolderFiles } from '../../dist/convert.js';
import { folderFetch } from '../../dist/folder.js';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const out = arg('--out', 'rust/key'); const count = Number(arg('--count', '1500'));
let seed = Number(arg('--seed', '1'));
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const pick = (a) => a[rnd(a.length)];
const enc = new TextEncoder();
const b64 = (u8) => Buffer.from(u8).toString('base64');
const load = (p) => JSON.parse(readFileSync(p, 'utf8')).files.map((f) => ({ path: f.path, data: new Uint8Array(Buffer.from(f.base64, 'base64')) }));
const save = (p, files) => writeFileSync(p, JSON.stringify({ files: files.map((f) => ({ path: f.path, base64: b64(f.data) })) }, null, 1) + '\n');

async function practice() {
  const p = join(out, 'practice.folder.json');
  if (existsSync(p)) return load(p);
  const { key } = JSON.parse(readFileSync(arg('--practice'), 'utf8'));
  const c = new OwV2Client({ apiKey: key });
  const world = await c.getWorld(); const elements = {};
  for (const t of ELEMENT_TYPES) {
    for (let tries = 0; ; tries++) {
      try { elements[t] = []; for await (const e of c.listAll(t, { limit: 1000 })) elements[t].push(e); break; }
      catch (e) { if (e.status !== 429 || tries > 5) throw e; await new Promise((r) => setTimeout(r, ((e.retryAfter ?? 30) + 1) * 1000)); }
    }
    await new Promise((r) => setTimeout(r, 1100));
  }
  const files = worldFolderFiles(world, elements);
  const list = (Array.isArray(files) ? files : files.files).map((f) => ({ path: f.path, data: typeof f.data === 'string' ? enc.encode(f.data) : f.data }));
  save(p, list); return list;
}

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function odd() {
  const f = []; const put = (path, v) => f.push({ path, data: v instanceof Uint8Array ? v : enc.encode(typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n') });
  const W = '0192a000-aaaa-7bbb-8ccc-000000000001';
  put('world.json', { id: W, name: 'Harb\u00f6ur \u{1f409}', description: 'A "port".\n\u2028', time_basic_unit: 'Year', time_current: 1200, api: { world_id: W, api_key: 'never-served' }, format_version: '0.3.24', x_names: { character: 'Soul' }, x_deep: { a: [1, 2.5, 1e21, -0, null, true] } });
  put('elements/character/ada--00000001.json', { id: id(1), type: 'character', name: 'Ada Copper', change_seq: 5, supertype: 'Smith', description: 'Works the copper mine below the harbour. '.repeat(12), birthplace: id(20), created_at: '2026-01-01T00:00:00+00:00' });
  put('elements/character/bram--00000002.json', { id: id(2), name: 'Bram', change_seq: 2, supertype: '  SMITH ', background: 'More ore than sense.' });
  put('elements/character/cora--00000003.json', { id: id(3), name: 'Cora', change_seq: 2, hidden: true });
  put('elements/character/dag--00000004.json', { id: id(4), name: 'Dag', supertype: 'me\u017f\u017fage', subtype: '' });
  put('elements/character/eve--00000005.json', { id: id(5), name: 'eve', x_note: { kept: [1, 2] }, species: [id(60), null, id(60)] });
  put('elements/character/late--00000006.json', { id: id(1), type: 'character', name: 'A second Ada' });
  put('elements/character/Accent--00000007.json', { id: id(7).toUpperCase(), name: 'Zo\u00eb C\u00f4t\u00e9 \uff5e\u{1f409}', change_seq: 9007199254740991, birthplace: id(999) });
  put('elements/character/bad--00000008.json', '{"id": "' + id(8) + '", "name": ');
  put('elements/character/big--00000009.json', `{"id":"${id(9)}","name":"Big","change_seq":1,"height":9007199254740993}`);
  put('elements/character/noid--00000010.json', { name: 'No id' });
  put('elements/character/list--00000011.json', '[1,2]');
  put('elements/character/bom--00000012.json', '\ufeff' + JSON.stringify({ id: id(12), name: 'Bom' }));
  put('elements/character/twice--00000013.json', `{"id":"${id(13)}","name":"First","name":"Second","strength":"7","charisma":7.0}`);
  put('elements/character/deep--00000014.json', `{"id":"${id(14)}","name":"Deep","x_d":${'['.repeat(300)}${']'.repeat(300)}}`);
  put('elements/character/proto--00000015.json', `{"id":"${id(15)}","name":"Proto","__proto__":{"a":1},"constructor":"c","x_1":1,"2":"two","1":"one"}`);
  put('elements/character/bytes--00000016.json', new Uint8Array([...enc.encode(`{"id":"${id(16)}","name":"`), 0xff, 0xfe, ...enc.encode('"}')]));
  put('elements/location/mine--00000020.json', { id: id(20), name: 'Copper Mine', description: 'A mine of copper.', change_seq: 1, parent_location: id(21) });
  put('elements/location/town--00000021.json', { id: id(21), name: '  ', change_seq: 1, supertype: 'Town' });
  put('elements/map/coast--00000040.json', { id: id(40), name: 'Coast', change_seq: 3, width: 100, height: 50 });
  put('elements/pin/mine-pin--00000030.json', { id: id(30), name: 'Mine pin', map_id: id(40), element_type: 'location', element_id: id(20), x: 1, y: 2 });
  put('elements/narrative/to-ada--00000050.json', { id: id(50), name: 'To Ada', supertype: 'Message', characters: [id(1)], story: 'copper, Copper; COPPER \u0130stanbul stra\u00dfe' });
  put('elements/species/man--00000060.json', { id: id(60), type: 'species', name: 'Man' });
  put('elements/dragon/x--00000070.json', { id: id(70), name: 'Not a type' });
  put('elements/character/.hidden.json', { id: id(80), name: 'Dot' });
  put('elements/character/swap--00000081.json~', { id: id(81), name: 'Swap' });
  put('spatial/zone/wood--00000090.json', { id: id(90), name: 'Wood', shape: 'polygon' });
  put('notes.txt', 'not read');
  return f;
}

const BASE = 'https://www.onlyworlds.com/api/v2'; const q = encodeURIComponent;
const WORDS = ['copper', 'mine', 'the', 'a', 'Zo\u00eb', 'zoe', 'stra\u00dfe', 'STRASSE', '\u0130stanbul', '\u{1f409}', '"', '.*', 'copper mine', ' ', '', 'x'.repeat(300), 'smith', 'co'];
function requests(files) {
  const rows = [];
  for (const f of files) { const m = f.path.match(/^(?:elements|spatial)\/([a-z]+)\/.*\.json$/); if (!m || !ELEMENT_TYPES.includes(m[1])) continue; try { const b = JSON.parse(new TextDecoder().decode(f.data)); if (b && b.id) rows.push([m[1], b]); } catch { /* an odd file */ } }
  const names = rows.flatMap(([, b]) => (typeof b.name === 'string' ? b.name.split(/\s+/) : [])).filter(Boolean);
  const anyId = () => (rnd(8) ? pick(rows)[1].id : pick(['zz', id(424242), '', id(1).toUpperCase(), `{${id(1)}}`, id(1).replaceAll('-', '')]));
  const cursors = [];
  const make = () => {
    const [type, body] = pick(rows); const p = [];
    const some = (n, d) => { if (rnd(n) === 0) p.push(d()); };
    const fields = Object.entries(FIELD_SCHEMA[type] ?? {}).map(([k, v]) => [k, v.type]);
    const links = fields.filter(([, k]) => /link/.test(String(k))).map(([k]) => k);
    switch (rnd(12)) {
      case 0: return '/world/';
      case 1: return pick(['/world', '/health/', '/health', '/me', '/changes', '/files', '/', '', '/dragon/', '/Character/', `/${type}/${body.id}/draught`, `//${type}/`, `/${type}//`, '/account/worlds']);
      case 2: case 3: { some(3, () => `expand=${q([pick(links.length ? links : ['name']), pick(['', 'nope', ...links])].filter(Boolean).join(','))}`); some(3, () => `fields=${q([pick(fields)?.[0] ?? 'name', pick(['name', 'id', 'nope', 'x_note', ' name '])].join(','))}`); some(25, () => 'as=me'); return `/${type}/${anyId()}${pick(['/', '/', ''])}${p.length ? `?${p.join('&')}` : ''}`; }
      case 4: case 5: { p.push(`q=${q(rnd(3) ? pick(names) : pick(WORDS))}`); some(4, () => `type=${pick([...ELEMENT_TYPES, 'nope', ''])}`); some(3, () => `limit=${pick(['1', '3', '5', '100', '101', '0', '-1', 'x', ' 4 ', '1_0', '+3', ''])}`); some(20, () => 'page=2'); return `/search?${p.join('&')}`; }
      default: {
        some(3, () => `limit=${pick(['1', '2', '3', '7', '50', '1000', '1001', '0', '-2', 'abc', ' 5', '\u0665', '1.0', ''])}`);
        some(4, () => `supertype=${q(pick([body.supertype ?? 'Smith', String(body.supertype ?? 'smith').toUpperCase(), ' smith ', '', 'message']))}`);
        some(8, () => `subtype=${q(pick([body.subtype ?? '', 'x', '']))}`);
        some(6, () => `name=${q(pick([body.name ?? '', 'Ada Copper', 'ada copper']))}`);
        some(4, () => `name__icontains=${q(pick([...WORDS, ...names]))}`);
        some(5, () => `ids=${q(Array.from({ length: 1 + rnd(4) }, anyId).join(pick([',', ', ', ',,'])))}`);
        some(4, () => `fields=${q([pick(fields)?.[0] ?? 'name', pick(['name', 'id', 'nope', 'change_seq', ''])].join(','))}`);
        some(4, () => `expand=${q(pick(links.length ? links : ['name']))}`);
        some(4, () => `${pick(links.length ? links : ['birthplace'])}${pick(['', '', '_id', '__isnull'])}=${q(anyId())}`);
        some(5, () => `cursor=${q(cursors.length && rnd(5) ? pick(cursors) : pick(['bm90IGEgY3Vyc29y', '', '%%', 'eyJzIjogMSwgImkiOiAieCJ9']))}`);
        some(15, () => pick(['name__startswith=A', 'page=2', 'as=x', 'world=y', 'hidden=true', 'order=name', 'limit=1&limit=2']));
        return `/${type}${pick(['/', '/', '/', ''])}${p.length ? `?${p.join('&')}` : ''}`;
      }
    }
  };
  return { make, cursors };
}

const folders = { practice: await practice(), odd: odd() };
save(join(out, 'odd.folder.json'), folders.odd);
const cases = [];
for (const [name, files] of Object.entries(folders)) {
  const f = folderFetch(files); const { make, cursors } = requests(files); const seen = new Set();
  for (let tries = 0; seen.size < count && tries < count * 20; tries++) {
    const path = make(); if (seen.has(path)) continue; seen.add(path);
    const r = await f(BASE + path); const body = await r.text();
    const cur = body.match(/"next_cursor":"([^"]+)"/)?.[1]; if (cur && cursors.length < 200) cursors.push(cur);
    cases.push({ folder: name, path, status: r.status, body });
  }
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE', 'HEAD']) { const r = await f(`${BASE}/character/`, { method }); cases.push({ folder: name, method, path: '/character/', status: r.status, body: await r.text() }); }
}
const file = arg('--answers', 'answers.json');
writeFileSync(join(out, file), JSON.stringify({ base: BASE, cases }, null, 1) + '\n');
const by = {}; for (const c of cases) by[c.status] = (by[c.status] ?? 0) + 1;
console.log(`${cases.length} requests`, by, `practice ${folders.practice.length} files, odd ${folders.odd.length}`);
