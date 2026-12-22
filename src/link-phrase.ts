// A short phrase for each end of a link, for a tool that draws links as lines: read from the distribution's
// phrases.json (LINK_PHRASES, baked at codegen), with the field's label where the file has no row, so every
// link field has an answer. A drawing aid like the colour groups, not part of the standard.

import { FIELD_SCHEMA, LINK_PHRASES } from './v2/types.generated';
import { fieldLabel } from './v2/labels';

/** `linkPhrase`'s answer: how a line drawn for one link field reads from each of its ends. */
export interface OwLinkPhrase {
  /** Read from the element that holds the field: "The Guild **includes** Old Brannoc". */
  out: string;
  /** Read from the element the field names: "Old Brannoc **is part of** The Guild". */
  back: string;
  /** Which of the two a tool shows when a line has room for one; it stands at the end it reads from. */
  side: 'out' | 'back';
  /** `'phrases'` when the distribution's phrases.json has a row for the field; `'label'` when it has none and
   *  both phrases are the field's label (`fieldLabel`), with `side` `'out'`. */
  from: 'phrases' | 'label';
}

const SCHEMA = FIELD_SCHEMA as unknown as Record<string, Record<string, { type: string; target?: string }>>;
const own = (table: object, key: string): boolean => Object.prototype.hasOwnProperty.call(table, key);

/**
 * How a line for the link field `field` of type `type` reads from each end: `out` from the element that holds
 * the field, `back` from the element it names, `side` the one shown when there is room for one. Read from the
 * distribution's `phrases.json`, which has a row for every link field of the standard since serial 171; for a link
 * field with no row there (one added to the standard before its words are), both phrases are the field's label
 * (`fieldLabel(field)`), `side` is `'out'` and `from` is `'label'`, so a tool never needs a fallback of its own.
 * A fresh object each call.
 *
 * Gives `undefined` for anything that is not a link between two types: a type that is not one of the 22 slugs
 * as written (`'Character'` is not `'character'`), a field the type does not have, a field that is not a
 * link, and a Pin's `element`, which names any type (a Pin is placed, not drawn as a link; `linkFields` never
 * lists it either). Never throws.
 *
 * ```ts
 * for (const l of linkFields('collective', 'character')) {
 *   const p = linkPhrase(l.on, l.field); // e.g. { out: 'includes', back: 'part of', side: 'back', from: 'phrases' }
 * }
 * ```
 */
export function linkPhrase(type: string, field: string): OwLinkPhrase | undefined {
  if (typeof type !== 'string' || typeof field !== 'string' || !own(SCHEMA, type)) return undefined;
  const fields = SCHEMA[type];
  if (!own(fields, field)) return undefined;
  const info = fields[field];
  if ((info.type !== 'single_link' && info.type !== 'multi_link') || !info.target || !own(SCHEMA, info.target)) return undefined;
  const key = `${type}.${field}`;
  if (own(LINK_PHRASES, key)) {
    const row = LINK_PHRASES[key];
    return { out: row.out, back: row.back, side: row.side, from: 'phrases' };
  }
  const label = fieldLabel(field);
  return { out: label, back: label, side: 'out', from: 'label' };
}
