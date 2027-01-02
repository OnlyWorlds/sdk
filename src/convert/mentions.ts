/**
 * A mention in an export's text as a Markdown link to its element, `[Rose](ow://character/<id>)`: the form a text
 * field holds (the address profile's text form inside a world). A door finds its own mentions and says which element
 * each names; this module writes them, the same text as the Python package's `_mentions.py`, rule for rule.
 *
 * Module-internal: not in the package's exports.
 */

import { elementAddress } from '../address';
import { escapeLinkLabel } from '../markdown-link-label';
import type { ElementType } from '../v2/types.generated';
import { lstrip, rstrip, strip } from './py';

/**
 * A mention as it stands in a text (`[start, end)`): the words it becomes, and the address of the element it names, or
 * null where it may be no link (the page itself, or a hidden element named in a visible text).
 */
export interface Mention {
  start: number;
  end: number;
  words: string;
  target: string | null;
}

type Span = [number, number];

/** The address of an element of this world, as a text holds it. */
export const elementTarget = (type: string, id: string): string =>
  elementAddress({ form: 'text', type: type as ElementType, id });

// A list or quote may stand before a fence, a blank line or a table row.
const OPENS = /^(?:[ \t>]|(?:[-*+]|[0-9]+[.)])[ \t])*(`{3,}|~{3,})([^]*)$/;
const CLOSES = /^[ \t>]*(`{3,}|~{3,})[ \t\r]*$/;
const BLANK = /^[ \t\r>]*$/;
const ROW = /^(?:[ \t>]|(?:[-*+]|[0-9]+[.)])[ \t])*\|/;
/** Words on one line: a run of blanks with a line end in it becomes a space. Each run is read once, a long one with none too. */
const onOneLine = (words: string): string => words.replace(/[ \t\r\n]+/g, (run) => (/[\r\n]/.test(run) ? ' ' : run));

/**
 * A text's fenced code blocks, and the runs of lines between them and the blank lines: what an inline code span or a
 * link never reaches past.
 */
function stretches(text: string): { fenced: Span[]; prose: Span[] } {
  const fenced: Span[] = [];
  const prose: Span[] = [];
  let fence = '';
  let at = 0; // where this line starts
  let start = 0; // where the fence, or the run of lines, does
  for (const line of text.split('\n')) {
    const end = at + line.length;
    if (fence) {
      const m = CLOSES.exec(line);
      if (m && m[1].startsWith(fence)) {
        fenced.push([start, end]);
        fence = '';
        start = end + 1;
      }
    } else {
      const m = OPENS.exec(line);
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
        prose.push([start, at]);
        fence = m[1];
        start = at;
      } else if (BLANK.test(line)) {
        prose.push([start, at]);
        start = end + 1;
      }
    }
    at = end + 1;
  }
  (fence ? fenced : prose).push([start, text.length]);
  return { fenced, prose: prose.filter(([s, e]) => s < e) };
}

/** An odd run of backslashes stands right before `at`. */
function isEscaped(text: string, at: number): boolean {
  let i = at;
  while (i > 0 && text[i - 1] === '\\') i--;
  return (at - i) % 2 === 1;
}

/**
 * The code spans of one run of lines: a run of backticks to the next run of as many. A backslash takes the first
 * backtick of a run that would open one.
 */
function inlineCode(text: string, start: number, end: number): Span[] {
  const runs: Span[] = [];
  for (let i = text.indexOf('`', start); i !== -1 && i < end; ) {
    let j = i;
    while (j < end && text[j] === '`') j++;
    runs.push([i, j]);
    i = text.indexOf('`', j);
  }
  const last = new Map<number, number>();
  runs.forEach(([s, e], i) => last.set(e - s, i));
  const out: Span[] = [];
  let i = 0;
  while (i < runs.length) {
    let [s, e] = runs[i];
    if (isEscaped(text, s)) s++;
    if (s === e || (last.get(e - s) ?? -1) <= i) { i++; continue; }
    let k = i + 1;
    while (runs[k][1] - runs[k][0] !== e - s) k++;
    out.push([s, runs[k][1]]);
    i = k + 1;
  }
  return out;
}

