/**
 * What the waymark entry loads: dist/waymark.js and every file it imports, followed transitively. A menu beside a
 * name carries no world-file or zip code, so no file it reaches imports fflate; and it carries no code it never calls,
 * so what it reaches stays under a gzipped budget (the entry is built in a pass of its own, sharing no chunk with the
 * package's other entries, whose shared chunk holds the schema tables). Built apart, it carries its own copy of
 * OwAddressError, and an address it refuses is still `instanceof` the root's class. Runs against the built bundle
 * (dist), same as the other tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';
import { mountWaymark } from '../dist/waymark.js';
import { OwAddressError } from '../dist/index.js';

const ENTRY = new URL('../dist/waymark.js', import.meta.url);
// A static import or export-from, a bare import, or a dynamic import(): the specifier is the quoted string.
const SPECIFIER = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
// Gzipped at level 9, the files the entry reaches add up to at most this many bytes. 17000 when the entry was first
// built apart (16182); 17500 since a bad tools row is left out and reported, code the menu calls (17090);
// 18000 since the View row and the box its card opens in (17878; what the card holds is its own entry, waymark-card);
// 19000 since a box stands fixed to the window where a narrow pane would clip it, and follows its mark (18493).
const BUDGET = 19000;

/** Every file the entry reaches, each with its bytes and the specifiers it names. */
function reached(entry) {
  const out = new Map();
  const queue = [entry];
  while (queue.length > 0) {
    const url = queue.shift();
    if (out.has(url.href)) continue;
    const bytes = readFileSync(fileURLToPath(url));
    const specifiers = [...bytes.toString('utf8').matchAll(SPECIFIER)].map(m => m[1]);
    out.set(url.href, { bytes, specifiers });
    for (const s of specifiers) if (s.startsWith('.')) queue.push(new URL(s, url));
  }
  return out;
}

test('the waymark entry reaches no file that imports fflate', () => {
  const files = reached(ENTRY);
  const zip = [...files].filter(([, { specifiers }]) => specifiers.includes('fflate')).map(([href]) => href.split('/').pop());
  assert.deepEqual(zip, [], `these files the waymark entry loads import fflate: ${zip.join(', ')}`);
});

test(`the waymark entry and what it reaches weigh at most ${BUDGET} bytes gzipped`, () => {
  const files = reached(ENTRY);
  const sizes = [...files].map(([href, { bytes }]) => [href.split('/').pop(), gzipSync(bytes, { level: 9 }).length]);
  const total = sizes.reduce((sum, [, n]) => sum + n, 0);
  assert.ok(total <= BUDGET, `the entry reaches ${total} bytes gzipped (${sizes.map(([f, n]) => `${f} ${n}`).join(', ')}); the budget is ${BUDGET}`);
});

test('an address the waymark refuses is instanceof the root\'s OwAddressError, though its bundle holds its own copy', () => {
  const doc = new Window({ url: 'https://surface.example/w/x' }).document;
  doc.body.innerHTML = '<h1 class="name">Governor Threadsworth</h1>';
  const options = {
    world: { id: 'moppetopia', name: 'M' },
    element: { id: '0698c9de-e66f-782b-8000-bf427f5471c4', type: 'character', name: 'Governor Threadsworth' },
    reader: 'member',
  };
  let thrown;
  try { mountWaymark(doc.querySelector('.name'), options); } catch (err) { thrown = err; }
  assert.ok(thrown, 'the waymark refused the address');
  assert.notEqual(Object.getPrototypeOf(thrown), OwAddressError.prototype, 'the control: a class of its own bundle, not the root\'s');
  assert.ok(thrown instanceof OwAddressError, 'instanceof reads the brand across bundles');
  assert.equal(thrown.reason, 'bad_world');
  // Everything else answers as instanceof always did.
  assert.ok(new OwAddressError('bad_id') instanceof OwAddressError);
  assert.ok(new OwAddressError('bad_id') instanceof Error);
  for (const other of [Object.assign(new Error('x'), { name: 'OwAddressError', reason: 'bad_world' }), {}, null, undefined, 'OwAddressError']) {
    assert.ok(!(other instanceof OwAddressError), `${String(other)} is not an OwAddressError`);
  }
});
