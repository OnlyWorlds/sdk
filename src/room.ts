// The room profile (schema-dist profiles/room.md, serial 45; the mark by presence since serial 83): which elements a parlor puts in
// a world, told apart by type and supertype together with the mark x_room_of. ROOM_PAIRS and
// ROOM_MARK are generated from the vendored dist; this file holds the matcher, so a tool
// that keeps its own copy of the pairs can drop it for these exports, and the talk on an Object
// or a Construct a line is in (talksOf, serial 135).

import { CHARTER_PAIRS, MESSAGE_PAIR, READING_AID_MARK, READING_AID_PAIRS, ROOM_MARK, ROOM_PAIRS } from './v2/types.generated';
import { simpleCaseFold } from './case-fold';

export { ROOM_PAIRS };

/**
 * The 25 code points of Unicode's White_Space property (PropList.txt): U+0009 to U+000D,
 * U+0020, U+0085, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000.
 * All sit in the Basic Multilingual Plane, so one UTF-16 code unit each.
 */
const WHITE_SPACE: ReadonlySet<number> = new Set([
  0x0009, 0x000a, 0x000b, 0x000c, 0x000d, 0x0020, 0x0085, 0x00a0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
]);

/**
 * The profiles' "trimmed" (schema-dist profiles/room.md, dist.47, "Trimmed and without regard
 * to case, defined once"): leading and trailing whitespace removed, nothing inside touched.
 * Whitespace is Unicode White_Space exactly (ruled 2026-10-22), so a byte
 * order mark (U+FEFF) and a zero width space (U+200B) stay. JavaScript's trim() is not used:
 * it also strips U+FEFF. The Python package's is_room_element trims by the same 25.
 */
/** Leading and trailing White_Space removed, nothing inside touched (room.md's one definition); the names profile trims by it too. Module-internal: not in the package's exports. */
export function trimWhiteSpace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && WHITE_SPACE.has(text.charCodeAt(start))) start++;
  while (end > start && WHITE_SPACE.has(text.charCodeAt(end - 1))) end--;
  return text.slice(start, end);
}

/** Whether the code unit at `i` is Unicode White_Space (each of the 25 is one unit); false past either end. Module-internal. */
export function isWhiteSpaceAt(text: string, i: number): boolean {
  return i >= 0 && i < text.length && WHITE_SPACE.has(text.charCodeAt(i));
}

/** Trimmed, then simple-case-folded: "trimmed and without regard to case", defined once. Module-internal (exported as `trimAndFold`, which checks its argument). */
export const fold = (text: string): string => simpleCaseFold(trimWhiteSpace(text));

/**
 * A text trimmed and without regard to case, as the profiles define it once (room.md): Unicode's White_Space removed at
 * both ends, then simple case folding by Unicode 15.1's table. JavaScript's `trim()` is not that trim (it also strips a byte
 * order mark, which stays) and `toLowerCase()` is not that fold (it leaves the long s `ſ`, which folds to `s`). Two
 * values match when their folds are equal; order folded names with `byCodePoint`. The fold is for comparing, never for
 * showing or storing. A value that is not a string is refused with a TypeError.
 */
export function trimAndFold(text: string): string {
  if (typeof text !== 'string') {
    throw new TypeError(`trimAndFold takes a string, not ${text === null ? 'null' : Array.isArray(text) ? 'an array' : typeof text}`);
  }
  return fold(text);
}

/**
 * A mark read by presence (room.md and charter.md, serial 83): it counts when its value is not null; a
 * string counts only when something is left after the White_Space trim, an empty list or an empty object is
 * absent (serial 126), and any other value (a number, a boolean) counts as present. The value is never
 * compared. Module-internal.
 */
export function hasMark(el: Record<string, unknown>, field: string): boolean {
  const mark = Object.prototype.hasOwnProperty.call(el, field) ? el[field] : undefined;
  if (mark === undefined || mark === null) return false;
  // An empty list or an empty object is absent too (serial 126).
  if (Array.isArray(mark)) return mark.length > 0;
  if (typeof mark === 'object') return Object.keys(mark).length > 0;
  return typeof mark !== 'string' || trimWhiteSpace(mark) !== '';
}

