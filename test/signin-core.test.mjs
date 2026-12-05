/**
 * `@onlyworlds/sdk/signin`, the sign-in core with no screen: what a pasted text is (every case in
 * fixtures/way-in-cases.json), the account's worlds in name order with their role words, the client's
 * sign-in with its refusals answered as values, when a sign-in has ended, and the sentences.
 *
 * The sentences and words are a drawn sheet's, copied byte for byte. With OW_SIGNIN_SHEET set to that
 * sheet's HTML file, a test holds them to it; without it (CI) that test is skipped and says why.
 * Runs against dist.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OwV2Client, OwApiError, OwSignInError, isDemoKey } from '../dist/index.js';
import {
  ROLE_WORDS, worldsOf, readWayIn, SIGN_IN_WORDS, signInSentence, beginSignIn, finishSignIn, hasEnded,
  isSignInEnded, EXAMPLE_WORLD,
} from '../dist/signin.js';
import { objectParameters } from './options-surface.mjs';

const CASES = JSON.parse(readFileSync(new URL('./fixtures/way-in-cases.json', import.meta.url), 'utf8'));

// -- readWayIn ------------------------------------------------------------------

test('readWayIn: every case of the cases file reads as its expect, whole', () => {
  assert.ok(CASES.cases.length >= 50, `${CASES.cases.length} cases read`);
  for (const c of CASES.cases) {
    assert.deepEqual(readWayIn(c.input), c.expect, `${c.name}: ${JSON.stringify(c.input)}`);
  }
});

test('readWayIn: the cases cover every kind and every reason, and each names its source or says it is the reading\'s own', () => {
  const kinds = new Set(CASES.cases.map((c) => c.expect.kind));
  assert.deepEqual([...kinds].sort(), ['address', 'invite', 'key', 'none', 'world']);
  const reasons = new Set(CASES.cases.filter((c) => c.expect.kind === 'none').map((c) => c.expect.reason));
  assert.deepEqual([...reasons].sort(), ['account_page', 'bad_address', 'bad_shape', 'empty', 'mcp_address', 'other_ai_key', 'pin',
    'refresh_token', 'seat_secret', 'shared_page', 'unknown']);
  const keyKinds = new Set(CASES.cases.filter((c) => c.expect.kind === 'key').map((c) => c.expect.keyKind));
  assert.deepEqual([...keyKinds].sort(), ['account', 'legacy', 'read', 'write']);
  for (const c of CASES.cases) {
    assert.ok(c.keel === null || new RegExp(`^keel \\S+:\\d+(-\\d+)? at ${CASES.keel}$`).test(c.keel), `${c.name}: ${c.keel}`);
    assert.equal(typeof c.why, 'string', c.name);
  }
});

test('readWayIn: a text that is not a string is a TypeError', () => {
  for (const v of [undefined, null, 42, ['0000000001'], { key: 'x' }]) {
    assert.throws(() => readWayIn(v), (e) => e instanceof TypeError && /^readWayIn takes a string/.test(e.message), String(v));
  }
});

// -- ROLE_WORDS and worldsOf ----------------------------------------------------------

test('ROLE_WORDS: one word for each role, frozen', () => {
  assert.deepEqual({ ...ROLE_WORDS }, { owner: 'Owner', co_builder: 'Co-builder', contributor: 'Contributor', guest: 'Guest' });
  assert.ok(Object.isFrozen(ROLE_WORDS));
});

const ID = (n) => `0195a000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const row = (id, name, role, memberRole) => ({
  id, name, role, public_read: id.endsWith('1'), keys: [],
  ...(memberRole === undefined ? {} : { member_role: memberRole }),
});

function accountClient(rows, calls) {
  return new OwV2Client({
    apiKey: 'ow_a_test',
    fetch: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ data: rows }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
}

test('worldsOf: one read; yours then shared, each by folded name by code point, then id; role words; a null role', async () => {
  // Mixed order, owned and shared interleaved, as a test of the split and the order (the server sends owned first, by name).
  const rows = [
    row(ID(30), 'HARBOUR', 'owner'),
    row(ID(8), 'Zeta', 'collaborator', 'guest'),
    row(ID(20), 'Harbour', 'owner'),
    row(ID(7), 'alpha', 'collaborator', null),
    row(ID(10), 'harbour ', 'owner'),
    row(ID(5), 'Beta', 'collaborator', 'co_builder'),
    row(ID(4), '\u{10400}', 'owner'), // folds to U+10428: after U+FF41 by code point, before it by UTF-16 unit
    row(ID(3), 'Ａ', 'owner'), // full-width A, folds to U+FF41
    row(ID(2), 'Beta', 'collaborator', 'contributor'),
    row(ID(1), 'Apple', 'owner'),
    row(ID(6), 'Gamma', 'collaborator', 'steward'),
    row(ID(9), 'Delta', 'collaborator'),
  ];
  const calls = [];
  const { yours, shared } = await worldsOf(accountClient(rows, calls));
  assert.equal(calls.length, 1, 'listAccountWorlds read once');
  assert.match(String(calls[0].url), /\/account\/worlds$/);
  assert.deepEqual(yours.map((r) => [r.name, r.id]), [
    ['Apple', ID(1)],
    ['harbour ', ID(10)], // three names alike once trimmed and folded: by id, never by the names as written
    ['Harbour', ID(20)],
    ['HARBOUR', ID(30)],
    ['Ａ', ID(3)],
    ['\u{10400}', ID(4)],
  ]);
  assert.ok(yours.every((r) => r.role === 'owner' && r.roleWord === 'Owner'));
  assert.deepEqual(shared.map((r) => [r.name, r.id, r.role, r.roleWord]), [
    ['alpha', ID(7), null, null],
    ['Beta', ID(2), 'contributor', 'Contributor'],
    ['Beta', ID(5), 'co_builder', 'Co-builder'],
    ['Delta', ID(9), null, null],
    ['Gamma', ID(6), 'steward', null], // a role this package does not know: carried, no word
    ['Zeta', ID(8), 'guest', 'Guest'],
  ]);
  const apple = yours[0];
  assert.equal(apple.publicRead, true);
  assert.deepEqual(apple.world, rows[9], 'the row as listAccountWorlds returned it');
  assert.deepEqual(Object.keys(apple), ['id', 'name', 'role', 'roleWord', 'publicRead', 'world']);
  assert.equal(shared[2].publicRead, false);
});

test('worldsOf: a client on any other key is listAccountWorlds\'s own TypeError, and nothing is sent', async () => {
  for (const apiKey of ['ow_w_test', 'ow_r_test', '0000000001', undefined]) {
    const calls = [];
    const client = new OwV2Client({ apiKey, fetch: async (url) => { calls.push(url); throw new Error('no fetch expected'); } });
    let mine;
    try { await client.listAccountWorlds(); } catch (e) { mine = e; }
    await assert.rejects(worldsOf(client), (e) => e instanceof TypeError && e.message === mine.message, String(apiKey));
    assert.equal(calls.length, 0);
  }
});

// -- The sentences ------------------------------------------------------------------

const CANCELLED = 'Sign in with OnlyWorlds was cancelled. Nothing changed.';
const REFUSED = 'OnlyWorlds did not take that sign-in: it may have waited too long. Press Sign in with OnlyWorlds again.';
/** Every reason OwSignInError has, and its sentence (null: none here). */
const REASONS = {
  invalid_credentials: null,
  invalid_grant: REFUSED,
  state_mismatch: null,
  cancelled: CANCELLED,
  email_unverified: null,
  rate_limited: null,
  offline: null,
  mint_failed: null,
  failed: null,
};

