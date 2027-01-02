// The keys of an element body that are not fields of the world, baked into the package:
// src/server-fields.generated.ts (SERVER_FIELDS, AUTHOR_FIELDS, MARKS, EXTENSION_PREFIXES) from the vendored dist's
// codegen/schema-dist/server_fields.json, the standard's own list (serial 153). An element's own fields
// are its type's fields as schema.json lists them and the keys with an extension prefix; a key the file
// lists, a server field or a mark, is never a field, whatever its prefix.
//
// It refuses to write unless the ten server fields and the three marks are exactly the names of
// WIRE_ONLY_BASE_FIELDS in codegen/generate_types.py, the list scripts/verify-wire.mjs holds to keel's
// API document: so the file, the generated types and the server cannot disagree unseen. The keys a
// tool sends back with a write (`sent_back`, serial 155) are held to the vendored lint's SENT_BACK_KEYS
// the same way, and are never a server field or a mark. The keys a door derives and adds beside a body's
// values (`derived`, serial 158: `date_labels`) are held to the lint's DERIVED_KEYS, and are none of the
// others: the API document does not serve them, so they stay off the wire check.
//
//   node codegen/server_fields.mjs            write the module
//   node codegen/server_fields.mjs --check    exit 1 if the module is stale
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SRC = new URL('./schema-dist/server_fields.json', import.meta.url);
const WIRE = new URL('./generate_types.py', import.meta.url);
const LINT = new URL('./schema-dist/walk/lint_folder.py', import.meta.url);
const OUT = new URL('../src/server-fields.generated.ts', import.meta.url);

function die(msg) {
  console.error(`server_fields: ${msg}`);
  process.exit(1);
}

const names = (list, what) => {
  if (!Array.isArray(list) || list.length === 0) die(`server_fields.json: ${what} is not a list`);
  return list.map((e) => {
    const n = typeof e === 'string' ? e : e?.name;
    if (typeof n !== 'string' || n === '') die(`server_fields.json: ${what} holds an entry with no name`);
    return n;
  });
};

function wireOnly() {
  const t = readFileSync(WIRE, 'utf8').replace(/\r\n/g, '\n');
  const i = t.indexOf('WIRE_ONLY_BASE_FIELDS = [');
  if (i < 0) die('codegen/generate_types.py holds no WIRE_ONLY_BASE_FIELDS');
  const j = t.indexOf('\n]', i);
  return [...t.slice(i, j).matchAll(/^\s+\("(\w+)"/gm)].map((m) => m[1]);
}

function lintSet(name) {
  const t = readFileSync(LINT, 'utf8').replace(/\r\n/g, '\n');
  const m = t.match(new RegExp(`^${name} = \\{([^}\\n]*)\\}$`, 'm'));
  if (!m) die(`codegen/schema-dist/walk/lint_folder.py holds no one-line ${name} set`);
  return [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]);
}
const lintSentBack = () => lintSet('SENT_BACK_KEYS');

