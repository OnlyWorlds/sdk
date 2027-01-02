/**
 * grewFrom: what an element, or a whole world, says it grew from. test/fixtures/grew-from.cases.json is the same bytes
 * as the Python package's copy (both suites hold its sha256), its answers written by hand; the profile's own cases run
 * beside it from the schema distribution, or from OW_GREW_FROM_FIXTURE. Runs against the compiled public bundle (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { grewFrom } from '../dist/index.js';

const bytes = readFileSync(new URL('./fixtures/grew-from.cases.json', import.meta.url));
const DOC = JSON.parse(bytes.toString('utf8'));
const PROFILE = process.env.OW_GREW_FROM_FIXTURE || fileURLToPath(new URL('../codegen/schema-dist/profiles/grew-from.fixture.json', import.meta.url));
const [ILSE, MILL, VAULT] = DOC.elements.map((e) => e.id);

const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const set = (seeds) => seeds.map((s) => JSON.stringify(sorted(s))).sort();
const ask = (seeds, c) => {
  const { world, elements, ask: who, options } = { ...DOC, ...c };
  const rows = elements.map((e) => (e.id === who ? { ...e, x_grew_from: seeds } : e));
  return who === 'world' ? grewFrom({ ...world, x_grew_from: seeds }, rows, options).ofWorld() : grewFrom(world, rows, options).of(who);
};

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '038465dce1f076db173f0fb0430163418c76cbbf2354b8e57cfd0f91db2fcb6d');
  assert.equal(DOC.cases.length, 44);
});

for (const c of DOC.cases) test(`the seeds: ${c.name}`, () => assert.deepEqual(set(ask(c.seeds, c)), set(c.want)));

test('the grew from profile\'s own cases, what a reader may not show marked hidden', { skip: existsSync(PROFILE) ? false : 'the schema distribution pinned here has no grew from profile yet' }, () => {
  const { cases } = JSON.parse(readFileSync(PROFILE, 'utf8'));
  const wrong = [];
  for (const c of cases) {
    const read = grewFrom(c.world, c.elements.map((e) => (c.may_not_show.includes(e.id) ? { ...e, hidden: true } : e)));
    const got = c.ask === 'world' ? read.ofWorld() : read.of(c.ask.id);
    if (JSON.stringify(set(got)) !== JSON.stringify(set(c.want))) wrong.push(c.name);
  }
  assert.deepEqual(wrong, []);
  assert.ok(cases.length >= 118);
});

test('an entry about a hidden element leaves no trace: the answer with it is the answer without it', () => {
  let tried = 0;
  const beside = [{ what: 'a gate' }, { at: `ow://event/${DOC.elements[4].id}` }];
  for (const c of DOC.cases) {
    if (c.options || c.ask || !Array.isArray(c.seeds)) continue;
    for (const entry of c.seeds) {
      const text = JSON.stringify(entry);
      const pointed = text.replaceAll(MILL, VAULT).replaceAll(MILL.toUpperCase(), VAULT.toUpperCase());
      if (pointed === text) continue;
      tried++;
      assert.deepEqual(ask([...beside, JSON.parse(pointed)], {}), ask(beside, {}), pointed);
    }
  }
  assert.ok(tried > 30);
});

test('the marks are read as every reader here reads them', () => {
  for (const [mark, shown] of [
    [{ hidden: false }, true], [{ hidden: null }, true], [{ hidden: 'yes' }, false],
    [{ x_review_proposed: {} }, true], [{ x_review_proposed: 'by hand' }, false],
  ]) {
    const rows = [{ type: 'location', id: MILL, ...mark }, { type: 'character', id: ILSE, x_grew_from: [{ at: `ow://location/${MILL}` }] }];
    assert.equal(grewFrom(DOC.world, rows).of(ILSE).length, shown ? 1 : 0, JSON.stringify(mark));
  }
});

test('odd input is passed over, and a wrong argument is refused', () => {
  const read = grewFrom({}, [null, 3, 'x', [], {}, { id: '' }, { id: 7 }, { id: 'odd', x_grew_from: [{ what: 'a gate' }, 3] }], null);
  assert.deepEqual(read.of('odd'), [{ what: 'a gate' }]);
  assert.deepEqual([read.of('nobody'), read.of('constructor'), read.ofWorld()], [[], [], []]);
  for (const world of [null, undefined, [], 'x']) assert.throws(() => grewFrom(world, []), /grewFrom: world is/);
  for (const list of [null, undefined, {}, 'x']) assert.throws(() => grewFrom({}, list), /grewFrom: elements is/);
  for (const id of ['', undefined, null, 7]) assert.throws(() => read.of(id), /grewFrom\.of: id is/);
});

test('nothing given is written, and an answer is the caller\'s own', () => {
  const rows = DOC.elements.map((e) => ({ ...e, x_grew_from: [{ at: `ow://location/${MILL}` }] }));
  const before = JSON.stringify(rows);
  const read = grewFrom(DOC.world, rows);
  const first = read.of(ILSE);
  const want = structuredClone(first);
  first[0].element.id = 'x';
  first.length = 0;
  assert.deepEqual(read.of(ILSE), want);
  assert.equal(JSON.stringify(rows), before);
});

test('20,000 different seeds and 20,000 alike cost a walk each', () => {
  const seeds = [...Array.from({ length: 20_000 }, (_, i) => ({ what: `note ${i}` })), ...Array.from({ length: 20_000 }, () => ({ what: ' a gate ' }))];
  assert.equal(ask(seeds, {}).length, 20_001);
});