test('signInSentence: cancelled, refused and ended have the sheet\'s sentences; every other reason is null', () => {
  for (const [reason, want] of Object.entries(REASONS)) assert.equal(signInSentence(reason), want, reason);
  assert.equal(signInSentence('ended', { tool: 'Harbour Lens' }), 'Your sign-in ended on OnlyWorlds, so Harbour Lens is signed out. Sign in again to go on.');
  assert.equal(signInSentence('cancelled', { tool: 'Harbour Lens' }), CANCELLED, 'a tool given where none is needed changes nothing');
  assert.equal(signInSentence('no_such_reason'), null);
});

test('signInSentence: ended needs the tool\'s name; an unknown option is refused by name', () => {
  for (const opts of [undefined, {}, { tool: '' }, { tool: '  ' }, { tool: 7 }]) {
    assert.throws(() => signInSentence('ended', opts), (e) => e instanceof TypeError && /names the tool/.test(e.message), JSON.stringify(opts));
  }
  assert.throws(() => signInSentence('cancelled', { tool: 'T', __unknown__: 1 }),
    (e) => e instanceof TypeError && e.message.startsWith("signInSentence: unknown option '__unknown__'.") && /The keys are tool\./.test(e.message));
});

test('the reasons this test knows are the ones the package declares', () => {
  const dts = readFileSync(new URL('../dist/signin.d.ts', import.meta.url), 'utf8');
  const m = /type OwSignInReason = ([^;]+);/.exec(dts);
  assert.ok(m, 'OwSignInReason read');
  const declared = [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual(declared, Object.keys(REASONS).sort(), 'a new reason: give it a sentence or null in signInSentence and here');
});

test('SIGN_IN_WORDS: the words, frozen', () => {
  assert.ok(Object.isFrozen(SIGN_IN_WORDS));
  assert.deepEqual({ ...SIGN_IN_WORDS }, {
    signIn: 'Sign in with OnlyWorlds',
    nothingNeedsAccount: 'Nothing here needs an account.',
    usesAccountInBrowser: 'It uses the account signed in on onlyworlds.com in this browser.',
    signingIn: 'Signing in…',
    stop: 'Stop',
    opensInBrowser: 'Opens onlyworlds.com in your browser and brings the sign-in back here.',
    signedInAs: 'Signed in as',
    yourWorlds: 'Your worlds',
    sharedWithYou: 'Shared with you',
    signOut: 'Sign out',
  });
});

const SHEET = process.env.OW_SIGNIN_SHEET;
const sheetSkip = !SHEET ? 'OW_SIGNIN_SHEET is not set: the drawn sheet the words are copied from is not in this checkout'
  : !existsSync(SHEET) ? `OW_SIGNIN_SHEET names no file (${SHEET})` : false;

test('the words and sentences stand in the drawn sheet byte for byte', { skip: sheetSkip }, () => {
  const html = readFileSync(SHEET, 'utf8');
  for (const [k, s] of Object.entries(SIGN_IN_WORDS)) assert.ok(html.includes(`>${s}<`), `SIGN_IN_WORDS.${k}: ${JSON.stringify(s)} is not a text of the sheet`);
  for (const [k, s] of Object.entries(ROLE_WORDS)) assert.ok(html.includes(`>${s}<`), `ROLE_WORDS.${k}: ${JSON.stringify(s)} is not a text of the sheet`);
  for (const r of ['cancelled', 'invalid_grant']) assert.ok(html.includes(`<span>${signInSentence(r)}</span>`), `${r}'s sentence is not the sheet's`);
  const ended = /<span>(Your sign-in ended on OnlyWorlds, so (.+?) is signed out\. Sign in again to go on\.)<\/span>/.exec(html);
  assert.ok(ended, 'the sheet draws the ended sentence');
  assert.equal(signInSentence('ended', { tool: ended[2] }), ended[1]);
});

// -- The sign-in ----------------------------------------------------------------------

function memory() {
  const m = new Map();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), remove: (k) => m.delete(k) };
}
const RETURN = 'https://tool.example/signin/callback';

