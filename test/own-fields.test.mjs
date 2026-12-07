/**
 * The standard's own-fields cases (the dist's fixtures/folder-reader/own-fields.cases.json, serial 153)
 * on every reader of this package that words an element's fields: the lookup card (`renderElement`, what
 * `buildAskContext` gives a model) on every case, and the draught's text on each Character case, as the
 * packet's own element. A reader may leave one of an element's own fields unshown (the card keeps
 * `atlas_` keys off); it never shows a key that is not one. A body the case serves with no `type` is
 * handed its type, as the case says a reader is. Also: the generated lists are the file's. Runs against
 * the built package.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

import { buildWorldIndex, renderElement, draughtText, SERVER_FIELDS, EXTENSION_PREFIXES, isOwnField } from '../dist/index.js';

const CASES = new URL('../codegen/schema-dist/fixtures/folder-reader/own-fields.cases.json', import.meta.url);
const FILE = new URL('../codegen/schema-dist/server_fields.json', import.meta.url);
const PACKET = new URL('./fixtures/draught-text/as-of-453/draught.json', import.meta.url);

const bytes = readFileSync(CASES);
const cases = JSON.parse(bytes.toString('utf8')).cases;
const packet = JSON.parse(readFileSync(PACKET, 'utf8'));

const cardLabel = (k) => (k.startsWith('x_') ? k.slice(2).replace(/_/g, ' ') : k);
const draughtLabel = (k) => k.replace(/_/g, ' ');
const shownOn = (lines, body, label) => Object.keys(body).filter((k) => lines.some((l) => l.startsWith(`${label(k)}:`)));

test(`own-fields cases (sha256 ${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}): no reader shows a key that is not a field`, () => {
  assert.ok(Array.isArray(cases) && cases.length > 0, 'the fixture holds no cases');
  const wrong = [];
  let shown = 0;
  let draughts = 0;
  for (const [i, c] of cases.entries()) {
    const own = new Set(c.own_fields);
    const body = { type: c.type, ...c.body };
    const index = buildWorldIndex([body]);
    const card = renderElement(index.byId.get(body.id), index).split('\n').slice(1);
    const onCard = shownOn(card, body, cardLabel);
    shown += onCard.length;
    for (const k of onCard) if (!own.has(k)) wrong.push(`case ${i + 1} (${c.name}): the card shows ${k}`);
    if (c.type === 'character') {
      draughts++;
      const d = structuredClone(packet);
      d.character.element = body;
      const text = draughtText(d).split('\n').map((l) => l.replace(/^ {2}/, ''));
      for (const k of shownOn(text, body, draughtLabel)) if (!own.has(k)) wrong.push(`case ${i + 1} (${c.name}): the draught shows ${k}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(shown > 0 && draughts > 0, `the replay saw nothing: ${shown} keys shown, ${draughts} draughts`);
});

test('SERVER_FIELDS and EXTENSION_PREFIXES are server_fields.json\'s, in its order', () => {
  const file = JSON.parse(readFileSync(FILE, 'utf8'));
  assert.deepEqual([...SERVER_FIELDS], file.server_fields.map((e) => (typeof e === 'string' ? e : e.name)));
  assert.deepEqual([...EXTENSION_PREFIXES], file.extension_prefixes);
});

test('a key sent back (server_fields.json\'s sent_back) is never on the card, a type the schema does not know included', () => {
  const file = JSON.parse(readFileSync(FILE, 'utf8'));
  const sentBack = file.sent_back.map((e) => (typeof e === 'string' ? e : e.name));
  assert.ok(sentBack.length > 0, 'the file lists no sent_back key');
  for (const type of ['character', 'spaceship']) {
    const body = { id: '0193c1d2-0000-7000-8000-000000000001', name: 'Vessel', type, x_crew: 'five' };
    for (const k of sentBack) body[k] = 'seal-v1.abc';
    const index = buildWorldIndex([body]);
    const card = renderElement(index.byId.get(body.id), index).split('\n').slice(1);
    for (const k of sentBack) {
      assert.ok(!card.some((l) => l.startsWith(`${k}:`)), `${type}: the card shows ${k}`);
      assert.equal(isOwnField(type, k), false, `${type}: isOwnField takes ${k}`);
    }
    assert.ok(card.some((l) => l.startsWith('crew:')), `${type}: the control, x_crew, is not on the card`);
  }
});

test('isOwnField takes exactly each case\'s own fields from its body, both ways', () => {
  const wrong = [];
  for (const [i, c] of cases.entries()) {
    const got = Object.keys(c.body).filter((k) => isOwnField(c.type, k));
    if (JSON.stringify(got) !== JSON.stringify(c.own_fields)) wrong.push(`case ${i + 1} (${c.name}): ${JSON.stringify(got)}, the case says ${JSON.stringify(c.own_fields)}`);
  }
  assert.deepEqual(wrong, []);
  assert.equal(isOwnField('character', 'world'), false);
  assert.equal(isOwnField('spaceship', 'name'), false);
  assert.equal(isOwnField('spaceship', 'x_crew'), true);
  assert.equal(isOwnField(7, 'name'), false);
});
