/**
 * A name that is not well-formed Unicode, one that holds half of a surrogate pair, is refused by the archive's name
 * check (folder spec 4.7, ruled after serial 150): no archive can carry it, and written out as UTF-8 it becomes
 * another name. The folder writer's id check follows with no word of its own, since it asks the name check of
 * `<id>.json`. The same words as the Python package's tests/test_lone_surrogate.py. Runs against the built package.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { elementIdFault, fileNameFault } from '../dist/folder.js';
import { worldFolderFiles } from '../dist/convert.js';
import { writeWorldFile, OwWorldFileError } from '../dist/index.js';

const HIGH = String.fromCharCode(0xd800);
const LOW = String.fromCharCode(0xdc00);
const FFFD = String.fromCharCode(0xfffd);
const WHY = 'is not well-formed Unicode: it holds half of a surrogate pair';
const W = { id: 'w-1', name: 'W' };
const elementPaths = (id) => worldFolderFiles(W, { character: [{ id, name: '' }] }).map((f) => f.path).filter((p) => p.startsWith('elements/'));

test('the name check refuses half of a surrogate pair, either half, anywhere in the name', () => {
  for (const name of [`abc${HIGH}.json`, `abc${LOW}.json`, `${LOW}${HIGH}.json`, `a${HIGH}b.json`]) {
    assert.equal(fileNameFault(name), WHY, JSON.stringify(name));
  }
});

test('a whole pair is one character, and passes', () => {
  const pair = String.fromCodePoint(0x1f600);
  assert.equal(fileNameFault(`abc${pair}.json`), null);
  assert.deepEqual(elementPaths(`abc${pair}`), [`elements/character/abc${pair}.json`]);
});

test('the id check follows the name check: abc and a lone high surrogate is refused, abc and U+FFFD is written', () => {
  assert.equal(elementIdFault(`abc${HIGH}`), `as ${JSON.stringify(`abc${HIGH}.json`)} it ${WHY}`);
  assert.throws(() => elementPaths(`abc${HIGH}`), (err) => err instanceof TypeError && err.message.includes(WHY) && err.message.includes(JSON.stringify(`abc${HIGH}`)));
  assert.equal(elementIdFault(`abc${FFFD}`), null);
  assert.deepEqual(elementPaths(`abc${FFFD}`), [`elements/character/abc${FFFD}.json`]);
});

test('the packer refuses a path that is not well formed, so it never writes the pair as two entries of one name', () => {
  const enc = (s) => new TextEncoder().encode(s);
  const files = [
    { path: 'world.json', data: enc('{"id": "w-1", "name": "W"}\n') },
    { path: `elements/character/abc${HIGH}.json`, data: enc(`{"id": ${JSON.stringify(`abc${HIGH}`)}}\n`) },
    { path: `elements/character/abc${FFFD}.json`, data: enc(`{"id": ${JSON.stringify(`abc${FFFD}`)}}\n`) },
  ];
  assert.throws(() => writeWorldFile(files, 'w'), (err) => err instanceof OwWorldFileError && err.reason === 'name' && err.message.includes(WHY));
});
