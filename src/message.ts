// The message profile (schema-dist profiles/message.md, serial 76): a message between the members
// of a world, a Narrative with supertype Message. To whom it is addressed, whether its sender is
// proved, who edited it, which messages a reader has read, a thread, and the Note beside them, which
// is not a message. MESSAGE_PAIR, NOTE_PAIR and MESSAGE_READ_MARK are generated from the vendored
// dist; the trim and the fold are the room profile's (room.ts), never a second copy. The fixture,
// profiles/message.fixture.json, is this file's own test.

import { MESSAGE_PAIR, MESSAGE_READ_MARK, NOTE_PAIR } from './v2/types.generated';
import { fold, trimWhiteSpace } from './room';
import { proposedMarkOf } from './review';
import { refuseUnknownOptions } from './options';

export { MESSAGE_PAIR, NOTE_PAIR };

/** What `senderStatus` answers: proved, contradicted, a claim nobody can check, or a sender hidden from this reader. */
export type OwSenderStatus = 'verified' | 'mismatch' | 'unverifiable' | 'unseen';

/**
 * The addressing readers' and `readMarkOf`'s one option. `keyless`: the body was read with no credential (the keyless
 * public reader), which leaves hidden recipients out and never carries `x_served_trimmed`, so an
 * empty list cannot be told from one trimmed for the reader, and serves no `created_by` or
 * `changed_by`, so no read mark counts. False by default.
 */
export interface OwAddressingOptions {
  keyless?: boolean;
}
const ADDRESSING_KEYS = ['keyless'] as const;

/**
 * Why `senderStatus` cannot prove a claimed sender. `no_created_by`: the body names no hand (a folder, an export, a
 * body read with no credential). `no_members_list`: there is no list to look the author up on. `author_not_listed`:
 * the list has no row for the author. `character_not_shown`: the author's row is there and the list shows no
 * Character on it, either because the member plays none or because it is hidden from this reader. The list does not
 * say which, so never write that the author has no Character.
 */
export type OwSenderReason = 'no_created_by' | 'no_members_list' | 'author_not_listed' | 'character_not_shown';

/** The author's row on the members list, where the list shows no Character on it. */
export interface OwSenderRow {
  /** The row's `kind`, or null when it gives none of the four; a row whose `id` is null and gives none is the owner's. */
  kind: 'owner' | 'person' | 'agent' | 'player' | null;
  /**
   * The row's `name` as served, or null when it carries none or nothing in it can be shown. Free text typed by its
   * maker: `senderLine` cleans it for showing. On a person's row it is their username, served to few readers.
   */
  name: string | null;
}

/** `senderStatus`'s answer. */
export interface OwSender {
  status: OwSenderStatus;
  /** The message's `narrator`: the Character it claims as its sender, or null (show it as from nobody). */
  claimed: string | null;
  /** On a mismatch, the Character of the membership that wrote it (from `created_by`); null otherwise. */
  writtenBy: string | null;
  /** Why an `unverifiable` sender is not proved; null for every other status, and when the message claims no sender. */
  reason: OwSenderReason | null;
  /** The author's row, when `reason` is `character_not_shown`; null otherwise. */
  authorRow: OwSenderRow | null;
}

/**
 * One piece of `senderLine`. `text`: our own words, in `value`. `seat`: the name of an AI or player seat, in `value`,
 * free text typed by its maker, cleaned to stand on one line (put it in as text, never as markup); the quotation marks
 * around it are in the `text` pieces beside it. `character`: a Character's id, in `value`, for a tool to draw its own
 * way (never print the id).
 */
export interface OwSenderPiece {
  kind: 'text' | 'seat' | 'character';
  value: string;
}

/** `editedBy`'s answer. */
export interface OwEdited {
  /** True when a later hand changed the message: it carries `changed_by` and that is not its `created_by`. */
  edited: boolean;
  /** The Character the editing membership plays, or null: not edited, or the editor plays none, is off the members list, or there is no list. */
  by: string | null;
}

/** One row of the world's members list (`client.members()` gives `OwMember` rows). Every reader reads `id` and `character`; `senderStatus` and `senderLine` read `kind` and `name` too. */
export interface OwMessageMember {
  /** The membership id, what `created_by` holds; null for the owner, matching a `created_by` of null. */
  id?: string | null;
  /** The Character this member plays, or null (none, or hidden from the reader's key). */
  character?: string | null;
  /** What the member is: `owner`, `person`, `agent` or `player`. */
  kind?: string | null;
  /** An AI's or a player's name, or a person's username where the reader is served it. */
  name?: string | null;
}

