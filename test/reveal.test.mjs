/**
 * reveal: what a reader partway through a book has met. The rule is held by the profile's own fixture
 * (codegen/schema-dist/profiles/reveal.fixture.json); what follows it here is what that file cannot say: the elements
 * as a tool draws them, the marks, odd input, and that an answer costs a walk and no recursion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { reveal } from '../dist/index.js';

const tale = (id, parent_narrative, order, more = {}) => ({ type: 'narrative', id, name: id, parent_narrative, order, ...more });
const person = (id, more = {}) => ({ type: 'character', id, name: id, ...more });

/** A book of three chapters: Ada in the first, Bo in the second, Cy in the last; Ada and Cy are friends. */
const book = () => [
  tale('book', null, null),
  tale('c1', 'book', 1, { characters: ['ada'], protagonist: 'ada' }),
  tale('c2', 'book', 2, { characters: ['bo'], relations: ['tie'] }),
  tale('c3', 'book', 3, { characters: ['cy'] }),
  person('ada', { friends: ['cy', 'bo'], location: 'mill', description: 'She will marry Cy.' }), person('bo'), person('cy'),
  { type: 'location', id: 'mill', name: 'The mill' },
  { type: 'relation', id: 'tie', name: 'A debt', actor: 'dan', characters: ['ada'], events: ['fire'] },
];

