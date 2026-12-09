/**
 * The folder writer refuses two elements of one type whose file names, once the collision rule (folder spec §3.2) has
 * chosen them, are one name under OW-18's fold (NFC, then simple case folding) (the schema distribution's
 * fixtures/folder-writer/case-collide.cases.json, vendored in codegen/schema-dist/, which the Python package runs too;
 * both suites hold its sha256): a case-insensitive disk may
 * keep one file for both. Each refused case is a TypeError in the case's words and no file, in either input order; each
 * written case gives its paths. Runs against the built package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { worldFolderFiles } from '../dist/convert.js';

const bytes = readFileSync(new URL('../codegen/schema-dist/fixtures/folder-writer/case-collide.cases.json', import.meta.url));
const CASES_SHA256 = '8786bbafae84c16268a8f3c9127cce86fd8b8f2ece2650c50bf868768532efce';
const cases = JSON.parse(bytes.toString('utf8'));
const W = { id: 'w-1', name: 'W' };

/** A case's elements as worldFolderFiles takes them: type -> bodies, in the order given. */
function byType(elements) {
  const out = {};
  for (const { type, id, name } of elements) (out[type] ??= []).push({ id, name });
  return out;
}

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), CASES_SHA256);
  assert.equal(cases.version, 1);
  assert.equal(cases.refused.length, 21);
  assert.equal(cases.written.length, 12);
});

test('every refused pair: a TypeError in the case\'s words, and no file, in either order', () => {
  const missed = [];
  for (const c of cases.refused) {
    for (const elements of [c.elements, [...c.elements].reverse()]) {
      let files;
      let error;
      try {
        files = worldFolderFiles(W, byType(elements));
      } catch (e) {
        error = e;
      }
      if (files !== undefined || !(error instanceof TypeError) || error.message !== c.message) {
        missed.push(`${elements.map((e) => JSON.stringify(e.id)).join(', ')}: ${files ? `${files.length} files` : error?.message}`);
      }
    }
  }
  assert.deepEqual(missed, []);
});

test('every written pair: its files, at their paths, in either order', () => {
  for (const c of cases.written) {
    for (const elements of [c.elements, [...c.elements].reverse()]) {
      const files = worldFolderFiles(W, byType(elements));
      assert.deepEqual(files.map((f) => f.path), [...c.paths, 'world.json'], JSON.stringify(elements));
    }
  }
});

test('a pair among other elements is refused, and an earlier type\'s files are not returned', () => {
  const elements = {
    ability: [{ id: 'a-1', name: 'Fly' }],
    character: [{ id: 'c-1', name: 'Ann' }, { id: 'Ab1', name: '' }, { id: 'c-2', name: 'Cy' }, { id: 'ab1', name: '' }],
  };
  assert.throws(() => worldFolderFiles(W, elements), (e) => e instanceof TypeError && e.message === cases.refused[0].message);
});