type Body = Record<string, unknown>;
type Members = readonly OwMessageMember[] | null | undefined;

const isBody = (v: unknown): v is Body => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: Body): unknown => v.id;
/** True when the body carries the key with a value (null counts: it is the owner's hand); a missing key or undefined does not. */
const carries = (v: Body, key: string): boolean => Object.prototype.hasOwnProperty.call(v, key) && v[key] !== undefined;

/** The type and supertype, each trimmed and folded as the room profile defines them, against one pair. */
function matchesPair(el: unknown, pair: { readonly type: string; readonly supertype: string }): el is Body {
  if (!isBody(el) || typeof el.type !== 'string' || typeof el.supertype !== 'string') return false;
  return fold(el.type) === fold(pair.type) && fold(el.supertype) === fold(pair.supertype);
}

/** The `options` of an addressing reader: an object or nothing (a bare `true` is a TypeError, never read as false). */
function keylessOf(fn: string, options: unknown): boolean {
  if (options !== undefined && options !== null && !isBody(options)) {
    throw new TypeError(`${fn}: options is an object, such as { keyless: true }; got ${JSON.stringify(options) ?? typeof options}.`);
  }
  refuseUnknownOptions(fn, options, ADDRESSING_KEYS);
  const keyless = isBody(options) ? options.keyless : undefined;
  if (keyless !== undefined && typeof keyless !== 'boolean') {
    throw new TypeError(`${fn}: keyless is true or false; got ${JSON.stringify(keyless) ?? typeof keyless}.`);
  }
  return keyless === true;
}

/** The row on the members list whose `id` is the membership (`null` is the owner's row). Undefined when there is no list or no such row. */
function rowOf(membership: unknown, members: Members): Body | undefined {
  return Array.isArray(members) ? members.find(m => isBody(m) && m.id === membership) : undefined;
}

/**
 * The Character a membership plays, from its row on the members list. Undefined when there is no list, no such
 * row, or the row names no Character.
 */
function characterOf(membership: unknown, members: Members): string | undefined {
  const row = rowOf(membership, members);
  return row !== undefined && typeof row.character === 'string' && row.character !== '' ? row.character : undefined;
}

/**
 * The Character of the hand that wrote a body: its `created_by` looked up on the members list.
 * Undefined when there is no hand to read: no `created_by` key (a folder, an export), no members
 * list, an author not on it, or a row that names no Character. `created_by` null is the owner.
 */
function handOf(body: Body, members: Members): string | undefined {
  return carries(body, 'created_by') ? characterOf(body.created_by, members) : undefined;
}

// A time a reader can order by: an RFC 3339 date-time, `YYYY-MM-DDTHH:MM:SS`, an optional fraction
// of a second after `.`, then `Z` or `+HH:MM` / `-HH:MM` (`T` and `Z` in either case), or the same
// with no zone, read as UTC. The date must exist (Gregorian, leap years), hours 00-23, minutes and
// seconds 00-59. ASCII digits only, the whole string, nothing trimmed. The Python package reads
// the same rule (message._instant); anything else is unreadable and sorts last.
const DATE_TIME = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[Tt]([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]+))?(?:[Zz]|([+-])([0-9]{2}):([0-9]{2}))?$/;

const floorDiv = (a: number, b: number): number => Math.floor(a / b);
const isLeap = (y: number): boolean => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Days from 1970-01-01 to a proleptic Gregorian date (exact integer arithmetic, any year 0000-9999). */
function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = floorDiv(yy, 400);
  const yoe = yy - era * 400;
  const doy = floorDiv(153 * (m + (m > 2 ? -3 : 9)) + 2, 5) + d - 1;
  const doe = yoe * 365 + floorDiv(yoe, 4) - floorDiv(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}

