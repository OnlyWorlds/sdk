// A key harder than rust/key's: many small folders whose names, values and files are made of what tends to differ
// between two languages, and requests to match. Written in the key's own form, for tests/key.rs to read:
//
//   npm ci && npm run build        (at the repository's root)
//   node rust/ow-folder/tools/fuzz.mjs --seed 1 --folders 40 --count 400 --out <a directory outside the repository>
//   OW_FOLDER_KEY=<that directory>/answers.json cargo test --release --test key
//
// A request `folderFetch` throws at is written with status 0 and an empty body.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ELEMENT_TYPES, FIELD_SCHEMA } from '../../../dist/index.js';
import { folderFetch } from '../../../dist/folder.js';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const out = arg('--out', null); if (!out) throw new Error('--out <directory>');
let state = Number(arg('--seed', '1')) >>> 0;
const rnd = (n) => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
const pick = (a) => a[rnd(a.length)];
const some = (n, f) => Array.from({ length: n }, f);
const q = encodeURIComponent;

const BITS = ['a', 'A', 'b', 'k', 'K', '\u212a', 's', 'S', '\u017f', 'i', 'I', '\u0130', '\u0131', '\u00df', '\u1e9e', 'ss', '\u03a3', '\u03c3', '\u03c2',
  '\u0345', '\u03b9', '\u1fb3', '\u1fbc', '\u01c5', '\u01c4', '\u01c6', '\ufb01', '\u0390', '\u1fd3', '\u00e9', 'e\u0301', '\u0301', '\u0323', '\u00c5', '\u212b',
  '\ud55c', '\u1112\u1161\u11ab', '\u4e2d', '\u3042', '\u30a2', '\u{1f409}', '\u{10428}', '\u{10400}', '\ud83d', '\udc09', '\ud800', '\ue000', '\ufffd', '\uffff', '\ufffe',
  '\u0378', '\u{50000}', '\u{f0000}', '\u{16ea0}', '\u{105c9}', '\u{11383}', '\ufeff', '\u200b', '\u200d', '\u00ad', '\u0600', '1', '2', '10', '\u0665', '\u00b2', '\u2167', '\u24d0', '_', '-', "'", '"', '\\', '.', ',', '*', '$',
  '\u5344', '\u4e91', '\u3400', '\u{20005}', '\u2ea7', '\u3231', '\ufa19',
  '\u2028', '\u0085', '\u00a0', '\u3000', '\u001c', '\u0000', '\u007f', '\n', '\t', '/', '%', '+', '&', '=', '#', '\u0130\u0307', '\u13a0', '\uab70', '\u10d0', '\u1c90', '\ua64a', '\u1c88'];
