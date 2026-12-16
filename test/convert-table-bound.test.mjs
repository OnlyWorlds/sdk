/**
 * htmlToMarkdown's table writer fills short rows within a bound: at most 65,536 empty cells a table, row by row, and a
 * row that would pass it is written as it stands (the Python package's `pad_rows`, the same bytes). An export with one
 * wide row over many short ones writes Markdown that grows with its input, not as rows times columns; no cell is
 * dropped. Runs against the compiled bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown } from '../dist/convert.js';

const table = (...widths) => '<table>' + widths.map(w => '<tr>' + '<td>x</td>'.repeat(w) + '</tr>').join('') + '</table>';
const cellsPerLine = md => md.split('\n').slice(2).map(l => l.split(' | ').length);

test('a wide row over many empty rows writes bounded Markdown', () => {
  const html = '<table><tr>' + '<td>a</td>'.repeat(1000) + '</tr>' + '<tr></tr>'.repeat(2000) + '</table>';
  const t0 = Date.now();
  const md = htmlToMarkdown(html);
  assert.ok(Date.now() - t0 < 5000);
  assert.ok(md.length < 300_000, `${md.length} characters`);
  assert.equal(md.split('\n').length, 2 + 2000);
});

test('rows are filled to the bound exactly, and the row past it is written as it stands', () => {
  // 257 cells over one-cell rows: 256 rows of 256 filled cells is 65,536.
  const md = htmlToMarkdown(table(257, ...Array(257).fill(1)));
  assert.deepEqual(cellsPerLine(md), [...Array(256).fill(257), 1]);
});

test('a later row that still fits is filled, and a short header is filled like any row', () => {
  assert.equal(htmlToMarkdown(table(1, 3, 2)), '| x |  |  |\n| --- | --- | --- |\n| x | x | x |\n| x | x |  |');
});

test('two tables answer the lengths the Python package answers (onlyworlds 0.177.9)', () => {
  // Eleven tables were compared byte for byte between the two packages when the bound was built; these two hold the length.
  assert.equal(htmlToMarkdown(table(257, ...Array(256).fill(1))).length, 200717);
  assert.equal(htmlToMarkdown(table(257, ...Array(300).fill(1))).length, 200981);
});
