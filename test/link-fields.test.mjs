/**
 * linkFields against the vendored distribution's schema.json, read here at test time rather than restated:
 * every link field of every type is listed for its own pair, nothing else is, a Pin's generic link never is,
 * and anything that is not a type slug as written gives an empty list. Runs against the compiled public bundle
 * (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ELEMENT_TYPES, linkFields } from '../dist/index.js';

const DOC = JSON.parse(readFileSync(new URL('../codegen/schema-dist/schema.json', import.meta.url), 'utf8'));
const LINKS = [];
for (const [type, fields] of Object.entries(DOC.types)) {
  for (const f of fields) {
    if (f.kind === 'single' || f.kind === 'multi') LINKS.push({ on: type, field: f.name, target: f.target, kind: `${f.kind}_link` });
  }
}

const key = (l) => `${l.on}.${l.field}->${l.target}:${l.kind}`;

test('linkFields: every link field of the schema is listed for its own pair, and nothing else is', () => {
  const listed = new Set();
  for (const a of ELEMENT_TYPES) {
    for (const b of ELEMENT_TYPES) {
      for (const l of linkFields(a, b)) {
        assert.ok(l.on === a || l.on === b, `${a}+${b} lists a field on ${l.on}`);
        assert.ok((l.on === a && l.target === b) || (l.on === b && l.target === a), `${a}+${b} lists ${key(l)}`);
        listed.add(key(l));
      }
    }
  }
  const want = new Set(LINKS.map(key));
  assert.equal(listed.size, want.size, `listed ${listed.size}, the schema has ${want.size} link fields`);
  for (const k of want) assert.ok(listed.has(k), `${k} is never listed`);
});

test('linkFields: both orders give the same fields, the first type\'s first', () => {
  const ab = linkFields('construct', 'location');
  const ba = linkFields('location', 'construct');
  assert.equal(ab.length, 9);
  assert.deepEqual(new Set(ab.map(key)), new Set(ba.map(key)));
  assert.equal(ab[0].on, 'construct');
  assert.equal(ba[0].on, 'location');
});

test('linkFields: one type twice lists each field once', () => {
  const ll = linkFields('location', 'location');
  assert.equal(ll.length, LINKS.filter((l) => l.on === 'location' && l.target === 'location').length);
  assert.equal(ll.length, 5);
  assert.equal(new Set(ll.map((l) => l.field)).size, ll.length);
});

test('linkFields: a Character and a Location share their fields in the schema\'s order', () => {
  const want = LINKS.filter((l) => (l.on === 'character' && l.target === 'location') || (l.on === 'location' && l.target === 'character'));
  assert.deepEqual(linkFields('character', 'location').map(key), want.map(key));
  assert.ok(linkFields('character', 'location').some((l) => l.field === 'birthplace'));
});

test('linkFields: a Pin\'s generic link is never listed, and no pair or a wrong slug gives an empty list', () => {
  for (const t of ELEMENT_TYPES) for (const l of linkFields('pin', t)) assert.notEqual(l.field, 'element_id');
  for (const t of ELEMENT_TYPES) for (const l of linkFields('pin', t)) assert.notEqual(l.field, 'element_type');
  assert.deepEqual(linkFields('Character', 'location'), []);
  assert.deepEqual(linkFields('character', 'nope'), []);
  assert.deepEqual(linkFields(undefined, 'location'), []);
  const fresh = linkFields('character', 'location');
  fresh[0].field = 'changed';
  assert.notEqual(linkFields('character', 'location')[0].field, 'changed');
});