async function begun(fetchImpl) {
  const client = new OwV2Client({ fetch: fetchImpl });
  const storage = memory();
  const { state } = await beginSignIn(client, { clientId: 'tool', redirectUri: RETURN, resume: { open: 'w1' }, storage, navigate: false });
  return { client, storage, state };
}
const answer = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('beginSignIn is the client\'s signInWithOnlyWorlds, the options handed over as they are', async () => {
  const opts = { clientId: 'tool', redirectUri: RETURN };
  const seen = [];
  const out = await beginSignIn({ signInWithOnlyWorlds: async (o) => { seen.push(o); return { url: 'u', state: 's' }; } }, opts);
  assert.deepEqual(out, { url: 'u', state: 's' });
  assert.equal(seen[0], opts);
  const client = new OwV2Client({ fetch: async () => { throw new Error('no fetch expected'); } });
  await assert.rejects(beginSignIn(client, { ...opts, storage: memory(), navigate: false, __unknown__: 1 }), (e) => e instanceof TypeError && /'__unknown__'/.test(e.message));
});

test('finishSignIn: signed in, with endsAt as a Date or null', async () => {
  const ok = { token: 'ow_a_t', token_id: 'tid', expires_at: '2026-12-06T10:00:00Z', token_type: 'bearer', account: { id: 'a1', username: 'reader' } };
  let { client, storage, state } = await begun(answer(200, ok));
  let done = await finishSignIn(client, { clientId: 'tool', storage, url: `${RETURN}?code=c1&state=${state}` });
  assert.equal(done.ok, true);
  assert.equal(done.signedIn.token, 'ow_a_t');
  assert.deepEqual(done.signedIn.account, { id: 'a1', username: 'reader' });
  assert.deepEqual(done.signedIn.resume, { open: 'w1' });
  assert.equal(done.signedIn.expiresAt, '2026-12-06T10:00:00Z');
  assert.ok(done.signedIn.endsAt instanceof Date);
  assert.equal(done.signedIn.endsAt.toISOString(), '2026-12-06T10:00:00.000Z');

  ({ client, storage, state } = await begun(answer(200, { ...ok, expires_at: null })));
  done = await finishSignIn(client, { clientId: 'tool', storage, url: `${RETURN}?code=c1&state=${state}` });
  assert.equal(done.ok, true);
  assert.equal(done.signedIn.endsAt, null);
});

