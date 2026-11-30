/**
 * An element file's id tail is the last 8 code points of its id (folder spec §3.2), never UTF-16 units: an id with
 * a character above U+FFFF in its tail, or at the cut, names its file as the Python package names it, and no name
 * holds half a character; dashes are kept unless the cut begins with one or holds two. The five cases are the folder
 * spec's own (§3.2) and the same as the Python package's tests/test_id_tail.py. Runs against the built package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { worldFolderFiles } from '../dist/convert.js';

const E = String.fromCodePoint(0x1f600);
const fileOf = (id) =>
  worldFolderFiles({ id: 'w-1', name: 'W' }, { character: [{ id, name: 'Bob' }] })
    .map((f) => f.path)
    .find((p) => p.startsWith('elements/character/'));

test('a character above U+FFFF at the end of the tail counts as one', () => {
  assert.equal(fileOf(`a1234567${E}`), `elements/character/bob--1234567${E}.json`);
});

test('a character above U+FFFF at the cut is kept whole', () => {
  const path = fileOf(`a${E}1234567`);
  assert.equal(path, `elements/character/bob--${E}1234567.json`);
  // String.prototype.isWellFormed is Node 20's; the package runs on 18 too.
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  assert.ok(!lone.test(path), 'no lone surrogate in the name');
});

test('dashes are kept, unless the cut of eight begins with one or holds two: then cut from the id with none', () => {
  assert.equal(fileOf('ab-cd-ef-gh1'), 'elements/character/bob--d-ef-gh1.json');
  assert.equal(fileOf('abcd-efghijk'), 'elements/character/bob--defghijk.json');
  assert.equal(fileOf('abc--defghij'), 'elements/character/bob--cdefghij.json');
});
