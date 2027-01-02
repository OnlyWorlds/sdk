/**
 * dist/world-file.global.js, the plain script: run as a browser runs a `<script src>`, with no module loader, and
 * held to the package's own functions byte for byte. elementIdFor, the id a tool makes from its own key.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { readWorldFile, writeWorldFile } from '../dist/index.js';
import { worldFolderFiles } from '../dist/convert.js';
import { elementIdFor } from '../dist/folder.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../dist/world-file.global.js', import.meta.url), 'utf8');

/** What a page's script tag gives: the language, the encoders, and nothing of Node's. */
function page() {
  const box = vm.createContext({ TextEncoder, TextDecoder, Uint8Array });
  const before = new Set(Object.getOwnPropertyNames(vm.runInContext('globalThis', box)));
  vm.runInContext(source, box);
  return { box, added: Object.getOwnPropertyNames(vm.runInContext('globalThis', box)).filter((n) => !before.has(n)) };
}

const WORLD = { id: '0192a000-aaaa-4bbb-8ccc-000000000001', name: 'The Teld Valley' };
const id = (key) => elementIdFor(WORLD.id, key);
const ELEMENTS = {
  location: [{ id: id('place:3,2'), name: 'Oste', description: 'Sheep, and a bell.' }, { id: id('place:6,4'), name: 'Vessén', description: '' }],
  map: [{ id: id('map'), name: 'The Teld Valley', width: 800, height: 600 }],
  pin: [{ id: id('pin:3,2'), name: 'Oste', map: id('map'), element_type: 'location', element_id: id('place:3,2'), x: 100, y: 400 }],
};

test('the script puts one name on the page, and its names are these', () => {
  const { box, added } = page();
  assert.deepEqual(added, ['OnlyWorlds']);
  assert.deepEqual(vm.runInContext('Object.keys(OnlyWorlds).sort().join()', box),
    'OwWorldFileError,elementIdFor,readWorldFile,worldFolderFiles,writeWorldFile');
});

test('it is a plain script that says its version, and is small', () => {
  assert.ok(source.startsWith(`/*! @onlyworlds/sdk ${pkg.version},`), source.slice(0, 80));
  assert.doesNotThrow(() => new vm.Script(source)); // a script, not a module: an import or export would throw
  assert.ok(!/\brequire\(/.test(source));
  assert.ok(source.length < 75_000, `${source.length} characters`);
  assert.equal(pkg.exports['./world-file.global.js'], './dist/world-file.global.js');
});

test("it writes the package's bytes, and reads them back", () => {
  const { box } = page();
  box.world = JSON.stringify(WORLD); box.elements = JSON.stringify(ELEMENTS);
  const bytes = vm.runInContext("OnlyWorlds.writeWorldFile(OnlyWorlds.worldFolderFiles(JSON.parse(world), JSON.parse(elements)), 'teld')", box);
  assert.deepEqual(Buffer.from(bytes), Buffer.from(writeWorldFile(worldFolderFiles(WORLD, ELEMENTS), 'teld')));
  const back = readWorldFile(bytes);
  assert.equal(back.worldId, WORLD.id);
  const read = back.files.filter((f) => f.path.startsWith('elements/')).map((f) => [f.path.split('/')[1], JSON.parse(new TextDecoder().decode(f.data))]);
  assert.deepEqual(read.map(([type, e]) => `${type} ${e.name}`).sort(), ['location Oste', 'location Vessén', 'map The Teld Valley', 'pin Oste']);
  box.bytes = bytes;
  assert.equal(vm.runInContext('OnlyWorlds.readWorldFile(bytes).name', box), WORLD.name);
  assert.equal(vm.runInContext("try { OnlyWorlds.readWorldFile(new Uint8Array(3)) } catch (e) { e instanceof OnlyWorlds.OwWorldFileError && e.reason }", box), 'not_openable');
});

test('a page may load the script that reads files too, in either order: each keeps its names', () => {
  const other = readFileSync(new URL('../dist/text.global.js', import.meta.url), 'utf8');
  for (const order of [[source, other], [other, source]]) {
    const box = vm.createContext({ TextEncoder, TextDecoder, Uint8Array });
    for (const s of order) vm.runInContext(s, box);
    assert.equal(vm.runInContext('[OnlyWorlds.readText, OnlyWorlds.readWorldFile, OnlyWorlds.elementIdFor].map((f) => typeof f).join()', box), 'function,function,function');
  }
});

test('worldFolderFiles on the page leaves a group under no element type out, and says so, as the package does', () => {
  const { box } = page();
  box.world = JSON.stringify(WORLD); box.elements = JSON.stringify({ starship: [{ id: 's-1' }, { id: 's-2' }], ...ELEMENTS });
  const run = (options) => vm.runInContext(`(() => { const left = []; try {
    const files = OnlyWorlds.worldFolderFiles(JSON.parse(world), JSON.parse(elements), ${options});
    return { left: JSON.stringify(left), bytes: OnlyWorlds.writeWorldFile(files, 'teld') };
  } catch (e) { return { refused: e instanceof TypeError && e.message }; } })()`, box);
  const { left, bytes } = run('{ onLeftOut: (group) => left.push(group) }');
  assert.equal(left, '[{"type":"starship","count":2}]');
  assert.deepEqual(Buffer.from(bytes), Buffer.from(writeWorldFile(worldFolderFiles(WORLD, ELEMENTS), 'teld')));
  assert.match(run('undefined').refused, /^worldFolderFiles: unknown element type "starship"\..* Pass onLeftOut to leave such a group out and write the rest\.$/);
  assert.equal(run('{ onLeftout: () => {} }').refused, "worldFolderFiles: unknown option 'onLeftout'. The keys are onLeftOut.");
});

test('elementIdFor: one key, one id, the one Python makes', () => {
  // RFC 9562's own example, and uuid.uuid5(uuid.UUID(world), key) in Python 3.13.
  assert.equal(elementIdFor('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'www.example.com'), '2ed6657d-e927-568b-95e1-2665a8aea6a2');
  assert.equal(id('place:3,2'), '7fbe47b5-9f95-5917-8860-c476c9c2879b');
  assert.equal(id('Vessén'), 'f3fcc06c-f5e0-50ad-ae38-5dab9731931c');
  assert.equal(elementIdFor(WORLD.id.toUpperCase(), 'place:3,2'), id('place:3,2'));
  assert.notEqual(id('place:3,2'), id('place:3,3'));
});

test('elementIdFor refuses what would give everything one id, or none', () => {
  for (const bad of [undefined, null, 7, '', 'teld', WORLD.id.replaceAll('-', ''), `${WORLD.id} `]) assert.throws(() => elementIdFor(bad, 'a'), TypeError);
  for (const bad of [undefined, null, 7, '']) assert.throws(() => elementIdFor(WORLD.id, bad), TypeError);
});
