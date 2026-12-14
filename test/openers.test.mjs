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
const FIXTURE_SHA256 = '097c2aa3535cc283b97b6648d8fe7e0ec2b91f614999da7313c3881495cd740a';
const CASES = 144;

/** The fixture writes the surface's keys snake_case; this package spells one of them in camelCase. */
const SPELLING = { signed_in: 'signedIn' };
const spelt = (k) => SPELLING[k] ?? k;

/** A skip in the fixture's shape: its reason as `names` when it holds the case's words for that row, else as given. */
function skipAsWanted(s, want) {
  const w = want.find((x) => x.index === s.index);
  return w !== undefined && s.reason.includes(w.names) ? { id: s.id, index: s.index, names: w.names } : s;
}

/** One case's answer in the fixture's own shape: `{ expect, skips }` or `{ refuse }`. Every skip is collected through onSkip. */
function answer(doc, c) {
  const surface = Object.fromEntries(Object.entries(c.surface).map(([k, v]) => [spelt(k), v]));
  const skips = [];
  const onSkip = (s) => { skips.push(s); };
  try {
    const rows = openersFor(doc.lists[c.tools], c.kind, c.address, surface, { ...(c.options ?? {}), onSkip });
    return { expect: rows, skips: skips.map((s) => skipAsWanted(s, c.skips ?? [])) };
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
    const want = 'refuse' in c ? { refuse: c.refuse } : { expect: c.expect, skips: c.skips ?? [] };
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
  // The empty answer comes after every check: a bad tools row is left out and handed to onSkip for a held-upper element too.
  const skips = [];
  assert.deepEqual(openersFor([{ id: 'x', name: 'X', open: { needs: 'nope' } }], 'element', at(id), surface, { element: el(id.toUpperCase()), onSkip: (s) => skips.push(s) }), []);
  assert.deepEqual(skips, [{ id: 'x', index: 0, reason: 'tool x: open.needs is \'account\', \'device\' or null; got "nope"' }]);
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

test('a bad tools row with no onSkip: one console.warn per call, naming every row left out (its id, or #index) and why', (t) => {
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  const good = { id: 'heron', name: 'Heron', url: 'https://heron.example', client: null, rung: 'listed', open: { world: 'https://heron.example/{world}', element: null, needs: null } };
  const tools = [null, good, { id: 'skiff', name: 'Skiff', rung: 'listed', open: { world: 'javascript:x//{world}', element: null, needs: null } }];
  const warned = t.mock.method(console, 'warn', () => {});
  const rows = openersFor(tools, 'world', { form: 'human', world }, { audience: 'member' });
  assert.deepEqual(rows.map((r) => r.id), ['onlyworlds', 'heron']);
  assert.equal(warned.mock.callCount(), 1);
  assert.deepEqual(warned.mock.calls[0].arguments, [
    'openersFor: left out tools rows (onSkip takes them): '
    + '#0 (each tools row is an object with an id and a name); skiff (tool skiff: open.world is a javascript: link, which opens no app)',
  ]);
  // One line per call, and none for a call that leaves nothing out.
  openersFor(tools, 'world', { form: 'human', world }, { audience: 'member' });
  assert.equal(warned.mock.callCount(), 2);
  openersFor([good], 'world', { form: 'human', world }, { audience: 'member' });
  assert.equal(warned.mock.callCount(), 2);
  // With a handler the console hears nothing, and the handler hears each row once, in order, before the return.
  const heard = [];
  openersFor(tools, 'world', { form: 'human', world }, { audience: 'member' }, { onSkip: (s) => heard.push(s) });
  assert.equal(warned.mock.callCount(), 2);
  assert.deepEqual(heard.map((s) => [s.id, s.index]), [[null, 0], ['skiff', 2]]);
});

test('an onSkip that is not a function is refused by name; null or absent is no handler', (t) => {
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  for (const v of ['warn', 1, true, {}, []]) {
    assert.throws(() => openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'member' }, { onSkip: v }), (err) =>
      err instanceof TypeError && err.message.startsWith('openersFor: options.onSkip is a function'));
  }
  const warned = t.mock.method(console, 'warn', () => {});
  openersFor([null], 'world', { form: 'human', world }, { audience: 'member' }, { onSkip: null });
  assert.equal(warned.mock.callCount(), 1);
});

test('TOOLS, the baked list, leaves out no row: on a world, an element and the public page', (t) => {
  const world = '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e0f';
  const warned = t.mock.method(console, 'warn', () => {});
  const skips = [];
  const onSkip = (s) => skips.push(s);
  openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'member', signedIn: true }, { onSkip });
  openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'public' }, { onSkip });
  for (const type of ['character', 'location', 'map']) {
    openersFor(TOOLS, 'element', { form: 'human', world, type, id: '0199c3a1-7b2e-7c3d-8e4f-5a6b7c8d9e1a' }, { audience: 'member' }, { onSkip });
  }
  openersFor(TOOLS, 'world', { form: 'human', world }, { audience: 'member' });
  assert.deepEqual(skips, []);
  assert.equal(warned.mock.callCount(), 0);
});
