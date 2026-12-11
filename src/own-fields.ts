// Which keys of an element body are fields of the world: the standard's rule (serial 153, the dist's
// README under "Reading schema.json"; its cases are fixtures/folder-reader/own-fields.cases.json).

import { FIELD_SCHEMA } from './v2/constants';
import { DERIVED, EXTENSION_PREFIXES, MARKS, SENT_BACK, SERVER_FIELDS } from './server-fields.generated';

const LISTED: ReadonlySet<string> = new Set<string>([...SERVER_FIELDS, ...MARKS, ...SENT_BACK, ...DERIVED]);

/**
 * Whether `key` is one of the own fields of an element of type `type`: a field the schema lists for that
 * type (`FIELD_SCHEMA`), or a key that starts with one of `EXTENSION_PREFIXES` exactly as written, and in
 * either case not a key the standard lists as the server's, as a mark or as one a tool sends back
 * (`SERVER_FIELDS`, and `hidden`, `known_of`, `x_served_trimmed`, `left_out_seal`, `date_labels`). Any other key in a body is not a field of the world, whoever put it
 * there: a reader that shows or words an element's fields leaves it out. `world` is a field of no element.
 * A type the schema does not know has only its prefixed keys. Never throws: a non-string is false.
 */
export function isOwnField(type: string, key: string): boolean {
  if (typeof type !== 'string' || typeof key !== 'string' || LISTED.has(key)) return false;
  if (EXTENSION_PREFIXES.some((p) => key.startsWith(p))) return true;
  const fields = Object.prototype.hasOwnProperty.call(FIELD_SCHEMA, type)
    ? (FIELD_SCHEMA as unknown as Record<string, Record<string, unknown>>)[type]
    : undefined;
  // FIELD_SCHEMA holds schema.json's base fields but `id` (and `world`, a field of no element)
  return fields !== undefined && (key === 'id' || Object.prototype.hasOwnProperty.call(fields, key));
}
