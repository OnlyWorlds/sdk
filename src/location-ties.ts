/**
 * Who lives at a Location, who holds it, who works there, and where an Institution is based: read from the Relations
 * whose `supertype` is `Home`, `Holding` or `Staff`. The rule and its cases are the location ties profile's
 * (schema-dist profiles/location-ties.md). A Character's `location` is where they are now, and never read as a home.
 */
import { worldNow } from './calendar';
import { whole } from './lens';
import { isHiddenMark } from './marks';
import { refuseUnknownOptions } from './options';
import { handsOnAsProposed } from './review';
import { fold, trimWhiteSpace } from './room';

export interface OwLocationTiesOptions {
  /** True: a Relation carrying the hidden mark is read too. Default false. */
  hidden?: boolean;
  /** True: a Relation that is still a proposal is read too, one whose mark is malformed included. Default false. */
  proposed?: boolean;
}

/** One tie that counts now: one side, one Location. A Relation that names two Institutions gives two. */
export interface OwLocationTie {
  kind: 'home' | 'holding' | 'staff';
  /** The tie's own word (`Owner`, `Caretaker`), trimmed and otherwise as written; null where none is written, and on a home. */
  word: string | null;
  /** The id of whoever has the tie. */
  who: string;
  /** Which field names them: `actor` for a Character, `institutions` for an Institution. */
  by: 'actor' | 'institutions';
  /** The Location's id. */
  location: string;
  /** The Relation that says so, as given. */
  relation: Record<string, unknown>;
}

/** Whoever holds a Location or works there, or a Location somebody holds or works at, with the tie's own word. */
export interface OwLocationTiePair {
  id: string;
  word: string | null;
}

export interface OwLocationTies {
  /** Every tie that counts at the world's now, in the order the Relations were given. */
  ties: OwLocationTie[];
  /** Where a Character lives: one Location's id, or null where the world does not say. */
  homeOf(character: string): string | null;
  /** Where an Institution is based: any number of Locations. */
  basesOf(institution: string): string[];
  /** Who is at home at a Location: the Characters who live there and the Institutions based there. */
  atHome(location: string): string[];
  /** Who owns or holds a Location. The same holder under two words is there twice. */
  holdersOf(location: string): OwLocationTiePair[];
  /** Who runs a Location or works there. */
  staffOf(location: string): OwLocationTiePair[];
  /** The Locations somebody owns or holds. */
  holdingsOf(who: string): OwLocationTiePair[];
  /** The Locations somebody runs or works at. */
  worksAt(who: string): OwLocationTiePair[];
}

type Row = Record<string, unknown>;
const OPTION_KEYS = ['hidden', 'proposed'] as const;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v !== '';
const idsIn = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter(isId))] : []);
const kindOf = (v: unknown): OwLocationTie['kind'] | null => {
  const word = typeof v === 'string' ? fold(v) : '';
  return word === 'home' || word === 'holding' || word === 'staff' ? word : null;
};

/**
 * Read the ties of `elements` (a whole world, as the reader is served them) once, at the now `world` says, then ask.
 *
 * `world` is the World's own keys: a folder's `world.json` or the body of `GET /world`. A world that says no now (see
 * `worldNow`) has every start behind it and every end too. Ids in and ids out: nothing is looked up, so an id may be
 * one no element here has. A home the dates do not settle is `null`, never a guess, and what carries the hidden mark
 * or is still proposed is read only when asked for.
 *
 * ```ts
 * const ties = locationTies(world, elements);
 * ties.homeOf(mara);     // "<Mill Cottage's id>", or null: the world does not say
 * ties.holdersOf(mill);  // [{ id: "<the guild's id>", word: 'Owner' }]
 * ```
 */
export function locationTies(world: object, elements: readonly unknown[], opts: OwLocationTiesOptions = {}): OwLocationTies {
  if (!isRow(world)) throw new TypeError("locationTies: world is the World's own keys.");
  if (!Array.isArray(elements)) throw new TypeError('locationTies: elements is a list of elements.');
  refuseUnknownOptions('locationTies', opts, OPTION_KEYS);
  const o = opts ?? {};
  const now = worldNow(world);

  const ties: OwLocationTie[] = [];
  const startOf = new Map<OwLocationTie, number | null>();
  for (const e of elements) {
    if (!isRow(e) || typeof e.type !== 'string' || fold(e.type) !== 'relation') continue;
    const kind = kindOf(e.supertype);
    if (kind === null || (!o.hidden && isHiddenMark(e)) || (!o.proposed && handsOnAsProposed(e))) continue;
    const locations = idsIn(e.locations);
    const by = isId(e.actor) ? 'actor' : 'institutions';
    const whos = isId(e.actor) ? [e.actor] : idsIn(e.institutions);
    if (locations.length !== 1) continue;
    const start = whole(e.start_date);
    const end = whole(e.end_date);
    if (now === null ? end !== null : (start !== null && start > now) || (end !== null && end <= now)) continue;
    const word = kind !== 'home' && typeof e.subtype === 'string' ? trimWhiteSpace(e.subtype) || null : null;
    for (const who of whos) {
      const tie: OwLocationTie = { kind, word, who, by, location: locations[0], relation: e };
      ties.push(tie);
      startOf.set(tie, start);
    }
  }

  // A Character has one home at a time: the latest start says which, unless another Location's tie shares it or has none.
  const own = new Map<string, OwLocationTie[]>();
  for (const tie of ties) {
    if (tie.kind !== 'home' || tie.by !== 'actor') continue;
    const beside = own.get(tie.who);
    if (beside) beside.push(tie); else own.set(tie.who, [tie]);
  }
  const homes = new Map<string, string>();
  for (const [who, mine] of own) {
    let latest: number | null = null;
    for (const tie of mine) {
      const start = startOf.get(tie) as number | null;
      if (start !== null && (latest === null || start > latest)) latest = start;
    }
    const said = new Set(mine.filter((tie) => startOf.get(tie) === latest || startOf.get(tie) === null).map((tie) => tie.location));
    if (said.size === 1) homes.set(who, [...said][0]);
  }

  const isBase = (tie: OwLocationTie): boolean => tie.kind === 'home' && tie.by === 'institutions';
  const pairs = (kind: OwLocationTie['kind'], here: 'who' | 'location', there: 'who' | 'location', id: string): OwLocationTiePair[] => {
    const out = new Map<string, OwLocationTiePair>();
    for (const tie of ties) if (tie.kind === kind && tie[here] === id) out.set(JSON.stringify([tie[there], tie.word]), { id: tie[there], word: tie.word });
    return [...out.values()];
  };
  return {
    ties,
    homeOf: (character) => homes.get(character) ?? null,
    basesOf: (institution) => [...new Set(ties.filter((tie) => isBase(tie) && tie.who === institution).map((tie) => tie.location))],
    atHome: (location) => [...new Set([
      ...[...homes].filter(([, home]) => home === location).map(([who]) => who),
      ...ties.filter((tie) => isBase(tie) && tie.location === location).map((tie) => tie.who),
    ])],
    holdersOf: (location) => pairs('holding', 'location', 'who', location),
    staffOf: (location) => pairs('staff', 'location', 'who', location),
    holdingsOf: (who) => pairs('holding', 'who', 'location', who),
    worksAt: (who) => pairs('staff', 'who', 'location', who),
  };
}
