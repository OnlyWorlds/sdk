/**
 * How much of a caller's own value a refusal says back: the server's `core/quoted.py`. A value is cut before it
 * is quoted, so the sentence and its quote marks always stand; one of ordinary length reads whole. Characters are
 * code points, as Python counts them. What the package knows (a type's name, a list of accepted values) is never cut.
 *
 * Module-internal: not in the package's exports.
 */

export const QUOTE_MAX = 64;
/** A path or an address: a real one holds two ids and runs past 64 characters. */
export const ADDRESS_MAX = 200;

/** `text`, at most `most` characters of it, then `…` when there was more. */
export function cut(text: string, most = QUOTE_MAX): string {
  if (text.length <= most) return text;
  // A character is one or two units, so the first `most + 1` of them stand in the first `2 * most + 2` units.
  const chars = [...text.slice(0, 2 * most + 2)];
  return chars.length <= most ? text : `${chars.slice(0, most).join('')}…`;
}
