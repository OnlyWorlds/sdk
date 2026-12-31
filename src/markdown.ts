/**
 * The package's face of `prose-markdown.ts`, which came from Atlas and is kept here since Atlas draws with this package.
 * Two things are added. The package's fence: an options object that refuses a key it does
 * not take (`refuseUnknownOptions`), so a misspelt `owlink` is an error and never a page that draws no element link.
 * And the standard's set for links (http, https, ow://): the module hands `owLink` every address that is not
 * http(s) or mailto, `javascript:` and `data:` included, and here only an `ow://` address reaches it, so a caller's
 * `owLink` that writes its address into an href cannot draw a script link.
 */
import { markdownToHtml as drawMarkdown, type MarkdownDrawOptions } from './prose-markdown';
import { refuseUnknownOptions } from './options';

/** The one scheme besides http(s) the standard's set draws as a link. */
const OW_ADDRESS = /^ow:\/\//i;

/**
 * A text field's Markdown drawn by the standard's set, as HTML: headings, emphasis and strong, strike, lists, quotes,
 * code, rules, tables, and links on http and https; raw HTML is shown as text, and no image is fetched (its alt text, a link
 * when its address is http or https). An `ow://` address goes to `opts.owLink(address, labelHtml)`, which returns the HTML to draw or null for the
 * label as text (`parseOwLink` reads the address; still refuse what is not an element of your world); any other
 * address that is not http(s), and every one with no `owLink`, is its label as text; a mailto is the label and its
 * address as text. `opts.breaks`: a line break inside a paragraph kept (true) or read as a space (false).
 * A list item indented to the text of the item above it is a list inside that item (`<ul>` in its `<li>`), 32 deep at most.
 * Every character of the text reaches the output but the marks themselves; a long or hostile text costs its length.
 */
export function markdownToHtml(text: string, opts: MarkdownDrawOptions = {}): string {
  refuseUnknownOptions('markdownToHtml', opts, ['owLink', 'breaks']);
  const own = opts.owLink;
  if (!own) return drawMarkdown(text, opts);
  return drawMarkdown(text, {
    ...opts,
    owLink: (address, labelHtml) => (OW_ADDRESS.test(address) ? own(address, labelHtml) : null),
  });
}
