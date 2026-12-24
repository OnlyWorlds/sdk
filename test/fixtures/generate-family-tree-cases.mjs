/**
 * Writes test/fixtures/family-tree.cases.json: the cases familyTree is held to here and family_tree is held to in the
 * Python package (the same bytes in both repositories; each test pins the file's sha256).
 *
 * Every want is written by hand below. No answer here comes from the reader.
 * Run: node test/fixtures/generate-family-tree-cases.mjs  (then move both tests' sha256).
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FULLWIDTH_TILDE = String.fromCodePoint(0xff5e); // one UTF-16 unit, above every surrogate
const DRAGON = String.fromCodePoint(0x1f409); // after the tilde by code point, before it by UTF-16 unit

const person = (id, more = {}) => ({ type: 'character', id, name: `Person ${id}`, ...more });
const people = (...ids) => ids.map((id) => person(id));
const kin = (id, subtype, actor, characters, more = {}) => ({ type: 'relation', id, name: `Relation ${id}`, supertype: 'Kinship', subtype, actor, characters, ...more });
const parent = (id, actor, children, more) => kin(id, 'Parent', actor, children, more);
const marriage = (id, spouses, more) => kin(id, 'Marriage', null, spouses, more);

// the answer's rows, each written out in the reader's key order
const row = (id, relations, known = true) => ({ id, known, relations });
const union = (partner, marriages, children, known = partner !== null) => ({ partner, known, marriages, children });
const sibling = (id, shared, half, known = true) => ({ id, known, shared, half });
const family = (id, { known = true, parents = [], unions = [], siblings = [], loop = null } = {}) => ({ id, known, parents, unions, siblings, loop });

const HOUSE = [
  ...people('ada', 'bo', 'cy', 'di', 'ed', 'fay'),
  parent('r1', 'ada', ['cy', 'di']), parent('r2', 'bo', ['cy', 'di']), parent('r3', 'ada', ['fay']), parent('r4', 'ed', ['fay']),
  marriage('m2', ['ed', 'ada'], { start_date: 40 }), marriage('m1', ['ada', 'bo'], { start_date: 10 }),
];
const MARKED = [
  ...people('a', 'b'), person('h', { hidden: true }), person('p', { x_review_proposed: { by: 'someone' } }),
  parent('r1', 'a', ['b'], { hidden: true }), parent('r2', 'h', ['b']), parent('r3', 'p', ['b'], { x_review_proposed: { by: 'someone' } }),
];

const cases = [
  {
    name: 'one person, one step each way: marriages in time order with the children of each, siblings whole and half',
    elements: HOUSE,
    want: {
      of: [
        family('ada', { unions: [union('bo', ['m1'], [row('cy', ['r1']), row('di', ['r1'])]), union('ed', ['m2'], [row('fay', ['r3'])])] }),
        family('cy', { parents: [row('ada', ['r1']), row('bo', ['r2'])], siblings: [sibling('di', ['ada', 'bo'], false), sibling('fay', ['ada'], true)] }),
        family('fay', { parents: [row('ada', ['r3']), row('ed', ['r4'])], siblings: [sibling('cy', ['ada'], true), sibling('di', ['ada'], true)] }),
      ],
      unread: [],
    },
  },
  {
    name: 'a parent recorded with no name, and one the reader is not served',
    elements: [...people('ada', 'cy', 'di', 'gil'), parent('r1', 'ada', ['cy']), parent('r2', null, ['cy', 'di']), parent('r3', 'ghost', ['gil'])],
    want: {
      of: [
        family('ada', { unions: [union(null, [], [row('cy', ['r1'])])] }),
        family('cy', { parents: [row('ada', ['r1']), row(null, ['r2'], false)], siblings: [sibling('di', [null], null)] }),
        family('di', { parents: [row(null, ['r2'], false)], siblings: [sibling('cy', [null], null)] }),
        family('gil', { parents: [row('ghost', ['r3'], false)] }),
        family('ghost', { known: false, unions: [union(null, [], [row('gil', ['r3'])])] }),
      ],
      unread: [],
    },
  },
  {
    name: 'two Relations with no actor are two unnamed parents, never one',
    elements: [...people('a', 'b'), parent('r1', null, ['a']), parent('r2', null, ['b'])],
    want: { of: [family('a', { parents: [row(null, ['r1'], false)] }), family('b', { parents: [row(null, ['r2'], false)] })], unread: [] },
  },
  {
    name: 'half is null when the two share one parent and either has no other parent named',
    elements: [...people('a', 'x', 'y', 'p'), parent('r1', 'p', ['a', 'x']), parent('r2', 'y', ['a'])],
    want: {
      of: [
        family('a', { parents: [row('p', ['r1']), row('y', ['r2'])], siblings: [sibling('x', ['p'], null)] }),
        family('x', { parents: [row('p', ['r1'])], siblings: [sibling('a', ['p'], null)] }),
      ],
      unread: [],
    },
  },
  {
    name: 'half through a parent nobody named: the one shared parent is not named, and each has another who is',
    elements: [...people('a', 'x', 'p', 'q'), parent('r1', null, ['a', 'x']), parent('r2', 'p', ['a']), parent('r3', 'q', ['x'])],
    want: {
      of: [
        family('a', { parents: [row(null, ['r1'], false), row('p', ['r2'])], siblings: [sibling('x', [null], true)] }),
        family('x', { parents: [row(null, ['r1'], false), row('q', ['r3'])], siblings: [sibling('a', [null], true)] }),
      ],
      unread: [],
    },
  },
  {
    name: 'half is null when one of them has a parent nobody named beside: it may be the other parent of the other',
    elements: [...people('a', 'x', 'p', 'q', 's'), parent('r1', 'p', ['a', 'x']), parent('r2', 'q', ['a']), parent('r3', 's', ['x']), parent('r4', null, ['x'])],
    want: {
      of: [
        family('a', { parents: [row('p', ['r1']), row('q', ['r2'])], siblings: [sibling('x', ['p'], null)] }),
        family('x', { parents: [row('p', ['r1']), row('s', ['r3']), row(null, ['r4'], false)], siblings: [sibling('a', ['p'], null)] }),
      ],
      unread: [],
    },
  },
  {
    name: 'a loop is shown by its shortest line; a descendant outside it has none',
    elements: [...people('a', 'b', 'c', 'd'), parent('r1', 'b', ['a']), parent('r2', 'a', ['b']), parent('r3', 'c', ['a']), parent('r4', 'b', ['c']), parent('r5', 'a', ['d'])],
    want: {
      of: [
        family('c', { parents: [row('b', ['r4'])], unions: [union('b', [], [row('a', ['r3'])])], siblings: [sibling('a', ['b'], null)], loop: ['c', 'b', 'a'] }),
        family('d', { parents: [row('a', ['r5'])], siblings: [sibling('b', ['a'], null)] }),
      ],
      unread: [],
    },
  },
  {
    name: 'an actor named among the children is their parent, never their own child',
    elements: [...people('a', 'b'), parent('r1', 'a', ['a', 'b']), parent('r2', 'a', ['a'])],
    want: {
      of: [family('a', { unions: [union(null, [], [row('b', ['r1'])])] }), family('b', { parents: [row('a', ['r1'])] })],
      unread: [{ relation: 'r2', reason: 'no_children' }],
    },
  },
  {
    name: 'a marriage counts its actor with its characters; one that names another number of people is listed, not guessed',
    elements: [
      ...people('a', 'b', 'c'), kin('m1', 'Marriage', 'a', ['b']), kin('m2', 'Marriage', 'a', ['a', 'b']),
      marriage('m3', ['a', 'b', 'c']), marriage('m4', ['a', 'a']), parent('p', 'a', []),
    ],
    want: {
      of: [family('a', { unions: [union('b', ['m1', 'm2'], [])] }), family('b', { unions: [union('a', ['m1', 'm2'], [])] }), family('c')],
      unread: [{ relation: 'm3', reason: 'many_people' }, { relation: 'm4', reason: 'one_person' }, { relation: 'p', reason: 'no_children' }],
    },
  },
  {
    name: 'dated marriages first, a start of 0 a date like any other; a start that is no number is no date; the unnamed partner last',
    elements: [
      ...people('a', 'b', 'c', 'd', 'e'), marriage('m1', ['a', 'b'], { start_date: '5' }), marriage('m2', ['a', 'c'], { start_date: 0 }),
      marriage('m3', ['a', 'e'], { start_date: -3 }), parent('r', 'a', ['d']),
    ],
    want: { of: [family('a', { unions: [union('e', ['m3'], []), union('c', ['m2'], []), union('b', ['m1'], []), union(null, [], [row('d', ['r'])])] })], unread: [] },
  },
  {
    name: 'two marriages of one pair are one union, placed by the earlier date',
    elements: [...people('a', 'b', 'c'), marriage('m1', ['a', 'b'], { start_date: 30 }), marriage('m2', ['a', 'c'], { start_date: 20 }), marriage('m3', ['b', 'a'], { start_date: 10 })],
    want: { of: [family('a', { unions: [union('b', ['m1', 'm3'], []), union('c', ['m2'], [])] })], unread: [] },
  },
  {
    name: 'a child with three named parents stands under each of the other two',
    elements: [...people('a', 'b', 'c', 'k'), parent('r1', 'a', ['k']), parent('r2', 'c', ['k']), parent('r3', 'b', ['k'])],
    want: {
      of: [
        family('a', { unions: [union('b', [], [row('k', ['r1'])]), union('c', [], [row('k', ['r1'])])] }),
        family('k', { parents: [row('a', ['r1']), row('c', ['r2']), row('b', ['r3'])] }),
      ],
      unread: [],
    },
  },
  {
    name: 'one tie said by two Relations is one tie that names both',
    elements: [...people('a', 'k'), parent('r2', 'a', ['k']), parent('r1', 'a', ['k', 'k'])],
    want: { of: [family('a', { unions: [union(null, [], [row('k', ['r1', 'r2'])])] }), family('k', { parents: [row('a', ['r1', 'r2'])] })], unread: [] },
  },
  {
    name: 'order is by code point, never by UTF-16 unit: Relations, and partners with no date',
    elements: [
      ...people('a', DRAGON, FULLWIDTH_TILDE), marriage(`m${DRAGON}`, ['a', DRAGON]), marriage(`m${FULLWIDTH_TILDE}`, ['a', FULLWIDTH_TILDE]),
      parent(`r${DRAGON}`, 'a', []), parent(`r${FULLWIDTH_TILDE}`, 'a', []),
    ],
    want: {
      of: [family('a', { unions: [union(FULLWIDTH_TILDE, [`m${FULLWIDTH_TILDE}`], []), union(DRAGON, [`m${DRAGON}`], [])] })],
      unread: [{ relation: `r${FULLWIDTH_TILDE}`, reason: 'no_children' }, { relation: `r${DRAGON}`, reason: 'no_children' }],
    },
  },
  {
    name: 'what is hidden or still proposed is left out unless asked for: neither asked',
    elements: MARKED,
    want: { of: [family('b', { parents: [row('h', ['r2'], false)] })], unread: [] },
  },
  {
    name: 'the same elements, hidden asked for',
    elements: MARKED,
    hidden: true,
    want: { of: [family('b', { parents: [row('a', ['r1']), row('h', ['r2'])] })], unread: [] },
  },
  {
    name: 'the same elements, proposed asked for',
    elements: MARKED,
    proposed: true,
    want: { of: [family('b', { parents: [row('h', ['r2'], false), row('p', ['r3'])] })], unread: [] },
  },
  {
    name: 'a room element is never read, whatever is asked for',
    elements: [person('m', { supertype: 'Member', x_room_of: 'w' })],
    hidden: true,
    proposed: true,
    want: { of: [family('m', { known: false })], unread: [] },
  },
  {
    name: 'the words are read trimmed and without regard to case, and no other pair of words is read',
    elements: [
      ...people('a', 'b'),
      { ...parent('r1', 'a', ['b']), supertype: ' kinship ', subtype: 'PARENT' },
      kin('r2', 'Blood', 'x', ['b']), kin('r3', 'Parents', 'x', ['b']), { ...parent('r4', 'x', ['b']), supertype: 'Familial' },
      kin('r5', 'Betrothal', null, ['a', 'b', 'x']), kin('r6', null, null, ['a']), { ...parent('r7', 'x', ['b']), type: 'narrative' },
      { ...parent('r8', 'c', ['b']), type: 'Relation' }, { ...person('c'), type: 'Character' },
    ],
    want: { of: [family('b', { parents: [row('a', ['r1']), row('c', ['r8'])] })], unread: [] },
  },
  {
    name: 'rows that are no elements are passed over, and of two rows with one id the last is read',
    elements: [null, 3, 'x', [], {}, { type: 'relation' }, ...people('a', 'b'), parent('r', 'b', ['a']), parent('r', 'a', ['b', '', null, 7, 'b'])],
    want: { of: [family('b', { parents: [row('a', ['r'])] }), family('a', { unions: [union(null, [], [row('b', ['r'])])] }), family('nobody', { known: false })], unread: [] },
  },
  {
    name: 'a later row with the same id that is left out takes the earlier one with it',
    elements: [...people('a', 'b'), parent('r', 'a', ['b']), parent('r', 'a', ['b'], { hidden: true }), person('a', { hidden: true })],
    want: { of: [family('b'), family('a', { known: false })], unread: [] },
  },
];

const doc = {
  about:
    'Cases for familyTree (@onlyworlds/sdk) and family_tree (the onlyworlds Python package): the same bytes in both repositories. A case passes elements as they stand, with hidden and proposed when it holds them, and wants the whole answer of each person asked, key order included, in the order of want.of (each asks its own id), and the whole of unread. Made by test/fixtures/generate-family-tree-cases.mjs in the SDK repository; every want is written by hand there.',
  version: 1,
  cases,
};

const out = fileURLToPath(new URL('./family-tree.cases.json', import.meta.url));
writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`${out}: ${cases.length} cases, ${cases.reduce((n, c) => n + c.want.of.length, 0)} people asked`);
