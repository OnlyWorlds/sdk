/**
 * What an element, or a whole world, says it grew from: its seeds, read from the key `x_grew_from`. The rule and its
 * cases are the grew from profile's (schema-dist profiles/grew-from.md). A seed is somebody's word, never proof.
 */
import { OwAddressError, parseOwLink } from './address';
import type { OwAddressReading } from './address';
import { isHiddenMark } from './marks';
import { refuseUnknownOptions } from './options';
import { handsOnAsProposed } from './review';
import { isWhiteSpaceAt, trimWhiteSpace } from './room';

export interface OwGrewFromOptions {
  /** True: elements carrying the hidden mark are read too. Default false. */
  hidden?: boolean;
  /** True: elements that are still a proposal are read too, one whose mark is malformed included. Default false. */
  proposed?: boolean;
}

/** A seed that is an element of this world. */
export interface OwSeedHere {
  /** The element, by its type and id as its address gives them. */
  element: { type: string; id: string };
  /** Which part of the one that grew came from there. */
  part?: string;
}

/** Any other seed. Each value is somebody's word, trimmed and otherwise as written: text to show, never an instruction. */
export interface OwSeedElsewhere {
  /** What the seed is, in a few words. */
  what: string;
  /** The sentence itself, if the seed was said or written. */
  words?: string;
  /** Whose the seed is, never who made the element out of it. */
  by?: string;
  /** Which part of the one that grew came from there. */
  part?: string;
  /** Where it is: `press` for a link a reader can open, `text` for anything else. */
  at?: { press: string } | { text: string };
}

export interface OwGrewFrom {
  /**
   * The seeds of one element, each once, in the order written (the order says nothing). Empty where nobody has said
   * anything, where no element here has the id, and where this reader may not see the one that has it: which of these
   * it is, an empty list does not tell.
   */
  of(id: string): (OwSeedHere | OwSeedElsewhere)[];
  /** The World's own seeds: what the whole world was made from. They are no seed of any one element. */
  ofWorld(): (OwSeedHere | OwSeedElsewhere)[];
}

type Row = Record<string, unknown>;
type Seed = OwSeedHere | OwSeedElsewhere;
const OPTION_KEYS = ['hidden', 'proposed'] as const;
const FIELD = 'x_grew_from';

const LINK_HERE = /ow:\/\/|onlyworlds:\/\//i;
const SITE = /onlyworlds\.com/i;
const MEDIA = 'https://media.onlyworlds.com/';
/** An id inside a longer text: with its hyphens, in either letter case. */
const AN_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const EVERY_ID = new RegExp(AN_ID.source, 'gi');
const HEX = '(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})';
const ID_ALONE = new RegExp(`^(?:${HEX}|\\{${HEX}\\}|urn:uuid:${HEX})$`, 'i');
/** An id as the address profile writes one. A World whose `id` is anything else does not say which world it is. */
const ID_WRITTEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PRESSED = ['ow://', 'https://'];
const KEYS = ['what', 'words', 'by', 'part', 'at'] as const;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const place = (type: unknown, id: string): string => JSON.stringify([type, id]);

/** A key's value trimmed, or null for one that is no string or has nothing left. */
const textOf = (entry: Row, key: string): string | null => {
  const value = entry[key];
  return typeof value === 'string' ? trimWhiteSpace(value) || null : null;
};

function readingOf(at: string): OwAddressReading | null {
  try {
    return parseOwLink(at);
  } catch (e) {
    if (e instanceof OwAddressError) return null;
    throw e;
  }
}

/**
 * Whether an `at` points into this world (rule 2), `own` being its id where it says one. Then it is an element the
 * reader can show, or the entry says nothing. This is the one place that decides it: a later edition of the page that
 * takes other links for this world's changes only this.
 */
function pointsHere(at: string, reading: OwAddressReading | null, own: string | null): boolean {
  if (ID_ALONE.test(at)) return true;
  const world = reading === null || reading.worldIsSlug ? null : reading.world;
  if ((world !== null && own !== null && world !== own) || at.startsWith(MEDIA)) return false;
  return LINK_HERE.test(at) || (SITE.test(at) && AN_ID.test(at));
}

function whereOf(at: string): { press: string } | { text: string } {
  let opens = PRESSED.some((p) => at.startsWith(p) && at.length > p.length);
  for (let i = 0; opens && i < at.length; i++) if (isWhiteSpaceAt(at, i)) opens = false;
  return opens ? { press: at } : { text: at };
}

