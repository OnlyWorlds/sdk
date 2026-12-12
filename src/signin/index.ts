/**
 * `@onlyworlds/sdk/signin`: what every tool with Sign in with OnlyWorlds does the same way, with no
 * screen. The account's worlds in one order with one word for each role (`worldsOf`, `ROLE_WORDS`),
 * what a pasted text is (`readWayIn`), the sign-in's sentences said once (`SIGN_IN_WORDS`,
 * `signInSentence`), the client's two sign-in methods with their refusals answered as values
 * (`beginSignIn`, `finishSignIn`), when a sign-in has ended (`hasEnded`, `isSignInEnded`), and a
 * public world to look at before anything is given (`EXAMPLE_WORLD`).
 *
 * ```ts
 * import { OwV2Client } from '@onlyworlds/sdk';
 * import { finishSignIn, worldsOf } from '@onlyworlds/sdk/signin';
 *
 * const done = await finishSignIn(new OwV2Client(), { clientId: 'my-tool' });
 * if (done.ok) {
 *   const { yours, shared } = await worldsOf(new OwV2Client({ apiKey: done.signedIn.token }));
 * }
 * ```
 *
 * Nothing here decides what one world means for a tool (opening it unasked, say): `worldsOf` hands
 * the list and the tool decides. Nothing new is sent on the wire: the sign-in is the client's.
 */

import { OwApiError, OwSignInError, type OwSignInReason } from '../v2/errors';
import type { OwSignInBegin, OwSignInBegun, OwSignInComplete, OwSignInResult } from '../v2/oauth';
import type { OwAccountWorld, OwMemberRole } from '../v2/types';
import { detectKeyKind, isDemoKey, type OwKeyKind } from '../v2/keys';
import { OwAddressError, parseOwLink, type OwAddressReading, type OwAddressReason } from '../address';
import { fold, trimWhiteSpace } from '../room';
import { byCodePoint } from '../message';
import { refuseUnknownOptions } from '../options';

/**
 * What these functions ask of a client, each only its own part: an `OwV2Client` is one. Written as its
 * shape, so a client from the package's main entry fits it.
 */
export interface OwSignInClient {
  readonly keyKind: OwKeyKind;
  listAccountWorlds(): Promise<OwAccountWorld[]>;
  signInWithOnlyWorlds(opts: OwSignInBegin): Promise<OwSignInBegun>;
  completeSignIn(opts: OwSignInComplete): Promise<OwSignInResult>;
}

// -- Role words -------------------------------------------------------------

/** A world's role for the signed-in account: `owner` for its own worlds, else the membership's role. */
export type OwWorldRole = 'owner' | 'co_builder' | 'contributor' | 'guest';

/**
 * The one word shown for each role, in sentence case: `owner` is Owner, `co_builder` Co-builder,
 * `contributor` Contributor, `guest` Guest. The membership roles are the server's own
 * (`OwMemberRole`); `owner` is the account world row's own `role`.
 */
export const ROLE_WORDS: Readonly<Record<OwWorldRole, string>> = /* @__PURE__ */ Object.freeze({
  owner: 'Owner',
  co_builder: 'Co-builder',
  contributor: 'Contributor',
  guest: 'Guest',
});

// -- The account's worlds ---------------------------------------------------

/** One world of the account, as `worldsOf` lists it. */
export interface OwAccountWorldRow {
  id: string;
  name: string;
  /**
   * `owner` on the account's own worlds; on a shared world the membership's role as the server sent
   * it (`co_builder`, `contributor`, `guest`, or a role this package does not know yet), and null
   * when the row carries none.
   */
  role: OwWorldRole | OwMemberRole | null;
  /** The role's word from `ROLE_WORDS`; null when the role is null or one the table does not hold. */
  roleWord: string | null;
  /** Whether anyone may read the world. */
  publicRead: boolean;
  /** The row as `listAccountWorlds` returned it. */
  world: OwAccountWorld;
}

/** `worldsOf`'s answer: the account's own worlds, then the worlds shared with it, each in name order. */
export interface OwAccountWorldsOf {
  yours: OwAccountWorldRow[];
  shared: OwAccountWorldRow[];
}

function rowOf(world: OwAccountWorld): OwAccountWorldRow {
  const own = world.role === 'owner';
  const member = typeof world.member_role === 'string' && world.member_role !== '' ? world.member_role : null;
  const role = own ? 'owner' : member;
  const roleWord = role !== null && Object.prototype.hasOwnProperty.call(ROLE_WORDS, role) ? ROLE_WORDS[role as OwWorldRole] : null;
  return { id: world.id, name: world.name, role, roleWord, publicRead: world.public_read === true, world };
}