/** A time as [whole seconds since the epoch, microseconds], so microseconds still order; null when unreadable. Module-internal (the lens reader orders by it too): not in the package's exports. */
export function timeKey(value: unknown): [number, number] | null {
  if (typeof value !== 'string') return null;
  const m = DATE_TIME.exec(value);
  if (m === null) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > (mo === 2 && isLeap(y) ? 29 : DAYS_IN[mo - 1]) || h > 23 || mi > 59 || s > 59) return null;
  let offset = 0;
  if (m[8] !== undefined) {
    const oh = Number(m[9]), om = Number(m[10]);
    if (oh > 23 || om > 59) return null;
    offset = (oh * 3600 + om * 60) * (m[8] === '-' ? -1 : 1);
  }
  const seconds = daysFromCivil(y, mo, d) * 86400 + h * 3600 + mi * 60 + s - offset;
  return [seconds, Number(((m[7] ?? '') + '000000').slice(0, 6))];
}

/** An instant a `created_at` (or `updated_at`) names: whole seconds since 1970-01-01T00:00:00Z, and the fraction's first six digits as a number (0 to 999999). */
export interface OwInstant {
  readonly seconds: number;
  readonly microseconds: number;
}

/**
 * The instant a time names, or `null` when it cannot be read: the message profile's grammar, the one
 * the message, report, charter and lens readers order by. The whole value must match
 * `YYYY-MM-DDTHH:MM:SS`, an optional fraction after `.`, then `Z` or `+HH:MM` / `-HH:MM` or nothing
 * (read as UTC); `T` and `Z` in either case; ASCII digits; nothing trimmed. Each part in its range:
 * a month 1 to 12, a day that month has (Gregorian leap years), an hour to 23, a minute and a second
 * to 59, an offset's hours to 23 and minutes to 59. A year is any four of the digits 0 to 9, 0000
 * among them, on the Gregorian calendar run on in both directions, so 0000 is a leap year and an offset
 * may carry an instant before 0000 or past the end of 9999. A fraction counts to its sixth digit; later digits
 * are dropped, never rounded. Not read: a date alone, a space for the `T`, a time without seconds, an
 * offset without its colon, a trailing line break.
 *
 * ```ts
 * instantOf('2026-11-12T10:00:00+02:00'); // { seconds: 1794470400, microseconds: 0 }
 * instantOf('2026-11-12');                // null
 * ```
 */
export function instantOf(value: unknown): OwInstant | null {
  const key = timeKey(value);
  return key === null ? null : { seconds: key[0], microseconds: key[1] };
}

/**
 * Orders two instants from `instantOf`: earlier first, `null` (a time that cannot be read) after
 * every readable one, and 0 for two equal instants or two `null`s, so a stable sort keeps the order
 * given. This is the order the package's readers sort by.
 *
 * ```ts
 * items.sort((a, b) => compareInstants(instantOf(a.created_at), instantOf(b.created_at)));
 * ```
 */
export function compareInstants(a: OwInstant | null, b: OwInstant | null): number {
  if (a === null || b === null) return a === null ? (b === null ? 0 : 1) : -1;
  return a.seconds - b.seconds || a.microseconds - b.microseconds;
}

/** Module-internal: not in the package's exports. */
export const compareKeys = (a: [number, number], b: [number, number]): number => a[0] - b[0] || a[1] - b[1];

/**
 * Two strings compared by code point, the order every profile names (never UTF-16 units, which put a letter beyond U+FFFF
 * before U+FF5A, and never a locale's collation): negative when `a` comes first, positive when `b` does, 0 when equal. A
 * comparator for `Array.prototype.sort`; Python's own string order is the same. For names as the profiles order them,
 * compare their folds and break a tie by id: `byCodePoint(trimAndFold(x.name), trimAndFold(y.name)) || byCodePoint(x.id, y.id)`.
 * The lens, record, charter, graph and landing readers order by it.
 */
export function byCodePoint(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const d = (x[i].codePointAt(0) as number) - (y[i].codePointAt(0) as number);
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/** By `created_at`; equal times keep the input's order (the server's list order); unreadable times last, in the input's order. Never by id. Module-internal (the report reader orders a thread by it too): not in the package's exports. */
export function inCreatedOrder<T extends object>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index, key: timeKey((item as Body).created_at) }))
    .sort((a, b) => {
      if (a.key && b.key) return compareKeys(a.key, b.key) || a.index - b.index;
      if (a.key) return -1;
      if (b.key) return 1;
      return a.index - b.index;
    })
    .map(e => e.item);
}

/**
 * True when the element is a message: a Narrative with supertype `Message`, the type and the
 * supertype each trimmed (Unicode White_Space at both ends) and compared without regard to case,
 * the whole word (`Messages` is not one), with the room mark `x_room_of` or without it: a parlor's line
 * carries it, and so does a message sent between members. A message view (an inbox, a room, a thread) reads it by these rules; it stays an ordinary
 * Narrative in every other view.
 */
