/**
 * Field labels: the house rule (sentence case, acronyms kept; 2026-10-20),
 * seeded from Atlas's humanizeFieldName as of 1.59.1. Runs against dist.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ELEMENT_TYPES, FIELD_ACRONYMS, FIELD_SCHEMA, fieldDescription, fieldLabel } from '../dist/index.js';

test('fieldLabel: sentence case, acronyms kept wherever they fall', () => {
  assert.equal(fieldLabel('birth_date'), 'Birth date');
  assert.equal(fieldLabel('image_url'), 'Image URL');
  assert.equal(fieldLabel('url'), 'URL');
  assert.equal(fieldLabel('id_card'), 'ID card');
  assert.equal(fieldLabel('time_range_current'), 'Time range current');
  assert.equal(fieldLabel('name'), 'Name');
  assert.equal(fieldLabel('Mixed_CASE_Name'), 'Mixed CASE name');
  assert.equal(fieldLabel(''), '');
  assert.equal(fieldLabel('_x'), ' x');
  assert.equal(fieldLabel('\u{10428}b_\u{10428}b'), '\u{10400}b \u{10428}b'); // a letter of two code units
});

test('fieldLabel keeps a word written all in capitals', () => {
  assert.equal(fieldLabel('STR'), 'STR');
  assert.equal(fieldLabel('max_HP'), 'Max HP');
  assert.equal(fieldLabel('STR2_bonus'), 'STR2 bonus');
  assert.equal(fieldLabel('plan_B'), 'Plan B');
  assert.equal(fieldLabel('Strength'), 'Strength');
});

test('fieldLabel takes the name as given: an extension prefix is the caller\'s to drop', () => {
  assert.equal(fieldLabel('x_mood'), 'X mood');
  assert.equal(fieldLabel('mood'), 'Mood');
});

test('FIELD_ACRONYMS is frozen and lowercase', () => {
  assert.ok(Object.isFrozen(FIELD_ACRONYMS));
  for (const a of FIELD_ACRONYMS) assert.equal(a, a.toLowerCase());
});

test('every schema field has a label that starts with a capital and holds no underscore', () => {
  let n = 0;
  for (const fields of Object.values(FIELD_SCHEMA)) {
    for (const name of Object.keys(fields)) {
      const label = fieldLabel(name);
      assert.match(label, /^[A-Z]/, name);
      assert.ok(!label.includes('_'), name);
      n++;
    }
  }
  assert.ok(n > 300, `only ${n} fields walked`);
});
// The standard's own sentences, read from the vendored distribution, never typed here.
const SCHEMA = JSON.parse(readFileSync(new URL('../codegen/schema-dist/schema.json', import.meta.url), 'utf8'));
const descOf = (fields, name) => fields.find((f) => f.name === name)?.desc;

test("fieldDescription: a type's own field gives the schema's sentence as written", () => {
  const want = descOf(SCHEMA.types.character, 'birthplace');
  assert.equal(typeof want, 'string');
  assert.equal(fieldDescription('character', 'birthplace'), want);
});

test('fieldDescription: a base field on every one of the 22 types', () => {
  const want = descOf(SCHEMA.base, 'name');
  assert.equal(ELEMENT_TYPES.length, 22);
  for (const type of ELEMENT_TYPES) assert.equal(fieldDescription(type, 'name'), want, type);
});

test("fieldDescription: the World's fields under 'world'", () => {
  assert.equal(fieldDescription('world', 'time_basic_unit'), descOf(SCHEMA.world, 'time_basic_unit'));
  assert.equal(fieldDescription('world', 'name'), descOf(SCHEMA.world, 'name'));
  assert.notEqual(fieldDescription('world', 'name'), fieldDescription('character', 'name'));
  assert.equal(fieldDescription('world', 'supertype'), undefined);
});

test("fieldDescription: both halves of a Pin's element link, and the link's own name", () => {
  const element = SCHEMA.types.pin.find((f) => f.kind === 'generic');
  assert.equal(element.name, 'element');
  assert.equal(fieldDescription('pin', 'element'), element.desc);
  assert.equal(fieldDescription('pin', element.type_key), `${element.desc} (type discriminator half of the generic link)`);
  assert.equal(fieldDescription('pin', element.id_key), `${element.desc} (UUID half of the generic link)`);
  assert.equal(fieldDescription('marker', 'element_type'), undefined);
});

test('fieldDescription: an unknown field or type gives undefined, never a throw', () => {
  for (const field of ['x_mood', 'atlas_pinned', 'mood', '', 'constructor', '__proto__', 'toString']) {
    assert.equal(fieldDescription('character', field), undefined, field);
    assert.equal(fieldDescription('world', field), undefined, field);
  }
  for (const type of ['dragon', 'Character', '', 'constructor', '__proto__', 'base', 'types']) {
    assert.equal(fieldDescription(type, 'name'), undefined, type);
  }
});

test('fieldDescription: every field FIELD_SCHEMA lists for every type has a sentence', () => {
  let listed = 0;
  let described = 0;
  const without = [];
  for (const [type, fields] of Object.entries(FIELD_SCHEMA)) {
    for (const field of Object.keys(fields)) {
      listed++;
      const d = fieldDescription(type, field);
      if (typeof d === 'string' && d.length > 0) described++;
      else without.push(`${type}.${field}`);
    }
  }
  assert.equal(described, listed, `FIELD_SCHEMA lists ${listed} fields, ${described} have a description; without: ${without.join(', ')}`);
  assert.ok(listed > 300, `only ${listed} fields walked`);
});