test('finishSignIn: each refusal the client gives is answered with its reason, sentence and resume, never thrown', async () => {
  const runs = [
    ['cancelled', answer(500, {}), (s) => `${RETURN}?error=access_denied&state=${s}`],
    ['invalid_grant', answer(400, { error: { code: 'invalid_grant', message: 'm' } }), (s) => `${RETURN}?code=c&state=${s}`],
    ['rate_limited', answer(429, { error: { code: 'rate_limited', message: 'm' } }), (s) => `${RETURN}?code=c&state=${s}`],
    ['offline', async () => { throw new TypeError('network'); }, (s) => `${RETURN}?code=c&state=${s}`],
    ['failed', answer(500, {}), (s) => `${RETURN}?code=c&state=${s}`],
    ['state_mismatch', answer(500, {}), () => `${RETURN}?code=c&state=another`],
  ];
  for (const [reason, fetchImpl, url] of runs) {
    const { client, storage, state } = await begun(fetchImpl);
    const done = await finishSignIn(client, { clientId: 'tool', storage, url: url(state) });
    assert.equal(done.ok, false, reason);
    assert.equal(done.reason, reason);
    assert.equal(done.sentence, REASONS[reason], reason);
    assert.deepEqual(done.resume, { open: 'w1' }, reason);
    assert.ok(done.error instanceof OwSignInError && done.error.reason === reason, reason);
  }
});

test('finishSignIn: every reason OwSignInError has, from any client, is answered', async () => {
  for (const [reason, sentence] of Object.entries(REASONS)) {
    const client = { completeSignIn: async () => { throw new OwSignInError(reason, 'm', { resume: reason === 'failed' ? undefined : { r: reason } }); } };
    const done = await finishSignIn(client, { clientId: 'tool' });
    assert.deepEqual({ ok: done.ok, reason: done.reason, sentence: done.sentence, resume: done.resume },
      { ok: false, reason, sentence, resume: reason === 'failed' ? null : { r: reason } });
  }
});

test('finishSignIn: any other error is thrown as it is', async () => {
  const client = new OwV2Client({ fetch: async () => { throw new Error('no fetch expected'); } });
  await assert.rejects(finishSignIn(client, { clientId: 'tool', storage: memory(), url: RETURN, __unknown__: 1 }), (e) => e instanceof TypeError && /'__unknown__'/.test(e.message));
  const boom = new RangeError('boom');
  await assert.rejects(finishSignIn({ completeSignIn: async () => { throw boom; } }, { clientId: 'tool' }), (e) => e === boom);
});

test('hasEnded: false before endsAt, true from the instant it is reached; false with no end', () => {
  const end = new Date('2026-12-06T10:00:00.000Z');
  const at = (ms) => new Date(end.getTime() + ms);
  assert.equal(hasEnded({ endsAt: end }, at(-1)), false);
  assert.equal(hasEnded({ endsAt: end }, at(0)), true);
  assert.equal(hasEnded({ endsAt: end }, at(1)), true);
  assert.equal(hasEnded({ endsAt: null }, at(1e12)), false);
  assert.equal(hasEnded({ endsAt: new Date('nope') }, at(0)), false);
  assert.equal(hasEnded({ endsAt: new Date(Date.now() + 60_000) }), false, 'now by default');
  assert.equal(hasEnded({ endsAt: new Date(Date.now() - 60_000) }), true, 'now by default');
});

