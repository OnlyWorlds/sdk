/**
 * `entriesFromDirectory` reads a world folder through no link, one put there while it reads included, and
 * a folder that changes meanwhile still reads. Each change is made at an exact moment: the file functions
 * the reader calls are wrapped, so nothing here waits on a clock or on luck. A link to a folder is a
 * junction on Windows, which needs no rights; a link to a file needs them there, and those tests skip
 * without them.
 * Runs against the compiled public bundle (dist), same as the other tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import { folderFetch, entriesFromDirectory } from '../dist/folder.js';

const OUTSIDE = 'Text From Outside The World';
const CHARACTERS = 6;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const json = (value) => JSON.stringify(value) + '\n';
const text = (entries) => entries.map((e) => new TextDecoder().decode(e.data)).join('');
const paths = (entries) => entries.map((e) => e.path);
const characters = Array.from({ length: CHARACTERS }, (_, i) => `elements/character/c${i}.json`);
const ALL = [...characters, 'elements/location/mine.json', 'spatial/map/coast.json', 'world.json'];

function writeWorld(root, name) {
  const put = (rel, value) => {
    fs.mkdirSync(dirname(join(root, rel)), { recursive: true });
    fs.writeFileSync(join(root, rel), json(value));
  };
  put('world.json', { id: '0192a000-aaaa-7bbb-8ccc-000000000001', name });
  characters.forEach((rel, i) => put(rel, { id: id(i + 1), name: `${name} ${i}` }));
  put('elements/location/mine.json', { id: id(50), name });
  put('spatial/map/coast.json', { id: id(60), name });
}

const link = (to, at) => fs.symlinkSync(to, at, fs.statSync(to).isDirectory() ? 'junction' : 'file');
/** The link alone, never what it leads to. */
const unlink = (at) => (process.platform === 'win32' && fs.statSync(at).isDirectory() ? fs.rmdirSync(at) : fs.unlinkSync(at));
const noFileLinks = (() => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'ow-links-can-'));
  try {
    fs.writeFileSync(join(dir, 'a'), '');
    fs.symlinkSync(join(dir, 'a'), join(dir, 'b'), 'file');
    return false;
  } catch {
    return 'a link to a file needs rights this Windows account does not have';
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();

/** Windows does not rename a folder while a file in it is open: tried again once the files open now are closed. */
async function rename(from, to) {
  for (const by = Date.now() + 20_000; ;) {
    try { return fs.renameSync(from, to); } catch (e) { if (Date.now() > by) throw e; }
    await new Promise((r) => setImmediate(r));
  }
}

/** Runs `body` on a world of its own beside a world outside, with the file functions put back after it. */
async function withWorld(body) {
  const base = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'ow-links-')));
  const w = { base, root: join(base, 'world'), outside: join(base, 'outside'), away: join(base, 'away') };
  writeWorld(w.root, 'Harbour');
  writeWorld(w.outside, OUTSIDE);
  const real = { ...fsp };
  w.real = real;
  w.patch = (over) => { Object.assign(fsp, over); syncBuiltinESMExports(); };
  /** Runs `before(path, n)` as the reader comes to its nth file that `at` picks, `after` once it has it open or could not open it. */
  w.atFile = (at, { before = () => {}, after = () => {} }) => {
    let n = 0;
    const wrap = (fn) => async (p, ...rest) => {
      if (!at(String(p))) return fn(p, ...rest);
      const turn = n++;
      await before(String(p), turn);
      try { return await fn(p, ...rest); } finally { await after(String(p), turn); }
    };
    w.patch({ open: wrap(real.open), readFile: wrap(real.readFile) });
  };
  try {
    await body(w);
  } finally {
    w.patch(real);
    fs.rmSync(base, { recursive: true, force: true });
  }
}
const isCharacter = (p) => p.includes(`${sep}character${sep}`);
const only = (rel) => (p) => p.endsWith(join('world', rel));

/** Swaps `rel` for a link to the same name outside at the first file `at` picks; every other such file waits until that is done. */
function swapAtFirst(w, rel, { back, at = isCharacter }) {
  const place = join(w.root, rel);
  let done, swapped;
  const all = new Promise((ok, no) => { done = ok; swapped = no; });
  all.catch(() => {});
  w.atFile(at, {
    before: async (_, n) => {
      if (n > 0) return all;
      try {
        await rename(place, w.away);
        link(join(w.outside, rel), place);
        if (!back) done();
      } catch (e) { swapped(e); throw e; }
    },
    after: async (_, n) => {
      if (n > 0 || !back) return;
      try {
        unlink(place);
        await rename(w.away, place);
        done();
      } catch (e) { swapped(e); throw e; }
    },
  });
}

