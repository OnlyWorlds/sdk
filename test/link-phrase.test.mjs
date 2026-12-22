/**
 * linkPhrase against the vendored distribution's phrases.json and schema.json, read here at test time rather
 * than restated: every row of the file is answered as written, every other link field answers with its label,
 * and nothing that is not a link between two types answers at all. Runs against the compiled public bundle
 * (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fieldLabel, linkFields, linkPhrase, ELEMENT_TYPES } from '../dist/index.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../codegen/schema-dist/${name}`, import.meta.url), 'utf8'));
const DOC = read('schema.json');
const PHRASES = read('phrases.json').phrases;
const LINKS = [];
for (const [type, fields] of Object.entries(DOC.types)) {
  for (const f of fields) if (f.kind === 'single' || f.kind === 'multi') LINKS.push(`${type}.${f.name}`);
}

test('linkPhrase: every row of phrases.json is answered as written, from the file', () => {
  for (const [key, row] of Object.entries(PHRASES)) {
    const [type, field] = key.split('.');
    assert.deepEqual(linkPhrase(type, field), { ...row, from: 'phrases' }, key);
  }
});

test('linkPhrase: every link field of the standard has words of its own (serial 171 on)', () => {
  assert.deepEqual(LINKS.filter((key) => !Object.hasOwn(PHRASES, key)), []);
  for (const key of LINKS) assert.equal(linkPhrase(...key.split('.')).from, 'phrases', key);
});

// Holds nothing while every field has a row; a field a later serial adds without one is held here, and the
// Python package's test takes a row out to try the same rule.
test('linkPhrase: every link field the file has no row for answers with its label, side out', () => {
  let n = 0;
  for (const key of LINKS) {
    if (Object.hasOwn(PHRASES, key)) continue;
    const [type, field] = key.split('.');
    const label = fieldLabel(field);
    assert.deepEqual(linkPhrase(type, field), { out: label, back: label, side: 'out', from: 'label' }, key);
    n += 1;
  }
  assert.equal(n + Object.keys(PHRASES).length, LINKS.length, 'every link field is a row or a label');
});

test('linkPhrase: it answers for exactly the fields linkFields lists', () => {
  const listed = new Set();
  for (const a of ELEMENT_TYPES) for (const b of ELEMENT_TYPES) for (const l of linkFields(a, b)) listed.add(`${l.on}.${l.field}`);
  assert.deepEqual([...listed].sort(), [...LINKS].sort());
  for (const key of listed) {
    const [type, field] = key.split('.');
    assert.ok(linkPhrase(type, field), key);
  }
});

test('linkPhrase: nothing that is not a link between two types answers', () => {
  assert.equal(linkPhrase('character', 'name'), undefined); // a base field
  assert.equal(linkPhrase('character', 'description'), undefined);
  assert.equal(linkPhrase('pin', 'element'), undefined); // the generic link, as the wire names it
  assert.equal(linkPhrase('pin', 'element_id'), undefined); // and as the field table holds it
  assert.equal(linkPhrase('pin', 'element_type'), undefined);
  assert.equal(linkPhrase('Character', 'birthplace'), undefined); // a slug as written
  assert.equal(linkPhrase('character', 'Birthplace'), undefined);
  assert.equal(linkPhrase('character', 'x_rival'), undefined); // a custom field
  assert.equal(linkPhrase('world', 'name'), undefined);
  assert.equal(linkPhrase('character', 'toString'), undefined); // an inherited name is no field
  assert.equal(linkPhrase('constructor', 'name'), undefined);
  assert.equal(linkPhrase(undefined, 'birthplace'), undefined);
  assert.equal(linkPhrase('character', 7), undefined);
});

test('linkPhrase: each answer is a fresh object', () => {
  const a = linkPhrase('character', 'birthplace');
  a.out = 'changed';
  assert.notEqual(linkPhrase('character', 'birthplace').out, 'changed');
});
