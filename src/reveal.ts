/**
 * What a reader partway through a book has met: which elements a tool may show them at the chapter they have finished.
 * The rule and its cases are the reveal profile's (schema-dist profiles/reveal.md). A book is a Narrative; its parts,
 * chapters and scenes stand in it by `parent_narrative`, placed among their siblings by `order`. A reader has met the
 * place where they stand and every Narrative before it, what those link, and the people of a Relation that is met.
 */
import { byCodePoint } from './message';
import { LINK_FIELDS } from './lens';
import { isHiddenMark } from './marks';
import { refuseUnknownOptions } from './options';
import { handsOnAsProposed } from './review';
import { fold, isRoomElement } from './room';

export interface OwRevealOptions {
  /** True: elements carrying the hidden mark are read too. Default false. */
  hidden?: boolean;
  /** True: elements that are still a proposal are read too. Default false. */
  proposed?: boolean;
}

/** A link from something met to something that is not: what `elements` leaves out. */
export interface OwRevealLeftOut {
  from: string;
  field: string;
  to: string;
}

export interface OwRevealed {
  /** The Narrative the reader has finished. */
  at: string;
  /** Every id met, in code point order; one that no element here has is among them when a chapter links it. */
  met: string[];
  /** The ids that a later telling, met by now, says were never so (a Narrative with supertype `Taken back`): show them as taken back. In code point order. */
  taken_back: string[];
  /**
   * Who is one person by now under several names: groups of two or more ids, joined by the Relations with supertype `Same person` that are met, here and not taken back. Empty where nobody is.
   * An id in a group may be nobody here. Each group is in code point order, and so are the groups, by their first id. Which name to show is the tool's own choice.
   */
  one: string[][];
  /**
   * What the book has called an element by now beside its own `name`: for each id with such a name, its later names, told by the Narratives with supertype `Named` that the reader stands at or has passed. An id without one is not a key.
   * An id may be nobody here, and an element's own name is among them where a later telling gives it again. Ids and names are in code point order. Which name to show is the tool's own choice.
   */
  called: Record<string, string[]>;
  /** The links left out of `elements`, by from, field and to in code point order. */
  left_out: OwRevealLeftOut[];
  /** The met elements that are here, in the order given, each a copy, its lists of links too, without the links in `left_out`. The words in their fields are as written: a description is not cut. */
  elements: Record<string, unknown>[];
}

export interface OwReveal {
  /** What a reader who has finished this Narrative has met. Null where there is no reading: no Narrative here has the id, or it is or stands in its own ancestor. */
  at(id: string): OwRevealed | null;
}

type Row = Record<string, unknown>;
const OPTION_KEYS = ['hidden', 'proposed'] as const;
const TIE_FIELDS = ['actor', 'characters'] as const;
const BACK_FIELDS = ['events', 'relations'] as const;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const orderOf = (e: Row): number | null => (typeof e.order === 'number' && Number.isSafeInteger(e.order) ? e.order : null);
/** The ids a link field holds, whether it is written as one or as a list. */
const idsIn = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).filter((x): x is string => idOf(x) !== null);

/**
 * Read `elements` (a whole world, as the reader is served them) once, then ask `at(id)` for each place a reader stands.
 *
 * Standing at a Narrative is having finished it, with everything inside it: ask for the last chapter finished, never
 * for the one being read. What is not met is not in the answer at all, a Map, a Pin and a Marker among them. It hides
 * whole elements: what a met element's own fields tell is as it was written. Room elements are never read, and what
 * carries the hidden mark or is still proposed only when asked for.
 *
 * ```ts
 * const book = reveal(elements);
 * const here = book.at(chapterId);
 * if (here) draw(here.elements, { takenBack: here.taken_back });
 * ```
 */
