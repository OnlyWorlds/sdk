/**
 * The folder writer refuses an element id that cannot name a file (the schema distribution's
 * fixtures/folder-writer/unsafe-ids.cases.json, vendored in codegen/schema-dist/, which the Python package runs too;
 * both suites hold its sha256): one that holds
 * `/`, `\` or a control character, or is `.` or `..`, whatever the name, since `<id>.json` would leave its type
 * folder. Each refused case is a TypeError naming the type, the id as JSON text and the case's why, and no file;
 * each written case gives its path. Runs against the built package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { worldFolderFiles } from '../dist/convert.js';

const bytes = readFileSync(new URL('../codegen/schema-dist/fixtures/folder-writer/unsafe-ids.cases.json', import.meta.url));
const CASES_SHA256 = 'e7adc2d86b0b0e3ab875381c2722f3f94b2176b51ede3d3bcaf865509fc80617';
const cases = JSON.parse(bytes.toString('utf8'));
// The two ids that hold half of a surrogate pair sit in a file of their own (serial 154), so a reader in a
// language that cannot hold such a string skips that one file; JavaScript holds it, so both are run.
const loneBytes = readFileSync(new URL('../codegen/schema-dist/fixtures/folder-writer/lone-surrogate-ids.cases.json', import.meta.url));
const LONE_SHA256 = '5e087869d4a7a78e23f4a0433d2ceb5eba4f58b0e88d5670daee89cf996b1bf5';
const lone = JSON.parse(loneBytes.toString('utf8'));
const refused = [...cases.refused, ...lone.refused];
const W = { id: 'w-1', name: 'W' };

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), CASES_SHA256);
  assert.equal(cases.version, 1);
  assert.equal(cases.refused.length, 39);
  assert.equal(cases.written.length, 16);
});

test('the lone-surrogate cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(loneBytes).digest('hex'), LONE_SHA256);
  assert.equal(lone.version, 1);
  assert.equal(lone.refused.length, 2);
  assert.deepEqual(lone.written, []);
});

test('every refused id: a TypeError naming the type, the id and why, and no file', () => {
  const missed = [];
  for (const c of refused) {
    let files;
    let error;
    try {
      files = worldFolderFiles(W, { character: [{ id: 'ok-1', name: 'Fine' }, { id: c.id, name: c.name }] });
    } catch (e) {
      error = e;
    }
    const want = `worldFolderFiles: elements.character[1]: character element id ${JSON.stringify(c.id)} cannot be a file name: ${c.why}.`;
    if (files !== undefined || !(error instanceof TypeError) || error.message !== want) {
      missed.push(`${JSON.stringify(c.id)}: ${files ? `${files.length} files` : error?.message}`);
    }
  }
  assert.deepEqual(missed, []);
});

test('every written id: its file, at its path', () => {
  for (const c of cases.written) {
    const files = worldFolderFiles(W, { character: [{ id: c.id, name: c.name }] });
    assert.deepEqual(files.map((f) => f.path), [c.path, 'world.json'], JSON.stringify(c.id));
  }
});

test('a refused id under any type, and the world id names no path', () => {
  assert.throws(() => worldFolderFiles(W, { zone: [{ id: '..', name: 'Z' }] }),
    (e) => e instanceof TypeError && e.message.includes('zone element id ".." cannot be a file name: it is . or ..'));
  const files = worldFolderFiles({ id: '../w', name: 'W' }, { character: [{ id: 'c', name: 'C' }] });
  assert.deepEqual(files.map((f) => f.path), ['elements/character/c--c.json', 'world.json'], 'the world id is only world.json\'s text');
});
