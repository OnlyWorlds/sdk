/**
 * `@onlyworlds/sdk/convert`'s Kanka door against the Python package's (`python -m onlyworlds.kanka`): the same
 * folder byte for byte and the same report, on three real Kanka exports and one made from the first with Kanka
 * 4.0's two changes (fixtures/kanka/, the files the Python package's tests hold, the same bytes). fixtures/kanka/python-door.json is the Python door's output on each (fixtures/kanka/record-python-door.py),
 * recorded: the sha256 of every file it wrote and of its report text. The door's tables and wording are
 * src/convert/kanka.json, the same bytes as the Python package's src/onlyworlds/convert/kanka.json: both
 * packages' tests hold the one sha256 below. Runs against the built package (dist), as the other tests do.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { unzipSync, zipSync } from 'fflate';

import { convertKanka, kankaReportText, KANKA_MADE_NAMES, OwConvertError } from '../dist/convert.js';
import { objectParameters } from './options-surface.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const FIX = new URL('./fixtures/kanka/', import.meta.url);
const recorded = JSON.parse(readFileSync(new URL('python-door.json', FIX), 'utf8'));

/** The data file's sha256: the same bytes as the Python package's copy, whose test holds the same hash. */
const DATA_SHA256 = 'ac453c68f54e0d96217e08763169fee7bf53ced6b43f7b24f7054d67f3a8880e';
const EXPORTS = {
  'quay-export-world_20261023_074706.zip': 'b900ea8161fd2a32b971a53f71f208734d33d39a6a8f75f7cf9eac8adf10e5e4',
  'quay-export-world_20261024_180340.zip': '597a3b053d33d7c7db692527fa9a9b989b8240397ae0d899bed248e1a0798ae4',
  'quay-export-world_20261025_011029.zip': 'f80f00559fefe1abcd400510c2fc7623f585e1b5eef00103e1898df42d6e7574',
  'kanka-4-made.zip': '6ede34b66f2b3114292cc3678c24f3186fcc66c82ebc339d9fd6649aaac2fb65',
};

const read = (name) => new Uint8Array(readFileSync(new URL(name, FIX)));

test('the data file is the bytes the Python package reads', () => {
  assert.equal(sha(readFileSync(new URL('../src/convert/kanka.json', import.meta.url))), DATA_SHA256);
});

test('the fixtures are the real exports, and the recording covers each', () => {
  for (const [name, hash] of Object.entries(EXPORTS)) assert.equal(sha(read(name)), hash, name);
  assert.deepEqual(Object.keys(recorded.exports).sort(), Object.keys(EXPORTS).sort());
});

for (const name of Object.keys(EXPORTS)) {
  test(`${name}: every file and the report as the Python door wrote them`, () => {
    const { files, report } = convertKanka(read(name), { source: name, producer: recorded.producer });
    const want = recorded.exports[name];
    const got = Object.fromEntries(files.map((f) => [f.path, sha(f.data)]));
    assert.deepEqual(Object.keys(got), Object.keys(want.files).sort(), 'the same paths, in code point order');
    assert.deepEqual(got, want.files);
    assert.equal(sha(kankaReportText(report, 'folder')), want.report);
    assert.equal(report.total, files.length - 1, 'one file per element, and world.json');
    assert.ok(report.lines.length > 0 && !report.lines.at(-1).startsWith('Wrote'), 'the last line is kankaReportText\'s');
  });
}

test('the same export twice gives the same folder', () => {
  const a = convertKanka(read('quay-export-world_20261025_011029.zip'));
  const b = convertKanka(read('quay-export-world_20261025_011029.zip'));
  assert.deepEqual(a.files.map((f) => [f.path, sha(f.data)]), b.files.map((f) => [f.path, sha(f.data)]));
});

test('the producer line names this package and its version unless the caller names another', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const world = (opts) => JSON.parse(new TextDecoder().decode(convertKanka(read('quay-export-world_20261023_074706.zip'), opts).files.find((f) => f.path === 'world.json').data));
  assert.deepEqual(world().producer, { tool: pkg.name, version: pkg.version, input: 'kanka-export' });
  assert.ok(pkg.version, 'the version is not empty');
  // The built entry carries the version as one string, never the whole package.json.
  const built = readFileSync(new URL('../dist/convert.js', import.meta.url), 'utf8');
  assert.ok(built.includes(JSON.stringify(pkg.version)) && !built.includes('devDependencies'));
  assert.deepEqual(world({ producer: { tool: 'my-tool', version: '1.2.3' } }).producer, { tool: 'my-tool', version: '1.2.3', input: 'kanka-export' });
});

test('a time with no offset is read as UTC, so a campaign\'s and an entity\'s compare whichever carries one', () => {
  const name = 'quay-export-world_20261023_074706.zip';
  const starter = convertKanka(read(name)).report.possiblyStarter;
  assert.ok(starter.length > 0, 'the export holds starter entries to find');
  const naive = (path, holder) => {
    const files = unzipSync(read(name));
    const doc = JSON.parse(new TextDecoder().decode(files[path]));
    const row = holder ? doc[holder] : doc;
    assert.ok(row.created_at.endsWith('.000000Z'), row.created_at);
    row.created_at = row.created_at.slice(0, -'.000000Z'.length);
    files[path] = new TextEncoder().encode(JSON.stringify(doc));
    return zipSync(files);
  };
  assert.deepEqual(convertKanka(naive('campaign.json')).report.possiblyStarter, starter);
  assert.deepEqual(convertKanka(naive('characters/your-character-name_10074596.json', 'entity')).report.possiblyStarter, starter);
});

