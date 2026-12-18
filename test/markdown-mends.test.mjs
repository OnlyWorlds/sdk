/**
 * Two mends to markdownToHtml (4.260.1), each found by the first editor that draws with it:
 * - a link may hold an image (CommonMark): `[![alt](src) end](url)` is one link whose label draws the image as its
 *   alt text, never the outer link as source text; markdownLinkSpans reads the whole as one link.
 * - a paragraph line's leading spaces and tabs are not drawn (CommonMark, as the standard's set was ruled), in a
 *   quote's paragraphs too.
 * Runs against the compiled public bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { markdownToHtml, markdownLinkSpans } from '../dist/index.js';

const owLink = (href, label) => `<OW ${href}>${label}</OW>`;
const A = (href, label) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const ID = '01a1d4ef-0000-7000-8000-000000000084';

test('a link that holds an image is one link, its label the image\'s alt text', () => {
  assert.equal(markdownToHtml('[![alt](https://e.com/p.png) end](https://e.com/u)'), `<p>${A('https://e.com/u', 'alt end')}</p>`);
  assert.equal(markdownToHtml(`[a ![alt](p) b](ow://character/${ID})`, { owLink }), `<p><OW ow://character/${ID}>a alt b</OW></p>`);
  // An image inside an image inside a link: each is its alt text.
  assert.equal(markdownToHtml('[![![a](p)](q) end](https://e.com/u)'), `<p>${A('https://e.com/u', 'a end')}</p>`);
});

test('markdownLinkSpans reads a link that holds an image whole, and still none overlapping', () => {
  const t = 'x [![alt](https://e.com/p.png) end](https://e.com/u) y [b](z)';
  assert.deepEqual(markdownLinkSpans(t).map(l => t.slice(l.start, l.end)), ['[![alt](https://e.com/p.png) end](https://e.com/u)', '[b](z)']);
});

test('a link still holds no link, and an image alone is drawn as before', () => {
  assert.equal(markdownToHtml('[a [b](x) c](y)'), '<p>[a b c](y)</p>');
  assert.equal(markdownToHtml('![img](https://e.com/p.png)'), `<p>${A('https://e.com/p.png', 'img')}</p>`);
  assert.equal(markdownToHtml('\\![x](https://e.com/p.png)'), `<p>!${A('https://e.com/p.png', 'x')}</p>`);
});

test('an escaped ! before the inner [ makes it a link, so the outer brackets are prose', () => {
  const t = '[\\![a](p) end](https://e.com/u)';
  assert.deepEqual(markdownLinkSpans(t).map(l => t.slice(l.start, l.end)), ['[a](p)']);
});

test('a link a code span cuts into is text, and the image its label held is still drawn', () => {
  assert.equal(markdownToHtml('[![a](https://e.com/p.png) `x](y)`'), `<p>[${A('https://e.com/p.png', 'a')} <code>x](y)</code></p>`);
});

test('a paragraph line\'s leading spaces and tabs are not drawn', () => {
  assert.equal(markdownToHtml('para\n   indented', { breaks: true }), '<p>para\nindented</p>');
  assert.equal(markdownToHtml('para\n   indented'), '<p>para indented</p>');
  assert.equal(markdownToHtml('   lead\n\t\ttab', { breaks: true }), '<p>lead\ntab</p>');
  assert.equal(markdownToHtml('>  q1\n>    q2', { breaks: true }), '<blockquote><p>q1\nq2</p></blockquote>');
  // Spaces inside a line, and a hard break's trailing spaces, are the text's.
  assert.equal(markdownToHtml('a   b\n  c', { breaks: true }), '<p>a   b\nc</p>');
  assert.equal(markdownToHtml('a  \n   b', { breaks: false }), '<p>a<br>b</p>');
});

test('a quote\'s line break follows `breaks`, as a paragraph\'s does', () => {
  assert.equal(markdownToHtml('> q1\n> q2', { breaks: true }), '<blockquote><p>q1\nq2</p></blockquote>');
  assert.equal(markdownToHtml('> q1\n> q2', { breaks: false }), '<blockquote><p>q1 q2</p></blockquote>');
  assert.equal(markdownToHtml('> q1\n> q2'), '<blockquote><p>q1 q2</p></blockquote>');
  assert.equal(markdownToHtml('> q1  \n> q2'), '<blockquote><p>q1<br>q2</p></blockquote>');
});

test('the schema distribution\'s Markdown cases, each drawn as the file says (a soft break as a line break)', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../codegen/schema-dist/fixtures/folder-reader/markdown-in-text.cases.json', import.meta.url), 'utf8'));
  assert.ok(cases.length >= 4);
  for (const c of cases) assert.equal(markdownToHtml(c.text, { breaks: true }), c.drawn, c.name);
});

// Each `never` text (serial 167) holds something a reader that draws never draws: `has` and `lacks` are substrings of
// the drawn HTML, letter case ignored. Run as each caller may call it, and through two drawers that must fail.
const NEVER = JSON.parse(readFileSync(new URL('../codegen/schema-dist/fixtures/folder-reader/markdown-in-text.cases.json', import.meta.url), 'utf8')).never;
const faults = (draw) => NEVER.filter((c) => {
  const html = draw(c.text).toLowerCase();
  return c.has.some((s) => !html.includes(s.toLowerCase())) || c.lacks.some((s) => html.includes(s.toLowerCase()));
}).map((c) => c.name);

test('what a reader never draws, every case of the schema distribution', () => {
  assert.equal(NEVER.length, 22);
  for (const opts of [{}, { breaks: true }, { owLink }]) assert.deepEqual(faults((t) => markdownToHtml(t, opts)), []);
});

test('the never cases fail a drawer that shows the text as HTML, and one that links every address', () => {
  assert.ok(faults((t) => t).length >= 5);
  assert.ok(faults((t) => t.replace(/</g, '&lt;').replace(/\[([^\]]*)\]\(([^)\s]*)[^)]*\)/g, '<a href="$2">$1</a>')).length >= 5);
});

test('a web link with no words shows its address as its text (4.264.0)', () => {
  const U = 'https://e.com/x';
  for (const t of [`[](${U})`, `[ ](${U})`, `[\t](${U} "t")`]) assert.equal(markdownToHtml(t), `<p>${A(U, U)}</p>`, t);
  assert.equal(markdownToHtml(`[![](p.png)](${U})`), `<p>${A(U, U)}</p>`);
  assert.equal(markdownToHtml('![](https://e.com/p.png)'), `<p>${A('https://e.com/p.png', 'https://e.com/p.png')}</p>`);
  assert.equal(markdownToHtml(`[](${U}?a=1&b=2)`), `<p>${A(`${U}?a=1&amp;b=2`, `${U}?a=1&amp;b=2`)}</p>`);
  // A label with words, an image with alt text, and a mailto with words are drawn as before.
  assert.equal(markdownToHtml(`[site](${U})`), `<p>${A(U, 'site')}</p>`);
  assert.equal(markdownToHtml('![map](https://e.com/p.png)'), `<p>${A('https://e.com/p.png', 'map')}</p>`);
  assert.equal(markdownToHtml('[mail](mailto:a@e.com)'), '<p>mail (a@e.com)</p>');
  assert.equal(markdownToHtml('[](mailto:a@e.com)'), '<p>a@e.com</p>');
  assert.equal(markdownToHtml('[ ](mailto:a@e.com)'), '<p>a@e.com</p>');
});

test('a code span opens with what an escaped backtick leaves of its run', () => {
  // The expected output is CommonMark's (micromark's), within the set.
  assert.equal(markdownToHtml('x \\``a` y'), '<p>x `<code>a</code> y</p>');
  assert.equal(markdownToHtml('\\```a`` b'), '<p>`<code>a</code> b</p>');
  // No closer of the length that is left: text. An escaped lone backtick opens nothing.
  assert.equal(markdownToHtml('\\``b``'), '<p>``b``</p>');
  assert.equal(markdownToHtml('\\`a`'), '<p>`a`</p>');
  // Inside code a backslash is text, so an escaped run still closes whole.
  assert.equal(markdownToHtml('``a\\`` b'), '<p><code>a\\</code> b</p>');
});

test('a hard break inside a list item is drawn, with breaks or without', () => {
  for (const breaks of [false, true]) {
    assert.equal(markdownToHtml('- one  \n  two', { breaks }), '<ul><li>one<br>two</li></ul>');
    assert.equal(markdownToHtml('1. a\n   b  \n   c', { breaks }), `<ol><li>a${breaks ? '\n' : ' '}b<br>c</li></ol>`);
    assert.equal(markdownToHtml('- one\\\n  two', { breaks }), '<ul><li>one<br>two</li></ul>');
    // Two spaces at an item's end break nothing.
    assert.equal(markdownToHtml('- one  \n- two  ', { breaks }), '<ul><li>one</li><li>two</li></ul>');
  }
});
