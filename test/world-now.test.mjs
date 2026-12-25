/**
 * The world's now (the calendar profile, serial 174): `worldNow(world)` on every `world_now_cases` row of the vendored
 * fixture, and the lens and graph readers through it. Runs against the compiled public bundle (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveLens, worldGraph, worldNow } from '../dist/index.js';
import { worldNow as fromCalendar } from '../dist/calendar.js';

const CASES = JSON.parse(readFileSync(new URL('../codegen/schema-dist/profiles/calendar.fixture.json', import.meta.url), 'utf8')).world_now_cases;

test('every case of the world\'s now answers as written, from both entries', () => {
  const wrong = [];
  for (const c of CASES) for (const read of [worldNow, fromCalendar]) {
    const got = read(c.world);
    if (!Object.is(got, c.now)) wrong.push(`${c.name}: gave ${got}, the fixture says ${c.now}`);
  }
  assert.deepEqual(wrong, []);
  assert.equal(CASES.length, 16, 'serial 174 carries 16');
});

test('what the fixture cannot write: -0, NaN and Infinity say nothing, an inherited key is not the World\'s', () => {
  for (const time_current of [-0, NaN, Infinity]) assert.equal(worldNow({ time_current, time_range_current: 3 }), 3);
  assert.equal(worldNow(Object.create({ time_current: 5 })), null);
  for (const world of [null, undefined, 'x', []]) assert.throws(() => worldNow(world), /worldNow: world must be/);
});

test('a lens and a graph read a world\'s 0 as no now, under each key it can stand in, and an asked-for 0 as a date', () => {
  const elements = [{ id: 'e1', type: 'event', name: 'Old', start_date: -5 }, { id: 'e2', type: 'event', name: 'Later', start_date: 1205 }];
  const lens = { id: 'l', type: 'construct', name: 'L', supertype: 'Lens', x_lens: { types: ['event'] } };
  const kept = (world, opts) => resolveLens({ elements, ...world }, lens, { rung: 'owner' }, opts).kept.map((k) => k.id ?? k).sort();
  for (const key of ['now', 'time_current', 'time_range_current']) {
    assert.deepEqual(kept({ [key]: 0 }), ['e1', 'e2'], `${key} 0 cuts nothing`);
    assert.deepEqual(kept({ [key]: 100 }), ['e1'], `${key} 100 cuts what is after`);
  }
  assert.deepEqual(kept({ now: 0, time_range_current: 100 }), ['e1'], 'a 0 leaves the word to the next key');
  assert.deepEqual(kept({ time_current: 2000 }, { asOf: 0 }), ['e1']);
  const nodes = (world, opts) => worldGraph({ elements, ...world }, { rung: 'owner' }, { lens, ...opts }).nodes.map((n) => n.id).sort();
  assert.deepEqual(nodes({ time_current: 0 }), ['e1', 'e2']);
  assert.deepEqual(nodes({ time_current: 0 }, { asOf: 0 }), ['e1']);
});
