/**
 * `@onlyworlds/sdk/convert`'s HTML reader, public since 4.260.0: htmlToMarkdown whole, or parseHtml then
 * htmlTreeToMarkdown for a tool that changes the tree between them (its first customer takes sections out and
 * rewrites links). The two steps write exactly what the one call writes. What the reader draws is the Kanka door's,
 * held by its own tests (convert-kanka.test.mjs, against the Python door's recording). Runs against the compiled bundle.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown, htmlTreeToMarkdown, parseHtml } from '../dist/convert.js';

const CORPUS = [
  '<p>One</p><p>Two<br>lines</p>',
  '<h2>Head</h2><p><strong>bold</strong>, <em>italic</em>, <s>gone</s>, <code>x</code></p>',
  '<p><a href="https://example.com/a?b=1&amp;c=2">a link</a> and <img src="https://example.com/p.png" alt="a picture"></p>',
  '<ul><li>one</li><li>two<ul><li>inner</li></ul></li></ul><ol><li>first</li></ol>',
  '<blockquote><p>quoted</p></blockquote><hr><table><tr><th>a</th><th>b</th></tr><tr><td>1</td></tr></table>',
  '<div><section class="secret">hidden</section><p>shown &eacute;t&eacute; &#169; &bogus;</p></div>',
  '<p>unclosed <b>bold <i>both</p> after</b> stray</i></p>',
  '<custom-tag data-x="1">read through to its text</custom-tag>',
  '  \n<p>  spaced   </p>\n  ',
  '[mention:123] @UUID[Actor.abc]{Name} plain text, no tags',
];

test('the three names and the tree type are on /convert', () => {
  for (const f of [htmlToMarkdown, htmlTreeToMarkdown, parseHtml]) assert.equal(typeof f, 'function');
});

test('parseHtml then htmlTreeToMarkdown writes exactly what htmlToMarkdown writes', () => {
  for (const html of CORPUS) assert.equal(htmlTreeToMarkdown(parseHtml(html)), htmlToMarkdown(html), html);
});

test('the tree is plain: a root with tags, attributes as a Map, children as nodes and strings', () => {
  const tree = parseHtml('<p class="a">x<b>y</b></p>');
  assert.equal(tree.tag, 'root');
  const p = tree.children[0];
  assert.equal(p.tag, 'p');
  assert.ok(p.attrs instanceof Map);
  assert.equal(p.attrs.get('class'), 'a');
  assert.equal(p.children[0], 'x');
  assert.equal(p.children[1].tag, 'b');
});

test('a tree changed before it is written is written as changed', () => {
  const tree = parseHtml('<p>kept</p><section class="secret"><p>taken</p></section><p>also kept</p>');
  const whole = htmlTreeToMarkdown(tree);
  assert.ok(whole.includes('taken'));
  tree.children = tree.children.filter(c => typeof c === 'string' || c.attrs.get('class') !== 'secret');
  const cut = htmlTreeToMarkdown(tree);
  assert.ok(!cut.includes('taken'), cut);
  assert.equal(cut, htmlToMarkdown('<p>kept</p><p>also kept</p>'));
});

test('empty or null HTML is the empty string; any other value that is not a string, or not a tree, is a TypeError', () => {
  assert.equal(htmlToMarkdown(''), '');
  assert.equal(htmlToMarkdown(null), '');
  for (const v of [undefined, 3, {}, ['<p>x</p>']]) assert.throws(() => htmlToMarkdown(v), TypeError, String(v));
  for (const v of [undefined, null, 3, {}]) assert.throws(() => parseHtml(v), TypeError, String(v));
  for (const v of [undefined, null, '<p>x</p>', {}, { tag: 'p' }, { children: [] }]) {
    assert.throws(() => htmlTreeToMarkdown(v), TypeError, JSON.stringify(v));
  }
});