// --- links that stand there --------------------------------------------------------------------------

test('a folder at rest reads whole, in code point order', () => withWorld(async (w) => {
  const entries = await entriesFromDirectory(w.root);
  assert.deepEqual(paths(entries), ALL);
  for (const e of entries) assert.deepEqual(Buffer.from(e.data), fs.readFileSync(join(w.root, e.path)), e.path);
}));

for (const [rel, left] of [
  ['elements', ['spatial/map/coast.json', 'world.json']],
  ['spatial', [...characters, 'elements/location/mine.json', 'world.json']],
  ['elements/character', ['elements/location/mine.json', 'spatial/map/coast.json', 'world.json']],
]) {
  test(`a link that stands at ${rel} is passed over`, () => withWorld(async (w) => {
    fs.rmSync(join(w.root, rel), { recursive: true });
    link(join(w.outside, rel), join(w.root, rel));
    assert.deepEqual(paths(await entriesFromDirectory(w.root)), left);
  }));
}
for (const rel of ['world.json', characters[0]]) {
  test(`a link that stands at the file ${rel} is passed over`, { skip: noFileLinks }, () => withWorld(async (w) => {
    fs.rmSync(join(w.root, rel));
    link(join(w.outside, rel), join(w.root, rel));
    assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL.filter((p) => p !== rel));
  }));
}

test('the path given may be a link, or lie under one: the world there reads', () => withWorld(async (w) => {
  link(w.root, join(w.base, 'short'));
  link(w.base, join(w.base, 'round'));
  for (const given of [join(w.base, 'short'), join(w.base, 'round', 'world')]) {
    const entries = await entriesFromDirectory(given);
    assert.deepEqual(paths(entries), ALL, given);
    assert.ok(!text(entries).includes(OUTSIDE));
  }
}));

test('a file with two names, one outside the world, is no link and reads', () => withWorld(async (w) => {
  fs.rmSync(join(w.root, characters[0]));
  fs.linkSync(join(w.outside, characters[0]), join(w.root, characters[0]));
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL);
}));

// --- links put there meanwhile -----------------------------------------------------------------------

for (const [rel, left, skip] of [
  ['elements/character', ALL.filter((p) => !characters.includes(p)), false],
  ['elements', ['spatial/map/coast.json', 'world.json'], false],
  [characters[0], ALL.filter((p) => p !== characters[0]), noFileLinks],
]) {
  const at = rel.endsWith('.json') ? only(rel) : isCharacter;
  test(`${rel} swapped for a link between the listing and the read: passed over`, { skip }, () => withWorld(async (w) => {
    swapAtFirst(w, rel, { back: false, at });
    const entries = await entriesFromDirectory(w.root);
    assert.ok(!text(entries).includes(OUTSIDE), 'read through the link');
    assert.deepEqual(paths(entries), left);
  }));
  test(`${rel} swapped for a link and back while a file is opened: the world's own files`, { skip }, () => withWorld(async (w) => {
    swapAtFirst(w, rel, { back: true, at });
    const entries = await entriesFromDirectory(w.root);
    assert.ok(!text(entries).includes(OUTSIDE), 'read through the link');
    assert.deepEqual(paths(entries), ALL);
  }));
}

test('a type folder swapped for a link when most of it is read: none of it is in the answer, not a part', () => withWorld(async (w) => {
  const place = join(w.root, 'elements', 'character');
  let turn = 0, closed = 0, swap;
  w.patch({ open: async (p, ...rest) => {
    if (!isCharacter(String(p))) return w.real.open(p, ...rest);
    if (++turn < CHARACTERS) {
      const fh = await w.real.open(p, ...rest), close = fh.close.bind(fh);
      fh.close = async () => { await close(); closed++; };
      return fh;
    }
    while (closed < CHARACTERS - 1) await new Promise((r) => setImmediate(r));
    await (swap ??= rename(place, w.away).then(() => link(join(w.outside, 'elements', 'character'), place)));
    return w.real.open(p, ...rest);
  } });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL.filter((p) => !characters.includes(p)));
}));

