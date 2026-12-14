/**
 * The Open with menu's rows: openersFor on every case of test/fixtures/openers.fixture.json, the same
 * bytes as the Python package's tests/fixtures/openers.fixture.json (both suites hold its sha256), every
 * expected row written by hand. Then TOOLS, the baked tools list, through the same function. Runs
 * against the compiled bundle (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openersFor, parseOwLink, OwAddressError, TOOLS } from '../dist/index.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/openers.fixture.json', import.meta.url));
const FIXTURE_SHA256 = 'd210a3c0f716355972a0071cfb4ff8d775a4ac4dc2cffd3e4cd1ee0c587c797f';
const CASES = 140;

/** The fixture writes the surface's keys snake_case; this package spells one of them in camelCase. */
const SPELLING = { signed_in: 'signedIn' };
const spelt = (k) => SPELLING[k] ?? k;

/** One case's answer in the fixture's own shape: `{ expect }` or `{ refuse }`. */
function answer(doc, c) {
  const surface = Object.fromEntries(Object.entries(c.surface).map(([k, v]) => [spelt(k), v]));
  try {
    return { expect: 'options' in c ? openersFor(doc.lists[c.tools], c.kind, c.address, surface, c.options) : openersFor(doc.lists[c.tools], c.kind, c.address, surface) };
  } catch (err) {
    if (err instanceof OwAddressError) return { refuse: { error: 'address', reason: err.reason } };
    if (err instanceof TypeError && 'refuse' in c && c.refuse.error === 'type') {
      const names = spelt(c.refuse.names);
      // This package's own words for a key it does not take; any other refusal is of a value.
      const kind = err.message.includes(`unknown option '${names}'`) ? 'unknown_key' : 'bad_value';
      return { refuse: err.message.includes(names) ? { error: 'type', names: c.refuse.names, kind } : { error: 'type', message: err.message } };
    }
    return { threw: String(err) };
  }
}

test('openersFor answers every case of the shared fixture (the Python package runs the same file)', () => {
  const bytes = readFileSync(FIXTURE);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), FIXTURE_SHA256);
  const doc = JSON.parse(bytes.toString('utf8'));
  const wrong = [];
  for (const c of doc.cases) {
    assert.ok(c.tools in doc.lists, `${c.name}: no list ${c.tools}`);
    const want = 'refuse' in c ? { refuse: c.refuse } : { expect: c.expect };
    const got = answer(doc, c);
    try { assert.deepEqual(got, want); } catch { wrong.push(`${c.name}: gave ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
  }
  for (const line of wrong) console.log(line);
  assert.deepEqual(wrong, []);
  assert.equal(doc.cases.length, CASES);
});

test('a reading from parseOwLink gives the same rows as the plain address', () => {
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  const element = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e1a';
  const link = `https://www.onlyworlds.com/w/${world}/character/${element}@3?lens=${element}`;
  const plain = { form: 'text', world, type: 'character', id: element };
  const surface = { audience: 'member', signedIn: false };
  assert.deepEqual(openersFor(TOOLS, 'element', parseOwLink(link), surface), openersFor(TOOLS, 'element', plain, surface));
});

test('the element is matched as written against the address read in lowercase (the same-id rule, serial 122)', () => {
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  const id = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e1a';
  const surface = { audience: 'member', signedIn: true };
  const at = (aid) => ({ form: 'text', world, type: 'location', id: aid });
  const el = (eid) => ({ id: eid, type: 'location', name: 'The element' });
  // An address is a door: its id in either case names the lowercase id.
  assert.deepEqual(openersFor(TOOLS, 'element', at(id.toUpperCase()), surface, { element: el(id) }), openersFor(TOOLS, 'element', at(id), surface, { element: el(id) }));
  // The element's own id is read as written: held in upper case no address can name it, so the menu has no rows
  // (serial 123's release; a surface still draws its mark), and that is no refusal.
  for (const aid of [id, id.toUpperCase()]) {
    assert.deepEqual(openersFor(TOOLS, 'element', at(aid), surface, { element: el(id.toUpperCase()) }), []);
  }
  // An id that differs by more than case is the caller's mistake, and still refused.
  assert.throws(() => openersFor(TOOLS, 'element', at(id), surface, { element: el(id.replace('1a', '1b')) }), /its id differs/);
  // The empty answer comes after every check: a bad tools row is refused for a held-upper element too.
  assert.throws(() => openersFor([{ id: 'x', name: 'X', open: { needs: 'nope' } }], 'element', at(id), surface, { element: el(id.toUpperCase()) }), /open\.needs/);
});

test('TOOLS, the baked list, gives the site\'s row and then each listed tool with a door, in the list\'s order', () => {
  assert.ok(TOOLS.length >= 1);
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  const member = openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'member', signedIn: true });
  // A row whose open.worlds names worlds opens only on those (the listing's optional key; Windrose's row since 4.253.0).
  const opensOn = (t, w) => !Array.isArray(t.open.worlds) || t.open.worlds.includes(w);
  const offered = TOOLS.filter((t) => t.rung === 'listed' && t.open && t.open.world && opensOn(t, world));
  assert.deepEqual(member.map((r) => r.id), ['onlyworlds', ...offered.map((t) => t.id)]);
  assert.equal(member[0].href, `https://www.onlyworlds.com/w/${world}`);
  for (const r of member.slice(1)) assert.ok(r.href.startsWith('https://') && r.href.includes(world) && !r.href.includes('{'), r.href);
  const open = openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'public' });
  // The public: a tool that needs the device is not there; one that needs an account says so.
  assert.deepEqual(open.map((r) => r.id), ['onlyworlds', ...offered.filter((t) => t.open.needs !== 'device').map((t) => t.id)]);
  for (const r of open.slice(1)) assert.equal(r.state, ((o) => o.needs === 'account' && o.opens_public !== true)(offered.find((t) => t.id === r.id).open) ? 'Needs an account' : null, r.id);
  // On one of its own worlds, a row limited by open.worlds is offered.
  for (const t of TOOLS.filter((t) => t.rung === 'listed' && t.open && t.open.world && Array.isArray(t.open.worlds))) {
    const own = openersFor(TOOLS, 'world', { form: 'human', world: t.open.worlds[0] }, { audience: 'member', signedIn: true });
    assert.ok(own.some((r) => r.id === t.id), `${t.id} is offered on its own world`);
  }
});