const inOrder = (a: Span, b: Span): number => a[0] - b[0] || a[1] - b[1];

/**
 * The links and images of one run of lines, `[label](target)`, the outer one where one holds another. `passed` (in
 * order) is read over: the code, and the mentions, which are no brackets of the text's own.
 */
function links(text: string, start: number, end: number, passed: Span[]): Span[] {
  let p = 0;
  const opened: number[] = [];
  const out: Span[] = [];
  const closes = text.lastIndexOf(')', end - 1);
  let i = start;
  while (i < end) {
    while (p < passed.length && passed[p][1] <= i) p++;
    if (p < passed.length && passed[p][0] <= i) { i = passed[p][1]; continue; }
    const c = text[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '[') opened.push(i);
    else if (c === ']' && opened.length > 0) {
      const s = opened.pop()!;
      if (text[i + 1] === '(' && closes >= i + 2) {
        const close = text.indexOf(')', i + 2);
        while (out.length > 0 && out[out.length - 1][0] > s) out.pop();
        out.push([s, close + 1]);
        i = close;
      }
    }
    i++;
  }
  return out;
}

/**
 * The text twice, its mentions (in order) written: as their words alone (`names`), and as links to their elements
 * (`linked`).
 *
 * In `linked` a mention stays its words where a link would not be one: it has no target, it is in code or in another
 * link or an image, or an exclamation mark or a backslash right before it would make it something else. A line break
 * in a link's words is written as a space, and in a table's row a `|` after a backslash; nothing else of the text
 * differs.
 */
export function writeMentions(text: string, mentions: readonly Mention[]): { names: string; linked: string } {
  if (mentions.length === 0) return { names: text, linked: text };
  const { fenced, prose } = stretches(text);
  const kept: Span[] = [...fenced]; // where a mention stays its words
  let n = 0;
  for (const [s, e] of prose) {
    const inside: Span[] = [];
    for (; n < mentions.length && mentions[n].start < e; n++) {
      if (mentions[n].start >= s) inside.push([mentions[n].start, mentions[n].end]);
    }
    if (inside.length > 0) {
      const code = inlineCode(text, s, e);
      for (const span of code) kept.push(span);
      for (const span of links(text, s, e, [...code, ...inside].sort(inOrder))) kept.push(span);
    }
  }
  kept.sort(inOrder);
  const names: string[] = [];
  const linked: string[] = [];
  let at = 0;
  let passed = 0;
  let reach = 0;
  let before = ''; // what stands right before the mention in the linked text
  // Where the last line starts that was asked about, how far it is known to go, and whether it is a table's row: many
  // mentions can stand in one line, which is read once for all of them.
  let line = 0;
  let looked = 0;
  let row: boolean | null = null;
  for (const m of mentions) {
    const between = text.slice(at, m.start);
    names.push(between, m.words);
    linked.push(between);
    before = between || before;
    at = m.end;
    const words = strip(m.words);
    for (; passed < kept.length && kept[passed][0] <= m.start; passed++) reach = Math.max(reach, kept[passed][1]);
    if (
      m.target === null || !words || m.end <= reach
      || (before.endsWith('!') && !isEscaped(before, before.length - 1))
      || isEscaped(before, before.length)
    ) {
      linked.push(m.words);
      before = m.words || before;
      continue;
    }
    let label = escapeLinkLabel(onOneLine(words));
    if (label.includes('|')) {
      const newer = text.slice(looked, m.start).lastIndexOf('\n');
      if (newer >= 0) { line = looked + newer + 1; row = null; }
      looked = m.start;
      row ??= ROW.test(text.slice(line, m.end));
      if (row) label = label.replace(/\|/g, '\\|');
    }
    const lead = m.words.slice(0, m.words.length - lstrip(m.words).length);
    const trail = m.words.slice(rstrip(m.words).length);
    linked.push(`${lead}[${label}](${m.target})${trail}`);
    before = trail || ')';
  }
  names.push(text.slice(at));
  linked.push(text.slice(at));
  return { names: names.join(''), linked: linked.join('') };
}
