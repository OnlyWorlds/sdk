/**
 * familyTree: parents, marriages, children and siblings from the family ties convention's Relations. The cases are
 * written by hand; the shared ones (test/fixtures/family-tree.cases.json) are the same bytes in the Python package. The
 * last test holds the reader to a second, slower one written apart from it, on made families.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { familyTree } from '../dist/index.js';

const person = (id, more = {}) => ({ type: 'character', id, name: id.toUpperCase(), ...more });
const kin = (id, subtype, actor, characters, more = {}) => ({ type: 'relation', id, name: id, supertype: 'Kinship', subtype, actor, characters, ...more });
const parent = (id, actor, children, more) => kin(id, 'Parent', actor, children, more);
const marriage = (id, people, more) => kin(id, 'Marriage', null, people, more);
const ids = (list) => list.map((p) => p.id);

/** Ada and Bo have Cy and Di; Ada and Ed (married later) have Fay. */
const house = () => [
  ...['ada', 'bo', 'cy', 'di', 'ed', 'fay'].map((i) => person(i)),
  parent('r1', 'ada', ['cy', 'di']), parent('r2', 'bo', ['cy', 'di']), parent('r3', 'ada', ['fay']), parent('r4', 'ed', ['fay']),
  marriage('m2', ['ed', 'ada'], { start_date: 40 }), marriage('m1', ['ada', 'bo'], { start_date: 10 }),
];

const CASES = new URL('./fixtures/family-tree.cases.json', import.meta.url);
const CASES_SHA256 = '932088823c6bf9d820fd185708cbb759929467f743cc147ea3bec6c1e5323178';

test('every shared case: the whole answer, key order included', () => {
  const bytes = readFileSync(CASES);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), CASES_SHA256);
  const { cases } = JSON.parse(bytes.toString('utf8'));
  assert.equal(cases.length, 21);
  for (const { name, elements, hidden, proposed, want } of cases) {
    const tree = familyTree(elements, { hidden, proposed });
    for (const family of want.of) assert.equal(JSON.stringify(tree.of(family.id)), JSON.stringify(family), `${name}: ${family.id}`);
    assert.equal(JSON.stringify(tree.unread), JSON.stringify(want.unread), `${name}: unread`);
  }
});