export function isMessage(element: object | null | undefined): boolean {
  return matchesPair(element, MESSAGE_PAIR);
}

/**
 * True when the element is a Note: a Narrative with supertype `Note` (`NOTE_PAIR`), trimmed and
 * folded as `isMessage` reads its pair. A Note is a member's own line in the world (`narrator` its
 * author's Character, `story` its text), never a message: it is addressed to nobody, never unread
 * and in no thread, whatever its `characters` holds. `noteOf` finds a Character's line.
 */
export function isNote(element: object | null | undefined): boolean {
  return matchesPair(element, NOTE_PAIR);
}

/**
 * The message's recipients: the Character ids in its `characters`, as written. An empty list
 * (the field absent, null or `[]`) means the message is addressed to every member of the world;
 * use `isAddressedTo` for the question "is it for X". No other field addresses a message. A Note,
 * or any Narrative that is not a message, has no recipients: `[]`, whatever its `characters` holds (since serial 128). A list that names one Character twice
 * answers it once, in its first place; ids compare as written, so `a` and `A` are two (since serial 128).
 */
export function recipientsOf(message: object | null | undefined): string[] {
  const list = isBody(message) && isMessage(message) ? message.characters : undefined;
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((c): c is string => typeof c === 'string' && c !== ''))];
}

/**
 * True when the message is addressed to the Character: its id is in `characters`, or `characters`
 * is empty (absent, null or `[]`) and the server did not trim it for this reader (`isToEveryone`).
 * An empty list whose `x_served_trimmed` names `characters` is to someone the reader cannot see and
 * addresses no Character the reader is given. Not `narrator`, not a name or an id in the text, not
 * any other link. A sender is not addressed by sending. An empty id (`""`) is no Character: nothing
 * is addressed to it, not even a message to everyone. A Note, or any Narrative that is not a message, is addressed to nobody (since serial 128).
 */
export function isAddressedTo(message: object | null | undefined, characterId: string): boolean {
  if (!isBody(message) || !isMessage(message) || typeof characterId !== 'string' || characterId === '') return false;
  if (isToEveryone(message)) return true;
  const list = message.characters;
  return Array.isArray(list) && list.includes(characterId);
}

/**
 * True when the message is addressed to every member: its `characters` is absent, null or `[]`.
 * A list that names no valid id (`['']`) or a value that is not a list is addressed to nobody,
 * so it is false here, though `recipientsOf` gives `[]` for both. A list the server trimmed for
 * this reader (`x_served_trimmed` names `characters`) is never everyone, even when it arrives empty:
 * see `hasUnseenRecipients`. A body read keyless is never to everyone (`{ keyless: true }`): it
 * carries no mark, so an empty list may hold someone the reader cannot see. A Note is to nobody.
 */
export function isToEveryone(message: object | null | undefined, options?: OwAddressingOptions): boolean {
  const keyless = keylessOf('isToEveryone', options);
  if (!isBody(message) || !isMessage(message) || keyless || hasUnseenRecipients(message) === true) return false;
  const list = message.characters;
  return list === undefined || list === null || (Array.isArray(list) && list.length === 0);
}

/**
 * True when the message is addressed to someone this reader cannot see: the server served it with
 * `characters` trimmed (its `x_served_trimmed` list names `characters`), whatever is left in the
 * list. It says that such a recipient exists, never who or how many. Null for a message read keyless
 * (`{ keyless: true }`): it carries no mark, so the reader cannot say either way. False for a Note,
 * or any body that is not a message, whatever the key: it has no recipients, so nothing about them
 * is unknown (the message profile, serial 130).
 */
export function hasUnseenRecipients(message: object | null | undefined, options?: OwAddressingOptions): boolean | null {
  const keyless = keylessOf('hasUnseenRecipients', options);
  if (!isBody(message) || !isMessage(message)) return false;
  if (keyless) return null;
  const mark = message.x_served_trimmed;
  return Array.isArray(mark) && mark.includes('characters');
}

/**
 * True when the message's `narrator` is the Character: the claim, whether or not `senderStatus`
 * proves it. A message with no `narrator` is sent by nobody: false for every id.
 */
export function isSentBy(message: object | null | undefined, characterId: string): boolean {
  return isBody(message) && typeof characterId === 'string' && characterId !== '' && message.narrator === characterId;
}

