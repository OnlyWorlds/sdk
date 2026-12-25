/**
 * locationTies: who lives at a Location, who holds it, who works there. The rule is held by the profile's own fixture
 * (codegen/schema-dist/profiles/location-ties.fixture.json); what follows it here is what that file cannot say: the
 * marks when they are asked for, the same ties asked from the other side, the Relation behind each, and odd input.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { locationTies, PROPOSED_MARK } from '../dist/index.js';

const tie = (supertype, more) => ({ type: 'relation', id: 'r', name: 'r', supertype, locations: ['mill'], ...more });
const pairs = (list) => list.map(({ id, word }) => [id, word]);

test('the location ties profile\'s own cases: every home, holder, hand and who is at home, as sets', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../codegen/schema-dist/profiles/location-ties.fixture.json', import.meta.url), 'utf8'));
  const set = (list) => [...new Set(list.map((x) => JSON.stringify(x)))].sort();
  const wrong = [];
  let asked = 0;
  for (const c of cases) {
    const got = locationTies(c.world, c.elements);
    for (const w of c.want) {
      asked++;
      const [a, b] = 'character' in w ? [[got.homeOf(w.character)], [w.home]]
        : 'institution' in w ? [set(got.basesOf(w.institution)), set(w.homes)]
          : [[set(pairs(got.holdersOf(w.location))), set(pairs(got.staffOf(w.location))), set(got.atHome(w.location))], [set(w.held_by), set(w.staff), set(w.at_home)]];
      try { assert.deepEqual(a, b); } catch { wrong.push(`${c.name}: ${JSON.stringify(w)}`); }
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual([cases.length, asked], [79, 262]);
});

test('each tie names its Relation, and a Relation with two Institutions gives two', () => {
  const r = tie('Holding', { subtype: ' Owner ', institutions: ['guild', 'crown', 'guild'] });
  const { ties } = locationTies({}, [r]);
  assert.deepEqual(ties, [
    { kind: 'holding', word: 'Owner', who: 'guild', by: 'institutions', location: 'mill', relation: r },
    { kind: 'holding', word: 'Owner', who: 'crown', by: 'institutions', location: 'mill', relation: r },
  ]);
  assert.equal(ties[0].relation, r);
});

test('asked from the other side: what somebody holds, and where they work, each pair once', () => {
  const got = locationTies({}, [
    tie('Holding', { subtype: 'Owner', actor: 'tam' }), tie('Holding', { subtype: 'Owner', actor: 'tam' }),
    tie('Holding', { subtype: 'Tenant', actor: 'tam' }), tie('Staff', { actor: 'tam', locations: ['tower'] }),
  ]);
  assert.deepEqual(pairs(got.holdingsOf('tam')), [['mill', 'Owner'], ['mill', 'Tenant']]);
  assert.deepEqual(pairs(got.worksAt('tam')), [['tower', null]]);
  assert.deepEqual([got.holdingsOf('nobody'), got.worksAt('mill'), got.basesOf('tam'), got.homeOf('tam')], [[], [], [], null]);
  assert.equal(got.ties.length, 4, 'the same tie written twice is two ties and one pair');
});

test('a hidden Relation and one still proposed are read only when asked for', () => {
  const world = [tie('Home', { actor: 'mara', hidden: true }), tie('Home', { actor: 'tam', [PROPOSED_MARK]: { by: 'an AI' } })];
  const homes = (opts) => ['mara', 'tam'].map((who) => locationTies({}, world, opts).homeOf(who));
  assert.deepEqual(homes(), [null, null]);
  assert.deepEqual(homes({ hidden: true }), ['mill', null]);
  assert.deepEqual(homes({ proposed: true }), [null, 'mill']);
  assert.deepEqual(homes({ hidden: true, proposed: true }), ['mill', 'mill']);
});

test('the world\'s now is read as the API names it too', () => {
  const world = [tie('Home', { actor: 'mara', start_date: 20 })];
  assert.equal(locationTies({ time_range_current: 10 }, world).homeOf('mara'), null);
  assert.equal(locationTies({ time_range_current: 20 }, world).homeOf('mara'), 'mill');
  assert.equal(locationTies({ time_range_current: 0 }, world).homeOf('mara'), 'mill', 'a 0 is no now');
});

test('rows that are no element are passed over, and what is no world or no list is refused', () => {
  const r = tie('Home', { actor: 'constructor' });
  const got = locationTies({}, [null, 7, 'x', [], {}, { type: 3 }, r]);
  assert.equal(got.homeOf('constructor'), 'mill');
  assert.equal(got.homeOf('toString'), null);
  for (const world of [null, undefined, [], 'x']) assert.throws(() => locationTies(world, []), /locationTies: world is/);
  for (const list of [null, undefined, {}, 'x']) assert.throws(() => locationTies({}, list), /locationTies: elements is/);
  assert.deepEqual(r, tie('Home', { actor: 'constructor' }), 'nothing is written to');
});
