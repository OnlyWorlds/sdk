// A list inside a list, by CommonMark's indent (the version these were checked against: commonmark.js 0.31.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from '../dist/index.js';

const draws = (cases) => { for (const [text, html] of cases) assert.equal(markdownToHtml(text), html, JSON.stringify(text)); };

test('an item indented to the text of the item above it is a list inside that item', () => draws([
  ['- one:\n  - inner a\n  - inner b\n- two', '<ul><li>one:<ul><li>inner a</li><li>inner b</li></ul></li><li>two</li></ul>'],
  ['- a\n  - b\n    - c\n  - d\n- e', '<ul><li>a<ul><li>b<ul><li>c</li></ul></li><li>d</li></ul></li><li>e</li></ul>'],
  ['- a\n\t- b\n\t\t- c\n- d', '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>'],
  ['- a\n  - b\n    - c\n  - d\n    - e', '<ul><li>a<ul><li>b<ul><li>c</li></ul></li><li>d<ul><li>e</li></ul></li></ul></li></ul>'],
  ['- a\n  - b\n    - c\n- d', '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>'],
]));

test('an indent that stops short of the text above is the same list', () => draws([
  ['- a\n - b\n  - c\n   - d', '<ul><li>a</li><li>b</li><li>c</li><li>d</li></ul>'],
  ['1. x\n   - y\n2. z', '<ol><li>x<ul><li>y</li></ul></li><li>z</li></ol>'],
  ['1. x\n  - y', '<ol><li>x</li></ol><ul><li>y</li></ul>'],
  ['-   a\n  - b\n    - c', '<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>'],
  ['-\ta\n  - b\n    - c', '<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>'],
  ['10. a\n    - b', '<ol start="10"><li>a<ul><li>b</li></ul></li></ol>'],
]));

test('an item however far in is an item, since indented code is not drawn', () => draws([
  ['- a\n          - b', '<ul><li>a<ul><li>b</li></ul></li></ul>'],
  ['-      a\n  - b', '<ul><li>a<ul><li>b</li></ul></li></ul>'],
  ['-\n  - b', '<ul><li><ul><li>b</li></ul></li></ul>'],
]));

test('a list of the other kind is a list of its own, with its start', () => draws([
  ['- a\n  - b\n  1. c\n  - d', '<ul><li>a<ul><li>b</li></ul><ol><li>c</li></ol><ul><li>d</li></ul></li></ul>'],
  ['- a\n  - b\n  5. c', '<ul><li>a<ul><li>b</li></ul><ol start="5"><li>c</li></ol></li></ul>'],
]));

test('a line inside an item that begins with a year or a lone dash stays its text', () => draws([
  ['- born in\n  1990. A good year\n- b', '<ul><li>born in 1990. A good year</li><li>b</li></ul>'],
  ['- a\n  -\n- b', '<ul><li>a -</li><li>b</li></ul>'],
  ['-\n  1990. A good year', '<ul><li><ol start="1990"><li>A good year</li></ol></li></ul>'],
]));

test('a blank line ends a list, but before what stands inside one of its items', () => draws([
  ['1. a\n\n   - b\n\n   - c', '<ol><li>a<ul><li>b</li><li>c</li></ul></li></ol>'],
  ['1. a\n\n\n   5. b', '<ol><li>a<ol start="5"><li>b</li></ol></li></ol>'],
  ['- a\n  - b\n\n- c', '<ul><li>a<ul><li>b</li></ul></li></ul><ul><li>c</li></ul>'],
  ['- a\n\n  text', '<ul><li>a<p>text</p></li></ul>'],
  ['- a\n\n text', '<ul><li>a</li></ul><p>text</p>'],
  ['- a\n\n', '<ul><li>a</li></ul>'],
]));

test('a line with no mark goes on with the innermost item, and a hard break is kept there', () => {
  draws([['- a\n  - b\nlazy\n- c', '<ul><li>a<ul><li>b lazy</li></ul></li><li>c</li></ul>'], ['- a\n  - b  \n    c', '<ul><li>a<ul><li>b<br>c</li></ul></li></ul>']]);
  assert.equal(markdownToHtml('- a\n  - b\n    c', { breaks: true }), '<ul><li>a<ul><li>b\nc</li></ul></li></ul>');
});

test('a rule, a heading, a quote and a fence still end a list', () => draws([
  ['- a\n  - b\n---', '<ul><li>a<ul><li>b</li></ul></li></ul><hr>'],
  ['- a\n  - b\n# H', '<ul><li>a<ul><li>b</li></ul></li></ul><h3>H</h3>'],
  ['- a\n  - b\n> q', '<ul><li>a<ul><li>b</li></ul></li></ul><blockquote><p>q</p></blockquote>'],
  ['- a\n  - b\n```\nx\n```', '<ul><li>a<ul><li>b</li></ul></li></ul><pre><code>x</code></pre>'],
]));

test('lists go 32 deep; what is written deeper is an item of the deepest, and no line is lost', () => {
  const steps = (n) => Array.from({ length: n }, (_, k) => `${' '.repeat(2 * k)}- w${k}.`).join('\n');
  const html = markdownToHtml(steps(40));
  assert.equal(html.match(/<ul>/g).length, 32);
  assert.ok(html.includes('<li>w31.</li><li>w32.</li><li>w33.</li>') && html.endsWith(`<li>w39.</li></ul>${'</li></ul>'.repeat(31)}`));
  assert.equal(markdownToHtml(steps(32)).match(/<ul>/g).length, 32);
  // The other kind at the bound: a list beside the deepest one, never one level more.
  assert.ok(markdownToHtml(`${steps(32)}\n${' '.repeat(64)}1. x`).includes('<li>w31.</li></ul><ol><li>x</li></ol></li></ul>'));
});

test('a hostile list costs its length', () => {
  // How the time grows with the text, in processor time: a slow machine is slow at both sizes, and a busy one isn't counted. Twice the
  // length costs twice the time; drawn by reading back over what came before, it would cost four times. One clean-up of memory can fall
  // into the longer run alone (209 and 747 ms on a runner, 2027-01-02), so a red is measured anew, three times at most: a cost that
  // squares is red each time.
  const best = (t) => Math.min(...[0, 1, 2].map(() => { const t0 = process.cpuUsage(); markdownToHtml(t); const { user, system } = process.cpuUsage(t0); return (user + system) / 1000; }));
  const deep = (n) => Array.from({ length: n }, (_, k) => `${' '.repeat(2 * k)}- w`).join('\n');         // 2 MB at 1,500 deep
  const saw = (n) => '- a\n  - b\n    - c\n'.repeat(n), blanks = (n) => `- a\n${'\n'.repeat(n)}  - b`, gaps = (n) => '- a\n\n  - b\n\n'.repeat(n);
  for (const [name, make, n, items] of [['deep', deep, 1500, 1500], ['saw', saw, 60_000, 180_000], ['blanks', blanks, 200_000, 2], ['gaps', gaps, 60_000, 120_000]]) {
    const whole = make(n), half = make(n / 2), longer = whole.length / half.length; let long, short;
    for (let i = 0; i < 3; i++) { long = best(whole); short = best(half); if (long < 1.5 * longer * short + 100) break; }
    assert.ok(long < 1.5 * longer * short + 100, `${name}: ${Math.round(short)} ms, and ${Math.round(long)} ms at ${longer.toFixed(1)} times the length`);
    assert.equal(markdownToHtml(whole).match(/<li>/g).length, items, name);
  }
});