// The name order the published profiles state (charter.md, rule for the Domains, serial 141): by the
// name trimmed and folded as room.md defines it once, the folds compared by code point as written
// (never by UTF-16 unit, a collation or a locale; nothing normalized), then by id as written, by code
// point. Two names that fold alike are told apart by id alone.
function byName(a: OwAccountWorldRow, b: OwAccountWorldRow): number {
  const an = typeof a.name === 'string' ? a.name : '';
  const bn = typeof b.name === 'string' ? b.name : '';
  return byCodePoint(fold(an), fold(bn)) || byCodePoint(String(a.id), String(b.id));
}

/**
 * The account's worlds for a picker: `listAccountWorlds()` read once, its rows split into `yours`
 * (the account owns them) and `shared` (it is a member), each ordered by name (trimmed, without regard
 * to case, compared by code point), then by id. Each row carries its role and the role's word from
 * `ROLE_WORDS`. Which world to open, if any, is the tool's to decide. The client holds an account
 * token (`ow_a_`): any other key is the TypeError `listAccountWorlds` gives, and nothing is sent.
 */
export async function worldsOf(client: Pick<OwSignInClient, 'listAccountWorlds'>): Promise<OwAccountWorldsOf> {
  const rows = (await client.listAccountWorlds()).map(rowOf);
  return {
    yours: rows.filter((r) => r.role === 'owner').sort(byName),
    shared: rows.filter((r) => r.role !== 'owner').sort(byName),
  };
}

// -- What a pasted text is --------------------------------------------------

/** Why `readWayIn` read a text as no way in. */
export type OwWayInRefusal =
  /** Nothing, or whitespace alone. */
  | 'empty'
  /** A key's or a join code's prefix with a body of the wrong length or characters. */
  | 'bad_shape'
  /** A text that starts as a world's address does (`ow://`, `https://www.onlyworlds.com/w/`) and does not read as one: `addressReason` says why. */
  | 'bad_address'
  /** An `ow_f_` refresh token, which an MCP client keeps; a person never pastes it. */
  | 'refresh_token'
  /** An `ow_s_` AI seat secret: it is sent as the PIN beside its seat's key, never alone. */
  | 'seat_secret'
  /** Four digits alone: a PIN, which goes with a key. */
  | 'pin'
  /** Another AI provider's key (`sk-ant-…`, `sk-…`). */
  | 'other_ai_key'
  /** The MCP server's address, for an AI client's settings. */
  | 'mcp_address'
  /** A frozen shared page on `show.onlyworlds.com`. */
  | 'shared_page'
  /** A page of the account's own site, `www.onlyworlds.com/account/…`. */
  | 'account_page'
  /** Anything else. */
  | 'unknown';

/** What `readWayIn` read a pasted text as, by `kind`. */
export type OwWayIn =
  /**
   * A key: `keyKind` is `detectKeyKind`'s answer (`write` for `ow_w_`, `read` for `ow_r_`, `account`
   * for `ow_a_`, `legacy` for a classic ten-digit key) and `demo` whether it is one of the public demo
   * keys (`isDemoKey`). `key` is the text, trimmed.
   */
  | { kind: 'key'; keyKind: 'write' | 'read' | 'account' | 'legacy'; demo: boolean; key: string }
  /** A world's id, lowercase. */
  | { kind: 'world'; worldId: string }
  /** An invite: its `ow_j_` code, and the world's id (lowercase) where the link names one, else null. */
  | { kind: 'invite'; code: string; worldId: string | null }
  /** A world's or an element's address, as `parseOwLink` reads it. */
  | { kind: 'address'; address: OwAddressReading }
  /** No way in: `reason` says what it is instead; `addressReason` only with `bad_address`. */
  | { kind: 'none'; reason: OwWayInRefusal; addressReason?: OwAddressReason };

