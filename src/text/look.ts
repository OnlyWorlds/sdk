/** Colours, as far as they decide whether a person sees a text. Module-internal: not in the package's exports. */

export type Rgb = readonly [number, number, number];
/** What may lie behind a text: each colour it can be, or null where that cannot be told. */
export type Ground = readonly Rgb[] | null;

export const WHITE: Rgb = [255, 255, 255];
export const PAGE: Ground = [WHITE];

/** A text of at most this many points is one nobody reads. */
export const TINY_POINTS = 2;

/** `RRGGBB`, with or without its `#`. */
export const hex = (text: string | undefined): Rgb | undefined => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text ?? '');
  return m === null ? undefined : [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
};

/** So near that the eye does not part them. */
export const alike = (a: Rgb, b: Rgb): boolean => a.every((v, i) => Math.abs(v - b[i]) <= 16);

/** Whether a text of this colour is lost on its ground: only when it would be on every colour that may lie there. */
export const lostOn = (ink: Rgb, ground: Ground): boolean => ground !== null && ground.every((g) => alike(ink, g));