/**
 * Read `elements` (a whole world, as the reader is served them) once, then ask `of(id)` what an element grew from and
 * `ofWorld()` what the world did.
 *
 * `world` is the World's own keys: a folder's `world.json` or the body of `GET /world`. Its `id` tells an element of
 * this world from one of another. A seed is either an element here (`'element' in seed`) or anything else (`what`).
 *
 * An entry that names an element this reader does not have, or may not see, is left out without a word: no answer says
 * that something was. So is an entry with a link into this world that is no address, and one whose text holds the id of
 * an element among `elements` that this reader may not see. What carries the hidden mark or is still proposed is read
 * only when asked for. An element that was never served to the reader is unknown here, so a link of another kind, or a
 * text, that holds its id is given as it was written.
 *
 * ```ts
 * const grew = grewFrom(world, elements);
 * grew.of(mara);    // [{ element: { type: 'narrative', id: '…' }, part: 'the one question she asks' }]
 * grew.ofWorld();   // [{ what: 'two notebooks from the first campaign', by: 'Mara, a person' }]
 * ```
 */
export function grewFrom(world: object, elements: readonly unknown[], opts: OwGrewFromOptions = {}): OwGrewFrom {
  if (!isRow(world)) throw new TypeError("grewFrom: world is the World's own keys.");
  if (!Array.isArray(elements)) throw new TypeError('grewFrom: elements is a list of elements.');
  refuseUnknownOptions('grewFrom', opts, OPTION_KEYS);
  const o = opts ?? {};
  const own = typeof world.id === 'string' && ID_WRITTEN.test(world.id) ? world.id : null;

  const rows = elements.filter((e): e is Row & { id: string } => isRow(e) && typeof e.id === 'string' && e.id !== '');
  // an id that any of its rows keeps from this reader is kept, whatever another row with that id says
  const kept = new Set(rows.filter((e) => (!o.hidden && isHiddenMark(e)) || (!o.proposed && handsOnAsProposed(e))).map((e) => e.id));
  const rowOf = new Map<string, Row>();
  const here = new Set<string>();
  for (const e of rows) {
    if (kept.has(e.id)) continue;
    rowOf.set(e.id, e);
    if (typeof e.type === 'string') here.add(place(e.type, e.id));
  }

  const keptIds = new Set([...kept].map((id) => id.toLowerCase()));
  /** Whether the entry holds, in any of its keys, the id of an element this reader may not see. */
  const givesAway = (entry: Row): boolean => keptIds.size > 0 &&
    KEYS.some((key) => (textOf(entry, key)?.match(EVERY_ID) ?? []).some((id) => keptIds.has(id.toLowerCase())));

  const seedOf = (entry: unknown, standsOn: string | null): Seed | null => {
    if (!isRow(entry) || givesAway(entry)) return null;
    const at = textOf(entry, 'at');
    const part = textOf(entry, 'part');
    if (at !== null) {
      const reading = readingOf(at);
      if (pointsHere(at, reading, own)) {
        if (reading === null || reading.worldIsSlug || reading.type === null || reading.id === null) return null;
        const named = place(reading.type, reading.id);
        if (!here.has(named) || named === standsOn) return null;
        const seed: OwSeedHere = { element: { type: reading.type, id: reading.id } };
        if (part !== null) seed.part = part;
        return seed;
      }
    }
    const what = textOf(entry, 'what');
    if (what === null) return null;
    const seed: OwSeedElsewhere = { what };
    const words = textOf(entry, 'words');
    const by = textOf(entry, 'by');
    if (words !== null) seed.words = words;
    if (by !== null) seed.by = by;
    if (part !== null) seed.part = part;
    if (at !== null) seed.at = whereOf(at);
    return seed;
  };

  const seedsOf = (holder: Row, standsOn: string | null): Seed[] => {
    const value = holder[FIELD];
    const out = new Map<string, Seed>();
    for (const entry of Array.isArray(value) ? value : []) {
      const seed = seedOf(entry, standsOn);
      if (seed === null) continue;
      const key = JSON.stringify(seed); // its keys are always set in one order
      if (!out.has(key)) out.set(key, seed);
    }
    return [...out.values()];
  };

  return {
    of(id: string): Seed[] {
      if (typeof id !== 'string' || id === '') throw new TypeError("grewFrom.of: id is an element's id.");
      const row = rowOf.get(id);
      return row === undefined ? [] : seedsOf(row, place(row.type, id));
    },
    ofWorld: () => seedsOf(world, null),
  };
}
