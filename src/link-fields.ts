// Every link field that joins two types, read from the standard's field table (FIELD_SCHEMA): what a tool
// offers when a person draws a line between two elements. `dragField` is the one link a drag writes;
// this is the whole list a person may choose from.

import { ELEMENT_TYPES, FIELD_SCHEMA, type ElementType } from './v2/types.generated';

/** One entry of `linkFields`: a link field that joins the two types asked about. */
export interface OwLinkField {
  /** The type that carries the field: one of the two. */
  on: ElementType;
  /** The link field on `on`. */
  field: string;
  /** The other type, the one the field names. Equal to `on` for a field that names its own type. */
  target: ElementType;
  /** Whether the field names one element or a list of them. */
  kind: 'single_link' | 'multi_link';
}

const TYPES: ReadonlySet<string> = new Set(ELEMENT_TYPES);
const SCHEMA = FIELD_SCHEMA as unknown as Record<string, Record<string, { type: string; target?: string }>>;

function fieldsOn(on: string, target: string): OwLinkField[] {
  const out: OwLinkField[] = [];
  for (const [field, info] of Object.entries(SCHEMA[on])) {
    if ((info.type === 'single_link' || info.type === 'multi_link') && info.target === target) {
      out.push({ on: on as ElementType, field, target: target as ElementType, kind: info.type });
    }
  }
  return out;
}

/**
 * Every link field that joins an element of type `a` and one of type `b`, from the standard's field table:
 * first the fields on `a` that name a `b`, then the fields on `b` that name an `a`, each in the table's own
 * order, as fresh objects. For one type twice (`a === b`), each field is listed once, with `on` and `target`
 * both that type: which end it is written on is the caller's choice (a tool writes it on the element the
 * person started from). A Pin's `element`, which names any type, is never listed: a Pin is placed, not
 * drawn as a link. An empty list when the two types share no link field, or when either is not one of the
 * 22 type slugs as written (`'Character'` is not `'character'`); never a throw.
 *
 * ```ts
 * linkFields('character', 'location');
 * // [{ on: 'character', field: 'birthplace', target: 'location', kind: 'single_link' },
 * //  { on: 'character', field: 'location', target: 'location', kind: 'single_link' }, ...]
 * ```
 */
export function linkFields(a: string, b: string): OwLinkField[] {
  if (typeof a !== 'string' || typeof b !== 'string' || !TYPES.has(a) || !TYPES.has(b)) return [];
  if (a === b) return fieldsOn(a, a);
  return [...fieldsOn(a, b), ...fieldsOn(b, a)];
}
