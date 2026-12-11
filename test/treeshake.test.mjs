/**
 * What a tool that never calls a method still carries. A table built by a top-level call stays in every bundle unless
 * the call is marked pure: 4.135.0 and 4.135.1 put `TRAIL_TIERS` (about 450 bytes) into every tool on the package.
 * Each import below is bundled alone from the built package, minified, and must not hold the layout method's table.
 * And the zip library the world-file readers import stays out of a bundle that only lays out (a mapper bundled
 * trailByPlace from a tarball extract with no fflate beside it, 2026-11-10): fflate resolved here, as an install has it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { buildSync } from 'esbuild';

const DIST = fileURLToPath(new URL('../dist/index.js', import.meta.url));

function bundle(name, { external = ['fflate'], from = DIST } = {}) {
  return buildSync({
    stdin: { contents: `import { ${name} } from ${JSON.stringify(from)}; console.log(${name});`, resolveDir: dirname(from), loader: 'js' },
    bundle: true, external, minify: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'silent',
  }).outputFiles[0].text;
}

for (const name of ['mapSpace', 'layoutOf', 'worldGraph', 'layoutByLinks3d', 'OwV2Client']) {
  test(`a bundle of ${name} alone leaves the layout method's floors out`, () => {
    assert.ok(!bundle(name).includes('location, object, zone'));
  });
}

test('the control: a bundle that reads the floors keeps them', () => {
  assert.ok(bundle('TRAIL_TIERS').includes('location, object, zone'));
});

// The by-kind layout's anchor table (253 points): one anchor's digits, which survive minifying whatever its form.
const ANCHOR_DIGITS = '8660254037844387';
for (const name of ['mapSpace', 'layoutOf', 'worldGraph', 'trailByPlace', 'layoutAround', 'layoutByLinks3d', 'OwV2Client']) {
  test(`a bundle of ${name} alone leaves the by-kind anchor table out`, () => {
    assert.ok(!bundle(name).includes(ANCHOR_DIGITS));
  });
}

test('the control: a bundle that lays out by kind keeps the anchor table', () => {
  assert.ok(bundle('layoutByKind').includes(ANCHOR_DIGITS));
});

// The by-links-3d layout's directions table (703 directions): one direction's digits.
const DIRECTION_DIGITS = '7373688780783197';
for (const name of ['mapSpace', 'layoutOf', 'worldGraph', 'trailByPlace', 'layoutByKind', 'layoutAround', 'BY_LINKS_3D_REST', 'OwV2Client']) {
  test(`a bundle of ${name} alone leaves the by-links-3d directions table out`, () => {
    assert.ok(!bundle(name).includes(DIRECTION_DIGITS));
  });
}

test('the control: a bundle that lays out by links in 3D keeps the directions table', () => {
  assert.ok(bundle('layoutByLinks3d').includes(DIRECTION_DIGITS));
});

// The by-links-3d layout's golden angle, a top-level constant: it stays out of a bundle that never lays out in 3D.
const GOLD_DIGITS = '399963229728653';
for (const name of ['mapSpace', 'layoutOf', 'worldGraph', 'trailByPlace', 'layoutByKind', 'layoutAround', 'OwV2Client']) {
  test(`a bundle of ${name} alone leaves the by-links-3d golden angle out`, () => {
    const text = bundle(name);
    assert.ok(!text.includes(GOLD_DIGITS) && !text.includes('sqrt(5)'));
  });
}

test('the control: a bundle that lays out by links in 3D keeps the golden angle', () => {
  assert.ok(bundle('layoutByLinks3d').includes(GOLD_DIGITS));
});

// fflate's own error words survive minifying, where its function names do not.
const FFLATE = /invalid block type|unexpected EOF|invalid zip data/;
for (const name of ['trailByPlace', 'mapSpace', 'layoutOf', 'layoutByLinks3d']) {
  test(`a bundle of ${name} alone carries none of the zip library`, () => {
    assert.ok(!FFLATE.test(bundle(name, { external: [] })));
  });
}

test('the control: a bundle that reads a world file carries the zip library', () => {
  assert.ok(FFLATE.test(bundle('readWorldFile', { external: [] })));
});

// The sign-in subpath: a tool that only reads pasted text carries none of the sentences, and a tool that
// only signs in carries none of the readers' tables; the main entry carries none of the subpath.
const SIGNIN = fileURLToPath(new URL('../dist/signin.js', import.meta.url));
const SENTENCE = 'Nothing here needs an account.';
for (const name of ['readWayIn', 'worldsOf', 'finishSignIn', 'isSignInEnded', 'EXAMPLE_WORLD']) {
  test(`a bundle of ${name} alone from the sign-in subpath leaves the sign-in words and the layout tables out`, () => {
    const text = bundle(name, { from: SIGNIN });
    assert.ok(!text.includes(SENTENCE));
    assert.ok(!text.includes(ANCHOR_DIGITS) && !text.includes(DIRECTION_DIGITS) && !text.includes('location, object, zone'));
  });
}

test('the control: a bundle of SIGN_IN_WORDS keeps the words', () => {
  assert.ok(bundle('SIGN_IN_WORDS', { from: SIGNIN }).includes(SENTENCE));
});

for (const name of ['OwV2Client', 'parseOwLink', 'detectKeyKind']) {
  test(`a bundle of ${name} alone from the main entry carries none of the sign-in subpath`, () => {
    const text = bundle(name);
    assert.ok(!text.includes(SENTENCE) && !text.includes('Co-builder') && !text.includes('0695db52-5433-7332-8000-db7fe10da375'));
  });
}

// The field descriptions (every field's sentence from the schema, about 27 kB): only fieldDescription carries them.
const DESCRIPTION_WORDS = 'UUID half of the generic link';
for (const name of ['fieldLabel', 'FIELD_SCHEMA', 'ELEMENT_TYPES', 'OwV2Client']) {
  test(`a bundle of ${name} alone leaves the field descriptions out`, () => {
    assert.ok(!bundle(name).includes(DESCRIPTION_WORDS));
  });
}

test('the control: a bundle of fieldDescription keeps the field descriptions', () => {
  assert.ok(bundle('fieldDescription').includes(DESCRIPTION_WORDS));
});
