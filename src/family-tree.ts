/**
 * Who is whose parent, who married whom and who their brothers and sisters are, read from a world's Relations by the
 * family ties convention (https://docs.onlyworlds.com/docs/schema/conventions#family-ties): supertype `Kinship`, subtype
 * `Parent` (`actor` the parent, `characters` the children) or `Marriage` (the two people). The answers are asked one
 * person at a time, so a tool opens a branch when it is wanted and no house is walked whole. The rule and its cases are
 * the family profile's (schema-dist profiles/family.md, serial 172).
 */
import { byCodePoint } from './message';
import { isHiddenMark } from './marks';
import { refuseUnknownOptions } from './options';
import { handsOnAsProposed } from './review';
import { fold, isRoomElement } from './room';

export interface OwFamilyTreeOptions {
  /** True: Relations and Characters carrying the hidden mark are read too. Default false. */
  hidden?: boolean;
  /** True: Relations and Characters that are still a proposal are read too. Default false. */
  proposed?: boolean;
}

export interface OwFamilyPerson {
  id: string;
  /** False when no Character with this id is among the elements read: one the reader is not served, a deleted one, or one left out by its mark. */
  known: boolean;
  /** The Relations that say it, by id in code point order. */
  relations: string[];
}

export interface OwFamilyParent {
  /** Null for a parent the world records and does not name: a `Parent` Relation with no `actor`. */
  id: string | null;
  known: boolean;
  relations: string[];
}

export interface OwFamilyUnion {
  /** The other person: a spouse, the other parent of a child, or both. Null for the children whose other parent is not named. */
  partner: string | null;
  known: boolean;
  /** The `Marriage` Relations between the two, by id in code point order; their dates are on them. Empty when no marriage is recorded. */
  marriages: string[];
  /** Their children, in the order the person's own `Parent` Relations name them. */
  children: OwFamilyPerson[];
}

export interface OwFamilySibling {
  id: string;
  known: boolean;
  /** The parents the two share; null for one the world does not name. */
  shared: (string | null)[];
  /** False: they share two or more parents, named or not. True: they share exactly one, each has another, and every parent that only one of the two has is named. Null: the world says too little to tell. */
  half: boolean | null;
}

export interface OwFamily {
  id: string;
  known: boolean;
  parents: OwFamilyParent[];
  unions: OwFamilyUnion[];
  siblings: OwFamilySibling[];
  /** When the Relations make this person their own ancestor: the shortest such line, from the person up to the one whose parent they are said to be. Else null. */
  loop: string[] | null;
}

/** Why a `Parent` or `Marriage` Relation says nothing here: `no_children`; `one_person`, a marriage that names fewer than two; `many_people`, one that names more, so who married whom cannot be told. */
export type OwFamilyUnreadReason = 'no_children' | 'one_person' | 'many_people';

export interface OwFamilyTree {
  /** One person's family, one step each way. An id no Relation names answers empty lists. */
  of(id: string): OwFamily;
  /** The Relations of the two kinds that could not be read, by id in code point order. */
  unread: { relation: string; reason: OwFamilyUnreadReason }[];
}

type Row = Record<string, unknown>;
const OPTION_KEYS = ['hidden', 'proposed'] as const;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const is = (v: unknown, word: string): boolean => typeof v === 'string' && fold(v) === word;
const push = <V>(m: Map<string, V[]>, k: string, v: V): void => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

/** One parent of one child: `key` is the parent's id, or a key of its own for a parent with no name. */
interface Tie { key: string; id: string | null; relations: string[] }

/**
 * Read `elements` (a whole world, or its Characters and Relations) once, then ask `of(id)` for one person at a time.
 *
 * It reads what it is given: pass the elements as the reader is served them. Room elements are never read, and what
 * carries the hidden mark or is still proposed only when asked for. A person named by a Relation who is not among the
 * Characters read keeps their place with `known: false`, so a drawing can say "someone" where the world has someone.
 * The words are compared trimmed and without regard to case. `Kinship` / `Blood` ties are not read: they do not say
 * which side is the parent. Siblings are worked out from a shared parent. A Relation that names its `actor` among the
 * children too names a parent, not their own child. Names, dates and birth order are on the elements: the answer is ids.
 *
 * ```ts
 * const tree = familyTree(elements);
 * const { parents, unions, siblings, loop } = tree.of(characterId);
 * ```
 */
