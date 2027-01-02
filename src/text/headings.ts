/** A text's headings, each with the part of the text that is its own. Module-internal. */
import { markdownLinkSpans, unescapeLinkLabel } from '../markdown-link-label';
import { fenceCloses, fenceOpen, heading } from '../prose-markdown';

/** A heading in a text, and the part that stands under it. */
export interface OwTextHeading {
  /** 1 for the highest, to 6. */
  level: number;
  /** Its words, without the signs for bold, links and the like. Empty for a heading with none. */
  words: string;
  /** Where its line begins in `text`, and where its part ends: `text.slice(start, end)` is the heading and all under it. */
  start: number;
  /** At the next heading of its level or a higher one, or at the end of the text. */
  end: number;
  /** How long that part is, its heading counted: in characters as a person counts them, like the text's own `characters`. */
  characters: number;
}

/** The longest heading whose signs are taken out; a longer line is given as it stands. */
const PLAIN_MAX = 2000;

/** A heading's words as they are drawn. */
function plain(text: string): string {
  if (text.length > PLAIN_MAX) return text;
  let out = '';
  let at = 0;
  for (const link of markdownLinkSpans(text)) {
    const label = text.slice(link.start + 1, labelEnd(text, link.start, link.end));
    out += text.slice(at, text[link.start - 1] === '!' ? link.start - 1 : link.start) + unescapeLinkLabel(label);
    at = link.end;
  }
  out += text.slice(at);
  return out.replace(/\[\^[^\]\s]{1,50}\]/g, '')
    .replace(/(\*{1,3}|~~|`+)(?=\S)([^*~`]*[^*~`\s])\1/g, '$2')
    .replace(/(^|[^\p{L}\p{N}_])(_{1,3})(?=\S)([^_]*[^_\s])\2(?![\p{L}\p{N}_])/gu, '$1$3')
    .replace(/\s+/g, ' ').trim();
}

/** Where a link's label ends: at the bracket that closes its first. */
function labelEnd(text: string, start: number, end: number): number {
  let depth = 0;
  for (let i = start; i < end; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '[') depth++;
    else if (text[i] === ']' && --depth === 0) return i;
  }
  return end;
}

/** A line that can stand over a row of `===` or `---` as a heading: words, and no item, quote, table or code. */
const TITLE = /^ {0,3}(?![-*+>|#]|\d{1,9}[.)] )\S/;
const UNDERLINE = /^ {0,3}(?:(={3,})|-{3,})[ \t]*$/;

/**
 * A text's headings in order. Both of Markdown's ways count, `# Title` and a title with a row of `===` or `---` under
 * it, which is how people write one in a plain text too. What stands in a block of code is none, nor are the lines of
 * data some tools put before a text, between two rows of `---`.
 */
export function headingsOf(text: string): OwTextHeading[] {
  const found: { level: number; words: string; start: number }[] = [];
  let fence: { c: string; n: number } | null = null;
  let data = text.startsWith('---\n') && /\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.test(text.slice(3));
  let before = ''; // the line above the last one
  let last = { text: '', start: 0 };
  for (let start = 0; start < text.length;) {
    const stop = text.indexOf('\n', start);
    const end = stop < 0 ? text.length : stop;
    const line = text.slice(start, end);
    let own = line;
    if (data) {
      if (start > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line)) data = false;
      own = '';
    } else if (fence !== null) {
      if (fenceCloses(line, fence.c, fence.n)) fence = null;
      own = '';
    } else {
      fence = fenceOpen(line);
      const atx = fence === null ? heading(line) : null;
      const under = fence === null ? UNDERLINE.exec(line) : null;
      if (atx !== null) {
        found.push({ level: atx.level, words: plain(atx.text), start });
      } else if (under !== null && before.trim() === '' && TITLE.test(last.text)) {
        found.push({ level: under[1] === undefined ? 2 : 1, words: plain(last.text.trim()), start: last.start });
      }
      // None of these is a line of a paragraph that goes on below it.
      if (fence !== null || atx !== null || under !== null) own = '';
    }
    before = last.text;
    last = { text: own, start };
    start = end + 1;
  }

  // Each part ends where the next of its level or above begins.
  const ends = new Array<number>(found.length).fill(text.length);
  const open: number[] = [];
  found.forEach((h, i) => {
    while (open.length > 0 && found[open[open.length - 1]].level >= h.level) ends[open.pop()!] = h.start;
    open.push(i);
  });
  // How many characters stand before each place, in one pass.
  const upTo = new Map<number, number>();
  const places = [...new Set([...found.map((h) => h.start), ...ends])].sort((a, b) => a - b);
  let count = 0;
  let at = 0;
  for (const place of places) {
    for (; at < place; at++) if (!isSecondHalf(text, at)) count++;
    upTo.set(place, count);
  }
  return found.map((h, i) => ({ ...h, end: ends[i], characters: upTo.get(ends[i])! - upTo.get(h.start)! }));
}

/** Whether the unit at `i` ends a pair that is one character. */
function isSecondHalf(text: string, i: number): boolean {
  const unit = text.charCodeAt(i);
  if (unit < 0xdc00 || unit > 0xdfff || i === 0) return false;
  const first = text.charCodeAt(i - 1);
  return first >= 0xd800 && first <= 0xdbff;
}