// The forms keel issues. A key and an account token: the prefix, then secrets.token_urlsafe(32), 43
// characters (keel worlds/service.py:19-21 and accounts/service.py:17 at 188f9dab). A join code: the
// prefix, then token_urlsafe(24), 32 characters (keel accounts/agents.py:63-65 at 188f9dab).
const KEY_PREFIX = /^ow_[wra]_/;
const KEY = /^ow_[wra]_[A-Za-z0-9_-]{43}$/;
const CODE_PREFIX = 'ow_j_';
const CODE = /^ow_j_[A-Za-z0-9_-]{32}$/;
// A world's id: the hyphenated form, hex in either case (keel core/address.py:48 at 188f9dab). Thirty-two
// hex digits with no hyphens are no id there (a slug, is_id_form), so not one here either.
const UUID = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;
// The invite link: the join page, with the world's id in the path when its preview is on, and the
// code always in the fragment, on the site or on the Dashboard (keel accounts/agents.py:487-517 at
// 188f9dab); the hand-off doors of two tools take the code after `#/join/` (keel web/agents.py:62-64).
// No `?code=` form exists, and the site's host is `www.onlyworlds.com` over https only.
const JOIN_PAGE = /^https:\/\/(?:www|dashboard)\.onlyworlds\.com\/join(?:\/([^/#?]*))?#(.*)$/;
const JOIN_DOOR = /^https:\/\/(?:atlas|lantern)\.onlyworlds\.com\/#\/join\/(.*)$/;
const MCP_ADDRESS = /^https:\/\/www\.onlyworlds\.com\/mcp\/?$/;
const SHARED_PAGE = /^(?:https:\/\/)?show\.onlyworlds\.com(?:\/|$)/;
const ACCOUNT_PAGE = /^(?:https:\/\/)?www\.onlyworlds\.com\/account(?:\/|$)/;

function invite(code: string, worldId: string | null): OwWayIn {
  return CODE.test(code) ? { kind: 'invite', code, worldId } : { kind: 'none', reason: 'bad_shape' };
}

/**
 * What a pasted text is, read from its shape alone: nothing is sent, so a key that reads as a key may
 * still be refused by the server. White_Space at both ends is stripped first. The answer's `kind`:
 *
 * - `key`: an `ow_w_`, `ow_r_` or `ow_a_` key of the length the server issues, or a classic ten-digit
 *   key, with `detectKeyKind`'s `keyKind` and whether it is a public demo key.
 * - `world`: a world's id (8-4-4-4-12 hex, either case), lowercased.
 * - `invite`: a bare `ow_j_` join code, or an invite link (`https://www.onlyworlds.com/join#<code>`,
 *   `/join/<world id>#<code>`, the same on `dashboard.onlyworlds.com`, or a tool's hand-off
 *   `https://atlas.onlyworlds.com/#/join/<code>`, `https://lantern.onlyworlds.com/#/join/<code>`),
 *   with the world's id where the link names one.
 * - `address`: a world's or an element's address, carried as `parseOwLink` reads it.
 * - `none`: anything else, with a `reason` code for the tool to word (no sentence is given): see
 *   `OwWayInRefusal`.
 *
 * Prefixes are case-sensitive, as the server's are: `OW_W_…` is `unknown`. A folder is not read here:
 * how a folder is opened depends on where the tool runs. A text that is not a string is a TypeError.
 */
export function readWayIn(text: string): OwWayIn {
  if (typeof text !== 'string') {
    throw new TypeError(`readWayIn takes a string, not ${text === null ? 'null' : Array.isArray(text) ? 'an array' : typeof text}`);
  }
  const t = trimWhiteSpace(text);
  if (t === '') return { kind: 'none', reason: 'empty' };

  if (KEY_PREFIX.test(t)) {
    if (!KEY.test(t)) return { kind: 'none', reason: 'bad_shape' };
    return { kind: 'key', keyKind: detectKeyKind(t) as 'write' | 'read' | 'account', demo: false, key: t };
  }
  // Ten digits are a classic key, never a slug: a slug alone is no way in (only the site's address
  // with it is), and the server looks up any key that is not ow_r_ or ow_w_ as a classic key.
  if (detectKeyKind(t) === 'legacy') return { kind: 'key', keyKind: 'legacy', demo: isDemoKey(t), key: t };
  if (t.startsWith(CODE_PREFIX)) return invite(t, null);
  if (t.startsWith('ow_f_')) return { kind: 'none', reason: 'refresh_token' };
  if (t.startsWith('ow_s_')) return { kind: 'none', reason: 'seat_secret' };
  if (/^[0-9]{4}$/.test(t)) return { kind: 'none', reason: 'pin' };
  // `sk-ant-` is Anthropic's and `sk-` OpenAI's (keel accounts/own_ai.py:57-62 at 188f9dab).
  if (t.startsWith('sk-')) return { kind: 'none', reason: 'other_ai_key' };
  if (UUID.test(t)) return { kind: 'world', worldId: t.toLowerCase() };

  const page = JOIN_PAGE.exec(t);
  if (page) {
    const id = page[1];
    if (id !== undefined && !UUID.test(id)) return { kind: 'none', reason: 'unknown' };
    return invite(page[2], id === undefined ? null : id.toLowerCase());
  }
  const door = JOIN_DOOR.exec(t);
  if (door) return invite(door[1], null);
  if (MCP_ADDRESS.test(t)) return { kind: 'none', reason: 'mcp_address' };
  if (SHARED_PAGE.test(t)) return { kind: 'none', reason: 'shared_page' };
  if (ACCOUNT_PAGE.test(t)) return { kind: 'none', reason: 'account_page' };

  try {
    return { kind: 'address', address: parseOwLink(t) };
  } catch (err) {
    if (!(err instanceof OwAddressError)) throw err;
    if (err.reason === 'not_an_address') return { kind: 'none', reason: 'unknown' };
    return { kind: 'none', reason: 'bad_address', addressReason: err.reason };
  }
}

// -- The sentences ----------------------------------------------------------

/**
 * The sign-in's words, each said once, for a tool that draws its own sign-in: the press, the line
 * under it, the signing state and the signed-in state.
 */
export const SIGN_IN_WORDS = /* @__PURE__ */ Object.freeze({
  /** The press. */
  signIn: 'Sign in with OnlyWorlds',
  /** Under the press, in a tool where it is true. */
  nothingNeedsAccount: 'Nothing here needs an account.',
  /** Under the press, in a tool where nothing opens without an account. */
  usesAccountInBrowser: 'It uses the account signed in on onlyworlds.com in this browser.',
  /** While the sign-in comes back. */
  signingIn: 'Signing in…',
  /** In a desktop app, while it waits for the system browser: the press that stops waiting. */
  stop: 'Stop',
  /** In a desktop app, beside Stop. */
  opensInBrowser: 'Opens onlyworlds.com in your browser and brings the sign-in back here.',
  /** Before the account's name. */
  signedInAs: 'Signed in as',
  /** The head over the account's own worlds. */
  yourWorlds: 'Your worlds',
  /** The head over the worlds shared with the account. */
  sharedWithYou: 'Shared with you',
  /** The press that signs out. */
  signOut: 'Sign out',
});

/** A sign-in's outcome to word: one of `OwSignInError`'s reasons, or `ended` (later, once the sign-in's time is past). */
export type OwSignInMoment = OwSignInReason | 'ended';

/**
 * The sentence for a sign-in's outcome, or null for one that has none here:
 *
 * - `cancelled` (the person pressed Cancel on onlyworlds.com): "Sign in with OnlyWorlds was cancelled. Nothing changed."
 * - `invalid_grant` (the server did not take the return: used, expired or made for another tool, which
 *   cannot be told apart): "OnlyWorlds did not take that sign-in: it may have waited too long. Press
 *   Sign in with OnlyWorlds again."
 * - `ended` (`hasEnded` or `isSignInEnded`, later): "Your sign-in ended on OnlyWorlds, so {tool} is
 *   signed out. Sign in again to go on.", with `tool`, the tool's name, required.
 *
 * Every other reason (`state_mismatch`, `rate_limited`, `offline`, `failed`, and the password
 * sign-in's `invalid_credentials`, `email_unverified`, `mint_failed`) is null: the tool words it.
 */
export function signInSentence(reason: OwSignInMoment, opts: { tool?: string } = {}): string | null {
  refuseUnknownOptions('signInSentence', opts, ['tool']);
  switch (reason) {
    case 'cancelled':
      return 'Sign in with OnlyWorlds was cancelled. Nothing changed.';
    case 'invalid_grant':
      return 'OnlyWorlds did not take that sign-in: it may have waited too long. Press Sign in with OnlyWorlds again.';
    case 'ended': {
      const tool = opts?.tool;
      if (typeof tool !== 'string' || trimWhiteSpace(tool) === '') {
        throw new TypeError("signInSentence: 'ended' names the tool: pass { tool } with the tool's name");
      }
      return `Your sign-in ended on OnlyWorlds, so ${tool} is signed out. Sign in again to go on.`;
    }
    default:
      return null;
  }
}

// -- The sign-in ------------------------------------------------------------

/**
 * Start Sign in with OnlyWorlds: the client's `signInWithOnlyWorlds(opts)`, as it is, so its options
 * and refusals are that method's. Nothing is sent; the browser goes to onlyworlds.com unless
 * `navigate` says otherwise.
 */
export function beginSignIn(client: Pick<OwSignInClient, 'signInWithOnlyWorlds'>, opts: OwSignInBegin): Promise<OwSignInBegun> {
  return client.signInWithOnlyWorlds(opts);
}

/** A finished sign-in: `completeSignIn`'s answer, and when the token ends as a `Date`. */
export interface OwSignInFinished extends OwSignInResult {
  /** `expiresAt` read as a time, or null when the token has no end the server sent. */
  endsAt: Date | null;
}

/** `finishSignIn`'s answer: signed in, or refused with the reason, its sentence and the tool's `resume`. */
export type OwFinishSignIn =
  | { ok: true; signedIn: OwSignInFinished }
  | {
    ok: false;
    reason: OwSignInReason;
    /** `signInSentence(reason)`: null for a reason with no sentence here. */
    sentence: string | null;
    /** The `resume` given to `beginSignIn`, or null. */
    resume: unknown;
    /** The refusal itself, for its `status`, `code` and `retryAfter`. */
    error: OwSignInError;
  };

function endOf(expiresAt: string | null): Date | null {
  if (expiresAt === null) return null;
  const at = new Date(expiresAt);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * Finish Sign in with OnlyWorlds on the return page: the client's `completeSignIn(opts)`, with its
 * refusal answered rather than thrown. `{ ok: true, signedIn }` carries the token, the account and
 * the rest of `completeSignIn`'s answer, plus `endsAt`; `{ ok: false, reason, sentence, resume, error }`
 * carries an `OwSignInError`'s reason, its sentence from `signInSentence` (or null) and the `resume`
 * the tool parked. Any other error (a wrong option, a missing storage) is still thrown. The token is
 * the tool's to keep: nothing here stores it.
 */
export async function finishSignIn(client: Pick<OwSignInClient, 'completeSignIn'>, opts: OwSignInComplete): Promise<OwFinishSignIn> {
  let result: OwSignInResult;
  try {
    result = await client.completeSignIn(opts);
  } catch (err) {
    if (!isSignInRefusal(err)) throw err;
    return { ok: false, reason: err.reason, sentence: signInSentence(err.reason), resume: err.resume ?? null, error: err };
  }
  return { ok: true, signedIn: { ...result, endsAt: endOf(result.expiresAt) } };
}

/**
 * Whether a sign-in has ended: true once `endsAt` is reached (the server ends a token at its end
 * time), false for a token with no end. `now` defaults to the current time. Show
 * `signInSentence('ended', { tool })` and sign out.
 */
export function hasEnded(signedIn: { endsAt: Date | null }, now: Date = new Date()): boolean {
  const end = signedIn?.endsAt;
  if (!(end instanceof Date) || Number.isNaN(end.getTime())) return false;
  return now.getTime() >= end.getTime();
}

/**
 * Whether an error says the sign-in has ended: the server's 401 `key_revoked`, which it answers an
 * account token that was revoked or is past its end. A world key that was revoked answers the same,
 * so pass the client that made the call: then only an account token's error counts. Without it, the
 * caller says the error came from the signed-in client. Then show `signInSentence('ended', { tool })`.
 * A world key that ended with its sign-in (not kept, its token past its end) answers the same 401, its
 * message "This key ended with its sign-in. Sign in again for a new key."; with a world key's client
 * passed, that error reads false here too.
 */
export function isSignInEnded(err: unknown, client?: Pick<OwSignInClient, 'keyKind'>): boolean {
  if (!isApiError(err) || err.status !== 401 || err.code !== 'key_revoked') return false;
  return client === undefined || client.keyKind === 'account';
}

// The client's errors come from the client's copy of the package. A page that loads the main entry
// and this subpath from a CDN that builds each entry on its own holds two copies, and `instanceof`
// sees the other copy's class as a stranger. `Error` is the page's own, so the error's name and
// fields say what it is.
function isSignInRefusal(err: unknown): err is OwSignInError {
  if (err instanceof OwSignInError) return true;
  return err instanceof Error && err.name === 'OwSignInError' && typeof (err as { reason?: unknown }).reason === 'string';
}

function isApiError(err: unknown): err is OwApiError {
  if (err instanceof OwApiError) return true;
  return err instanceof Error && err.name === 'OwApiError' && typeof (err as { status?: unknown }).status === 'number';
}

// -- The world to look at ---------------------------------------------------

/**
 * Moppetopia, the public demo world, to look at before anything is given: its id, its name and its
 * read-only demo key (`new OwV2Client({ apiKey: EXAMPLE_WORLD.apiKey })`). A tool may name its own.
 */
export const EXAMPLE_WORLD: Readonly<{ id: string; name: string; apiKey: string }> = /* @__PURE__ */ Object.freeze({
  // Read 2026-12-05 from GET /api/v2/world with the demo key 0000000001.
  id: '0695db52-5433-7332-8000-db7fe10da375',
  name: 'Moppetopia',
  apiKey: '0000000001',
});
