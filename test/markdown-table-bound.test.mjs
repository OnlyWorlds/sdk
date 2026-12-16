/**
 * markdownToHtml's tables: the cells short rows are padded with are bounded across a whole text (65,536, markdown-it's
 * bound, there per table), so a header of many cells over many short rows draws output that stays bounded instead of
 * growing as rows times columns. A short row that would pass the bound ends its table, and the lines from it on are
 * read as text: nothing is dropped. Runs against the compiled public bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from '../dist/index.js';

const BOUND = 65536;
const header = cols => '|a'.repeat(cols) + '\n' + '|-'.repeat(cols) + '\n';
const rowsIn = html => (html.match(/<tr>/g) ?? []).length;
const tablesIn = html => (html.match(/<table>/g) ?? []).length;

test('a wide header over many one-pipe rows draws bounded output, in its row count and its time', () => {
  for (const [cols, rows] of [[200, 1000], [200, 4000], [1000, 10000]]) {
    const text = header(cols) + '|\n'.repeat(rows);
    const t0 = Date.now();
    const html = markdownToHtml(text);
    const ms = Date.now() - t0;
    assert.ok(html.length < 1_000_000, `${cols} x ${rows}: ${html.length} characters drawn`);
    assert.ok(ms < 5000, `${cols} x ${rows}: ${ms} ms`);
    assert.equal(tablesIn(html), 1);
  }
});

test('padding to exactly the bound keeps every row; one more padded row ends the table', () => {
  // 257 columns over rows of one cell: each row is padded with 256 cells, so 256 rows pad exactly 65,536.
  const at = header(257) + '|x\n'.repeat(256);
  assert.equal(rowsIn(markdownToHtml(at)), 1 + 256);
  const past = header(257) + '|x\n'.repeat(256) + '|past\n';
  const html = markdownToHtml(past);
  assert.equal(rowsIn(html), 1 + 256);
  assert.ok(html.includes('past'), 'the row the bound stopped is read as text');
});

test('a row the bound stops, and the lines after it, are kept as text', () => {
  const html = markdownToHtml(header(257) + '|x\n'.repeat(256) + '|first cut\n|second cut\n');
  assert.match(html, /<\/table><\/div><p>\|first cut\s\|second cut<\/p>$/);
});

test('the bound is shared by every table of a text', () => {
  // Two tables each padded with 40,000 cells: the first is whole, the second ends where the total would pass.
  const one = header(401) + '|x\n'.repeat(100);
  const html = markdownToHtml(one + '\n' + one);
  assert.equal(tablesIn(html), 2);
  assert.equal(rowsIn(html), (1 + 100) + (1 + Math.floor((BOUND - 40000) / 400)));
});

test('a full row costs nothing, so a whole table still draws after the bound is spent', () => {
  const spent = header(257) + '|x\n'.repeat(256);
  const full = '|a|b\n|-|-\n|c|d\n|e|f\n';
  const html = markdownToHtml(spent + '\n' + full);
  assert.equal(tablesIn(html), 2);
  assert.ok(html.endsWith('<tbody><tr><td>c</td><td>d</td></tr><tr><td>e</td><td>f</td></tr></tbody></table></div>'), html.slice(-200));
});

test('a row wider than the header earns no padding back', () => {
  // A row of 100,000 cells under 257 columns, then rows that need padding: only 256 of them fit, as without it.
  const wide = header(257) + '|w'.repeat(100000) + '\n' + '|x\n'.repeat(300);
  assert.equal(rowsIn(markdownToHtml(wide)), 1 + 1 + 256);
});