test('the report counts what the Python report counts, made names included', () => {
  const { report } = convertKanka(read('quay-export-world_20261025_011029.zip'), { source: 'x.zip' });
  assert.deepEqual(report.counts, { character: 6, institution: 1, location: 4, narrative: 7, relation: 2 });
  assert.equal(report.total, 20);
  assert.deepEqual(report.madeNames, { 'hidden-details': 2 });
  assert.deepEqual({ ...report.hidden }, { entities: 1, posts: 3, relationships: 0, traits: 0, personality: 4, attributes: 0, links: 0, details: 2 });
  assert.equal(report.uploads, 6);
  assert.equal(report.uploadsNamed, 1);
  assert.deepEqual(report.relations, [{ text: '[Friend/Mentor/Rival]', count: 1 }, { text: 'friend', count: 1 }]);
  assert.deepEqual(KANKA_MADE_NAMES.map((m) => m.kind), ['hidden-details', 'untitled-post', 'untitled-relationship', 'untitled-entity']);
  assert.equal(kankaReportText(report, null).split('\n').at(-2), 'Plan only: nothing written.');
});

test('an unknown option is refused by name before anything is read', () => {
  assert.throws(() => convertKanka(new Uint8Array(), { __unknown__: 1 }), (e) => e instanceof TypeError && /^convertKanka: unknown option '__unknown__'\. The keys are source, producer\./.test(e.message));
  assert.throws(() => convertKanka(new Uint8Array(), { producer: { tool: 'x', name: 'y' } }), (e) => e instanceof TypeError && /unknown option 'name'/.test(e.message));
  assert.throws(() => convertKanka('not bytes'), TypeError);
});

test('a mention becomes a link to its element, never from a visible text to a hidden one: the cases the Python package runs too', () => {
  const raw = readFileSync(new URL('./fixtures/kanka-mentions.cases.json', import.meta.url));
  assert.equal(sha(raw), '5bf1aea9529efce0cd9219536d31b6ef8c0a7ee134beb5d85205d4be3d1edf44');
  const doc = JSON.parse(raw.toString('utf8'));
  const zip = zipSync(Object.fromEntries(Object.entries(doc.files).map(([path, row]) => [path, new TextEncoder().encode(JSON.stringify(row))])));
  const bodies = convertKanka(zip).files.filter((f) => f.path.startsWith('elements/')).map((f) => JSON.parse(new TextDecoder().decode(f.data)));
  const at = Object.fromEntries(Object.entries(doc.elements).map(([key, id]) => [key, bodies.find((b) => b.x_kanka_entity_id === id && ['characters', 'locations'].includes(b.x_kanka_module))]));
  const filled = (v) => {
    if (Array.isArray(v)) return v.map(filled);
    if (typeof v !== 'string') return v;
    if (v.startsWith('@') && at[v.slice(1)]) return at[v.slice(1)].id;
    return v.replace(/@(\w+)@/g, (_, key) => `ow://${at[key].type}/${at[key].id}`);
  };
  for (const [name, want] of Object.entries(doc.want)) {
    const body = bodies.find((b) => b.name === name);
    for (const [key, value] of Object.entries(want)) assert.deepEqual(body[key], filled(value), `${name}: ${key}`);
  }
  const hidden = new Set(bodies.filter((b) => b.hidden).map((b) => b.id));
  assert.ok(hidden.size > 0);
  for (const b of bodies.filter((x) => !x.hidden)) {
    for (const [, id] of JSON.stringify(b).matchAll(/ow:\/\/[a-z]+\/([0-9a-f-]{36})/g)) assert.ok(!hidden.has(id), `${b.name} links a hidden element`);
  }
});

test('bytes that are not a zip, and a zip with no campaign, are refused with the Python door\'s words', () => {
  assert.throws(() => convertKanka(new TextEncoder().encode('hello'), { source: 'a.zip' }),
    (e) => e instanceof OwConvertError && e.reason === 'not_a_zip' && e.message === 'a.zip: not a zip file (File is not a zip file)');
  // An empty zip: the end of central directory record alone.
  const empty = new Uint8Array(22);
  empty.set([0x50, 0x4b, 0x05, 0x06]);
  assert.throws(() => convertKanka(empty, { source: 'b.zip' }),
    (e) => e instanceof OwConvertError && e.reason === 'not_an_export' && e.message === "b.zip: no campaign.json with an id (is it Kanka's JSON export?)");
});

// worldFolderFiles' fence is held in world-folder-files.test.mjs.
test('the convert entry\'s object parameters: the options fenced, the report and the HTML tree data', () => {
  assert.deepEqual(objectParameters('../src/convert/index.ts'), ['convertKanka#1', 'htmlTreeToMarkdown#0', 'kankaReportText#0', 'worldFolderFiles#2']);
});
