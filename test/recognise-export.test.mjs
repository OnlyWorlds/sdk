// Which app's export a file is: the cases shared with the Python package, and what only this side can get wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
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
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), 'e2b3c790142acbad67d4fe6ae92d06c22555fca253419a1fd656f13af246c9cd');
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

test('anything but bytes is an error, never an answer', () => {
  assert.throws(() => recogniseExport('text'), TypeError);
});
