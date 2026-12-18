/**
 * The link grammar every reader of `[label](target)` takes, and the label's escape, as Atlas tests them
 * (`src/core/markdown-link-label.ts`, Atlas 1.125.34), taken with the module in 4.257.0: the cases of the
 * public names; `labelFromSpan` and `splitsEscape` are Atlas's editor's and live there alone (since 4.264.0). `markdownLinkReading`
 * (4.263.0) takes Atlas's `labelOpeners` cases as its `openerOf`.
 */
import { describe, it, expect } from './expect.mjs';
import { escapeLinkLabel, unescapeLinkLabel, markdownLinkReading, markdownLinkSpans } from '../dist/index.js';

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

  it('pairs a label with its opener whatever its target', () => {
    const text = 'x [Ada Wren](ow://character/ada wren) [a]b](y) \\[c](z)';
    const { openerOf } = markdownLinkReading(text);
    expect(openerOf(text.indexOf('](ow'))).toBe(2);
    expect(openerOf(text.indexOf(']b]'))).toBe(text.indexOf('[a]'));
    expect(openerOf(text.indexOf('](y'))).toBe(-1);
    expect(openerOf(text.indexOf('](z'))).toBe(-1);
  });

  it('a `]` after a link closed inside its brackets has no opener; one inside a target, or no `]` at all, neither', () => {
    const text = '[a [b](x]) c](y)';
    const { links, openerOf } = markdownLinkReading(text);
    expect(links.map(l => text.slice(l.start, l.end))).toEqual(['[b](x])']);
    expect(openerOf(text.indexOf('](x'))).toBe(3);
    expect(openerOf(text.indexOf('])'))).toBe(-1);
    expect(openerOf(text.indexOf('](y'))).toBe(-1);
    expect([0, 1, -1, 999].map(openerOf)).toEqual([-1, -1, -1, -1]);
  });

  it('a text with no link still pairs its brackets, and an empty one has none', () => {
    expect(markdownLinkReading('see [a] and [b').links).toEqual([]);
    expect(markdownLinkReading('see [a] and [b').openerOf(6)).toBe(4);
    expect(markdownLinkReading('').links).toEqual([]);
    expect(markdownLinkReading('').images.size).toBe(0);
    expect(markdownLinkReading('').openerOf(0)).toBe(-1);
  });

  it('the images a label holds stand under their link, in order, and not among the links', () => {
    const text = '[![a](p) and ![b](q)](y) ![c](r) [d](s) [![![e](t)](u)](v)';
    const at = (l) => text.slice(l.start, l.end);
    const { links, images } = markdownLinkReading(text);
    expect(links.map(at)).toEqual(['[![a](p) and ![b](q)](y)', '[c](r)', '[d](s)', '[![![e](t)](u)](v)']);
    expect(links).toEqual(markdownLinkSpans(text));
    expect(links.map(l => (images.get(l) ?? []).map(at))).toEqual([['[a](p)', '[b](q)'], [], [], ['[![e](t)](u)']]);
    expect(images.get(images.get(links[3])[0]).map(at)).toEqual(['[e](t)']);
  });

  it('reads a long text in one pass', () => {
    const shapes = ['['.repeat(200_000), '[a]('.repeat(100_000), '\\'.repeat(200_001) + '[a](b)', '[a](b) '.repeat(50_000), '](('.repeat(100_000)];
    for (const text of shapes) {
      const t0 = performance.now();
      markdownLinkSpans(text);
      markdownLinkReading(text).openerOf(text.length - 1);
      expect(performance.now() - t0).toBeLessThan(1500);
    }
  });
});
