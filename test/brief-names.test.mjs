/**
 * Every package name the two briefs a caller reads (AGENTS.md, README.md) put in backticks is one the
 * built package has. AGENTS.md told builders to use `V2ElementType` all through 4.x, a 3.x alias that
 * 4.0.0 removed; nothing read its names against the package.
 *
 * Reads the briefs and dist/*.d.ts as built (pretest builds). In each backticked span:
 * - a name that starts with a capital (a class, an error, a type, a constant) is exported by some entry,
 *   read from the entries' own `export { ... }` and `export type { ... }` lists;
 * - a camelCase name (a function, a method, an option key, a field of a returned type) is declared
 *   somewhere in the built declarations, comments left out.
 * Skipped by structure, never by list: lower-case words and snake_case (the wire's names, which keel owns),
 * a call's bare arguments (`removeImage(urlOrKey)`: a placeholder, not a name a caller types), a word
 * joined by a hyphen (`API-Key`, `If-None-Match`), a file name (`SCHEMA.md`, or a span that is a path
 * this repository holds, `LICENSE`), and a method before a route (`GET /world`). Named below, each with its reason, what the check would otherwise refuse.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const DIST = new URL('../dist/', import.meta.url);
const BRIEFS = ['AGENTS.md', 'README.md'];

/**
 * Named on purpose and not exported, each with its reason and how many times each brief names it. The
 * count holds the exception to the sentences it was written for: a new mention, say a line telling a
 * builder to use `V2ElementType`, fails here until a reader has looked at it.
 */
const NAMED_NOT_EXPORTED = {
  OnlyWorldsClient: { why: 'the v1 client, named as removed at 4.0.0', in: { 'AGENTS.md': 1, 'README.md': 1 } },
  V2ElementType: { why: "3.x's alias of the slug union, named as removed at 4.0.0", in: { 'AGENTS.md': 1 } },
  Charter: { why: 'a Construct supertype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Guide: { why: 'a Construct supertype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Domain: { why: 'a Construct supertype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Message: { why: 'a Narrative supertype, a string on the wire', in: { 'AGENTS.md': 1, 'README.md': 1 } },
  Note: { why: 'a Narrative supertype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Lens: { why: 'a Construct supertype, a string on the wire', in: { 'AGENTS.md': 1, 'README.md': 1 } },
  Template: { why: 'a Lens subtype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Kinship: { why: 'a Relation supertype, a string on the wire', in: { 'AGENTS.md': 1, 'README.md': 1 } },
  Parent: { why: 'a Kinship subtype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Marriage: { why: 'a Kinship subtype, a string on the wire', in: { 'AGENTS.md': 1 } },
  Blood: { why: 'a Kinship subtype, a string on the wire', in: { 'AGENTS.md': 1 } },
  OnlyWorlds: { why: 'the global the plain scripts (dist/world-file.global.js, dist/text.global.js) put their names on', in: { 'AGENTS.md': 5, 'README.md': 0 } },
};

function readDist() {
  const exported = new Set();
  const declared = new Set();
  const files = readdirSync(DIST).filter((f) => f.endsWith('.d.ts'));
  for (const f of files) {
    const text = readFileSync(new URL(f, DIST), 'utf8');
    for (const m of text.matchAll(/^export (?:type )?\{([^}]*)\};?$/gm)) {
      for (let n of m[1].split(',')) {
        n = n.trim().replace(/^type\s+/, '');
        if (n) exported.add(n.split(/\s+as\s+/).pop());
      }
    }
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const w of code.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? []) declared.add(w);
  }
  return { files, exported, declared };
}

/** Each package-shaped name in a brief's backticked spans, with the line it stands on. */
export function namesIn(md) {
  const found = [];
  md.split('\n').forEach((line, i) => {
    for (const [, raw] of line.matchAll(/`([^`]+)`/g)) {
      if (/^[\w./-]+$/.test(raw) && existsSync(new URL(raw, ROOT))) continue;
      const span = raw
        .replace(/\(([\s\w$?.,]*)\)/g, (_, args) => (/^[\s\w$?.,]*$/.test(args) ? '()' : `(${args})`))
        .replace(/\b[A-Z]+ \/\S*/g, ' ');
      for (const m of span.matchAll(/(?<![\w$.'"\/-])([A-Za-z_$][A-Za-z0-9_$]*)(?![\w$-])(?!\.(?:md|json|mjs|js|ts|ya?ml|txt|html)\b)/g)) {
        const name = m[1];
        if (/^[A-Z]/.test(name) || /^[a-z][a-z0-9]*[A-Z]/.test(name)) found.push({ name, line: i + 1 });
      }
    }
  });
  return found;
}

const dist = readDist();
const texts = Object.fromEntries(BRIEFS.map((b) => [b, readFileSync(new URL(b, ROOT), 'utf8')]));

test('the built declarations were read', () => {
  assert.ok(dist.files.length >= 6, `dist holds ${dist.files.length} .d.ts files: build first`);
  assert.ok(dist.exported.has('OwV2Client') && dist.exported.has('ElementType'), 'the export lists were not read');
  assert.ok(dist.exported.size > 400, `${dist.exported.size} exported names read`);
});

for (const brief of BRIEFS) {
  test(`${brief}: every package name in backticks is one the package has`, () => {
    const names = namesIn(texts[brief]);
    assert.ok(names.length >= 50, `${names.length} names found in ${brief}: the scan did not read it`);
    assert.ok(names.some((n) => n.name === 'OwV2Client'), `${brief} names OwV2Client and the scan did not see it`);
    const bad = names.filter(({ name }) => {
      if (name in NAMED_NOT_EXPORTED) return false;
      return /^[A-Z]/.test(name) ? !dist.exported.has(name) : !dist.declared.has(name);
    });
    assert.deepEqual(
      bad.map(({ name, line }) => `${brief}:${line} ${name}`),
      [],
      'a capitalised name no entry exports, or a camelCase name the declarations never mention',
    );
  });
}

test('each named exception is named as often as its count says, and is still not exported', () => {
  for (const [name, { why, in: counts }] of Object.entries(NAMED_NOT_EXPORTED)) {
    assert.ok(!dist.exported.has(name), `${name} (${why}) is exported now: take it off the list`);
    for (const brief of BRIEFS) {
      const n = namesIn(texts[brief]).filter((x) => x.name === name).length;
      assert.equal(n, counts[brief] ?? 0, `${brief} names ${name} (${why}) ${n} times, the list says ${counts[brief] ?? 0}: read the new or lost mention, then move the count`);
    }
  }
});
