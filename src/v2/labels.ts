/**
 * Field labels: the one rule for turning a field name into the words a tool shows.
 *
 * Presentation, not the standard: the schema never carries a label. The house rule
 * (set 2026-10-20) is sentence case
 * with acronyms kept: "birth_date" → "Birth date", "image_url" → "Image URL". Seeded
 * from Atlas's humanizeFieldName as of 1.59.1, so Atlas, Lantern
 * and Council read one copy instead of three.
 *
 * Beside it, fieldDescription: what a field means, which is the standard's, read from the
 * schema's own sentence for the field.
 */

import { FIELD_DESCRIPTIONS } from './types.generated';

/** Words shown in capitals wherever they fall in a label. */
export const FIELD_ACRONYMS: readonly string[] = Object.freeze([
  'url', 'id', 'api', 'ui', 'ip', 'html', 'http', 'dns', 'uuid', 'sdk', 'pin', 'gps',
]);

const ACRONYM_SET = new Set(FIELD_ACRONYMS);

/**
 * A field name as a label: split on `_`, the first word capitalised, every other word
 * lowercase, an acronym in capitals wherever it falls ("image_url" → "Image URL",
 * "url" → "URL", "time_range_current" → "Time range current"). A word written all in
 * capitals stays as written: a custom field named `STR` reads "STR"
 * (Lantern's stat blocks). Every schema field name is lowercase, so this
 * reaches only names a person or tool chose.
 *
 * The name is taken as given: a tool that hides an extension prefix (`atlas_`, `x_`,
 * `shadow_`) drops it before calling this.
 */
export function fieldLabel(name: string): string {
  return name
    .split('_')
    .map((word, i) => {
      const lower = word.toLowerCase();
      if (ACRONYM_SET.has(lower)) return lower.toUpperCase();
      if (/[A-Z]/.test(word) && word === word.toUpperCase()) return word;
      if (i > 0) return lower;
      const [first = ''] = lower; // a whole character: a letter outside the basic plane is two code units
      return first.toUpperCase() + lower.slice(first.length);
    })
    .join(' ');
}

const own = (table: { readonly [key: string]: unknown }, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(table, key);

/**
 * What a field means, in the standard's own words: the sentence the OnlyWorlds schema gives the
 * field (its `desc`), exactly as written there, so a tool can show it beside the field without
 * keeping a dictionary of its own. `fieldDescription('character', 'birthplace')` gives the
 * Character's sentence for `birthplace`.
 *
 * `type` is an element type's slug (`'character'`, `'location'`, ...) or `'world'` for the World's
 * own fields. A type's own field is read first, then the fields every element has (`name`,
 * `description`, `supertype`, ...). A Pin's `element` link is served as two keys, `element_type`
 * and `element_id`: each has the link's sentence with a note on which half it is.
 *
 * Gives `undefined` for a field the standard does not define, a custom field (`x_*`, `atlas_*`)
 * among them, and for a type that is not one of the 22 or the World. Never throws.
 */
export function fieldDescription(type: string, field: string): string | undefined {
  if (type === 'world') return own(FIELD_DESCRIPTIONS.world, field) ? FIELD_DESCRIPTIONS.world[field] : undefined;
  if (!own(FIELD_DESCRIPTIONS.types, type)) return undefined;
  const fields = FIELD_DESCRIPTIONS.types[type];
  if (own(fields, field)) return fields[field];
  return own(FIELD_DESCRIPTIONS.base, field) ? FIELD_DESCRIPTIONS.base[field] : undefined;
}
