/**
 * readOwHref: a link mark's href read whole, an element address inside this world or null, with the id and the lens as
 * written, and, given `has`, the id it names among those `has` holds. Taken with its first reader's cases (every prose
 * case of the vendored address fixture whose address is read, and its href rows) and the five href forms a preview and a
 * served page once drew apart. Runs against the compiled public bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as sdk from '../dist/index.js';

const { readOwHref, readOwLinkAt } = sdk;
const E = '01a1d4ef-0000-7000-8000-000000000084';
const L = 'cccccccc-0000-7000-8000-00000000000c';
const FIXTURE = fileURLToPath(new URL('../codegen/schema-dist/profiles/address.fixture.json', import.meta.url));
const prose = JSON.parse(readFileSync(FIXTURE, 'utf8')).cases.filter(c => c.kind === 'prose' && c.expect.address !== null);
const inWorld = r => r.form === 'text' && r.world === null && r.type !== null && r.id !== null;

test('every address the fixture reads in prose: an element address inside this world is read, every other is null', () => {
  assert.ok(prose.length >= 40, `only ${prose.length} prose cases with an address`);
  let read = 0;
  for (const c of prose) {
    const r = c.expect.reading;
    const link = readOwHref(c.expect.address);
    if (!inWorld(r)) {
      assert.equal(link, null, c.name);
      continue;
    }
    read++;
    assert.deepEqual({ type: link.type, id: link.id, lens: link.lens, moment: link.moment },
      { type: r.type, id: r.id, lens: r.lens, moment: r.moment }, c.name);
    assert.equal(link.idAsWritten.toLowerCase(), r.id, c.name);
    if (r.lens !== null) assert.equal(link.lensAsWritten.toLowerCase(), r.lens, c.name);
    else assert.equal(link.lensAsWritten, null, c.name);
  }
  assert.ok(read > 0 && read < prose.length, `${read} of ${prose.length} read: both sides of the rule must be met`);
});

test('the answer is exactly six keys without has, seven with it', () => {
  assert.deepEqual(Object.keys(readOwHref(`ow://object/${E}`)).sort(),
    ['id', 'idAsWritten', 'lens', 'lensAsWritten', 'moment', 'type']);
  assert.deepEqual(Object.keys(readOwHref(`ow://object/${E}`, () => false)).sort(),
    ['heldId', 'id', 'idAsWritten', 'lens', 'lensAsWritten', 'moment', 'type']);
});

test('an href with anything before or after the address, or not a string, is null', () => {
  assert.equal(readOwHref(`ow://object/${E}.`), null);
  assert.equal(readOwHref(` ow://object/${E}`), null);
  assert.equal(readOwHref(`ow://object/${E} `), null);
  assert.equal(readOwHref(`ow://object/${E}#x`), null);
  assert.equal(readOwHref(`ow://object/${E}?lens=${L}&x=1`), null);
  for (const v of [null, undefined, 3, {}, [`ow://object/${E}`]]) assert.equal(readOwHref(v), null);
  assert.equal(readOwHref(''), null);
  assert.equal(readOwHref('ow://'), null);
});

test('the five forms: an id in capitals and a moment are read; OW://, a type word in capitals and a hand id are null', () => {
  const upper = E.toUpperCase();
  assert.deepEqual(readOwHref(`ow://character/${upper}`),
    { type: 'character', id: E, idAsWritten: upper, moment: null, lens: null, lensAsWritten: null });
  assert.deepEqual(readOwHref(`ow://character/${E}@3`),
    { type: 'character', id: E, idAsWritten: E, moment: 3, lens: null, lensAsWritten: null });
  assert.equal(readOwHref(`OW://character/${E}`), null);
  assert.equal(readOwHref(`ow://Character/${E}`), null);
  assert.equal(readOwHref('ow://character/wren-the-traitor'), null);
});

test('the lens and the id as written, both in capitals, beside a moment', () => {
  const link = readOwHref(`ow://event/${E.toUpperCase()}@-12?lens=${L.toUpperCase()}`);
  assert.deepEqual(link, { type: 'event', id: E, idAsWritten: E.toUpperCase(), moment: -12, lens: L, lensAsWritten: L.toUpperCase() });
});

test('the other forms of an address are null: across worlds, a world by itself, the site\'s', () => {
  const W = '0193a1c2-7d3e-7f00-8a11-3c5e7b9d2f40';
  assert.notEqual(readOwLinkAt(`ow://${W}/object/${E}`, 0), null);
  assert.equal(readOwHref(`ow://${W}/object/${E}`), null);
  assert.equal(readOwHref(`ow://${W}`), null);
  assert.equal(readOwHref(`https://www.onlyworlds.com/w/${W}/object/${E}`), null);
});

test('has: the id as written first, then lowercase when the two differ, and nothing else is asked', () => {
  const upper = E.toUpperCase();
  const calls = [];
  const ask = held => id => { calls.push(id); return held.includes(id); };

  assert.equal(readOwHref(`ow://object/${upper}`, ask([upper, E])).heldId, upper);
  assert.deepEqual(calls.splice(0), [upper]);
  assert.equal(readOwHref(`ow://object/${upper}`, ask([E])).heldId, E);
  assert.deepEqual(calls.splice(0), [upper, E]);
  assert.equal(readOwHref(`ow://object/${upper}`, ask([])).heldId, null);
  assert.deepEqual(calls.splice(0), [upper, E]);
  // An id written lowercase is asked once: its reading is itself.
  assert.equal(readOwHref(`ow://object/${E}`, ask([])).heldId, null);
  assert.deepEqual(calls.splice(0), [E]);
  // A lens is never looked up, and an href that reads nothing asks nothing.
  assert.equal(readOwHref(`ow://object/${E}?lens=${L}`, ask([L])).heldId, null);
  assert.deepEqual(calls.splice(0), [E]);
  assert.equal(readOwHref(`ow://Object/${E}`, ask([E])), null);
  assert.deepEqual(calls, []);
});

test('has that is given and is not a function is a TypeError; undefined is no has', () => {
  assert.throws(() => readOwHref(`ow://object/${E}`, 'x'), TypeError);
  assert.throws(() => readOwHref(`ow://object/${E}`, null), TypeError);
  assert.equal('heldId' in readOwHref(`ow://object/${E}`, undefined), false);
});
