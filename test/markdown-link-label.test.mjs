/**
 * The link grammar every reader of `[label](target)` takes, and the label's escape, as Atlas tests them
 * (`src/core/markdown-link-label.ts`, Atlas 1.125.34), taken with the module in 4.257.0: the cases of the
 * public names; `labelFromSpan`, `splitsEscape` and `labelOpeners` are Atlas's editor's and stay tested there.
 */
import { describe, it, expect } from './expect.mjs';
import { escapeLinkLabel, unescapeLinkLabel, markdownLinkSpans } from '../dist/index.js';

/** Each link as [label, destination]. */
const read = (text        )                          =>
  markdownLinkSpans(text).map(l => [text.slice(l.labelStart, l.labelEnd), text.slice(l.destStart, l.destEnd)]);

describe('the escape', () => {
  it('escapes a backslash and both brackets, and reads them back', () => {
    for (const label of ['Kira [the elder]', 'Kira\\', 'Ki]ra', 'Kira [the elder', '[x](https://x.test)', 'a\\\\b', '*Star*']) {
      expect(unescapeLinkLabel(escapeLinkLabel(label))).toBe(label);
    }
    expect(escapeLinkLabel('Kira [the elder]')).toBe('Kira \\[the elder\\]');
    expect(escapeLinkLabel('Kira\\')).toBe('Kira\\\\');
  });

  it('unescapes only the three: other escapes keep their backslash', () => {
    expect(unescapeLinkLabel('\\*Star\\* \\_x\\_ \\[a\\] \\\\')).toBe('\\*Star\\* \\_x\\_ [a] \\');
  });
});

describe('the grammar', () => {
  it('reads a plain link, an escaped label and a balanced one', () => {
    expect(read('[Kira](ow://x)')).toEqual([['Kira', 'ow://x']]);
    expect(read('[Kira \\[the elder\\]](ow://x)')).toEqual([['Kira \\[the elder\\]', 'ow://x']]);
    expect(read('[Kira\\\\](ow://x)')).toEqual([['Kira\\\\', 'ow://x']]);
    expect(read('[Kira [1]](https://x.test)')).toEqual([['Kira [1]', 'https://x.test']]);
  });

  it('an opener after an odd run of backslashes is escaped; after an even run it opens', () => {
    expect(read('Then \\[Kira](ow://x) came.')).toEqual([]);
    expect(read('x\\\\[Kira](ow://x)')).toEqual([['Kira', 'ow://x']]);
    expect(read('x\\\\\\[Kira](ow://x)')).toEqual([]);
  });

  it('a link holds no link: the inner one is the link, the outer brackets prose', () => {
    expect(read('[[Kira](ow://x)](https://x.test)')).toEqual([['Kira', 'ow://x']]);
    expect(read('A [note: [Kira](ow://x)')).toEqual([['Kira', 'ow://x']]);
    expect(read('[a [b](x) c](y)')).toEqual([['b', 'x']]);
  });

  it('form B is prose "[Kira " and a link, as the editor reads it', () => {
    expect(read('[Kira [the elder\\]](ow://x)')).toEqual([['the elder\\]', 'ow://x']]);
  });

  it('reads a target in angle brackets, with a title, and with balanced parentheses', () => {
    expect(read('[a](<ow://x y>)')).toEqual([['a', 'ow://x y']]);
    expect(read('[a](ow://x "t")')).toEqual([['a', 'ow://x']]);
    expect(read("[a](ow://x 't')")).toEqual([['a', 'ow://x']]);
    expect(read('[a](ow://x (t))')).toEqual([['a', 'ow://x']]);
    expect(read('[a](https://x.test/a_(b))')).toEqual([['a', 'https://x.test/a_(b)']]);
    expect(read('[a]()')).toEqual([['a', '']]);
  });

  it('reads no link whose target does not close, or whose label crosses a blank line', () => {
    expect(read('[a](ow://x y)')).toEqual([]);
    expect(read('[a](ow://x')).toEqual([]);
    expect(read('[a\n\nb](ow://x)')).toEqual([]);
    expect(read('[a\nb](ow://x)')).toEqual([['a\nb', 'ow://x']]);
    expect(read('[a]b](ow://x)')).toEqual([]);
  });

  it('reads a long text in one pass', () => {
    const shapes = ['['.repeat(200_000), '[a]('.repeat(100_000), '\\'.repeat(200_001) + '[a](b)', '[a](b) '.repeat(50_000), '](('.repeat(100_000)];
    for (const text of shapes) {
      const t0 = performance.now();
      markdownLinkSpans(text);
      expect(performance.now() - t0).toBeLessThan(1500);
    }
  });
});
