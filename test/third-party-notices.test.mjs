/**
 * THIRD-PARTY-NOTICES.txt: the licences of the data and code in this package that others made. It goes out with the
 * package, holds fflate's text as the installed copy has it, and the plain script, which a page takes alone, opens
 * with the notices of what is in it.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const pkg = JSON.parse(read('package.json'));
const sections = read('THIRD-PARTY-NOTICES.txt').split(`\n${'-'.repeat(80)}\n`).slice(1).map((s) => s.trim());
const section = (title) => {
  const found = sections.filter((s) => s.startsWith(title));
  assert.equal(found.length, 1, `one section opens with "${title}"`);
  return found[0];
};

test('the notices go out with the package, and name each dependency', () => {
  assert.ok(pkg.files.includes('THIRD-PARTY-NOTICES.txt'));
  for (const name of Object.keys(pkg.dependencies)) section(name);
});

test("each section holds its licence's text whole", () => {
  assert.equal(sections.length, 3);
  assert.ok(section('fflate').endsWith(read('node_modules/fflate/LICENSE').trim()));
  const unicode = section('Unicode Character Database');
  assert.match(unicode, /\nUNICODE LICENSE V3\n[^]+\nCopyright © 1991-\d{4} Unicode, Inc\.\n[^]+\nauthorization of the copyright holder\.$/);
  const html = section("The HTML Standard's named character references");
  assert.match(html, /\nCopyright © WHATWG \([^)]+\)\.\n\nBSD 3-Clause License\n\nRedistribution and use[^]+SUCH DAMAGE\.$/);
});

test('the plain script opens with the notices of what is in it', () => {
  const script = read('dist/world-file.global.js');
  const opening = script.slice(0, script.indexOf('*/'));
  assert.ok(opening.startsWith('/*!'));
  assert.ok(opening.includes(section('Unicode Character Database')));
  assert.ok(opening.includes(section('fflate')));
  // The HTML table is in ./convert's door alone: were it ever in the script, its notice would have to be too.
  assert.ok(!script.includes('CounterClockwiseContourIntegral'));
  assert.ok(read('dist/convert.js').includes('CounterClockwiseContourIntegral'));
});

test('the plain script that reads files opens with the notice of what is in it, and holds no borrowed table', () => {
  const script = read('dist/text.global.js');
  const opening = script.slice(0, script.indexOf('*/'));
  assert.ok(opening.startsWith('/*!') && opening.includes(section('fflate')));
  for (const table of ['1t.q..w,51...lj,', 'lc.l.6e,lx..6g,', 'CounterClockwiseContourIntegral']) assert.ok(!script.includes(table), table);
});

test('each built file that holds a borrowed table says whose it is, in a comment a bundler keeps', () => {
  const TABLES = [
    ['1t.q..w,51...lj,', '/*! Data from the Unicode Character Database 15.1,'], // the case folding's first runs
    ['lc.l.6e,lx..6g,', '/*! Data from the Unicode Character Database 15.1,'], // the NFC classes' first runs
    ['CounterClockwiseContourIntegral', "/*! The HTML Standard's named character references,"],
  ];
  const files = readdirSync(new URL('../dist/', import.meta.url)).filter((f) => f.endsWith('.js'));
  for (const [table, line] of TABLES) {
    const holders = files.filter((f) => read(`dist/${f}`).includes(table));
    assert.ok(holders.length, `no built file holds ${table}`);
    for (const f of holders) assert.ok(read(`dist/${f}`).includes(line), `dist/${f} holds ${table} and not its line`);
  }
});
