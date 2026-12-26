/**
 * The strand profile (schema-dist profiles/strand.md): every case of
 * codegen/schema-dist/profiles/strand.fixture.json, vendored with the distribution, as its own test: strandOf on
 * each strand case. Runs against the compiled public bundle (dist), same as the other tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STRAND_FIELD, strandOf } from '../dist/index.js';

const FIXTURE = fileURLToPath(new URL('../codegen/schema-dist/profiles/strand.fixture.json', import.meta.url));
assert.ok(existsSync(FIXTURE), `no strand fixture at ${FIXTURE}`);
const doc = JSON.parse(readFileSync(FIXTURE, 'utf8'));

test('the fixture is the strand profile\'s, its mark the field strandOf reads', () => {
  assert.equal(doc.profile, 'strand');
  assert.equal(doc.mark.field, STRAND_FIELD);
  assert.deepEqual(doc.mark.members, ['narrative', 'event', 'location']);
  assert.equal(doc.mark_of_three.field, STRAND_FIELD);
  assert.equal(doc.mark_of_three.told_by, 'character');
  assert.deepEqual(doc.mark_of_three.members, ['narrative', 'event', 'character', 'location']);
  assert.equal(doc.cases.length, 87, `the fixture holds ${doc.cases.length} cases, serial 175 has 87`);
});

/** A case's world: one of the fixture's named worlds, or the case's own. */
const worldOf = (c) => (typeof c.world === 'string' ? doc.worlds[c.world] : c.world);

for (const c of doc.cases) {
  if (c.kind === 'strand') {
    test(`strand fixture: ${c.name}`, () => {
      const world = worldOf(c);
      const reader = world.readers[c.reader];
      assert.ok(reader, `no reader ${c.reader}`);
      assert.deepEqual(strandOf(world, reader), c.want);
    });
  } else {
    test(`strand fixture: ${c.name}`, () => assert.fail(`a case of unknown kind ${c.kind}`));
  }
}

test('strandOf is pure: the world is not moved, and the strand is the caller\'s own', () => {
  // Its own parse of the fixture: the shared `doc` has been through the reader in the tests above, so a reader
  // that writes into the world has written before this test looks, and before would equal after.
  const world = JSON.parse(readFileSync(FIXTURE, 'utf8')).worlds.harbour;
  const before = JSON.stringify(world);
  const got = strandOf(world, { rung: 'owner' });
  got.narrative.name = 'planted';
  assert.equal(JSON.stringify(world), before);
  assert.notEqual(strandOf(world, { rung: 'owner' }).narrative.name, 'planted');
});

test('strandOf refuses what is not a world, and a reader the lens profile does not know', () => {
  assert.throws(() => strandOf(null, { rung: 'owner' }), TypeError);
  assert.throws(() => strandOf({ x_strand: {} }, { rung: 'owner' }), TypeError);
  assert.throws(() => strandOf(doc.worlds.harbour, { rung: 'stranger' }), TypeError);
});

test('a public reader reads no strand of a world that is not open, and the open one\'s', () => {
  const world = doc.worlds.harbour;
  const empty = { narrative: null, event: null, location: null, character: null, now: null, same: null };
  assert.deepEqual(strandOf(world, { rung: 'public' }), empty);
  const owner = doc.cases.find(c => c.name === 'owner-reads-the-full-strand-two-places').want;
  assert.deepEqual(strandOf({ ...world, open: true }, { rung: 'public' }), owner);
});

test('a mark with no story, or an event or place that is neither an id nor unset, is no mark', () => {
  const world = doc.worlds.harbour;
  const m = world.x_strand;
  const { narrative: _n, ...noStory } = m;
  const bads = [noStory, { ...m, narrative: '' }, { ...m, narrative: 7 }, { ...m, narrative: null }, { ...m, location: '' }, { ...m, event: 7 },
    { ...m, event: {} }, { ...m, location: false }, [m.narrative, m.event, m.location], m.narrative, null];
  for (const bad of bads) {
    const got = strandOf({ ...world, x_strand: bad }, { rung: 'owner' });
    assert.equal(got.narrative, null, JSON.stringify(bad));
  }
});

test('a strand of three stands on what was chosen, and its ties are read off the links in the profile\'s order', () => {
  const [n, c, l] = ['1', '2', '3'].map((k) => `019a7f00-0000-7000-8000-00000000000${k}`);
  const elements = [
    { id: n, type: 'narrative', name: 'The Long Watch', protagonist: null, locations: [l] },
    { id: c, type: 'character', name: 'Ilse', location: l, birthplace: l },
    { id: l, type: 'location', name: 'The Lighthouse', founders: [c] },
  ];
  const mark = { narrative: n, character: c, location: l };
  const got = strandOf({ elements, x_strand: mark }, { rung: 'owner' });
  assert.equal(got.character.id, c, 'the story names no protagonist, and the chosen Character still stands');
  assert.equal(got.same, true);
  assert.deepEqual(got.ties, [
    { from: c, field: 'location', to: l }, { from: c, field: 'birthplace', to: l },
    { from: l, field: 'founders', to: c }, { from: n, field: 'locations', to: l },
  ]);
  assert.deepEqual(strandOf({ elements, x_strand: { character: c } }, { rung: 'owner' }).ties, []);
  const { character: _c, ...five } = mark;
  assert.equal('ties' in strandOf({ elements, x_strand: five }, { rung: 'owner' }), false, 'a strand of five has no ties');
});

test('the ties are every row of the profile\'s table, by the fixture\'s own list', () => {
  const ids = { narrative: 'n', event: 'e', character: 'c', location: 'l' };
  const many = new Set(['characters', 'founders', 'locations']);
  for (const opener of ['narrative', 'event']) {
    const rows = doc.ties.filter((t) => ![t.from, t.to].includes(opener === 'narrative' ? 'event' : 'narrative'));
    const kinds = [opener, 'character', 'location'];
    const elements = kinds.map((k) => ({ id: ids[k], type: k, name: k }));
    for (const { from, field, to } of rows) {
      elements.find((e) => e.type === from)[field] = many.has(field) ? [ids[to]] : ids[to];
    }
    const mark = Object.fromEntries(kinds.map((k) => [k, ids[k]]));
    const got = strandOf({ elements, x_strand: mark }, { rung: 'owner' });
    assert.deepEqual(got.ties, rows.map((t) => ({ from: ids[t.from], field: t.field, to: ids[t.to] })), opener);
  }
});