export function familyTree(elements: readonly unknown[], opts: OwFamilyTreeOptions = {}): OwFamilyTree {
  if (!Array.isArray(elements)) throw new TypeError('familyTree: elements is a list of elements.');
  refuseUnknownOptions('familyTree', opts, OPTION_KEYS);
  const o = opts ?? {};

  const people = new Set<string>();
  const relations = new Map<string, Row>();
  for (const e of elements) {
    if (!isRow(e)) continue;
    const id = idOf(e.id);
    if (id === null) continue;
    const character = is(e.type, 'character');
    if (!character && !is(e.type, 'relation')) continue;
    const left = isRoomElement(e as { type?: string }) || (!o.hidden && isHiddenMark(e)) || (!o.proposed && handsOnAsProposed(e));
    // of two rows with one id the last one is read, so a later row that is left out takes the earlier one with it
    if (character) { if (left) people.delete(id); else people.add(id); }
    else if (left) relations.delete(id); else relations.set(id, e);
  }

  const parentsOf = new Map<string, Tie[]>();
  const childrenOf = new Map<string, OwFamilyPerson[]>();
  const marriedTo = new Map<string, { partner: string; relation: string; start: number }[]>();
  const unread: OwFamilyTree['unread'] = [];

  for (const rid of [...relations.keys()].sort(byCodePoint)) {
    const r = relations.get(rid) as Row;
    if (!is(r.supertype, 'kinship')) continue;
    const actor = idOf(r.actor);
    const named = new Set<string>();
    for (const c of Array.isArray(r.characters) ? r.characters : []) { const id = idOf(c); if (id !== null) named.add(id); }
    if (is(r.subtype, 'parent')) {
      if (actor !== null) named.delete(actor);
      if (named.size === 0) { unread.push({ relation: rid, reason: 'no_children' }); continue; }
      const key = actor === null ? `?${rid}` : `=${actor}`;
      for (const child of named) {
        const tie = parentsOf.get(child)?.find((t) => t.key === key);
        if (tie) tie.relations.push(rid); else push(parentsOf, child, { key, id: actor, relations: [rid] });
        const row = childrenOf.get(key)?.find((c) => c.id === child);
        if (row) row.relations.push(rid); else push(childrenOf, key, { id: child, known: people.has(child), relations: [rid] });
      }
    } else if (is(r.subtype, 'marriage')) {
      if (actor !== null) named.add(actor);
      if (named.size !== 2) { unread.push({ relation: rid, reason: named.size < 2 ? 'one_person' : 'many_people' }); continue; }
      const [a, b] = [...named] as [string, string];
      const start = typeof r.start_date === 'number' ? r.start_date : Infinity;
      push(marriedTo, a, { partner: b, relation: rid, start });
      push(marriedTo, b, { partner: a, relation: rid, start });
    }
  }

  const tiesOf = (id: string): Tie[] => parentsOf.get(id) ?? [];
  const person = (p: OwFamilyPerson): OwFamilyPerson => ({ ...p, relations: [...p.relations] });

  const unionsOf = (id: string): OwFamilyUnion[] => {
    const found = new Map<string | null, OwFamilyUnion & { start: number }>();
    const union = (partner: string | null) => {
      let u = found.get(partner);
      if (!u) found.set(partner, u = { partner, known: partner !== null && people.has(partner), marriages: [], children: [], start: Infinity });
      return u;
    };
    for (const m of marriedTo.get(id) ?? []) { const u = union(m.partner); u.marriages.push(m.relation); u.start = Math.min(u.start, m.start); }
    for (const c of childrenOf.get(`=${id}`) ?? []) {
      const others = tiesOf(c.id).filter((t) => t.id !== null && t.id !== id);
      if (others.length === 0) union(null).children.push(person(c));
      for (const t of others) union(t.id).children.push(person(c));
    }
    return [...found.values()]
      .sort((a, b) => Number(a.partner === null) - Number(b.partner === null) || (a.start === b.start ? 0 : a.start < b.start ? -1 : 1) || byCodePoint(a.partner ?? '', b.partner ?? ''))
      .map(({ start: _start, ...u }) => u);
  };

  const siblingsOf = (id: string): OwFamilySibling[] => {
    const mine = tiesOf(id);
    const shared = new Map<string, (string | null)[]>();
    for (const t of mine) for (const c of childrenOf.get(t.key) ?? []) if (c.id !== id) push(shared, c.id, t.id);
    // A parent nobody named may be one the other's Relations do name, so only named ones are known not to be shared.
    const apart = (ties: Tie[], other: Tie[]) => {
      const own = ties.filter((t) => !other.some((o) => o.key === t.key));
      return own.length > 0 && own.every((t) => t.id !== null);
    };
    return [...shared].map(([sib, by]) => ({
      id: sib,
      known: people.has(sib),
      shared: by,
      half: by.length > 1 ? false : apart(mine, tiesOf(sib)) && apart(tiesOf(sib), mine) ? true : null,
    }));
  };

  const loopOf = (id: string): string[] | null => {
    const from = new Map<string, string | null>([[id, null]]);
    const queue = [id];
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i] as string;
      for (const t of tiesOf(at)) {
        if (t.id === null) continue;
        if (t.id === id) {
          const line: string[] = [];
          for (let p: string | null = at; p !== null; p = from.get(p) ?? null) line.push(p);
          return line.reverse();
        }
        if (!from.has(t.id)) { from.set(t.id, at); queue.push(t.id); }
      }
    }
    return null;
  };

  return {
    of(id: string): OwFamily {
      if (typeof id !== 'string' || id === '') throw new TypeError('familyTree.of: id is a Character\'s id.');
      return {
        id,
        known: people.has(id),
        parents: tiesOf(id).map((t) => ({ id: t.id, known: t.id !== null && people.has(t.id), relations: [...t.relations] })),
        unions: unionsOf(id),
        siblings: siblingsOf(id),
        loop: loopOf(id),
      };
    },
    unread,
  };
}
