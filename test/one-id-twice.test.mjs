/**
 * The folder writer given one element id more than once (the schema distribution's
 * fixtures/folder-writer/one-id-twice.cases.json, vendored in codegen/schema-dist/, which the Python package runs too;
 * both suites hold its sha256). In one type the id is one element, as it was last given (folder spec §4): one file,
 * its body the last given, file names made among what is left. Under two or more types it is written under none of
 * them: a TypeError that names the id, and no file. Each case runs in the order it lists, never reversed: the order
 * decides a written case's answer. Runs against the built package (dist).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { worldFolderFiles } from '../dist/convert.js';

const bytes = readFileSync(new URL('../codegen/schema-dist/fixtures/folder-writer/one-id-twice.cases.json', import.meta.url));
const CASES_SHA256 = '3d1b6af84ca0314dedf217a0ef70126f1310789248967ee263c26529eaff4f98';
const cases = JSON.parse(bytes.toString('utf8'));
const W = { id: 'w-1', name: 'W' };

/** A case's elements as worldFolderFiles takes them: type -> bodies, in the order given. */
function byType(elements) {
  const out = {};
  for (const { type, id, name } of elements) (out[type] ??= []).push({ id, name });
  return out;
}

const label = (c) => c.elements.map((e) => `${e.type}:${e.id}:${e.name}`).join(', ');

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), CASES_SHA256);
  assert.equal(cases.version, 1);
  assert.equal(cases.refused.length, 3);
  assert.equal(cases.written.length, 5);
});

test('one id in one type: one file, at its path, its body the last given', () => {
  const missed = [];
  for (const c of cases.written) {
    const files = worldFolderFiles(W, byType(c.elements));
    const paths = files.map((f) => f.path);
    if (JSON.stringify(paths) !== JSON.stringify([...c.paths, 'world.json'])) {
      missed.push(`${label(c)}: ${JSON.stringify(paths)}`);
      continue;
    }
    const last = {};
    for (const e of c.elements) last[`${e.type}/${e.id}`] = e.name;
    for (const f of files.filter((x) => x.path !== 'world.json')) {
      const body = JSON.parse(new TextDecoder().decode(f.data));
      if (last[`${f.path.split('/')[1]}/${body.id}`] !== body.name) missed.push(`${label(c)}: ${f.path} holds ${body.name}`);
    }
  }
  assert.deepEqual(missed, []);
});

test('one id under two types: a TypeError naming the id, and no file', () => {
  const missed = [];
  for (const c of cases.refused) {
    let files;
    let error;
    try {
      files = worldFolderFiles(W, byType(c.elements));
    } catch (e) {
      error = e;
    }
    if (files !== undefined || !(error instanceof TypeError) || !c.ids.every((id) => error.message.includes(id))) {
      missed.push(`${label(c)}: ${files ? `${files.length} files` : error?.message}`);
    }
  }
  assert.deepEqual(missed, []);
});