test('isSignInEnded: the server\'s 401 key_revoked, on an account token when the client is given', () => {
  const revoked = new OwApiError(401, 'key_revoked', 'This token has been revoked.', null, null, 'authentication_error');
  const account = new OwV2Client({ apiKey: 'ow_a_test' });
  const world = new OwV2Client({ apiKey: 'ow_w_test' });
  assert.equal(isSignInEnded(revoked), true);
  assert.equal(isSignInEnded(revoked, account), true);
  assert.equal(isSignInEnded(revoked, world), false, 'a world key revoked is not a sign-in ended');
  assert.equal(isSignInEnded(new OwApiError(401, 'invalid_credentials', 'm', null, null)), false);
  assert.equal(isSignInEnded(new OwApiError(403, 'key_revoked', 'm', null, null)), false);
  assert.equal(isSignInEnded(new OwSignInError('invalid_grant', 'm')), false);
  assert.equal(isSignInEnded(Object.assign(new Error('This token has been revoked.'), { status: 401, code: 'key_revoked' })), false, 'only an OwApiError');
  assert.equal(isSignInEnded(undefined), false);
});

test('two copies of the package: the core answers the other copy\'s refusal and ended sign-in as its own', async (t) => {
  // A page that loads the main entry and the subpath from a CDN that builds each entry on its own holds
  // two copies, each with its own error classes. A second copy of dist, inside node_modules so that its
  // bare imports resolve, stands for the client's copy.
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'two-copies-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(fileURLToPath(new URL('../dist/', import.meta.url)), join(dir, 'dist'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n'); // as the package's own says: Node 18 reads it as CommonJS without
  const other = await import(pathToFileURL(join(dir, 'dist', 'index.js')).href);
  assert.notEqual(other.OwApiError, OwApiError, 'a second copy, not the same classes');
  assert.equal(new other.OwApiError(401, 'key_revoked', 'm', null, null) instanceof OwApiError, false, 'instanceof cannot see across copies');

  const refusal = new other.OwSignInError('cancelled', 'm', { resume: '/here' });
  const done = await finishSignIn({ completeSignIn: async () => { throw refusal; } }, { clientId: 'tool' });
  assert.deepEqual(
    { ok: done.ok, reason: done.reason, sentence: done.sentence, resume: done.resume, error: done.error },
    { ok: false, reason: 'cancelled', sentence: signInSentence('cancelled'), resume: '/here', error: refusal },
  );

  assert.equal(isSignInEnded(new other.OwApiError(401, 'key_revoked', 'm', null, null)), true);
  assert.equal(isSignInEnded(new other.OwApiError(401, 'key_revoked', 'm', null, null), { keyKind: 'world' }), false);
  assert.equal(isSignInEnded(new other.OwApiError(401, 'invalid_credentials', 'm', null, null)), false);

  // An error that only looks like one by its fields is still not one.
  const boom = Object.assign(new Error('x'), { reason: 'cancelled' });
  await assert.rejects(finishSignIn({ completeSignIn: async () => { throw boom; } }, { clientId: 'tool' }), (e) => e === boom);
});

// -- The example world and the surface -------------------------------------------------------

test('EXAMPLE_WORLD: Moppetopia, by its id, name and demo key; frozen', () => {
  assert.deepEqual({ ...EXAMPLE_WORLD }, { id: '0695db52-5433-7332-8000-db7fe10da375', name: 'Moppetopia', apiKey: '0000000001' });
  assert.ok(Object.isFrozen(EXAMPLE_WORLD));
  assert.deepEqual(readWayIn(EXAMPLE_WORLD.id), { kind: 'world', worldId: EXAMPLE_WORLD.id });
  assert.ok(isDemoKey(EXAMPLE_WORLD.apiKey));
});

test('the subpath\'s object parameters: one options object, fenced above; the rest is data', () => {
  assert.deepEqual(objectParameters('../src/signin/index.ts').sort(), [
    'beginSignIn#0', // the client
    'beginSignIn#1', // the client's own options, fenced by signInWithOnlyWorlds
    'finishSignIn#0', // the client
    'finishSignIn#1', // the client's own options, fenced by completeSignIn
    'hasEnded#0', // a finished sign-in
    'isSignInEnded#1', // the client
    'signInSentence#1', // fenced: signInSentence's own
    'worldsOf#0', // the client
  ]);
});