/**
 * True when the element is a room element: its type and supertype, each trimmed and compared
 * without regard to case, match one of ROOM_PAIRS, AND it carries the mark `x_room_of` (the id of
 * the world or the sitting the room belongs to), read by presence: any value but null, a string only
 * when something is left after trimming, an empty list or object never, the value never compared. Both, always:
 * a pair without the mark is lore (a novel's letters are Narratives with supertype Message),
 * and a mark without a pair is not a room element (a malformed mark: report it, never hide it).
 * The pair match is the whole word: a Narrative with supertype `Messages` is lore. The charter
 * (`law` / `Charter`) is never a room element: with its own mark it is a reading aid
 * (isCharterElement), without it lore. A missing, null or empty supertype is never a room element.
 *
 * What it is for: a lore view (a list, a count, search, a graph, a link picker, a story's
 * context) leaves room elements out unless the person asks to see them; the room's own views,
 * and a room element opened by its id, show them whole. A tool that writes the world writes
 * room elements like any other, the mark kept byte for byte: the rule is the reader's.
 *
 * Trimmed is Unicode White_Space at both ends (trimWhiteSpace above), so a value with a
 * leading byte order mark is not a match. Case is folded with Unicode simple case folding
 * (simpleCaseFold, the table the `.owworld` reader uses), the same fold as the Python
 * package's `is_room_element`.
 */
export function isRoomElement(
  el: { type?: string; supertype?: string | null; x_room_of?: unknown },
): boolean {
  if (el == null || typeof el !== 'object' || typeof el.type !== 'string' || typeof el.supertype !== 'string') return false;
  if (!hasMark(el as Record<string, unknown>, ROOM_MARK)) return false;
  const type = fold(el.type);
  const supertype = fold(el.supertype);
  return ROOM_PAIRS.some(p => fold(p.type) === type && fold(p.supertype) === supertype);
}

/** One talk on an element (room.md, serial 135): an Object named in a line's `objects`, or a Construct named in its `constructs`, by its id as written. */
export interface OwTalk {
  type: 'object' | 'construct';
  id: string;
}

/**
 * The elements a room element's `objects` and `constructs` name, read entry by entry as the room profile reads a line's
 * (serial 135): an entry that is not a string, or is empty once trimmed of White_Space, names nothing, a field that is not
 * a list names nothing, and every other entry is the id as written, untrimmed and with its case; each `{type, id}` once,
 * in first place, objects before constructs. Module-internal: the room and report readers share it.
 */