test('a link put there each time a file is opened, and gone after: an Error that names the path', () => withWorld(async (w) => {
  const place = join(w.root, 'elements', 'character');
  // one Character, so its opens come one after another
  for (const rel of characters.slice(1)) fs.rmSync(join(w.root, rel));
  w.atFile(isCharacter, {
    before: async () => { await rename(place, w.away); link(join(w.outside, 'elements', 'character'), place); },
    after: async () => { unlink(place); await rename(w.away, place); },
  });
  await assert.rejects(entriesFromDirectory(w.root), (e) => e.message.includes(join(w.root, characters[0])) && /a link/.test(e.message));
}));

for (const what of ['another world', 'an empty folder']) {
  test(`the world's own folder swapped for a link to ${what}: an Error that names it, nothing read there`, () => withWorld(async (w) => {
    const to = what === 'another world' ? w.outside : join(w.base, 'empty');
    fs.mkdirSync(to, { recursive: true });
    let swap;
    w.atFile(() => true, { before: () => (swap ??= rename(w.root, w.away).then(() => link(to, w.root))) });
    await assert.rejects(entriesFromDirectory(w.root), (e) => e.message.includes(w.root) && /a link/.test(e.message));
  }));
}

// --- a folder that changes meanwhile -----------------------------------------------------------------

test('files deleted while the folder is read are left out, and the read stands', () => withWorld(async (w) => {
  const gone = characters.slice(-2);
  let done = false;
  w.atFile(isCharacter, { before: () => { if (!done) for (const rel of gone) fs.rmSync(join(w.root, rel)); done = true; } });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL.filter((p) => !gone.includes(p)));
}));

test('files read and then renamed, while another is gone at its turn: each element is there once, under its new name', () => withWorld(async (w) => {
  const [first, last] = [characters[0], characters.at(-1)].map((rel) => join(w.root, rel));
  let firstRead, turned = false;
  const read = new Promise((ok) => { firstRead = ok; });
  w.patch({ open: async (p, ...rest) => {
    if (String(p) === last && !turned) {
      turned = true;
      await read;
      fs.renameSync(first, join(dirname(first), 'renamed.json'));
      fs.renameSync(last, join(dirname(last), 'renamed-too.json'));
    }
    const fh = await w.real.open(p, ...rest);
    if (String(p) === first) {
      const close = fh.close.bind(fh);
      // the reader holds the file's bytes once its close is answered: the rename comes a turn after
      fh.close = async () => { await close(); setImmediate(firstRead); };
    }
    return fh;
  } });
  const entries = await entriesFromDirectory(w.root);
  assert.deepEqual(paths(entries), [...characters.slice(1, -1), 'elements/character/renamed-too.json', 'elements/character/renamed.json', ...ALL.slice(CHARACTERS)]);
  const ids = entries.map((e) => JSON.parse(new TextDecoder().decode(e.data)).id);
  assert.equal(new Set(ids).size, ids.length, 'no element twice');
}));

test('a type folder deleted between the listing of its parent and its own is left out', () => withWorld(async (w) => {
  const { readdir } = w.real;
  w.patch({ readdir: (p, ...rest) => {
    if (basename(String(p)) === 'character') fs.rmSync(p, { recursive: true, force: true });
    return readdir(p, ...rest);
  } });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL.filter((p) => !characters.includes(p)));
}));

test('a save that removes each file and writes it anew: every file is read, and no other a second time', () => withWorld(async (w) => {
  // gone the first seven times it is asked for, there again after each: more than one round's tries
  const opens = new Map();
  const kept = new Map(characters.map((rel) => [join(w.root, rel), fs.readFileSync(join(w.root, rel))]));
  w.atFile(() => true, {
    before: (p) => {
      opens.set(p, (opens.get(p) ?? 0) + 1);
      if (kept.has(p) && opens.get(p) <= 7) fs.rmSync(p);
    },
    after: (p) => { if (kept.has(p) && opens.get(p) <= 7) fs.writeFileSync(p, kept.get(p)); },
  });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL);
  assert.equal(opens.get(join(w.root, 'elements', 'location', 'mine.json')), 1);
}));

test('a save that puts another file in the place of the open one: that file is read again, no other', () => withWorld(async (w) => {
  const saved = new Set(), opens = new Map();
  w.atFile(() => true, {
    before: (p) => { opens.set(p, (opens.get(p) ?? 0) + 1); },
    after: (p) => {
      if (!isCharacter(p) || saved.has(p)) return;
      saved.add(p);
      fs.renameSync(p, `${p}.old`); // an open file can be renamed on every Windows; deleted and made anew, not
      fs.writeFileSync(p, json({ id: id(1), name: 'Saved anew' }));
    },
  });
  const entries = await entriesFromDirectory(w.root);
  assert.deepEqual(paths(entries), ALL);
  assert.equal(text(entries).split('Saved anew').length - 1, CHARACTERS, 'the files that are there now');
  assert.equal(opens.get(join(w.root, 'elements', 'location', 'mine.json')), 1);
}));