/**
 * Whether the message's sender is proved. The claimed sender is `narrator`; the author is the
 * membership in `created_by`, which the server records, and its Character is that membership's
 * `character` on the world's members list (`client.members()`; the owner's row has `id` null, matching
 * a `created_by` of null). `verified`: the author's Character is the narrator (a removed member's
 * row still proves it, and a Character taken by a new member verifies that member's messages: the
 * proof names the membership that wrote each one). `mismatch`: the narrator is another Character
 * than the author's, named in `writtenBy`. `unverifiable`: no narrator, no `created_by` key at all
 * (a folder, an export), no members list (pass null), the author not on it, or its row showing no
 * Character; `reason` says which, and on the last `authorRow` holds that row's kind and name.
 * `unseen`: the sender is hidden from this reader (no narrator, and the server's `x_served_trimmed`
 * names `narrator`). A body read keyless carries no mark, so its missing narrator stays
 * `unverifiable`. Never give an unverified sender the verified look. `senderLine` gives the words
 * for each answer. An edit never changes the answer: see `editedBy`.
 */
export function senderStatus(message: object | null | undefined, members: Members): OwSender {
  const narrator = isBody(message) ? message.narrator : undefined;
  const claimed = typeof narrator === 'string' && narrator !== '' ? narrator : null;
  const mark = isBody(message) ? message.x_served_trimmed : undefined;
  const answer = (status: OwSenderStatus, more?: Partial<OwSender>): OwSender => ({ status, claimed, writtenBy: null, reason: null, authorRow: null, ...more });
  if (claimed === null && Array.isArray(mark) && mark.includes('narrator')) return answer('unseen');
  if (claimed === null || !isBody(message)) return answer('unverifiable');
  const hand = handOf(message, members);
  if (hand !== undefined) return hand === claimed ? answer('verified') : answer('mismatch', { writtenBy: hand });
  if (!carries(message, 'created_by')) return answer('unverifiable', { reason: 'no_created_by' });
  if (!Array.isArray(members)) return answer('unverifiable', { reason: 'no_members_list' });
  const row = rowOf(message.created_by, members);
  if (row === undefined) return answer('unverifiable', { reason: 'author_not_listed' });
  const kind = ROW_KINDS.find(k => k === row.kind) ?? (row.id === null ? 'owner' : null);
  const name = typeof row.name === 'string' && shownName(row.name) !== '' ? row.name : null;
  return answer('unverifiable', { reason: 'character_not_shown', authorRow: { kind, name } });
}

const ROW_KINDS = ['owner', 'person', 'agent', 'player'] as const;

