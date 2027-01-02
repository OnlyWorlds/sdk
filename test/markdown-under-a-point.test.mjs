// What is indented under a list's item belongs to the item: code, a quote, a table, a heading, another paragraph.
import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from '../dist/index.js';

const F = '```';
const draws = (cases) => { for (const [text, html] of cases) assert.equal(markdownToHtml(text), html, JSON.stringify(text)); };
const table = (head, ...rows) => `<div class="atlas-md-table"><table><thead><tr>${head.map(c => `<th>${c}</th>`).join('')}</tr></thead>${rows.length ? `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>` : ''}</table></div>`;

test('code under an item stands in it, without the indent, and the numbers go on in one list', () => draws([
  [`1. Run this:\n   ${F}\n   x\n     y\n   ${F}\n2. b`, '<ol><li>Run this:<pre><code>x\n  y</code></pre></li><li>b</li></ol>'],
  [`1. a\n\n   ${F}\n   x\n\n   z\n   ${F}\n2. b`, '<ol><li>a<pre><code>x\n\nz</code></pre></li><li>b</li></ol>'],
  [`- a\n\t~~~\n\tx\n\t~~~\n- b`, '<ul><li>a<pre><code>  x</code></pre></li><li>b</li></ul>'],
  [`- a\n  - b\n    ${F}\n    x\n    ${F}\n  - c`, '<ul><li>a<ul><li>b<pre><code>x</code></pre></li><li>c</li></ul></li></ul>'],
  [`- a\n  - b\n  ${F}\n  x\n  ${F}\n  - c`, '<ul><li>a<ul><li>b</li></ul><pre><code>x</code></pre><ul><li>c</li></ul></li></ul>'],
]));

test('code may begin on the item\'s own line', () => draws([
  [`- ${F}\n  x\n  ${F}\n- b`, '<ul><li><pre><code>x</code></pre></li><li>b</li></ul>'],
  [`- a\n  1. ${F}js\n     x\n     ${F}\n  2. c`, '<ul><li>a<ol><li><pre><code>x</code></pre></li><li>c</li></ol></li></ul>'],
]));

test('code that is never closed ends where its item does', () => draws([
  [`- a\n  ${F}\n  x\nout`, '<ul><li>a<pre><code>x</code></pre></li></ul><p>out</p>'],
  [`- a\n  ${F}\n  x\n- b`, '<ul><li>a<pre><code>x</code></pre></li><li>b</li></ul>'],
]));

test('a table under an item is a table in it', () => draws([
  ['1. a\n   | h | i |\n   |---|---|\n   | c | d |\n2. b', `<ol><li>a${table(['h', 'i'], ['c', 'd'])}</li><li>b</li></ol>`],
  ['- a\n\n  | h |\n  |---|\n- b', `<ul><li>a${table(['h'])}</li><li>b</li></ul>`],
  ['- a | b\n  c', '<ul><li>a | b c</li></ul>'],
]));

test('a quote, a heading and another paragraph under an item stand in it', () => draws([
  ['1. a\n   > q\n   > r\n2. b', '<ol><li>a<blockquote><p>q r</p></blockquote></li><li>b</li></ol>'],
  ['- a\n  # H\n- b', '<ul><li>a<h3>H</h3></li><li>b</li></ul>'],
  ['- a\n\n  second\n  line\n- b', '<ul><li>a<p>second line</p></li><li>b</li></ul>'],
  ['- a\n  - b\n\n    in b\n\n  in a\n- c', '<ul><li>a<ul><li>b<p>in b</p></li></ul><p>in a</p></li><li>c</li></ul>'],
  [`- a\n  ${F}\n  x\n  ${F}\n  then\n- b`, '<ul><li>a<pre><code>x</code></pre><p>then</p></li><li>b</li></ul>'],
]));

test('what is indented by less than the item\'s text ends the list, as before', () => draws([
  [`1. a\n${F}\nx\n${F}\n2. b`, '<ol><li>a</li></ol><pre><code>x</code></pre><ol start="2"><li>b</li></ol>'],
  ['1. a\n  > q', '<ol><li>a</li></ol><blockquote><p>q</p></blockquote>'],
  ['1. a\n\n  text', '<ol><li>a</li></ol><p>text</p>'],
  ['- a\n  > q\nlazy', '<ul><li>a<blockquote><p>q</p></blockquote></li></ul><p>lazy</p>'],
]));

test('blocks under many items cost their length', () => {
  const best = (t) => Math.min(...[0, 1, 2].map(() => { const t0 = process.cpuUsage(); markdownToHtml(t); const { user, system } = process.cpuUsage(t0); return (user + system) / 1000; }));
  // How the time grows, in processor time (as in markdown-nested-lists.test.mjs, 'a hostile list costs its length').
  const shapes = [(k) => `1. a\n   ${F}\n   x\n   ${F}\n`.repeat(20000 * k), (k) => '- a\n  | h |\n  |---|\n  | c |\n'.repeat(20000 * k), (k) => '- a\n\n  b\n'.repeat(60000 * k), (k) => `- ${F}\n${'  x\n'.repeat(200000 * k)}`];
  for (const make of shapes) { let short, long; for (let i = 0; i < 3; i++) { short = best(make(0.5)); long = best(make(1)); if (long < 3 * short + 100) break; } assert.ok(long < 3 * short + 100, `${make(0.5).slice(0, 20)}: ${Math.round(short)} ms, and ${Math.round(long)} ms at twice the length`); }
});
