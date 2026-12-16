/**
 * The few vitest matchers Atlas's calendar tests use, over node:test and node:assert, so
 * those tests run here as Atlas wrote them (ported in 4.20.0). A
 * matcher the port meets that is not here fails loudly, as a TypeError, never silently.
 */
import assert from 'node:assert/strict';

import { it as nodeIt } from 'node:test';

export { describe } from 'node:test';

/** node:test's `it`, with vitest's `it.each(cases)(name, fn)` (the prose-markdown port, 4.257.0): one test a case, `%j` in
 * the name the case as JSON. */
export const it = Object.assign((...args) => nodeIt(...args), {
  each: (cases) => (name, fn) => {
    for (const c of cases) nodeIt(name.replace('%j', JSON.stringify(c)), () => fn(c));
  },
});

export function expect(actual) {
  return {
    toBe: (expected) => assert.ok(Object.is(actual, expected), `expected ${String(actual)} to be ${String(expected)}`),
    toEqual: (expected) => assert.deepStrictEqual(actual, expected),
    toBeGreaterThan: (n) => assert.ok(actual > n, `expected ${actual} > ${n}`),
    toBeLessThanOrEqual: (n) => assert.ok(actual <= n, `expected ${actual} <= ${n}`),
    // The prose-markdown port (4.257.0): a string's substring and pattern, and a strict upper bound.
    toBeLessThan: (n) => assert.ok(actual < n, `expected ${actual} < ${n}`),
    toContain: (part) => assert.ok(actual.includes(part), `expected ${JSON.stringify(actual)} to contain ${JSON.stringify(part)}`),
    toMatch: (re) => assert.match(actual, re),
    not: {
      toBe: (expected) => assert.ok(!Object.is(actual, expected), `expected ${String(actual)} not to be ${String(expected)}`),
      toContain: (part) => assert.ok(!actual.includes(part), `expected ${JSON.stringify(actual)} not to contain ${JSON.stringify(part)}`),
      toMatch: (re) => assert.doesNotMatch(actual, re),
    },
  };
}
