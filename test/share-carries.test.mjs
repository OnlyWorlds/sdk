/**
 * What a share carries (folder format §4.8): the second file of an id, and the files under `media/`. A share is a
 * world file made to hand to somebody else, `writeWorldFile(files, top, { includeHidden: false })`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readWorldFile, writeWorldFile } from '../dist/index.js';
import { folderFetch } from '../dist/folder.js';

// The same bytes as the Python package's tests/fixtures/share-carries.cases.json (both suites hold its sha256).
const FIXTURE = readFileSync(new URL('./fixtures/share-carries.cases.json', import.meta.url));
const FIXTURE_SHA256 = '3fef0ad9539799e05c848e512dcb588391030a75cb72e57ba3d5f714eef1417b';
const CASES = JSON.parse(FIXTURE.toString('utf8')).cases;

const WORLD = { id: 'w1', name: 'W' };
const PNG = { raw: 'PNG' };
const isMedia = (p) => p.startsWith('media/');
/** The case's files that are no part of a share: those in a tool's own dot-folder (`true`), which a copy carries, or the others. */
const outside = (c, tool) => (c.outside ?? []).filter((p) => /^\.[^/]*\//.test(p) === tool);

/** A folder's files: each value the JSON in the file, or its text under `raw`. */
const made = (files) => Object.entries({ 'world.json': WORLD, ...files }).map(([path, v]) => {
  const raw = v !== null && typeof v === 'object' && Object.keys(v).join() === 'raw';
  return { path, data: new TextEncoder().encode(raw ? v.raw : JSON.stringify(v)) };
});

/** What a share of the files carries, and what its report says. */
function shared(files) {
  const reports = [];
  const bytes = writeWorldFile(files, 'w', { includeHidden: false, report: (r) => reports.push(r) });
  assert.equal(reports.length, 1);
  return { bytes, carries: readWorldFile(bytes).files.map((f) => f.path).sort(), report: reports[0] };
}
const leftOut = (files) => shared(made(files)).report.mediaLeftOut;

test('the shared cases are the same bytes in both packages', () => {
  assert.equal(createHash('sha256').update(FIXTURE).digest('hex'), FIXTURE_SHA256);
  assert.equal(CASES.length, 40);
});

for (const c of CASES) {
  test(`a share: ${c.name}`, () => {
    const files = made(c.files);
    const { bytes, carries, report } = shared(files);
    assert.deepEqual(carries, c.carries);
    assert.deepEqual(report, {
      hiddenLeftOut: c.hidden.length,
      authorFieldsLeftOut: 0,
      unreadLeftOut: c.left_out.filter((p) => !isMedia(p)).length,
      unreadPaths: c.left_out.filter((p) => !isMedia(p)),
      mediaLeftOut: c.left_out.filter(isMedia),
      toolFilesLeftOut: outside(c, true),
    });
    assert.deepEqual(shared([...files].reverse()).bytes, bytes, 'whatever order the files are handed over in');
  });

  test(`a copy carries every file: ${c.name}`, () => {
    const files = made(c.files);
    const reports = [];
    const back = readWorldFile(writeWorldFile(files, 'w', { report: (r) => reports.push(r) })).files;
    const bytesOf = (list) => new Map(list.map((f) => [f.path, new Uint8Array(f.data)]));
    assert.deepEqual(bytesOf(back), bytesOf(files.filter((f) => !outside(c, false).includes(f.path))), 'a dot-folder handed over among them');
    assert.deepEqual([reports[0].mediaLeftOut, reports[0].toolFilesLeftOut], [[], []]);
  });
}

test('a dot-folder under records/ is its producer\'s and travels, byte for byte, unless the records are private', () => {
  const deep = ['records/.cache/a.json', 'records/lab/.cache/b/c.json', 'records/lab/.undo/d.json'];
  const never = ['elements/.cache/e.json', 'elements/character/.trash/e.json', 'media/.thumbs/f.png', 'spatial/pin/.old/g.json'];
  const kept = ['records/lab/.cursor', 'records/lab/r.json', 'world.json'];
  const hidden = { id: 'h', hidden: true };
  const files = made({
    ...Object.fromEntries([...never, ...[...deep].reverse(), ...kept.slice(0, 2)].map((p) => [p, hidden])),
    '.\u{1f600}/z.json': PNG, '.\uff21/y.json': PNG, '.atlas/.deep/x.json': PNG,
  });
  const { carries, report } = shared(files);
  assert.deepEqual(carries, [...deep, ...kept].sort());
  for (const f of readWorldFile(shared(files).bytes).files) assert.deepEqual(new Uint8Array(f.data), files.find((g) => g.path === f.path).data, f.path);
  const manifest = { path: 'records/RECORDS.json', data: new TextEncoder().encode(JSON.stringify([{ producer: 'lab', path: 'records/lab', private: true }])) };
  assert.deepEqual(shared([...files, manifest]).carries, ['records/.cache/a.json', 'records/RECORDS.json', 'world.json']);
  // In code point order: U+FF21 before U+1F600, which UTF-16 units sort the other way.
  const top = ['.atlas/.deep/x.json', '.\uff21/y.json', '.\u{1f600}/z.json'];
  assert.deepEqual(report.toolFilesLeftOut, top);
  assert.deepEqual([report.hiddenLeftOut, report.unreadPaths, report.mediaLeftOut], [0, [], []]);
  const copy = readWorldFile(writeWorldFile(files, 'w')).files.map((f) => f.path).sort();
  assert.deepEqual(copy, [...top, ...deep, ...kept].sort());
});

test('of an id in several files the one the folder reader serves travels', async () => {
  const files = made({
    'spatial/pin/a.json': { id: 'x', name: 'The old layout again' },
    'spatial/map/a.json': { id: 'x', name: 'The old layout' },
    'elements/zone/a.json': { id: 'x', name: 'Another type' },
    'elements/pin/z.json': { id: 'x', name: 'Served' },
  });
  const reads = [];
  await folderFetch(files, { onRead: (r) => reads.push(r) })('http://x/api/v2/health/');
  const served = reads[0].served.map((s) => s.path);
  const { carries, report } = shared(files);
  assert.deepEqual(carries, [...served, 'world.json']);
  assert.equal(report.hiddenLeftOut, 0);
  assert.deepEqual(report.unreadPaths, ['elements/zone/a.json', 'spatial/map/a.json', 'spatial/pin/a.json']);
});

test('only a Map has a picture by its id, by the type the reader gives it', () => {
  const [note, picture] = ['media/m1/base-image/p.meta.json', 'media/m1/base-image/p.png'];
  const body = { id: 'm1', name: 'M', image_media_id: 'p' };
  const pair = { [note]: { id: 'p', filename: 'p.png' }, [picture]: PNG };
  assert.deepEqual(leftOut({ 'elements/pin/m.json': body, ...pair }), [note, picture]);
  assert.deepEqual(leftOut({ 'elements/pin/m.json': { ...body, type: 'map' }, ...pair }), [], 'a declared type counts first');
  assert.deepEqual(leftOut({ 'elements/map/m.json': { ...body, type: 'pin' }, ...pair }), [note, picture]);
  assert.deepEqual(leftOut({ 'spatial/map/m.json': body, ...pair }), []);
  assert.deepEqual(leftOut({ 'world.json': { ...WORLD, image_media_id: 'p' }, ...pair }), [note, picture]);
});

test('a picture id that is no text, or another, names nothing', () => {
  const [note, picture] = ['media/p.meta.json', 'media/p.png'];
  for (const held of [null, '', 7, true, ['p'], { p: 'p' }, 'P', 'q', '__proto__']) {
    const files = { 'elements/map/m.json': { id: 'm1', name: 'M', image_media_id: held }, [note]: { id: 'p', filename: 'p.png' }, [picture]: PNG };
    assert.deepEqual(leftOut(files), [note, picture], JSON.stringify(held));
  }
});

test('a note that names no picture beside it stays out', () => {
  const beside = ['media/m/a..b.png', 'media/m/p.meta.json', 'media/m/p.png', 'media/m/sub/p.png', 'media/p.png'];
  const all = Object.fromEntries(beside.map((p) => [p, PNG]));
  for (const filename of ['', '.', '..', 'gone.png', 'P.PNG', 'sub/p.png', 'sub\\p.png', '../p.png', 'a..b.png', null, ['p.png']]) {
    const files = { 'elements/map/m.json': { id: 'm1', name: 'M', image_media_id: 'p' }, ...all, 'media/m/p.meta.json': { id: 'p', filename } };
    assert.deepEqual(leftOut(files), beside, JSON.stringify(filename));
  }
});

test('what names a file under media/: any string of an element, as deep as it stands, beside other text or paths', () => {
  const names = ['a', 'a.png', 'a.png.webp', '100%.png', '50%25.png', 'b c.png', 'é.png', 'd/e.png', 'f.png', 'media/g.png',
    'key.png', 'M.png', 'none.png', 'record.png'];
  const { carries, report } = shared(made({
    'elements/character/b.json': {
      id: 'b',
      name: 'B',
      description: 'media/a.png, media/100%.png media/50%25.png',
      x_tool: { deep: [{ is: ['https://example.org/media%2Fb%20c.png?x=%FF%'] }], 'media/key.png': 1 },
      image_url: 'media/%C3%A9.png|media/d/e.pngmedia/f.png',
      story: 'media/media/g.png media/m.png MEDIA/none.png',
    },
    'records/tool/r.json': { image: 'media/record.png' },
    ...Object.fromEntries(names.map((n) => [`media/${n}`, PNG])),
  }));
  assert.deepEqual(report.mediaLeftOut, ['media/M.png', 'media/a', 'media/a.png.webp', 'media/key.png', 'media/none.png', 'media/record.png']);
  assert.ok(carries.includes('records/tool/r.json'));
});

test('the longest path at a place is the one named', () => {
  const paths = ['media/ab', 'media/abc-z', 'media/abcd', 'media/b'];
  const named = (...texts) => {
    const out = leftOut({
      ...Object.fromEntries(texts.map((t, n) => [`elements/character/${n}.json`, { id: `e${n}`, name: t }])),
      ...Object.fromEntries(paths.map((p) => [p, PNG])),
    });
    return paths.filter((p) => !out.includes(p));
  };
  assert.deepEqual(named('media/abd'), ['media/ab']);
  assert.deepEqual(named('x media/abcd'), ['media/abcd']);
  assert.deepEqual(named('media/abcd media/abd'), ['media/ab', 'media/abcd'], 'one named before, near by');
  assert.deepEqual(named('media/abcd media/ab'), ['media/ab', 'media/abcd'], 'each place names its own');
  assert.deepEqual(named('media/xyz', 'media', 'medi', '', 'Media/b'), []);
});

/** How many String methods one share calls: `many` elements, each with a path in it, `many` files. No clock in it. */
function steps(many) {
  const files = { 'world.json': WORLD };
  for (let n = 0; n < many; n++) {
    files[`elements/character/${n}.json`] = { id: `e${n}`, name: 'E', description: `A long one. ![](media/a%20page/picture%20${n}.png)` };
    files[`media/a page/picture ${n}.png`] = PNG;
  }
  const given = made(files);
  const real = Object.getOwnPropertyDescriptors(String.prototype);
  let calls = 0;
  const reports = [];
  try {
    for (const key of ['indexOf', 'includes', 'startsWith', 'slice', 'search', 'match', 'replace']) {
      const method = real[key].value;
      Object.defineProperty(String.prototype, key, { ...real[key], value: function (...args) { calls++; return method.apply(this, args); } });
    }
    writeWorldFile(given, 'w', { includeHidden: false, report: (r) => reports.push(r) });
  } finally {
    Object.defineProperties(String.prototype, real);
  }
  assert.deepEqual(reports[0].mediaLeftOut, []);
  return calls;
}

test('the search does not grow with elements times files', () => {
  // Four times the elements and four times the files: four times the work, where each text held against each file is 16.
  const [few, more] = [steps(100), steps(400)];
  assert.ok(few > 100 && more < 6 * few, `${few} calls, then ${more}`);
});
