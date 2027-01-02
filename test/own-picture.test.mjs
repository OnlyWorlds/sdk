/**
 * `ownPictures` of `@onlyworlds/sdk/folder`: which file of a world folder an `image_url` means. Runs against the built
 * package, as a tool gets it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readWorldFile, writeWorldFile } from '../dist/index.js';
import { ownPictures } from '../dist/folder.js';

const ONE = 'media/th\u00e9.png'; // the accent as one sign
const TWO = 'media/the\u0301.png'; // and as two
const WEB = 'https://example.com/media/mara.png';

// The schema distribution's own cases, vendored at the pin: small folders, and what each image_url in them names.
const { cases: SHARED } = JSON.parse(readFileSync(new URL('../codegen/schema-dist/fixtures/folder-reader/element-picture.cases.json', import.meta.url), 'utf8'));

test('the distribution\'s cases are all here', () => assert.equal(SHARED.length, 17));

for (const c of SHARED) {
  test(`the distribution's case: ${c.name}`, () => {
    const pictureOf = ownPictures(Object.keys(c.files));
    const shown = Object.entries(c.files).filter(([path, v]) => !path.startsWith('media/') && 'image_url' in v).map(([path, v]) => [path === 'world.json' ? 'world' : v.id, v.image_url]);
    const isPath = ([, url]) => url.startsWith('media/');
    assert.deepEqual(Object.fromEntries(shown.filter(isPath).map(([who, url]) => [who, pictureOf(url)])), c.names);
    assert.deepEqual(shown.filter((s) => !isPath(s)).map(([who]) => who).sort(), [...c.as_before].sort());
    for (const [, url] of shown.filter((s) => !isPath(s))) assert.equal(pictureOf(url), null);
  });
}

test('the file a value names', () => {
  for (const [files, value, named] of [
    [['media/mara.png'], 'media/mara.png', 'media/mara.png'],
    [['media/by the sea/a b.png'], 'media/by%20the%20sea/a%20b.png', 'media/by the sea/a b.png'],
    [['media/a b.png', 'media/a%20b.png'], 'media/a%20b.png', 'media/a%20b.png'], // as written comes first
    [['media/a%20b.png'], 'media/a%2520b.png', 'media/a%20b.png'], // decoded once
    [['media/a b.png'], 'media/a%2520b.png', null],
    [['media/50% off.png'], 'media/50%%20off.png', 'media/50% off.png'],
    [['media/mara.png'], 'media/Mara.png', null], // letter case counts
    [['media/mara.png'], 'media/gone.png', null],
    [['media/mara.png'], 'media/mara.png?v=2', null],
    [['media/letter.txt'], 'media/letter.txt', 'media/letter.txt'], // what it holds is not asked
    [[TWO], ONE, TWO],
    [[ONE], TWO, ONE],
    [[TWO], 'media/th%C3%A9.png', TWO],
    [[ONE, TWO], TWO, TWO], // its own before one that is only alike
    [['media/a\u0323\u0307.png', 'media/a\u0307\u0323.png'], 'media/\u1ea1\u0307.png', null], // two alike, and it is neither
    [[ONE], 'media/th%E9.png', null], // no UTF-8
    [['media/th\ufffd.png'], 'media/th%E9.png', null], // and not the sign that stands for none
    [['media/mara.png'], 'media/', null],
    [['media/mara.png'], 'media//mara.png', null],
    [['media/mara.png'], 'media/./mara.png', null],
    [['media/mara.png'], 'media/x/../mara.png', null],
    [['media/mara.png'], 'media/x/%2e%2E/mara.png', null],
    [['media/x\\mara.png'], 'media/x%5Cmara.png', null],
    [['media/mara.png', 'mara.png'], 'mara.png', null],
    [['media/mara.png'], '/media/mara.png', null],
    [['media/mara.png'], WEB, null],
    [['media/mara.png'], undefined, null],
    [['media/mara.png'], null, null],
    [['media/mara.png'], ['media/mara.png'], null],
    [[], 'media/mara.png', null],
  ]) assert.equal(ownPictures(files)(value), named, `${JSON.stringify(value)} among ${JSON.stringify(files)}`);
});

test('with a world file, as its comment shows it', () => {
  const text = (v) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));
  const element = { id: 'a', name: 'Mara', image_url: 'media/mara%20voss.png' };
  const bytes = writeWorldFile([
    { path: 'world.json', data: text({ id: 'w', name: 'W', image_url: WEB }) },
    { path: 'elements/character/a.json', data: text(element) },
    { path: 'media/mara voss.png', data: text('a picture') },
  ], 'w');
  const { files } = readWorldFile(bytes);
  const path = ownPictures(files.map((f) => f.path))(element.image_url);
  assert.equal(path, 'media/mara voss.png');
  assert.equal(new TextDecoder().decode(files.find((f) => f.path === path)?.data), 'a picture');
});

test('any list of paths will do, and it is read once', () => {
  const files = new Map([['media/mara.png', 1]]);
  const pictureOf = ownPictures(files.keys());
  files.clear();
  assert.equal(pictureOf('media/mara.png'), 'media/mara.png');
  assert.equal(pictureOf('media/mara.png'), 'media/mara.png');
});

test('anything but a list of paths is an error that says what to hand over', () => {
  for (const wrong of ['media/mara.png', undefined, null, 5, {}, [{ path: 'media/mara.png' }], ['media/mara.png', 5]]) {
    assert.throws(() => ownPictures(wrong), (e) => e instanceof TypeError && /files\.map/.test(e.message), JSON.stringify(wrong));
  }
});
