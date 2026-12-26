// The strand profile (schema-dist profiles/strand.md): a world in miniature, a story or something that happened, a
// Character and a Location. The World's mark x_strand names them, and its member `character` tells which of two forms
// it is: with it a strand of three, each slot what the person chose, and how the three belong together read off the
// links as `ties`; without it the older strand of five, which hangs off its story, one of the story's events and one
// of that event's places. `strandOf` answers the slots as one reader sees the world, through the lens reader's own
// view (lens.ts), never a second copy; the fixture, profiles/strand.fixture.json, is this file's own test. The Python
// package's `strand_of` gives the same answers on the same input.

import { Reading, checkReader, isBody } from './lens';
import type { OwLensWorld, OwLensReader } from './lens';

/** The World's field that carries the strand's mark. */
export const STRAND_FIELD = 'x_strand';

/** The world snapshot a strand is read from: the lens reader's world, the World's mark, and whether it is open to anyone. */
export interface OwStrandWorld extends OwLensWorld {
  /**
   * The mark. A strand of three is `{narrative or event, character, location}`, `character` always there and null until
   * there is one, at least one id among them; the older strand of five is `{narrative, event, location}`, the story's id
   * and the other two ids or unset. Unset is null or absent; any other shape is no mark.
   */
  x_strand?: unknown;
  /** True for a world open to anyone: only then does the public rung read anything of it. */
  open?: boolean | null;
}

/** A filled slot. */
export interface OwStrandSlot {
  id: string;
  /** The element's type: the slot's own (narrative, event, location, character; `now` a location). */
  type: 'narrative' | 'event' | 'location' | 'character';
  name: string;
}

/** One way two things of a strand of three belong together: the element `from` names the element `to` in its link `field`. */
export interface OwStrandTie {
  /** The id of the element that holds the link. */
  from: string;
  /** The link field; a word this version does not know is a link the profile gained since: show it as it stands. */
  field: 'protagonist' | 'antagonist' | 'narrator' | 'characters' | 'location' | 'birthplace' | 'founders' | 'locations' | (string & {});
  /** The id of the element it names. */
  to: string;
}

/** A world's strand as one reader sees it: five slots and whether then and now are one place. An empty slot is null. */
export interface OwStrand {
  /** The story: the Narrative the mark names. */
  narrative: OwStrandSlot | null;
  /** The happening: the Event the mark names; in a strand of five, when it is in the story's `events`. */
  event: OwStrandSlot | null;
  /** The place: the Location the mark names; in a strand of five, when it is in the event's `locations`. */
  location: OwStrandSlot | null;
  /** The Character the mark names; in a strand of five, the story's `protagonist`. */
  character: OwStrandSlot | null;
  /** The place, now: that Character's `location`. */
  now: OwStrandSlot | null;
  /** True when `now` and `location` are both filled and one place, false when both filled and two, null otherwise. */
  same: boolean | null;
  /**
   * How the filled slots of a strand of three belong together, one entry for each link from one to another, empty when
   * there is none. Absent on a strand of five and on an empty strand.
   */
  ties?: OwStrandTie[];
}

type Body = Record<string, unknown>;

const EMPTY = (): OwStrand => ({ narrative: null, event: null, location: null, character: null, now: null, same: null });

/** A member the mark may leave unset: its id, null when it is null or absent, undefined when it is anything else (no mark). */
function optionalId(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' && value !== '' ? value : undefined;
}

type Opener = 'narrative' | 'event';
type Kind = OwStrandSlot['type'];

/** A strand of three's rows: every link field the standard has between its kinds, in the profile's order; `many` a list. */
const TIES: readonly (readonly [from: Kind, field: OwStrandTie['field'], to: Kind, many: boolean])[] = [
  ['narrative', 'protagonist', 'character', false],
  ['narrative', 'antagonist', 'character', false],
  ['narrative', 'narrator', 'character', false],
  ['narrative', 'characters', 'character', true],
  ['event', 'characters', 'character', true],
  ['character', 'location', 'location', false],
  ['character', 'birthplace', 'location', false],
  ['location', 'founders', 'character', true],
  ['narrative', 'locations', 'location', true],
  ['event', 'locations', 'location', true],
];

/** A mark's ids, an unset one null. `three` tells the form; a strand of three's `character` is null in one of five. */
interface Mark extends Record<Opener | 'character' | 'location', string | null> {
  three: boolean;
}

/**
 * The mark's ids, or null when the value is not one of the profile's two shapes: an object whose members are each a
 * non-empty string, null or absent (read as unset), and which names a story or has a member `character` (null
 * included, a strand of three). One of three that names nothing fills no slot. A member neither form has is not read.
 */
