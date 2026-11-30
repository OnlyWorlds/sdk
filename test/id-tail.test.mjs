/**
 * An element file's id tail is the last 8 code points of its id (folder spec §3.2), never UTF-16 units: an id with
 * a character above U+FFFF in its tail, or at the cut, names its file as the Python package names it, and no name
 * holds half a character; dashes are kept unless the cut begins with one or holds two. The cases are the schema
 * distribution's fixtures/folder-writer/id-tail.cases.json, vendored in codegen/schema-dist/, which the Python package
 * runs too: each is one element of type character written alone, at exactly the path given. Runs against the built
 * package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { worldFolderFiles } from '../dist/convert.js';

const bytes = readFileSync(new URL('../codegen/schema-dist/fixtures/folder-writer/id-tail.cases.json', import.meta.url));
const CASES_SHA256 = '9684866ecf54bbf19901bc8579cc4b05f0b5bf3e1bbeb5036b609edfeb7bf06c';
const cases = JSON.parse(bytes.toString('utf8'));

const pathsOf = (id, name) =>
  worldFolderFiles({ id: 'w-1', name: 'W' }, { character: [{ id, name }] })
    .map((f) => f.path)
    .filter((p) => p.startsWith('elements/'));

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), CASES_SHA256);
  assert.equal(cases.version, 1);
  assert.equal(cases.written.length, 9);
});

test('every id is written at the path its case gives, and no name holds half a character', () => {
  // String.prototype.isWellFormed is Node 20's; the package runs on 18 too.
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  const missed = [];
  for (const c of cases.written) {
    const got = pathsOf(c.id, c.name);
    if (got.length !== 1 || got[0] !== c.path || lone.test(got[0])) missed.push(`${JSON.stringify(c.id)}: ${JSON.stringify(got)}`);
  }
  assert.deepEqual(missed, []);
});
