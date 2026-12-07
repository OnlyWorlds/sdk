/**
 * The folder writer's naming rules, exported from `@onlyworlds/sdk/folder` (4.226.0) for a tool that writes one
 * element at a time: `elementIdFault`, `fileNameFault`, `foldName`, `elementFileName`, `elementFileNameFullId`.
 * Each is held to the same shared case files as the writer (the schema distribution's fixtures/folder-writer/,
 * vendored in codegen/schema-dist/, whose bytes the other suites pin), so a tool built on them names and refuses as
 * `worldFolderFiles` does. Runs against the built package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { elementFileName, elementFileNameFullId, elementIdFault, fileNameFault, foldName } from '../dist/folder.js';
import { worldFolderFiles } from '../dist/convert.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../codegen/schema-dist/fixtures/folder-writer/${name}`, import.meta.url), 'utf8'));
const unsafe = read('unsafe-ids.cases.json');
const lone = read('lone-surrogate-ids.cases.json');
const collide = read('case-collide.cases.json');
const byCodePoint = (a, b) => {
  const x = [...a].map((c) => c.codePointAt(0)), y = [...b].map((c) => c.codePointAt(0));
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
};

test('elementIdFault gives each refused id the why the writer gives, and null for each written one', () => {
  for (const c of [...unsafe.refused, ...lone.refused]) assert.equal(elementIdFault(c.id), c.why, JSON.stringify(c.id));
  for (const c of unsafe.written) assert.equal(elementIdFault(c.id), null, JSON.stringify(c.id));
});

test('elementFileName gives each written case its path', () => {
  for (const c of unsafe.written) {
    assert.equal(`elements/character/${elementFileName(c.id, c.name || null)}`, c.path, JSON.stringify(c.id));
  }
});

test('the five tail cases, as the writer names them', () => {
  const E = String.fromCodePoint(0x1f600);
  const rows = [[`a1234567${E}`, `bob--1234567${E}.json`], [`a${E}1234567`, `bob--${E}1234567.json`],
    ['ab-cd-ef-gh1', 'bob--d-ef-gh1.json'], ['abcd-efghijk', 'bob--defghijk.json'], ['abc--defghij', 'bob--cdefghij.json']];
  for (const [id, name] of rows) assert.equal(elementFileName(id, 'Bob'), name, id);
});

test('every refused collision pair folds to one name, and every written pair is named by the collision rule', () => {
  for (const c of collide.refused) {
    const [a, b] = c.elements;
    const shortA = elementFileName(a.id, a.name || null), shortB = elementFileName(b.id, b.name || null);
    const fullA = elementFileNameFullId(a.id, a.name || null), fullB = elementFileNameFullId(b.id, b.name || null);
    const folds = new Set([foldName(shortA), foldName(shortB), foldName(fullA), foldName(fullB)]);
    assert.ok(folds.size < 4, `${a.id} and ${b.id}: some two of their names fold to one`);
  }
  for (const c of collide.written) {
    // The collision rule acts inside one type folder: group by type, then by the fold of the short name,
    // the lowest id by code point keeping the short name.
    const groups = new Map();
    for (const e of c.elements) {
      const key = `${e.type}\u0000${foldName(elementFileName(e.id, e.name || null))}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    const paths = [];
    for (const group of groups.values()) {
      group.sort((x, y) => byCodePoint(x.id, y.id)).forEach((e, i) => {
        const file = i === 0 ? elementFileName(e.id, e.name || null) : elementFileNameFullId(e.id, e.name || null);
        paths.push(`elements/${e.type}/${file}`);
      });
    }
    assert.deepEqual(paths.sort(byCodePoint), [...c.paths].sort(byCodePoint), JSON.stringify(c.elements.map((e) => e.id)));
  }
});

test('fileNameFault reads one name as the world file does', () => {
  assert.equal(fileNameFault('bob--1234.json'), null);
  assert.equal(fileNameFault('a?b.json'), 'holds a reserved or control character');
  assert.equal(fileNameFault('con.json'), 'is a Windows device name');
  assert.equal(fileNameFault('a.'), 'ends in a dot or a space');
  assert.equal(fileNameFault('c-\u007f.json'), 'holds a reserved or control character');
});

test('the names agree with worldFolderFiles on a world made of every written id', () => {
  const ids = unsafe.written.map((c) => ({ id: c.id, ...(c.name ? { name: c.name } : {}) }));
  const paths = worldFolderFiles({ id: 'w-1', name: 'W' }, { character: ids }).map((f) => f.path).filter((p) => p.startsWith('elements/'));
  assert.deepEqual(paths.sort(), unsafe.written.map((c) => `elements/character/${elementFileName(c.id, c.name || null)}`).sort());
});

test('a value that is not a string is a TypeError, and an absent name is no name', () => {
  assert.throws(() => elementIdFault(7), TypeError);
  assert.throws(() => fileNameFault(null), TypeError);
  assert.throws(() => foldName(undefined), TypeError);
  assert.throws(() => elementFileName('a', 7), TypeError);
  assert.equal(elementFileName('a1'), 'a1.json');
  assert.equal(elementFileNameFullId('a1', null), 'a1.json');
  assert.equal(foldName('ΣΑΣ'), foldName('σας'));
});