test("the world's own folder renamed away and back while it is read: every file is in the answer", () => withWorld(async (w) => {
  let away, back, missed = 0;
  w.atFile(isCharacter, {
    before: () => (away ??= rename(w.root, w.away)),
    after: () => { if (++missed === 4) back = rename(w.away, w.root); return back; },
  });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL);
}));

test("the world's own folder renamed away for good: the read fails", () => withWorld(async (w) => {
  let away;
  w.atFile(isCharacter, { before: () => (away ??= rename(w.root, w.away)) });
  await assert.rejects(entriesFromDirectory(w.root), { code: 'ENOENT' });
}));

test('a path with no folder at it fails as the system says it', () => withWorld(async (w) => {
  await assert.rejects(entriesFromDirectory(join(w.base, 'nowhere')), { code: 'ENOENT' });
  await assert.rejects(entriesFromDirectory(join(w.root, 'world.json')), { code: 'ENOTDIR' });
}));

test('a folder where a file was listed is left out; a file that cannot be read fails in the words of the system', () => withWorld(async (w) => {
  const at = join(w.root, characters[0]);
  let done = false;
  w.atFile(only(characters[0]), { before: () => { if (!done) { fs.rmSync(at); fs.mkdirSync(at); } done = true; } });
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL.filter((p) => p !== characters[0]));
  w.atFile(only(characters[1]), { before: () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); } });
  await assert.rejects(entriesFromDirectory(w.root), { code: 'EACCES' });
}));

// --- drives that answer otherwise --------------------------------------------------------------------

const noFinalPath = (w) => w.patch({ realpath: async () => { throw Object.assign(new Error('this drive gives no final path'), { code: 'UNKNOWN' }); } });

test('a drive that gives no final path: the world reads, through a link given too, and through no link under it', () => withWorld(async (w) => {
  noFinalPath(w);
  link(w.root, join(w.base, 'short'));
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL);
  assert.deepEqual(paths(await entriesFromDirectory(join(w.base, 'short'))), ALL);
  swapAtFirst(w, 'elements/character', { back: true });
  const back = await entriesFromDirectory(w.root);
  assert.ok(!text(back).includes(OUTSIDE), 'read through the link');
  assert.deepEqual(paths(back), ALL);
  w.patch(w.real);
  noFinalPath(w);
  swapAtFirst(w, 'elements/character', { back: false });
  const stays = await entriesFromDirectory(w.root);
  assert.ok(!text(stays).includes(OUTSIDE), 'read through the link');
  assert.deepEqual(paths(stays), ALL.filter((p) => !characters.includes(p)));
}));

test('a drive that numbers an open file otherwise than the same file by its path: the world reads', () => withWorld(async (w) => {
  const { open } = w.real;
  w.patch({ open: async (...a) => {
    const fh = await open(...a), stat = fh.stat.bind(fh);
    fh.stat = async (...o) => { const st = await stat(...o); st.ino += typeof st.ino === 'bigint' ? 1n : 1; return st; };
    return fh;
  } });
  const entries = await entriesFromDirectory(w.root);
  assert.deepEqual(paths(entries), ALL);
  assert.equal(new Set(paths(entries)).size, ALL.length);
}));

test('a drive that spells the final path in another case: the world reads, and a link is still seen', () => withWorld(async (w) => {
  // its answer after the first is the path as asked, in capitals: only a look at each part shows a link there
  const loud = () => { let first = true; w.patch({ realpath: async (p) => { if (!first) return String(p).toUpperCase(); first = false; return w.real.realpath(p); } }); };
  loud();
  assert.deepEqual(paths(await entriesFromDirectory(w.root)), ALL);
  loud();
  swapAtFirst(w, 'elements/character', { back: false });
  const entries = await entriesFromDirectory(w.root);
  assert.ok(!text(entries).includes(OUTSIDE), 'read through the link');
  assert.deepEqual(paths(entries), ALL.filter((p) => !characters.includes(p)));
}));

test('what was read is a source as before', () => withWorld(async (w) => {
  const res = await folderFetch(await entriesFromDirectory(w.root))('http://folder.invalid/api/v2/world/');
  assert.equal((await res.json()).name, 'Harbour');
}));
