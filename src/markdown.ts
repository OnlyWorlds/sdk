/**
 * The package's face of `prose-markdown.ts`, which stays byte for byte Atlas's (src/core, 8ecb1e74), so the two can be
 * compared on the same inputs: the one thing added is the package's fence, an options object that refuses a key it
 * does not take (`refuseUnknownOptions`), so a misspelt `owlink` is an error and never a page that draws no
 * element link.
 */
import { markdownToHtml as drawMarkdown, type MarkdownDrawOptions } from './prose-markdown';
import { refuseUnknownOptions } from './options';

/**
 * A text field's Markdown drawn by the standard's set, as HTML: headings, emphasis and strong, strike, lists, quotes,
 * code, rules, tables, and links on http and https; never raw HTML, and never an image fetched (its alt text with its
 * link). An `ow://` address, or any other that is not http(s) or mailto, goes to `opts.owLink(address, labelHtml)`,
 * which returns the HTML to draw or null for the label as text (`parseOwLink` reads the address); with none, the
 * label as text. `opts.breaks`: a line break inside a paragraph kept (true) or read as a space (false).
 * Every character of the text reaches the output but the marks themselves; a long or hostile text costs its length.
 */
export function markdownToHtml(text: string, opts: MarkdownDrawOptions = {}): string {
  refuseUnknownOptions('markdownToHtml', opts, ['owLink', 'breaks']);
  return drawMarkdown(text, opts);
}