test('the family profile\'s own cases: every tie of every Character, as a set', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../codegen/schema-dist/profiles/family.fixture.json', import.meta.url), 'utf8'));
  const set = (list) => [...new Set(list)].sort();
  const wrong = [];
  let asked = 0;
  for (const c of cases) {
    const tree = familyTree(c.elements);
    for (const want of c.want) {
      asked++;
      const f = tree.of(want.character);
      const sibs = (half) => set(f.siblings.filter((s) => s.half === half).map((s) => s.id));
      const got = {
        character: f.id,
        parents: set(f.parents.filter((p) => p.id !== null).map((p) => p.id)),
        unnamed_parents: f.parents.filter((p) => p.id === null).flatMap((p) => p.relations).length,
        spouses: set(f.unions.filter((u) => u.marriages.length > 0).map((u) => u.partner)),
        children: set(f.unions.flatMap((u) => ids(u.children))),
        siblings: { whole: sibs(false), half: sibs(true), untold: sibs(null) },
      };
      const { siblings: s, ...rest } = want;
      const said = { ...rest, parents: set(rest.parents), spouses: set(rest.spouses), children: set(rest.children), siblings: { whole: set(s.whole), half: set(s.half), untold: set(s.untold) } };
      try { assert.deepEqual(got, said); } catch { wrong.push(`${c.name}: ${want.character}`); }
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual([cases.length, asked], [24, 88], 'serial 172 has 24 cases and asks 88 Characters');
});

test('one person, one step each way: parents, marriages in time order with the children of each, siblings whole and half', () => {
  const tree = familyTree(house());
  assert.deepEqual(tree.of('ada'), {
    id: 'ada', known: true, parents: [], siblings: [], loop: null,
    unions: [
      { partner: 'bo', known: true, marriages: ['m1'], children: [{ id: 'cy', known: true, relations: ['r1'] }, { id: 'di', known: true, relations: ['r1'] }] },
      { partner: 'ed', known: true, marriages: ['m2'], children: [{ id: 'fay', known: true, relations: ['r3'] }] },
    ],
  });
  const cy = tree.of('cy');
  assert.deepEqual(cy.parents, [{ id: 'ada', known: true, relations: ['r1'] }, { id: 'bo', known: true, relations: ['r2'] }]);
  assert.deepEqual(cy.siblings, [
    { id: 'di', known: true, shared: ['ada', 'bo'], half: false },
    { id: 'fay', known: true, shared: ['ada'], half: true },
  ]);
  assert.deepEqual(tree.unread, []);
});

test('an unknown parent comes back as unknown: no other parent named, a Relation with no actor, and a person who is not served', () => {
  const tree = familyTree([person('ada'), person('cy'), person('di'), person('gil'),
    parent('r1', 'ada', ['cy']), parent('r2', null, ['cy', 'di']), parent('r3', 'ghost', ['gil'])]);
  // Cy's other parent is recorded without a name, so Ada's child stands under a partner who is not named
  assert.deepEqual(tree.of('ada').unions, [{ partner: null, known: false, marriages: [], children: [{ id: 'cy', known: true, relations: ['r1'] }] }]);
  assert.deepEqual(tree.of('cy').parents, [{ id: 'ada', known: true, relations: ['r1'] }, { id: null, known: false, relations: ['r2'] }]);
  // one unnamed parent in one Relation is one person: Cy and Di share them, and nobody can say if that is all they share
  assert.deepEqual(tree.of('di').siblings, [{ id: 'cy', known: true, shared: [null], half: null }]);
  assert.deepEqual(tree.of('gil').parents, [{ id: 'ghost', known: false, relations: ['r3'] }]);
  // the person who is not served is asked like any other
  assert.equal(tree.of('ghost').known, false);
  assert.deepEqual(ids(tree.of('ghost').unions[0].children), ['gil']);
  // two Relations with no actor are two unnamed parents, never one
  const two = familyTree([person('a'), person('b'), parent('r1', null, ['a']), parent('r2', null, ['b'])]);
  assert.deepEqual(two.of('a').siblings, []);
});

test('half is null when the two share one parent and either has no other parent named', () => {
  const tree = familyTree([person('a'), person('x'), person('y'), person('p'), parent('r1', 'p', ['a', 'x']), parent('r2', 'y', ['a'])]);
  assert.equal(tree.of('a').siblings[0].half, null);
  assert.equal(tree.of('x').siblings[0].half, null);
});

test('a loop is shown and ends: a man who is his own grandfather, the shortest line; a descendant outside the loop has none', () => {
  const tree = familyTree([...['a', 'b', 'c', 'd'].map((i) => person(i)),
    parent('r1', 'b', ['a']), parent('r2', 'a', ['b']), parent('r3', 'c', ['a']), parent('r4', 'b', ['c']), parent('r5', 'a', ['d'])]);
  assert.deepEqual(tree.of('a').loop, ['a', 'b']);
  assert.deepEqual(tree.of('c').loop, ['c', 'b', 'a']);
  assert.equal(tree.of('d').loop, null);
});

test('an actor named among the children is their parent, never their own child', () => {
  const tree = familyTree([person('a'), person('b'), parent('r1', 'a', ['a', 'b']), parent('r2', 'a', ['a'])]);
  assert.deepEqual(tree.of('a').parents, []);
  assert.equal(tree.of('a').loop, null);
  assert.deepEqual(ids(tree.of('b').parents), ['a']);
  assert.deepEqual(tree.unread, [{ relation: 'r2', reason: 'no_children' }]);
});

test('a marriage: the actor counts with the characters; one that names another number of people is listed, not guessed', () => {
  const tree = familyTree([person('a'), person('b'), person('c'),
    kin('m1', 'Marriage', 'a', ['b']), kin('m2', 'Marriage', 'a', ['a', 'b']), marriage('m3', ['a', 'b', 'c']), marriage('m4', ['a', 'a']), parent('p', 'a', [])]);
  assert.deepEqual(tree.of('a').unions, [{ partner: 'b', known: true, marriages: ['m1', 'm2'], children: [] }]);
  assert.deepEqual(tree.of('c').unions, []);
  assert.deepEqual(tree.unread, [{ relation: 'm3', reason: 'many_people' }, { relation: 'm4', reason: 'one_person' }, { relation: 'p', reason: 'no_children' }]);
});

test('marriages with no date come after dated ones, and the children with no other parent named come last', () => {
  const tree = familyTree([...['a', 'b', 'c', 'd'].map((i) => person(i)), marriage('m1', ['a', 'b']), marriage('m2', ['a', 'c'], { start_date: 0 }), parent('r', 'a', ['d'])]);
  assert.deepEqual(tree.of('a').unions.map((u) => u.partner), ['c', 'b', null]);
});

test('hidden and proposed ties and people are left out unless asked for; room elements always are', () => {
  const rows = [person('a'), person('b'), person('h', { hidden: true }),
    parent('r1', 'a', ['b'], { hidden: true }), parent('r2', 'h', ['b']), parent('r3', 'p', ['b'], { x_review_proposed: { by: 'someone' } }),
    person('p', { x_review_proposed: { by: 'someone' } })];
  assert.deepEqual(familyTree(rows).of('b').parents, [{ id: 'h', known: false, relations: ['r2'] }]);
  assert.deepEqual(familyTree(rows, { hidden: true }).of('b').parents.map((p) => [p.id, p.known]), [['a', true], ['h', true]]);
  assert.deepEqual(familyTree(rows, { proposed: true }).of('b').parents.map((p) => [p.id, p.known]), [['h', false], ['p', true]]);
  assert.deepEqual(familyTree(rows, null).of('b').parents.length, 1);
  const member = person('m', { supertype: 'Member', x_room_of: 'w' });
  assert.equal(familyTree([member], { hidden: true, proposed: true }).of('m').known, false);
});

test('only Kinship / Parent and Kinship / Marriage are read, trimmed and without regard to case', () => {
  const r = (id, supertype, subtype) => ({ type: 'relation', id, supertype, subtype, actor: 'a', characters: ['b'] });
  const read = (row) => familyTree([person('a'), person('b'), row]).of('b').parents.length;
  assert.equal(read(r('1', 'Kinship', 'Parent')), 1);
  assert.equal(read(r('2', ' kinship ', 'PARENT')), 1);
  assert.equal(read(r('3', 'Kinship', 'Blood')), 0);
  assert.equal(read(r('4', 'Familial', 'Parent')), 0);
  assert.equal(read(r('5', 'Kinship', 'Parents')), 0);
  assert.equal(read({ ...r('6', 'Kinship', 'Parent'), type: 'narrative' }), 0);
  // a tie of blood is no marriage either, and is not listed as one that could not be read
  const blood = familyTree([person('a'), person('b'), kin('1', 'Blood', null, ['a', 'b']), kin('2', 'Betrothal', null, ['a', 'b']), kin('3', null, null, ['a', 'b', 'c'])]);
  assert.deepEqual([blood.of('a').unions, blood.unread], [[], []]);
});

test('odd input: rows that are no elements are passed over, a repeated Relation id is read once, and a wrong argument is refused', () => {
  const tree = familyTree([null, 3, 'x', [], {}, { type: 'relation' }, person('a'), person('b'), parent('r', 'b', ['a']), parent('r', 'a', ['b', '', null, 7, 'b'])]);
  assert.deepEqual(tree.of('b').parents, [{ id: 'a', known: true, relations: ['r'] }]);
  assert.deepEqual(tree.of('a').parents, []);
  assert.deepEqual(tree.of('nobody'), { id: 'nobody', known: false, parents: [], unions: [], siblings: [], loop: null });
  assert.throws(() => familyTree(null), TypeError);
  assert.throws(() => tree.of(''), TypeError);
  assert.throws(() => tree.of(undefined), TypeError);
});

test('an answer is the caller\'s own: changing it changes no later answer, and the elements are never written', () => {
  const rows = house();
  const before = JSON.stringify(rows);
  const tree = familyTree(rows);
  const first = JSON.stringify(tree.of('ada'));
  const got = tree.of('ada');
  got.unions[0].children[0].relations.push('x'); got.unions[0].marriages.push('x'); got.unions.pop();
  tree.of('cy').parents[0].relations.push('x');
  assert.equal(JSON.stringify(tree.of('ada')), first);
  assert.deepEqual(tree.of('cy').parents[0].relations, ['r1']);
  assert.equal(JSON.stringify(rows), before);
});

test('made families, loops and strangers among them: every answer agrees with a second reader that scans the Relations for each question', () => {
  let seed = 20261222;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  let loops = 0, halves = 0;
  for (let round = 0; round < 300; round++) {
    const n = 3 + rnd(8);
    const all = Array.from({ length: n + 2 }, (_, i) => `p${i}`); // the last two are never served
    const rels = Array.from({ length: 2 + rnd(12) }, (_, i) => {
      const some = () => Array.from({ length: rnd(4) }, () => all[rnd(all.length)]);
      const pick = rnd(10);
      return pick < 7 ? parent(`r${i}`, rnd(8) === 0 ? null : all[rnd(all.length)], some()) : marriage(`r${i}`, some());
    });
    const tree = familyTree([...all.slice(0, n).map((i) => person(i)), ...rels]);
    const says = rels.filter((r) => r.subtype === 'Parent').map((r) => ({ who: r.actor ?? `?${r.id}`, kids: new Set(r.characters.filter((c) => c !== r.actor)) }));
    const parentsOf = (c) => new Set(says.filter((s) => s.kids.has(c)).map((s) => s.who));
    const named = (c) => [...parentsOf(c)].filter((p) => !p.startsWith('?'));
    for (const id of all) {
      const got = tree.of(id);
      const mine = parentsOf(id);
      assert.deepEqual(new Set(got.parents.map((p) => p.id ?? `?${p.relations[0]}`)), mine);
      const kids = all.filter((c) => parentsOf(c).has(id));
      assert.deepEqual([...new Set(got.unions.flatMap((u) => ids(u.children)))].sort(), kids.sort());
      for (const u of got.unions) for (const k of u.children) {
        const others = named(k.id).filter((p) => p !== id);
        assert.ok(u.partner === null ? others.length === 0 : others.includes(u.partner));
      }
      const wives = new Set(rels.filter((r) => r.subtype === 'Marriage').map((r) => new Set(r.characters)).filter((s) => s.size === 2 && s.has(id)).flatMap((s) => [...s].filter((p) => p !== id)));
      assert.deepEqual(new Set(got.unions.filter((u) => u.marriages.length > 0).map((u) => u.partner)), wives);
      const sibs = all.filter((s) => s !== id && [...parentsOf(s)].some((p) => mine.has(p)));
      assert.deepEqual(ids(got.siblings).sort(), sibs.sort());
      for (const s of got.siblings) {
        const both = [...parentsOf(s.id)].filter((p) => mine.has(p));
        const unsure = [...mine, ...parentsOf(s.id)].some((p) => p.startsWith('?') && !both.includes(p));
        const want = both.length > 1 ? false : mine.size > 1 && parentsOf(s.id).size > 1 && !unsure ? true : null;
        assert.equal(s.half, want);
        if (want) halves++;
      }
      let up = new Set(named(id)); let steps = 1; // the generations above, until the person is met or nobody new is
      const seen = new Set(up);
      while (up.size > 0 && !up.has(id)) { up = new Set([...up].flatMap(named).filter((p) => !seen.has(p))); for (const p of up) seen.add(p); steps++; }
      assert.equal(got.loop === null, up.size === 0);
      if (got.loop) {
        loops++;
        assert.equal(got.loop.length, steps);
        assert.equal(got.loop[0], id);
        got.loop.forEach((p, i) => assert.ok(parentsOf(p).has(got.loop[(i + 1) % got.loop.length])));
      }
    }
  }
  assert.ok(loops > 50 && halves > 50, `the made families held ${loops} loops and ${halves} half-siblings`);
});