export function namedTalks(el: Record<string, unknown>): OwTalk[] {
  const out: OwTalk[] = [];
  const seen = new Set<string>();
  for (const [field, type] of [['objects', 'object'], ['constructs', 'construct']] as const) {
    const list = el[field];
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (typeof entry !== 'string' || trimWhiteSpace(entry) === '') continue;
      const key = `${type}/${entry}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ type, id: entry });
    }
  }
  return out;
}

/**
 * The talks on an element that `element` is in as a line (schema-dist profiles/room.md, serial 135): `{type: 'object', id}`
 * for each id in its `objects` and `{type: 'construct', id}` for each in its `constructs`. Only a line in the room is in a
 * talk: a room element (`isRoomElement`, the pair and the mark x_room_of) whose pair is `narrative` + `Message` and
 * whose mark is not the word `letter`, which a message sent outside any room carries (exactly that word, serial 173); any
 * other element, a Message without the mark, a board entry or a report included, answers `[]`.
 *
 * An entry that is not a string, or is empty once trimmed of White_Space (the room profile's set), names nothing, and a
 * field that is not a list names nothing; every other entry is an id read as written, a space left on it and its case
 * included, so `ABC` and `abc` are two talks. A line's `characters` are its recipients and make no talk, nor does any other
 * field. Each `{type, id}` comes once, in the place it is first named, objects before constructs (the page rules no order:
 * compare as a set when the order does not matter). Pure.
 */
export function talksOf(element: unknown): OwTalk[] {
  if (element === null || typeof element !== 'object' || Array.isArray(element)) return [];
  const el = element as Record<string, unknown>;
  if (!isRoomElement(el as { type?: string; supertype?: string | null; x_room_of?: unknown })) return [];
  if (fold(el.type as string) !== fold(MESSAGE_PAIR.type) || fold(el.supertype as string) !== fold(MESSAGE_PAIR.supertype)) return [];
  if (el[ROOM_MARK] === 'letter') return []; // sent outside any room: a room element, and no line (serial 173)
  return namedTalks(el);
}

/** The reading aids' pairs as `types` words, folded: `law/charter`, `construct/guide`, `construct/domain`. Module-internal. */
export const READING_AID_KEYS: ReadonlySet<string> = new Set(READING_AID_PAIRS.map(p => `${fold(p.type)}/${fold(p.supertype)}`));

/**
 * The reading aid's pair word (`law/charter`, `construct/guide` or `construct/domain`, folded) when the element
 * is one, else null (module-internal; the lens and graph readers read it). The mark counts when it is present
 * and not null, and a string only when something is left after trimming, as the API reads it.
 */
export function readingAidKey(element: unknown): string | null {
  if (element === null || typeof element !== 'object' || Array.isArray(element)) return null;
  const el = element as Record<string, unknown>;
  if (typeof el.type !== 'string' || typeof el.supertype !== 'string') return null;
  const key = `${fold(el.type)}/${fold(el.supertype)}`;
  if (!READING_AID_KEYS.has(key)) return null;
  return hasMark(el, READING_AID_MARK) ? key : null;
}

/**
 * True when the element is a reading aid (schema-dist profiles/room.md, profiles/lens.md rule 4): the
 * world's charter (`law`, supertype `Charter`), its guide (`construct`, supertype `Guide`) or one of its
 * domains (`construct`, supertype `Domain`), the type and supertype each trimmed and compared without
 * regard to case, the whole word, AND the mark `x_charter_of`, the id of the world the aid belongs to. The
 * mark counts when it is present and not null; a string mark counts only when something is left after
 * trimming, and an empty list or object never. Both, always: the pair without the mark is lore, and stays in every view (a kingdom's Charter
 * in a novel's world is a Law like any other).
 *
 * What it is for: a tool's front door shows the aids first; a lore view (a list, a graph, a story's
 * context) leaves them out by default. A reading aid is not a room element: `isRoomElement` answers false
 * for one, and a public reader sees it. In a lens, one reached by a hop is kept only when `types` names its
 * pair (`law/charter`, `construct/guide`, `construct/domain`); one the lens names as an anchor is kept and
 * followed like any anchor.
 */
export function isCharterElement(element: object | null | undefined): boolean {
  return readingAidKey(element) !== null;
}

/** CHARTER_PAIRS by their folded pair word (`law/charter` to `charter`). Module-internal. */
const AID_BY_KEY: ReadonlyMap<string, 'charter' | 'guide' | 'domain'> = new Map(
  CHARTER_PAIRS.map(p => [`${fold(p.type)}/${fold(p.supertype)}`, p.aid]),
);

/**
 * Which reading aid the element's pair makes it (schema-dist profiles/charter.md): `'charter'` for a `law`
 * with supertype `Charter`, `'guide'` for a `construct` with supertype `Guide`, `'domain'` for a `construct`
 * with supertype `Domain`, the type and supertype each trimmed and compared without regard to case, the whole
 * word, as `isCharterElement` matches them; null for any other pair, for an element without a string type
 * and supertype, and for anything that is not an object.
 *
 * It reads the pair only and ignores the mark `x_charter_of`: an unmarked Charter answers `'charter'`, which
 * is what a tool offering to mark an element needs. Whether the element IS a reading aid (the pair and the
 * mark) is `isCharterElement`.
 */
export function readingAidOf(element: unknown): 'charter' | 'guide' | 'domain' | null {
  if (element === null || typeof element !== 'object' || Array.isArray(element)) return null;
  const el = element as Record<string, unknown>;
  if (typeof el.type !== 'string' || typeof el.supertype !== 'string') return null;
  return AID_BY_KEY.get(`${fold(el.type)}/${fold(el.supertype)}`) ?? null;
}