test('the reveal profile\'s own cases: met, taken back, one person, later names and left out at every place, as sets', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../codegen/schema-dist/profiles/reveal.fixture.json', import.meta.url), 'utf8'));
  const set = (list) => [...new Set(list)].sort();
  const links = (list = []) => set(list.map(({ from, field, to }) => JSON.stringify([from, field, to])));
  const wrong = [];
  let asked = 0, silent = 0;
  for (const c of cases) {
    const read = reveal(c.elements);
    for (const want of c.want) {
      asked++;
      const got = read.at(want.at);
      if (want.no_reading) { silent++; if (got !== null) wrong.push(`${c.name}: ${want.at}`); continue; }
      try {
        assert.equal(got.at, want.at);
        assert.deepEqual(got.met, set(got.met));
        assert.deepEqual([got.met, got.taken_back, links(got.left_out)], [set(want.met), set(want.taken_back), links(want.left_out)]);
        assert.deepEqual(set(got.one.map((g) => JSON.stringify(g))), set((want.one ?? []).map((g) => JSON.stringify(set(g)))));
        const names = (o = {}) => set(Object.entries(o).map(([id, l]) => JSON.stringify([id, set(l)])));
        assert.deepEqual(names(got.called), names(want.called));
        // and the cut itself holds what it says: the met elements that are here, and no link that was left out
        assert.deepEqual(set(got.elements.map((e) => e.id)), set(c.elements.map((e) => e.id).filter((i) => want.met.includes(i))));
        for (const { from, field, to } of want.left_out ?? []) assert.ok(![got.elements.find((e) => e.id === from)[field]].flat().includes(to));
      } catch { wrong.push(`${c.name}: ${want.at}`); }
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual([cases.length, asked, silent], [89, 394, 8]);
});

test('the elements at a chapter: in the order given, a list without the links left out, a single one null, the rest as written', () => {
  const here = reveal(book()).at('c1');
  assert.deepEqual(here.elements, [
    tale('c1', 'book', 1, { characters: ['ada'], protagonist: 'ada' }), // where it stands is kept, met or not
    person('ada', { friends: [], location: null, description: 'She will marry Cy.' }),
  ]);
  assert.deepEqual(here.left_out, [{ from: 'ada', field: 'friends', to: 'bo' }, { from: 'ada', field: 'friends', to: 'cy' }, { from: 'ada', field: 'location', to: 'mill' }]);
  const next = reveal(book()).at('c2');
  assert.deepEqual(next.met, ['ada', 'bo', 'c1', 'c2', 'dan', 'tie']); // dan is nobody here, and is met by the tie
  assert.deepEqual(next.elements.map((e) => e.id), ['c1', 'c2', 'ada', 'bo', 'tie']);
  assert.deepEqual(next.elements[2].friends, ['bo']);
  assert.deepEqual(next.elements[4].events, []);
});

test('later names: from where the book tells them, each id its own list, and a name or a list that is no name gives none', () => {
  const named = (id, parent, name, more = {}) => tale(id, parent, null, { name, supertype: ' NAMED ', characters: ['stranger'], ...more });
  const rows = [
    tale('book', null, null), tale('c1', 'book', 1, { characters: ['stranger'] }), tale('c2', 'book', 2), tale('c3', 'book', 3),
    named('n1', 'c2', 'Wren'), named('n2', 'c3', 'Marshal Ashe', { protagonist: 'maid' }), named('n3', 'c3', 'Wren'),
    named('n4', 'c2', '  '), named('n5', 'c2', 7), named('n6', 'c2', 'Two', { objects: ['ring'] }), named('n7', 'c2', 'None', { characters: [] }),
    named('n8', 'c3', 'The Gull', { characters: [], objects: ['__proto__'] }), person('stranger'), person('maid'),
  ];
  const read = reveal(rows);
  assert.deepEqual(read.at('c1').called, {});
  assert.deepEqual(read.at('c2').called, { stranger: ['Wren'] });
  const last = read.at('c3').called;
  assert.deepEqual(Object.entries(last), [['__proto__', ['The Gull']], ['stranger', ['Marshal Ashe', 'Wren']]]);
  last.stranger.push('x');
  assert.deepEqual(read.at('c3').called.stranger, ['Marshal Ashe', 'Wren']); // an answer is the caller's own
  assert.deepEqual(reveal(rows.map((e) => (e.id === 'n1' ? { ...e, hidden: true } : e))).at('c2').called, {}); // one that is hidden tells nothing
});

test('one person under several names: from the chapter that joins them, one with the other, until the joining is taken back', () => {
  const same = (id, actor, characters, more = {}) => ({ type: 'relation', id, name: id, supertype: 'Same person', actor, characters, ...more });
  const rows = [
    tale('book', null, null), tale('c1', 'book', 1, { characters: ['priest', 'lord', 'maid'] }),
    tale('c2', 'book', 2, { relations: ['r1'] }), tale('c3', 'book', 3, { relations: ['r2', 'r3'] }), tale('c4', 'book', 4, { relations: ['r4', 'r5'] }),
    tale('back', 'c4', null, { supertype: 'Taken back', relations: ['r3'] }),
    person('priest'), person('lord'), person('count'), person('maid'), person('spy'),
    same('r1', 'abbot', ['priest']), // the abbot is nobody here, and is one with the priest
    same('r2', 'count', ['abbot', 'lord', 'count']), same('r3', 'spy', ['maid']), same('r4', null, 'maid'), same('r5', 'maid', ['cook'], { supertype: 'Sisters' }),
  ];
  const read = reveal(rows);
  assert.deepEqual(['c1', 'c2', 'c3', 'c4'].map((id) => read.at(id).one), [
    [], [['abbot', 'priest']], [['abbot', 'count', 'lord', 'priest'], ['maid', 'spy']], [['abbot', 'count', 'lord', 'priest']],
  ]);
  // an empty actor names nobody, so two joinings that leave it empty do not meet in it
  assert.deepEqual(reveal(rows.map((r) => (r.id === 'r1' || r.id === 'r3' ? { ...r, actor: '', characters: [...r.characters, `${r.id}-other`] } : r))).at('c3').one,
    [['abbot', 'count', 'lord'], ['maid', 'r3-other'], ['priest', 'r1-other']]);
  assert.deepEqual(reveal(rows.map((r) => (r.id === 'r2' ? { ...r, hidden: true } : r))).at('c3').one, [['abbot', 'priest'], ['maid', 'spy']]); // met, and not here to be read
});

test('what carries the hidden mark or is still proposed is read when asked for, a room element never', () => {
  const rows = [...book(), tale('h', 'book', 0, { characters: ['hal'], hidden: true }), tale('p', 'book', 0, { characters: ['pia'], x_review_proposed: { by: 'ada' } }),
    tale('m', 'book', 0, { supertype: 'Message', x_room_of: 'ada', characters: ['mo'] })];
  const met = (opts) => reveal(rows, opts).at('c1').met;
  assert.deepEqual(met(), ['ada', 'c1']);
  assert.deepEqual(met(null), ['ada', 'c1']);
  assert.deepEqual(met({ hidden: true }), ['ada', 'c1', 'h', 'hal']);
  assert.deepEqual(met({ proposed: true }), ['ada', 'c1', 'p', 'pia']);
  assert.deepEqual(met({ hidden: true, proposed: true }), ['ada', 'c1', 'h', 'hal', 'p', 'pia']);
  assert.equal(reveal(rows).at('h'), null);
});

test('odd input: rows that are no elements are passed over, of two rows with one id the last is read, and a wrong argument is refused', () => {
  const read = reveal([null, 3, 'x', [], {}, { type: 'narrative' }, tale('a', null, null, { characters: ['old'] }), tale('a', null, null, { characters: ['', null, 7, 'new'], events: 'one', objects: {} })]);
  assert.deepEqual(read.at('a').met, ['a', 'new', 'one']);
  assert.equal(reveal([tale('a', null, null), tale('a', null, null, { hidden: true })]).at('a'), null);
  assert.equal(read.at('nobody'), null);
  assert.throws(() => reveal(null), TypeError);
  assert.throws(() => read.at(''), TypeError);
  assert.throws(() => read.at(undefined), TypeError);
});

test('an order past the whole numbers JSON can say exactly is missing', () => {
  const at = (order) => reveal([tale('b', null, null), tale('x', 'b', order), tale('y', 'b', Number.MAX_SAFE_INTEGER)]).at('y').met;
  assert.deepEqual(at(Number.MAX_SAFE_INTEGER - 1), ['x', 'y']);
  assert.deepEqual(at(-Number.MAX_SAFE_INTEGER), ['x', 'y']);
  assert.deepEqual(at(-(2 ** 53)), ['y']);
});

test('the elements given are never written, and changing an answer changes no later one', () => {
  const rows = book();
  const before = JSON.stringify(rows);
  const read = reveal(rows);
  const first = JSON.stringify(read.at('c1'));
  const got = read.at('c1');
  got.met.push('x'); got.left_out.pop(); got.elements[1].friends.push('x'); got.elements[0].characters.push('x'); got.elements[1].name = 'x'; got.elements.pop();
  assert.equal(JSON.stringify(read.at('c1')), first);
  assert.equal(JSON.stringify(rows), before);
});

test('a chain of 20,000 Narratives is read without recursion, at its top, at its foot and as a loop', () => {
  const n = 20_000;
  const chain = (first) => Array.from({ length: n }, (_, i) => tale(`n${i}`, i ? `n${i - 1}` : first, 1));
  const read = reveal(chain(null));
  assert.equal(read.at('n0').met.length, n);
  assert.deepEqual(read.at(`n${n - 1}`).met, [`n${n - 1}`]);
  assert.equal(reveal(chain(`n${n - 1}`)).at('n7'), null);
});