function render() {
  const bytes = readFileSync(SRC);
  const file = JSON.parse(bytes.toString('utf8'));
  if (file.version !== 1) die(`server_fields.json: version ${JSON.stringify(file.version)}, this script reads 1`);
  const server = names(file.server_fields, 'server_fields');
  const author = names(file.server_fields.filter((e) => e?.kind === 'author'), 'server_fields of the kind author');
  const marks = names(file.marks, 'marks');
  const prefixes = file.extension_prefixes;
  if (!Array.isArray(prefixes) || prefixes.length === 0 || !prefixes.every((p) => typeof p === 'string' && /^[a-z]+_$/.test(p))) {
    die('server_fields.json: extension_prefixes is not a list of lower-case prefixes ending in _');
  }
  const listed = [...server, ...marks];
  if (new Set(listed).size !== listed.length) die('server_fields.json names one key twice');
  const sentBackOnWire = names(file.sent_back, 'sent_back');
  // The wire base types every key the server serves on an element: its fields, its marks and what a tool sends back.
  const served = [...listed, ...sentBackOnWire];
  const wire = wireOnly();
  const missing = wire.filter((n) => !served.includes(n));
  const extra = served.filter((n) => !wire.includes(n));
  if (missing.length || extra.length) {
    die(`server_fields.json and WIRE_ONLY_BASE_FIELDS disagree: not in the file ${JSON.stringify(missing)}, not on the wire list ${JSON.stringify(extra)}`);
  }
  const sentBack = names(file.sent_back, 'sent_back');
  if (new Set(sentBack).size !== sentBack.length) die('server_fields.json names one sent_back key twice');
  if (sentBack.some((n) => listed.includes(n))) die('server_fields.json lists a sent_back key as a server field or a mark');
  const lint = lintSentBack();
  if (lint.length !== sentBack.length || !lint.every((n) => sentBack.includes(n))) {
    die(`server_fields.json's sent_back ${JSON.stringify(sentBack)} is not the lint's SENT_BACK_KEYS ${JSON.stringify(lint)}`);
  }
  const derived = names(file.derived, 'derived');
  if (new Set(derived).size !== derived.length) die('server_fields.json names one derived key twice');
  if (derived.some((n) => served.includes(n))) die('server_fields.json lists a derived key as a server field, a mark or a sent_back key');
  const lintDerived = lintSet('DERIVED_KEYS');
  if (lintDerived.length !== derived.length || !lintDerived.every((n) => derived.includes(n))) {
    die(`server_fields.json's derived ${JSON.stringify(derived)} is not the lint's DERIVED_KEYS ${JSON.stringify(lintDerived)}`);
  }
  const lit = (a) => `[${a.map((s) => `'${s}'`).join(', ')}] as const`;
  return [
    '// GENERATED by codegen/server_fields.mjs from codegen/schema-dist/server_fields.json -- do not hand-edit.',
    '// Regenerate: node codegen/server_fields.mjs',
    `// server_fields.json sha256 ${createHash('sha256').update(bytes).digest('hex')}`,
    '',
    '/**',
    ' * The keys the server adds to an element body, as the standard lists them (server_fields.json): never a',
    ' * field of the world. An element\'s own fields are its type\'s fields in `FIELD_SCHEMA` and the keys that',
    ' * start with one of `EXTENSION_PREFIXES`; a key listed here or in the marks is not one, whatever its prefix.',
    ' */',
    `export const SERVER_FIELDS = ${lit(server)};`,
    '',
    '/**',
    ' * Those of them that say who wrote an element, with what, or by which way it came in (the kind `author`): a',
    ' * world file leaves them out unless asked. Module-internal.',
    ' */',
    `export const AUTHOR_FIELDS = ${lit(author)};`,
    '',
    '/** The extension prefixes: a key that starts with one, exactly as written, is a field of the world. */',
    `export const EXTENSION_PREFIXES = ${lit(prefixes)};`,
    '',
    '/** The marks a reader shows (hidden, a stub, a trimmed answer): never a field. Module-internal. */',
    `export const MARKS = ${lit(marks)};`,
    '',
    '/**',
    ' * The keys a tool keeps as it was served and sends back with a write (a left-out seal): never a field.',
    ' * Module-internal.',
    ' */',
    `export const SENT_BACK = ${lit(sentBack)};`,
    '',
    '/**',
    ' * The keys a door derives from the world and adds beside a body\'s values, as it serves it (a date\'s',
    ' * words): never a field, and a write never carries one. Module-internal.',
    ' */',
    `export const DERIVED = ${lit(derived)};`,
    '',
  ].join('\n');
}

const args = process.argv.slice(2);
if (args[0] === '--check') {
  const have = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n');
  if (have !== render()) die('src/server-fields.generated.ts is stale: run node codegen/server_fields.mjs');
  console.log('ok: src/server-fields.generated.ts matches codegen/schema-dist/server_fields.json');
} else if (args.length === 0) {
  writeFileSync(OUT, render());
  console.log('wrote src/server-fields.generated.ts from codegen/schema-dist/server_fields.json');
} else {
  die(`unknown arguments ${args.join(' ')}`);
}
