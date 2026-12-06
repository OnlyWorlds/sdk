/**
 * The folder format version this package's folder writer stamps in world.json is the one the pinned
 * dist's folder lint names (`walk/lint_folder.py`'s FORMAT_VERSION), as the Python package's test_lint
 * holds its own. A re-pin that moves the format fails here until the writer moves with it. Runs against
 * the built package.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { worldFolderFiles } from '../dist/convert.js';

test('the folder writer stamps the pinned folder lint\'s FORMAT_VERSION', () => {
  const lint = readFileSync(new URL('../codegen/schema-dist/walk/lint_folder.py', import.meta.url), 'utf8');
  const m = lint.match(/^FORMAT_VERSION = "([0-9]+\.[0-9]+\.[0-9]+)"$/m);
  assert.ok(m, 'the vendored lint names no FORMAT_VERSION');
  const world = worldFolderFiles({ id: 'w-1', name: 'W' }, {}).find((f) => f.path === 'world.json');
  assert.ok(world, 'the writer wrote no world.json');
  assert.equal(JSON.parse(new TextDecoder().decode(world.data)).format_version, m[1]);
});