function markOf(value: unknown): Mark | null {
  if (!isBody(value)) return null;
  const v = value as Body;
  const three = Object.prototype.hasOwnProperty.call(v, 'character');
  const narrative = optionalId(v.narrative);
  const event = optionalId(v.event);
  const location = optionalId(v.location);
  const character = three ? optionalId(v.character) : null;
  if (narrative === undefined || event === undefined || location === undefined || character === undefined) return null;
  if (narrative === null && !three) return null;
  return { three, narrative, event, character, location };
}

/**
 * A world's strand as `reader` sees it (schema-dist profiles/strand.md): `{narrative, event, location, character,
 * now, same}`, each filled slot `{id, type, name}` and an empty one null, and for a strand of three `ties` beside them.
 *
 * A mark with a member `character`, null included, is a strand of three. `narrative`, `event`, `character` and
 * `location` are the elements it names, each when it is of its kind and in the reader's view: no link is asked for, so
 * a Character somebody chose stands there whoever the story's `protagonist` is. With a story and an event both named,
 * the story is read and `event` is empty. `ties` says how the filled slots belong together, `{from, field, to}` for
 * each link from one to another as the reader is served it, in the profile's order and empty when there is none; an
 * answer with no slot filled has no `ties`.
 *
 * A mark without that member is the older strand of five, and hangs off its story: with none in view every slot is
 * empty. `event` is filled when it is in the story's `events` as the reader is served them, `location` when it is in
 * that event's `locations`, empty when the event is, and `character` is the story's `protagonist`. It has no `ties`.
 *
 * In both, `now` is the Character's `location` when it is a Location in the reader's view, empty when the Character
 * is, and `same` is true when `now` and `location` are both filled with one id, false when with two, else null. A
 * list's order is never read, and no slot is filled from another. A member that is null or absent is unset, the next
 * thing to make; with a value of any other shape, or one that names nothing, the strand is empty.
 *
 * `world` holds the elements as the owner is served them (the hidden in `hidden` or each element's own `hidden`),
 * the World's `x_strand`, and `open: true` for a world open to anyone; `reader` is a lens reader (`OwLensReader`):
 * the owner, a contributor, a guest (its `whole` and `known_of` ids) or the public, which reads nothing of a world
 * that is not open. A slot's links are read from the body the reader is served, so an element known only as a stub
 * fills its own slot, and nothing is read from it. Pure.
 */
export function strandOf(world: OwStrandWorld, reader: OwLensReader): OwStrand {
  if (!isBody(world) || !Array.isArray((world as Body).elements)) {
    throw new TypeError('strandOf: world is an object with an elements list.');
  }
  checkReader(reader, 'strandOf: reader');
  const out = EMPTY();
  const mark = markOf((world as Body)[STRAND_FIELD]);
  if (mark === null) return out;
  const r = new Reading(world as Body, reader, null);
  if (r.seenRung === 'public' && (world as Body).open !== true) return out;

  const seen = (id: unknown, type: string): id is string =>
    typeof id === 'string' && r.view.has(id) && r.typeOf.get(id) === type;
  const slot = (id: string): OwStrandSlot => {
    const name = r.body(id).name;
    return { id, type: r.typeOf.get(id) as OwStrandSlot['type'], name: typeof name === 'string' ? name : '' };
  };
  const listed = (holder: string, field: string, id: string): boolean => {
    const v = r.body(holder)[field];
    return Array.isArray(v) && v.includes(id);
  };
  // Where the Character is now, and whether that is the strand's place: read last, once `location` is settled.
  const whereNow = (): void => {
    if (out.character === null) return;
    const now = r.body(out.character.id).location;
    if (!seen(now, 'location')) return;
    out.now = slot(now);
    if (out.location !== null) out.same = out.now.id === out.location.id;
  };

  if (mark.three) {
    for (const kind of ['narrative', 'event', 'character', 'location'] as const) {
      if (kind === 'event' && mark.narrative !== null) continue; // one opener: a story is read before an event
      if (seen(mark[kind], kind)) out[kind] = slot(mark[kind]);
    }
    whereNow();
    if ((out.narrative ?? out.event ?? out.character ?? out.location) === null) return out;
    out.ties = [];
    for (const [a, field, b, many] of TIES) {
      const from = out[a]?.id;
      const to = out[b]?.id;
      if (from === undefined || to === undefined) continue;
      if (many ? listed(from, field, to) : r.body(from)[field] === to) out.ties.push({ from, field, to });
    }
    return out;
  }

  if (!seen(mark.narrative, 'narrative')) return out;
  out.narrative = slot(mark.narrative);
  if (seen(mark.event, 'event') && listed(mark.narrative, 'events', mark.event)) {
    out.event = slot(mark.event);
    if (seen(mark.location, 'location') && listed(mark.event, 'locations', mark.location)) {
      out.location = slot(mark.location);
    }
  }
  const hero = r.body(mark.narrative).protagonist;
  if (seen(hero, 'character')) out.character = slot(hero);
  whereNow();
  return out;
}
