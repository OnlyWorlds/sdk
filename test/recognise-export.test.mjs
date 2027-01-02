// Which app's export a file is: the cases shared with the Python package, and what only this side can get wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync, strToU8, zipSync } from 'fflate';
import { recogniseExport, recogniseExportText } from '../dist/convert.js';

const file = new URL('./fixtures/export-files.cases.json', import.meta.url);
const { cases } = JSON.parse(readFileSync(file, 'utf8'));
const bytes = (c) => (c.zip ? zipSync(Object.fromEntries(Object.entries(c.zip).map(([k, v]) => [k, strToU8(v)]))) : c.hex ? Uint8Array.from(Buffer.from(c.hex, 'hex')) : strToU8(c.text));

for (const c of cases) test(c.what, () => assert.deepEqual(recogniseExport(bytes(c)), c.is));

test('a text already read gets the same answer', () => {
  for (const c of cases.filter((x) => typeof x.text === 'string')) assert.deepEqual(recogniseExportText(c.text), c.is, c.what);
});

test('the cases are the Python package\'s too', () => {
  assert.ok(cases.length > 50);
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), '9757244ae4c0df4935a0360afd2e44ed66e3674d6ef18561852474f3f25c988b');
});

test('the real Kanka exports among the fixtures', () => {
  for (const f of ['quay-export-world_20261023_074706.zip', 'quay-export-world_20261025_011029.zip']) {
    assert.deepEqual(recogniseExport(new Uint8Array(readFileSync(new URL(`./fixtures/kanka/${f}`, import.meta.url)))), { kind: 'export', app: 'kanka' }, f);
  }
});

test('a long text is told in no time, and one cut inside a character is still a text', () => {
  const t = performance.now();
  for (const s of ['"'.repeat(3_000_000), '<title>'.repeat(400_000), `<meta${' '.repeat(3_000_000)}`, `"${' '.repeat(3_000_000)}`, '```'.repeat(1_000_000)]) recogniseExport(strToU8(s));
  assert.ok(performance.now() - t < 2500, `${performance.now() - t} ms`);
  assert.deepEqual(recogniseExport(strToU8(`a${'\u20ac'.repeat(1_500_000)}`)), { kind: 'notes', in: 'text' });
});

test('a small gzip that would unpack to a great deal is told from its beginning', () => {
  const keys = '{"exportId":"q","resources":[]}';
  const bomb = gzipSync(strToU8(' '.repeat(200_000_000) + keys));
  const t = performance.now();
  assert.deepEqual(recogniseExport(bomb), { kind: 'unknown' });
  assert.ok(performance.now() - t < 1000, `${performance.now() - t} ms`);
  // What comes after is never unpacked, so that it's broken isn't seen.
  const broken = bomb.slice().fill(255, bomb.length >> 1, -8);
  assert.throws(() => gunzipSync(broken));
  assert.deepEqual(recogniseExport(broken), { kind: 'unknown' });
  // What stands in the first 4 MB counts, however it was packed.
  const noise = Array.from({ length: 60_000 }, (_, i) => ((i * 2654435761) >>> 0).toString(36)).join(' ');
  for (const level of [0, 1, 9]) {
    assert.deepEqual(recogniseExport(gzipSync(strToU8(`{"a":"${noise}",${keys.slice(1)}`), { level })), { kind: 'export', app: 'legendkeeper' }, `level ${level}`);
  }
});

test('what follows a gzip is not its own', () => {
  const own = gzipSync(strToU8('{"a":1}'));
  const after = new Uint8Array(own.length + 30_000_000).fill(7);
  after.set(own);
  const t = performance.now();
  assert.deepEqual(recogniseExport(after), { kind: 'unknown' });
  assert.ok(performance.now() - t < 1000, `${performance.now() - t} ms`);
});

test('a long card is read whole to be told, and one past 64 MB is told from its beginning', () => {
  const is = (head, size, tail) => recogniseExport(strToU8(`${head}${' '.repeat(size)}${tail}`));
  const one = { kind: 'export', app: 'sillytavern' }, MB = 1024 * 1024;
  const t = performance.now();
  assert.deepEqual(is('{"x":"', 5 * MB, '","spec":"chara_card_v2","data":{}}'), one);
  assert.deepEqual(is('{"spec":"chara_card_v2","data":{"x":"', 5 * MB, '"'), { kind: 'unknown' }, 'cut short at its very end');
  assert.deepEqual(is('{"spec":"chara_card_v2","data":{"x":"', 65 * MB, '"}}'), one);
  assert.deepEqual(is('{"x":"', 65 * MB, '","spec":"chara_card_v2","data":{}}'), { kind: 'unknown' });
  assert.ok(performance.now() - t < 5000, `${performance.now() - t} ms`);
});

test('zero bytes alone are an empty file, and behind a text they are none', () => {
  assert.deepEqual(recogniseExport(new Uint8Array(20)), { kind: 'empty' });
  assert.deepEqual(recogniseExport(strToU8('\0\n \0')), { kind: 'empty' });
  assert.deepEqual(recogniseExport(strToU8('a\0')), { kind: 'unknown' });
});

test('many worlds and folders in a zip are told in no time', () => {
  const files = {};
  for (let n = 0; n < 6000; n++) files[`${n}/world.json`] = files[`${n}/${n}.md`] = new Uint8Array();
  for (let n = 0; n < 40; n++) files[`${n}/a/${'elements/'.repeat(3000)}${n}.json`] = new Uint8Array();
  const data = zipSync(files, { level: 0 });
  const t = performance.now();
  assert.deepEqual(recogniseExport(data), { kind: 'notes', in: 'text' });
  assert.ok(performance.now() - t < 5000, `${performance.now() - t} ms`);
});

test('anything but bytes is an error, never an answer', () => {
  assert.throws(() => recogniseExport('text'), TypeError);
});