export function reveal(elements: readonly unknown[], opts: OwRevealOptions = {}): OwReveal {
  if (!Array.isArray(elements)) throw new TypeError('reveal: elements is a list of elements.');
  refuseUnknownOptions('reveal', opts, OPTION_KEYS);
  const o = opts ?? {};

  const held = new Map<string, Row>();
  const typeOf = new Map<string, string>();
  for (const e of elements) {
    if (!isRow(e)) continue;
    const id = idOf(e.id);
    if (id === null) continue;
    held.delete(id); // of two rows with one id the last one is read, one that is left out included
    if (isRoomElement(e as { type?: string }) || (!o.hidden && isHiddenMark(e)) || (!o.proposed && handsOnAsProposed(e))) continue;
    held.set(id, e);
    typeOf.set(id, typeof e.type === 'string' ? fold(e.type) : '');
  }
  const row = (id: string): Row => held.get(id) as Row;
  const isNarrative = (id: string): boolean => held.has(id) && typeOf.get(id) === 'narrative';

  const parentOf = new Map<string, string>();
  const inside = new Map<string, string[]>();
  for (const [id, e] of held) {
    if (!isNarrative(id)) continue;
    const parent = idOf(e.parent_narrative);
    if (parent === null || !isNarrative(parent)) continue;
    parentOf.set(id, parent);
    const beside = inside.get(parent);
    if (beside) beside.push(id); else inside.set(parent, [id]);
  }

  /** The place and every Narrative before it, or null where there is no reading. */
  const passedAt = (at: string): Set<string> | null => {
    if (!isNarrative(at)) return null;
    const passed = new Set<string>();
    const finish = (top: string): void => {
      const open = [top];
      for (let id = open.pop(); id !== undefined; id = open.pop()) {
        passed.add(id);
        for (const child of inside.get(id) ?? []) open.push(child);
      }
    };
    const above = new Set([at]);
    for (let up = parentOf.get(at); up !== undefined; up = parentOf.get(up)) {
      if (above.has(up)) return null;
      above.add(up);
    }
    finish(at);
    for (const id of above) {
      const mine = orderOf(row(id));
      const parent = parentOf.get(id);
      if (mine === null || parent === undefined) continue;
      for (const beside of inside.get(parent) ?? []) {
        const order = orderOf(row(beside));
        if (order !== null && order < mine) finish(beside);
      }
    }
    return passed;
  };

  /** The groups the met `Same person` Relations join, one with the other. */
  const joined = (met: ReadonlySet<string>, back: ReadonlySet<string>): string[][] => {
    const groupOf = new Map<string, Set<string>>();
    for (const tie of met) {
      if (typeOf.get(tie) !== 'relation' || !held.has(tie) || back.has(tie)) continue;
      const e = row(tie);
      if (typeof e.supertype !== 'string' || fold(e.supertype) !== 'same person') continue;
      let all = new Set<string>();
      for (const field of TIE_FIELDS) for (const to of idsIn(e[field])) {
        const other = groupOf.get(to) ?? new Set([to]);
        const [large, small] = other.size > all.size ? [other, all] : [all, other];
        for (const one of small) large.add(one);
        all = large;
        for (const one of small) groupOf.set(one, all);
        groupOf.set(to, all);
      }
    }
    return [...new Set(groupOf.values())].filter((g) => g.size > 1).map((g) => [...g].sort(byCodePoint)).sort((a, b) => byCodePoint(a[0] as string, b[0] as string));
  };

  return {
    at(id: string): OwRevealed | null {
      if (typeof id !== 'string' || id === '') throw new TypeError('reveal.at: id is a Narrative\'s id.');
      const passed = passedAt(id);
      if (passed === null) return null;

      const met = new Set(passed);
      const back = new Set<string>();
      const names = new Map<string, Set<string>>();
      for (const n of passed) {
        const e = row(n);
        for (const [field] of LINK_FIELDS.get('narrative') ?? []) if (field !== 'parent_narrative') for (const to of idsIn(e[field])) met.add(to);
        if (typeof e.supertype === 'string' && fold(e.supertype) === 'taken back') for (const field of BACK_FIELDS) for (const to of idsIn(e[field])) back.add(to);
        if (typeof e.supertype === 'string' && fold(e.supertype) === 'named' && typeof e.name === 'string' && fold(e.name) !== '') {
          // the one element it names is the only id in its lists; a field that holds one (who tells it) names nobody
          const named = new Set<string>();
          for (const [field, many] of LINK_FIELDS.get('narrative') ?? []) if (many) for (const to of idsIn(e[field])) named.add(to);
          const [to] = named;
          if (to !== undefined && named.size === 1) names.set(to, (names.get(to) ?? new Set()).add(e.name));
        }
      }
      for (const tie of [...met]) if (typeOf.get(tie) === 'relation' && held.has(tie)) for (const field of TIE_FIELDS) for (const to of idsIn(row(tie)[field])) met.add(to);

      const left: OwRevealLeftOut[] = [];
      const cut: Row[] = [];
      for (const [from, e] of held) {
        if (!met.has(from)) continue;
        const copy: Row = { ...e };
        for (const [field] of LINK_FIELDS.get(typeOf.get(from) as string) ?? []) {
          if (field === 'parent_narrative') continue;
          const value = e[field];
          const gone = new Set(idsIn(value).filter((to) => !met.has(to)));
          for (const to of gone) left.push({ from, field, to });
          if (Array.isArray(value)) copy[field] = value.filter((to: unknown) => !gone.has(to as string));
          else if (gone.size > 0) copy[field] = null;
        }
        cut.push(copy);
      }
      left.sort((a, b) => byCodePoint(a.from, b.from) || byCodePoint(a.field, b.field) || byCodePoint(a.to, b.to));
      return { at: id, met: [...met].sort(byCodePoint), taken_back: [...back].sort(byCodePoint), one: joined(met, back), called: Object.fromEntries([...names].sort(([a], [b]) => byCodePoint(a, b)).map(([to, all]) => [to, [...all].sort(byCodePoint)])), left_out: left, elements: cut };
    },
  };
}