const anyChar = () => (rnd(12) ? pick(BITS) : String.fromCharCode(rnd(0x10000)));
const word = () => (rnd(3) ? pick(['copper', 'Mine', 'STRASSE', 'stra\u00dfe', '\u039f\u0394\u039f\u03a3', '\u03bf\u03b4\u03bf\u03c2', 'the', 'Zo\u00eb', 'x_1', '\u0130stanbul', 'istanbul', 'mess\u0430ge', 'me\u017f\u017fage']) : some(1 + rnd(4), anyChar).join(''));
const text = () => some(rnd(rnd(6) ? 5 : 90), word).join(pick([' ', ' ', '  ', '\n', '', '\u3000', '\u001d ']));
const hex = (n) => some(n, () => pick([...'0123456789abcdef'])).join('');
const uuids = some(14, () => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`);
const spell = (id) => pick([id, id, id, id, id.toUpperCase(), id.replaceAll('-', ''), `{${id}}`, `urn:uuid:${id}`, `}{${id}-`, `uuurn:rn:${id}`, ` ${id}`, id.slice(1), `${id}\n`]);
const anId = () => (rnd(9) ? spell(pick(uuids)) : pick(['', 'x', '\u{1f409}', '\ud800', '0', 'g'.repeat(32), '\u0661'.repeat(32)]));
const number = () => pick(['0', '-0', '1', '2', '3', '-5', '1.0', '1.5', '1e21', '1e20', '123456789012345678901234', '9007199254740993', '1e-7', '0.000001234', '5e-324', '1.7976931348623157e308', '-1.7e308', '1E+2', '0.1', '100', '4.35', '2.5e-5', '1e15', '999999999999999.9', String(rnd(1e6) / 7), rnd(9) ? '4' : '1e400', rnd(9) ? '4' : pick(['01', '+1', '.5', '1.', 'NaN'])]);
/** A string's JSON, now and then with its characters escaped. */
const jstr = (s) => (rnd(3) ? JSON.stringify(s) : `"${Array.from({ length: s.length }, (_, i) => `\\u${s.charCodeAt(i).toString(16).padStart(4, '0')}`).join('')}"`);
const KEYS = ['a', '1', '0', '10', '01', '4294967294', '4294967295', '-1', '__proto__', 'constructor', 'toString', 'valueOf', '', '\ud800', '\u00e9', 'id'];
function value(depth = 0) {
  switch (rnd(depth > 3 ? 5 : 8)) {
    case 0: return 'null';
    case 1: return pick(['true', 'false']);
    case 2: return number();
    case 3: return jstr(text());
    case 4: return jstr(anId());
    case 5: return `[${some(rnd(5), () => value(depth + 1)).join(' ,')}]`;
    case 6: return `{${some(rnd(6), () => `${jstr(pick(KEYS))} : ${value(depth + 1)}`).join(',\r\n')}}`;
    default: return `[${some(rnd(6), () => pick([jstr(anId()), 'null', '1', '1.0', '-0', '0', '"1"', 'true', '[]', '{}'])).join(',')}]`;
  }
}
const MORE = ['change_seq', 'created_at', 'updated_at', 'created_by', 'doors', 'changed_by', 'x_note', 'x_lens', 'x_1', 'atlas_pin', 'shadow_a', 'X_no', 'x_served_trimmed', 'x_\ud800', '7', '__proto__', 'constructor', 'known_of', 'hidden', 'other'];
function element(type) {
  const rows = [];
  const put = (k, v) => rows.push(`${jstr(k)}:${v}`);
  if (rnd(30)) put('id', rnd(30) ? jstr(anId()) : value());
  if (rnd(2)) put('type', rnd(5) ? jstr(type) : jstr(pick([...ELEMENT_TYPES, 'Dragon'])));
  if (rnd(12)) put('name', rnd(12) ? jstr(rnd(2) ? word() : text()) : value());
  if (rnd(2)) put('change_seq', pick(['1', '2', '2', '3', '3.0', number(), value()]));
  if (rnd(2)) put('supertype', jstr(pick([' Smith ', 'smith', 'SM\u0130TH', 'me\u017f\u017fage', 'MESSAGE', '\ufeffsmith', '\u0085smith\u3000', '', word()])));
  for (const [f, info] of Object.entries(FIELD_SCHEMA[type])) {
    if (rnd(3)) continue;
    if (!rnd(8)) { put(f, value()); continue; }
    if (info.type === 'text') put(f, jstr(text()));
    else if (info.type === 'integer') put(f, number());
    else if (info.type === 'single_link') put(pick([f, f, `${f}_id`]), rnd(5) ? jstr(anId()) : pick(['null', '""']));
    else put(pick([f, f, `${f}_id`]), `[${some(rnd(5), () => (rnd(6) ? jstr(anId()) : value())).join(',')}]`);
    if (f === 'element_type' && rnd(3)) put(f, jstr(pick(ELEMENT_TYPES)));
  }
  for (const k of MORE) if (!rnd(6)) put(k, rnd(2) ? value() : pick(['true', jstr(anId()), jstr('owner'), '["name","notes","x_lens","known_of","hidden",1,"x_note"]']));
  if (!rnd(8)) rows.reverse();
  return `{${rows.join(',')}}`;
}
function bytes(json) {
  const b = [...new TextEncoder().encode(json)];
  switch (rnd(60)) {
    case 0: b.splice(rnd(b.length), 1, rnd(256)); break;
    case 1: b.splice(rnd(b.length), 1 + rnd(3)); break;
    case 2: b.unshift(0xef, 0xbb, 0xbf); break;
    case 3: b.unshift(0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf); break;
    case 4: b.push(...new TextEncoder().encode(pick([' \n', '\u00a0', '\f', '1', '}', '\0']))); break;
    case 5: return new TextEncoder().encode(`{"id":${jstr(pick(uuids))},"x_d":${'['.repeat(pick([198, 199, 200]))}${']'.repeat(199)}}`);
    default:
  }
  return new Uint8Array(b);
}
function folder() {
  const files = [];
  const put = (path, data) => files.push({ path, data });
  const world = `{"id":"w","name":${jstr(text())},"time_current":${pick(['null', '3', '"x"'])},${rnd(2) ? '"time_range_current":7,' : ''}"api":{"k":1},"2":1,"x_b":${value()},"atlas_a":${value()},"__proto__":1,"created_at":${value()},"origin":${value()}}`;
  if (rnd(12)) put('world.json', rnd(10) ? new TextEncoder().encode(world) : bytes(pick([world, '{}', '[]', '{"id":""}', '{"id":1e999}', `${'['.repeat(300)}`, '{"id":"w","a":1e999}'])));
  if (!rnd(15)) put('world.json', new TextEncoder().encode(pick([world, '{', '{"id":""}'])));
  const types = some(3, () => pick(['character', 'pin', 'map', 'zone', 'marker', 'relation', 'narrative', ...ELEMENT_TYPES]));
  for (let i = 0; i < 26; i++) {
    const type = pick(types);
    const top = pick(['elements', 'elements', 'elements', 'elements', 'spatial']);
    const name = pick([`e${i}.json`, `e${i}.json`, `e${i}.json`, `\u{1f409}${i}.json`, `\uffee${i}.json`, `e${i}.JSON`, `.e${i}.json`, `e${i}.json.tmp`, `e${i}.TMP`, `e${i}/x.json`, 'same.json', '.json']);
    put(`${top}/${type}/${name}`, bytes(element(type)));
  }
  if (!rnd(8)) put(pick(['Elements/x', 'WORLD.json', '\u017fpatial/zone/a.json', 'Spatial', 'ELEMENTS', 'notes.txt', 'elements', 'world.json/x', '/elements/x', '']), new Uint8Array());
  for (let i = files.length - 1; i > 0; i--) { const j = rnd(i + 1); [files[i], files[j]] = [files[j], files[i]]; }
  return { files, types };
}

const BASES = ['https://www.onlyworlds.com/api/v2', 'https://www.onlyworlds.com/api/v2', 'https://www.onlyworlds.com/api/v2', 'http://x', '', 'https://h/a/api/v2/../v2', 'https://h/api/v2/b/api/v2', 'HTTP:\\\\h\\api\\v2', ' \thttps://u:p@h:8/api/%76%32', 'foo:/api/v2', 'foo:api/v2', 'file:///C:/api/v2'];
const WHOLE = ['', '?', '#', 'http://', 'http://[::1', 'http://a b/', 'http://h:99999/', '//h/character/', 'mailto:character', 'https://h/api/v2', 'https://h/api/v2?x', 'https://h/api/v2/api/v2/world', 'about:blank', 'http://\u00e9.x/world', 'http://h/%', 'http://h/api/v2/./character/%2e%2e/world', 'http://h/w\torl\nd', 'http://h/world\\', 'http://%zz/', 'http://1.2.3.4.5/world', 'http://h/api/v2/world/ ', 'data:,x/world'];
const raw = (s) => (rnd(4) ? q(s) : s.replace(/[&#]/g, ''));
const safe = (s) => (s.isWellFormed() ? s : s.toWellFormed());
function request(files, types, cursors) {
  if (!rnd(40)) return pick(WHOLE);
  const type = pick(types); const p = [];
  const put = (n, k, v) => { if (!rnd(n)) p.push(`${k}=${raw(safe(v()))}`); };
  const fields = Object.keys(FIELD_SCHEMA[type]);
  const list = (of) => some(1 + rnd(4), () => pick(of)).join(pick([',', ' , ', ',,', '\u001c,']));
  const links = fields.filter((f) => /link/.test(FIELD_SCHEMA[type][f].type));
  const expand = () => list([...links, ...links, ...links, ...(type === 'pin' ? ['element', 'element_id', 'element_type'] : []), ...(rnd(6) ? links : ['name', ''])]) || 'x';
  const asked = () => list([...fields, 'id', 'x_note', 'x_lens', 'x_served_trimmed', 'change_seq', 'doors', ...(rnd(4) ? [] : ['type', 'known_of', 'width', 'toString', '__proto__', '1'])]);
  const limit = () => pick(['1', '2', '3', '5', '7', '1000', '0', '-3', '+4', '1_0', '1__0', '_1', '\u0665', ' 6\u3000', '\u001c2', '9'.repeat(400), '-' + '9'.repeat(400), '1.5', '', '1e2', '\ufeff1']);
  const tail = pick(['', '', '', '#a?b', '&', '&&', '&%zz=1', '&a', '&=']);
  let path;
  switch (rnd(6)) {
    case 0: put(3, 'expand', expand); put(3, 'fields', asked); path = `/${type}/${raw(safe(anId()))}${pick(['', '/', '/', '//', '/%2f'])}`; break;
    case 1: case 2: {
      const words = () => { const w = some(1 + rnd(3), word).join(' '); return rnd(3) ? w : w.toLowerCase(); };
      p.push(`q=${raw(safe(rnd(12) ? words() : pick(['', ' ', 'a', '\u{1f409}', '\u{1f409}\u{1f409}', '--', 'ab'.repeat(100), 'ab'.repeat(101), '\ufeffa'])))}`);
      put(4, 'type', () => pick([...types, 'nope', '', ' ']));
      put(3, 'limit', limit); put(40, 'zz', word); path = '/search'; break;
    }
    case 3: path = pick(['/world', '/world/', '/health', '//world', '/world//', '/%77orld', '/health?as=1', '/%E0%A4%A', '/character/%ff', '/', '/me', '/pin/a/b']); break;
    default:
      put(3, 'limit', limit); put(5, 'supertype', () => pick(['smith', ' SMITH', 'message', 'MES\u017fAGE', 'sm\u0130th', '\ufeffsmith', '', word()])); put(12, 'subtype', word);
      put(9, 'name', word); put(5, 'name__icontains', () => pick([word(), anyChar(), 'E', 'i', '\u00df', 'ss', '\u03a3'])); put(6, 'ids', () => some(1 + rnd(5), () => (rnd(12) ? spell(pick(uuids)) : pick(["it's", '"\'', 'a\\b\n']))).join(',')); put(8, 'characters', anId);
      if (links.length) put(5, pick(links), anId); if (type === 'pin') put(3, 'element', anId);
      put(8, 'created_by', () => pick([anId(), 'owner', ' owner ', '']));
      put(3, 'expand', expand); put(4, 'fields', asked);
      put(4, 'cursor', () => (cursors.length && rnd(3) ? pick(cursors) : pick([
        ...['{"s": 2, "i": "a"}', '{"s":2.9,"i":""}', '{"s":" 2 ","i":"9"}', '{"s":null,"i":"8"}', '{"i":"8"}', '{"s":1e999,"i":"8"}', `{"s":"${'9'.repeat(400)}","i":""}`, '{"s":1,"i":2}', '[1]', '\ufeff{"s":-0.5,"i":"z"}', '{"s":3,"i":"\\ud800"}', `{"i":"5","s":1,"z":${'['.repeat(5000)}${']'.repeat(rnd(2) ? 5000 : 4999)}}`, '{"s":1,"i":"a","s":3}', '{"s":1,"i":"a",}'].map((s) => Buffer.from(s).toString(pick(['base64', 'base64', 'base64url'])).replace(/\+/g, pick(['+', '-']))),
        'e30', 'e30=', 'e31=', '=', '====', 'a===', '/w==', 'eyJ zIj', '\n', '%'])));
      put(50, 'ordering', word); put(50, pick(['page', 'as', 'world', "o'k", 'toString', '\u{1f409}']), word);
      path = `/${type}${pick(['', '/', '/', '/'])}`;
  }
  return (rnd(5) ? BASES[0] : pick(BASES)) + path + (p.length || rnd(9) === 0 ? `${path.includes('?') ? '&' : '?'}${p.join('&')}${tail}` : '');
}

mkdirSync(out, { recursive: true });
const cases = [];
for (let n = 0; n < Number(arg('--folders', '40')); n++) {
  const { files, types } = folder(); const name = `f${n}`; const cursors = [];
  writeFileSync(join(out, `${name}.folder.json`), JSON.stringify({ files: files.map((f) => ({ path: f.path, base64: Buffer.from(f.data).toString('base64') })) }));
  const f = folderFetch(files);
  for (let i = 0; i < Number(arg('--count', '400')); i++) {
    const path = request(files, types, cursors).toWellFormed(); const method = pick(['GET', 'GET', 'get', 'GET', 'GET', 'GET', rnd(9) ? 'GET' : 'post']);
    let status = 0; let body = '';
    try { const r = await f(path, { method }); status = r.status; body = await r.text(); } catch { /* it gave no answer */ }
    const cur = body.match(/"next_cursor":"([^"]+)"/)?.[1]; if (cur && cursors.length < 100) cursors.push(cur);
    cases.push({ folder: name, method, path, status, body });
  }
}
writeFileSync(join(out, 'answers.json'), JSON.stringify({ base: '', cases }));
const by = {}; for (const c of cases) by[c.status] = (by[c.status] ?? 0) + 1;
console.log(`${cases.length} requests`, by);
