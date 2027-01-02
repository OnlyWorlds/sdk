/**
 * What a page loads holds no lookbehind. Safari before 16.4 can't read one, and it isn't the one call that fails there:
 * the whole file does not load. `./convert` keeps two (its HTML reader follows Python's, character by character), and the
 * search of `./folder` builds one when it is asked; both are named here, so a new one is a decision.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../dist/${name}`, import.meta.url), 'utf8');
/** An entry and every chunk it imports, whole. */
function graph(entry, seen = new Map()) {
  if (seen.has(entry)) return seen;
  const code = read(entry);
  seen.set(entry, code);
  for (const [, next] of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) graph(next, seen);
  return seen;
}
const lookbehinds = (entry) => [...graph(entry)].flatMap(([name, code]) => [...code.matchAll(/\(\?<[=!]/g)].map(() => name)).length;

test('what a page loads holds no lookbehind', () => {
  assert.ok(graph('index.js').size > 3, 'the entry\'s own chunks are read too');
  for (const entry of ['index.js', 'text.js', 'text.global.js', 'world-file.global.js', 'waymark.js', 'waymark-card.js', 'signin.js', 'calendar.js']) assert.equal(lookbehinds(entry), 0, entry);
  assert.equal(lookbehinds('convert.js'), 2);
  assert.equal(lookbehinds('folder.js'), 1);
});
