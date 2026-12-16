/**
 * What the package adds to Atlas's drawing (src/markdown.ts, 4.257.0): only an ow:// address reaches the caller's
 * owLink, the standard's set for links being http, https and ow://. Atlas's module hands owLink every other address
 * too, javascript: and data: among them, so a caller that writes the address into an href would draw a script link.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from '../dist/index.js';

const seen = [];
const careless = (address, label) => {
  seen.push(address);
  return `<a href="${address}">${label}</a>`;
};

test('an address that is not http(s), mailto or ow:// never reaches owLink, and shows as its label', () => {
  for (const address of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///x', '#/w/1', 'element/x', '//x.example/y']) {
    seen.length = 0;
    const html = markdownToHtml(`[go](${address})`, { owLink: careless });
    assert.deepEqual(seen, [], `${address}: owLink was not asked`);
    assert.doesNotMatch(html, /href/, `${address}: no link drawn`);
    assert.match(html, /go/, `${address}: the label stays`);
  }
});

test('an ow:// address reaches owLink as written, in any case of its scheme', () => {
  for (const address of ['ow://character/0192a000-0000-7000-8000-000000000001', 'OW://character/x']) {
    seen.length = 0;
    const html = markdownToHtml(`[Ada](${address})`, { owLink: careless });
    assert.deepEqual(seen, [address]);
    assert.match(html, new RegExp(`<a href="${address.replace(/[/.]/g, '\\$&')}">Ada</a>`));
  }
});

test('owLink returning null leaves the label; no owLink leaves every ow:// label as text', () => {
  assert.doesNotMatch(markdownToHtml('[Ada](ow://character/x)', { owLink: () => null }), /<a /);
  assert.doesNotMatch(markdownToHtml('[Ada](ow://character/x)'), /<a /);
});

test('http(s) and mailto are drawn by the module itself, never through owLink', () => {
  seen.length = 0;
  const html = markdownToHtml('[a](https://example.org/x) [b](mailto:b@example.org)', { owLink: careless });
  assert.deepEqual(seen, []);
  assert.match(html, /<a href="https:\/\/example\.org\/x" target="_blank" rel="noopener noreferrer">a<\/a>/);
  assert.match(html, /b \(b@example\.org\)/);
  assert.doesNotMatch(html, /mailto/);
});