// A name on its way into a sentence. Code points are written out, never read from the runtime's Unicode, so the
// Python package (message._shown_name) answers the same. Taken out: control characters that are no White_Space, the
// characters that turn the direction of text, and those that show nothing (the soft hyphen, zero width spaces, byte
// order mark, invisible operators, tag characters). The zero width joiners stay: Persian and emoji need them.
const UNSEEN = /[\u0000-\u0008\u000e-\u001f\u007f-\u0084\u0086-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e007f}]/gu;
const LONE_SURROGATE = /[\ud800-\udfff]/gu;
const WHITE_RUN = /[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;
const DOUBLE_QUOTES = /["\u00ab\u00bb\u201c-\u201f\u2033\u2036\u275d\u275e\u301d-\u301f\uff02\u{1f676}-\u{1f678}]/gu;

/** A name on one line with nothing unseen in it: each run of White_Space one space, none at either end, half a character shown as U+FFFD. */
const shownName = (name: string): string => trimWhiteSpace(name.replace(UNSEEN, '').replace(LONE_SURROGATE, '\ufffd').replace(WHITE_RUN, ' '));

/** The most code points of a seat's name a line shows: the server's own limit for one, so only a name from elsewhere is ever cut. */
const SEAT_NAME_MAX = 80;

/** A seat's name for inside our quotation marks: none of its own double ones (each becomes `'`), and cut when too long. */
function seatName(name: string): string {
  const letters = Array.from(shownName(name).replace(DOUBLE_QUOTES, "'"));
  return letters.length <= SEAT_NAME_MAX ? letters.join('') : `${trimWhiteSpace(letters.slice(0, SEAT_NAME_MAX - 1).join(''))}\u2026`;
}

/**
 * Who a message is from, in words, as a list of pieces in reading order: what `senderStatus` answers, said the way
 * the message profile has a reader say it. Draw each `character` piece your own way and write the others as they stand, or
 * give the list to `senderSentence` for the whole line as text. With names filled in, the lines are:
 *
 * - `verified`: From Ravi
 * - `mismatch`: Claims to be from Ravi, written by Mara's key
 * - `unverifiable`: From Ravi (not confirmed). Where the author's row shows no Character, it goes on with who wrote it:
 *   , written by the AI seat “Wren” (or the player seat “Wren”, an AI seat, a player seat, the world's owner,
 *   another member)
 * - no claimed sender: From nobody
 * - `unseen`: From someone you cannot see
 *
 * A seat's name is typed by its maker, so it is a piece of its own (`seat`), between quotation marks that are ours. In it a line
 * break or a run of White_Space is one space, control and direction characters are gone, a double quotation mark is
 * a single one, and past 80 characters it is cut with an ellipsis.
 *
 * ```ts
 * const line = senderLine(message, await client.members());
 * // [{ kind: 'text', value: 'From ' }, { kind: 'character', value: '019a…' }, { kind: 'text', value: ' (not confirmed)' }]
 * senderSentence(line, id => names.get(id)); // 'From Ravi (not confirmed)'
 * ```
 */
export function senderLine(message: object | null | undefined, members: Members): OwSenderPiece[] {
  const { status, claimed, writtenBy, authorRow } = senderStatus(message, members);
  const text = (value: string): OwSenderPiece => ({ kind: 'text', value });
  if (claimed === null) return [text(status === 'unseen' ? 'From someone you cannot see' : 'From nobody')];
  const sender: OwSenderPiece = { kind: 'character', value: claimed };
  if (writtenBy !== null) return [text('Claims to be from '), sender, text(', written by '), { kind: 'character', value: writtenBy }, text("'s key")];
  if (status === 'verified') return [text('From '), sender];
  if (authorRow === null) return [text('From '), sender, text(' (not confirmed)')];
  const written = ' (not confirmed), written by ';
  const { kind, name } = authorRow;
  if (kind !== 'agent' && kind !== 'player') return [text('From '), sender, text(written + (kind === 'owner' ? "the world's owner" : 'another member'))];
  const seat = kind === 'agent' ? 'AI seat' : 'player seat';
  if (name === null) return [text('From '), sender, text(`${written}${kind === 'agent' ? 'an' : 'a'} ${seat}`)];
  return [text('From '), sender, text(`${written}the ${seat} \u201c`), { kind: 'seat', value: seatName(name) }, text('\u201d')];
}

/**
 * `senderLine`'s pieces as one plain sentence. `nameOf` gives a Character's name by its id. Where it gives none
 * (undefined, null, a text with nothing to show, or the id itself) the sentence says "an unknown Character", never the id.
 * A name is written on one line, without control or direction characters.
 */
export function senderSentence(line: readonly OwSenderPiece[], nameOf: (id: string) => string | null | undefined): string {
  return line.map(({ kind, value }) => {
    if (kind !== 'character') return value;
    const name = nameOf(value);
    return (typeof name === 'string' && name !== value && shownName(name)) || 'an unknown Character';
  }).join('');
}

/**
 * Whether a later hand changed the message, and whose. The proof of sending is the first write,
 * `created_by`; the edit is the last hand, `changed_by` (null for the owner, as `created_by` is).
 * `edited` is true when the message carries `changed_by` and it is not equal to `created_by` (an
 * absent `created_by` is never equal). `by` is the Character the editing membership plays on the
 * members list; null when it plays none, is off the list, or there is no list (show "edited by
 * another hand"), and null whenever `edited` is false. A message with no `changed_by` (a folder,
 * an export) says nothing of edits. Shown beside the sender's answer, never instead of it.
 */
export function editedBy(message: object | null | undefined, members: Members): OwEdited {
  if (!isBody(message) || !carries(message, 'changed_by')) return { edited: false, by: null };
  if (carries(message, 'created_by') && message.changed_by === message.created_by) return { edited: false, by: null };
  return { edited: true, by: characterOf(message.changed_by, members) ?? null };
}

/** A body's id for a tie: an id that is not a string is the lowest. */
const tieId = (body: Body): string => (typeof body.id === 'string' ? body.id : '');

/**
 * The reader's read mark among the given Relations, or null when it has none (always null for an
 * empty id). A mark is a Relation with supertype `Read` (trimmed and folded like the pair) whose
 * `actor` is the reader, and it counts only when every write on it was the reader's own hand.
 * Its author: where it carries `created_by`, that membership on the members list must play the
 * reader's Character (`created_by` null is the owner's hand). Its last writer: where it carries
 * `changed_by` (null for the owner, as `created_by` is), that must equal its `created_by`, so a
 * mark another hand changed since it was made is ignored, the owner's hand included, and a mark
 * with `changed_by` but no `created_by` is ignored too (a writer with no creator is no hand). A
 * mark with neither key (a folder, an export) has no hand to check and counts. Of several that
 * count, the newest `updated_at` read as an instant (`instantOf`) is the mark wherever it stands in
 * the list, and one whose `updated_at` cannot be read (absent, a date alone, anything `instantOf`
 * refuses) never beats one that can, in either order. Among equal instants, however each is written
 * (`10:00:00Z` and `11:00:00+01:00`), or when none can be read, the higher `id` by code point as
 * written is the mark, never the first in the list (serial 123; an id that is not a string is the
 * lowest). A lone mark is the mark, its time read or not. A newer one in another's hand is ignored and the
 * reader's own stands. Null for bodies read keyless (`{ keyless: true }`): the keyless public
 * reader is served no `created_by` or `changed_by` on any body, so its marks carry neither because
 * the hands were taken off, not because they are a folder's, and none counts.
 */
export function readMarkOf<T extends object>(relations: readonly T[], characterId: string, members: Members, options?: OwAddressingOptions): T | null {
  const keyless = keylessOf('readMarkOf', options);
  if (keyless || !Array.isArray(relations) || typeof characterId !== 'string' || characterId === '') return null;
  let mark: T | null = null;
  let markKey: [number, number] | null = null;
  for (const rel of relations) {
    if (!matchesPair(rel, MESSAGE_READ_MARK) || rel[MESSAGE_READ_MARK.readerField] !== characterId) continue;
    const hasAuthor = carries(rel, 'created_by');
    if (carries(rel, 'changed_by') && (!hasAuthor || rel.changed_by !== rel.created_by)) continue;
    if (hasAuthor && handOf(rel, members) !== characterId) continue;
    const key = timeKey(rel.updated_at);
    const c = key !== null && markKey !== null ? compareKeys(key, markKey) : key !== null ? 1 : markKey !== null ? -1 : 0;
    if (mark === null || c > 0 || (c === 0 && byCodePoint(tieId(rel), tieId(mark as Body)) > 0)) {
      mark = rel as T;
      markKey = key;
    }
  }
  return mark;
}

/**
 * True when the body is the Character's own, written in its hand: a message for `unreadFor`, a
 * Note for `noteOf`. A body with no `created_by` key (a folder, an export) has no hand to check:
 * its `narrator` is trusted. One that carries `created_by` (the wire) is the Character's own only
 * when `senderStatus` proves it: the author's Character, on the members list, is the Character.
 * Decided per body.
 */
function isOwnHand(body: Body, characterId: string, members: Members): boolean {
  if (!carries(body, 'created_by')) return body.narrator === characterId;
  const sender = senderStatus(body, members);
  return sender.status === 'verified' && sender.claimed === characterId;
}

/**
 * The messages unread for the Character, in `created_at` order (equal times keep the input's
 * order; a `created_at` that cannot be read as a date and time comes after every one that can):
 * addressed to it (`isAddressedTo`; an empty id is addressed by nothing, a Note never), not its
 * own, and not on its read mark's `narratives`. Its own: where a message carries no `created_by`
 * (a folder, an export), its `narrator` is trusted, so one whose narrator is the reader is not
 * unread. Where it carries `created_by` (the wire), only a verified sender makes it the reader's
 * own (`senderStatus` against `members`: the author's Character is the reader); a claim never
 * makes a message read for the Character it names, so a mismatch, an author off the list or
 * playing no Character, and every wire message when `members` is not given, stays unread for the
 * Character it claims. Pass the world's members list (`client.members()`) for wire data. `readMark`
 * is `readMarkOf`'s answer; null means no mark, so everything addressed is unread. An id on the
 * mark that names a message not addressed to the reader changes nothing. Pass messages
 * (`isMessage`); every element given but a Note is read as one.
 */
export function unreadFor<T extends object>(
  messages: readonly T[],
  characterId: string,
  readMark: object | null | undefined,
  members?: readonly OwMessageMember[] | null,
): T[] {
  if (!Array.isArray(messages)) return [];
  const onMark = isBody(readMark) ? readMark[MESSAGE_READ_MARK.messagesField] : undefined;
  const read = new Set(Array.isArray(onMark) ? onMark.filter(id => typeof id === 'string') : []);
  return inCreatedOrder(messages.filter(m => {
    if (!isBody(m) || !isAddressedTo(m, characterId)) return false;
    return !isOwnHand(m, characterId, members) && !read.has(idOf(m) as string);
  }));
}

/**
 * The thread of a root: every message (`isMessage`) whose chain of `parent_narrative` reaches the
 * root, the root itself only when it is a message (the thread of a board entry is the messages under
 * it, never the entry), in `created_at` order (equal times keep the input's order; unreadable times
 * last). A walk stops at an id it has already visited, so a loop in the chain ends it, and at a
 * `parent_narrative` that is not a string id (a number, null, an object): the chain ends there. A
 * message whose chain leaves the given list is not in the thread unless its chain reached the root
 * first. Only messages are listed (since serial 151): a Note, a report or any other element is in no
 * thread, though a chain walks through its `parent_narrative` like any other (a reply to a Note or a
 * report that answers the root is in the thread). Reports group by `reportThreadsOf`, which never
 * walks a chain.
 */
export function threadOf<T extends object>(messages: readonly T[], rootId: string): T[] {
  if (!Array.isArray(messages) || typeof rootId !== 'string' || rootId === '') return [];
  const byId = new Map<string, Body>();
  for (const m of messages) {
    const id = isBody(m) ? idOf(m) : undefined;
    if (typeof id === 'string' && !byId.has(id)) byId.set(id, m as Body);
  }
  const reaches = (start: Body): boolean => {
    const seen = new Set<string>();
    let at: Body | undefined = start;
    while (at !== undefined) {
      const id = idOf(at);
      if (id === rootId) return true;
      if (typeof id !== 'string' || seen.has(id)) return false;
      seen.add(id);
      const parent: unknown = at.parent_narrative;
      if (parent === rootId) return true;
      at = typeof parent === 'string' ? byId.get(parent) : undefined;
    }
    return false;
  };
  return inCreatedOrder(messages.filter(m => isBody(m) && isMessage(m) && reaches(m)));
}

/**
 * The Character's line: the id of the Character's newest own-hand Note among the given
 * Narratives, or null when it has none (always null for an empty id). A Note (`isNote`) counts
 * when its `narrator` is the Character, it is in its author's hand (no `created_by` key, a folder:
 * the narrator is trusted; with `created_by`, the wire: `senderStatus` against `members` is
 * `verified`, so a mismatch or an unverifiable Note is nobody's), it is not hidden
 * (the platform's hidden mark: any `hidden` but absent, null or false, as every reader of this package
 * reads it) and not proposed (`x_review_proposed` an object, the review profile), and its
 * id is a string. Of those, the newest by `created_at` (the last in `created_at` order among those
 * whose time can be read; equal times: the later in the list), or the last in the list when none
 * can be read. A Note is never a message: it is never unread and in no thread.
 */
/** The hidden mark as every reader in this package reads it: any value but absent, null and false, so a doubt is left out. */
const isHiddenMark = (value: unknown): boolean => value !== undefined && value !== null && value !== false;

export function noteOf(narratives: readonly object[], characterId: string, members: Members): string | null {
  if (!Array.isArray(narratives) || typeof characterId !== 'string' || characterId === '') return null;
  let line: string | null = null;
  let lineKey: [number, number] | null = null;
  for (const el of narratives) {
    if (!isNote(el)) continue;
    const note = el as Body;
    const id = idOf(note);
    if (typeof id !== 'string' || id === '' || note.narrator !== characterId) continue;
    if (isHiddenMark(note.hidden) || proposedMarkOf(note) !== null || !isOwnHand(note, characterId, members)) continue;
    const key = timeKey(note.created_at);
    // A readable time beats an unreadable one; the newer, or the later of two equal, wins.
    if (line === null || (key !== null ? lineKey === null || compareKeys(key, lineKey) >= 0 : lineKey === null)) {
      line = id;
      lineKey = key;
    }
  }
  return line;
}
