/**
 * A text field's Markdown, drawn by the standard's set (OnlyWorlds: a text
 * field MAY hold CommonMark; a reader that draws draws at most headings,
 * emphasis and strong, strike, lists, quotes, code, rules, tables, and links
 * on http, https and ow://; raw HTML is shown as text; a link to any other
 * address is no link, its label still shown; an image is never fetched and
 * shows as its alt text; a reader that does not draw shows the text as it is).
 *
 * Pure: no DOM, no state; the one import is the link grammar. The caller
 * draws an `ow://` link (`owLink`), since what an element address names is
 * the caller's world.
 *
 * Every character of the text reaches the output except the marks
 * themselves: no line is dropped. Every pass is one walk over the lines or
 * over a line, and every regex here is one that cannot trade characters
 * between two unbounded runs, so a long or hostile text costs its length
 * (`test/prose-markdown.test.mjs` times the large cases).
 *
 * Not drawn, shown as text: setext headings, indented code (a description's
 * indentation keeps its meaning), HTML of any kind, nested quotes, a list
 * inside a quote, link reference definitions, footnotes, bare URLs.
 */

import { markdownLinkReading, type MarkdownLink } from './markdown-link-label';

export interface MarkdownDrawOptions {
  /**
   * Draws a link whose address is not http(s) or mailto (an element's
   * `ow://` address is the caller's to read): the address as written and the
   * label already escaped as HTML text. Null (or no function): the label as text.
   */
  owLink?: (address: string, labelHtml: string) => string | null;
  /**
   * A line break inside a paragraph, a quote's too, is kept (drawn by `white-space: pre-wrap`)
   * when true, read as a space when false. A hard break (two spaces or a
   * backslash before the break) is a `<br>` either way.
   */
  breaks?: boolean;
}

/** The two private characters the inline pass marks its held pieces with. */
const HELD_OPEN = '\uE000';
const HELD_CLOSE = '\uE001';
const HELD_RE = /\uE000(\d+)\uE001/g;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  '\uE000': '&#xe000;', '\uE001': '&#xe001;',
};

/** Text as HTML text: `& < > " '` and the two marker characters as references. */
export function escapeHtmlText(text: string): string {
  return text.replace(/[&<>"'\uE000\uE001]/g, c => HTML_ESCAPES[c]);
}

/** ASCII punctuation: what a backslash escapes (CommonMark 2.4). */
const ASCII_PUNCT = new Set('!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'.split(''));

const HTTP_RE = /^https?:\/\//i;
const MAILTO_RE = /^mailto:/i;

/** Leading spaces, a tab counting to the next multiple of four. */
function indentOf(line: string): { width: number; at: number } {
  let width = 0;
  let at = 0;
  while (at < line.length) {
    const c = line[at];
    if (c === ' ') width++;
    else if (c === '\t') width += 4 - (width % 4);
    else break;
    at++;
  }
  return { width, at };
}

function isBlank(line: string): boolean {
  return line.trim() === '';
}

/** A fence's opening line: three or more backticks or tildes (a backtick fence's info string holds no backtick). */
function fenceOpen(line: string): { c: string; n: number } | null {
  const { width, at } = indentOf(line);
  if (width > 3) return null;
  const c = line[at];
  if (c !== '`' && c !== '~') return null;
  let n = 0;
  while (line[at + n] === c) n++;
  if (n < 3) return null;
  if (c === '`' && line.indexOf('`', at + n) !== -1) return null;
  return { c, n };
}

function fenceCloses(line: string, c: string, n: number): boolean {
  const { width, at } = indentOf(line);
  if (width > 3) return false;
  let k = 0;
  while (line[at + k] === c) k++;
  return k >= n && line.slice(at + k).trim() === '';
}

/** An ATX heading: 1 to 6 `#`, then a space, a tab or the line's end; a closing `#` run dropped after a space. */
function heading(line: string): { level: number; text: string } | null {
  const { width, at } = indentOf(line);
  if (width > 3 || line[at] !== '#') return null;
  let level = 0;
  while (line[at + level] === '#') level++;
  if (level > 6) return null;
  const after = line[at + level];
  if (after !== undefined && after !== ' ' && after !== '\t') return null;
  let text = line.slice(at + level).trim();
  let end = text.length;
  while (end > 0 && text[end - 1] === '#') end--;
  if (end === 0) text = '';
  else if (end < text.length && (text[end - 1] === ' ' || text[end - 1] === '\t')) text = text.slice(0, end).trimEnd();
  return { level, text };
}

/** A rule: three or more of one of `-`, `*`, `_`, spaces between, nothing else. */
function isRule(line: string): boolean {
  const { width, at } = indentOf(line);
  if (width > 3) return false;
  const c = line[at];
  if (c !== '-' && c !== '*' && c !== '_') return false;
  let count = 0;
  for (let k = at; k < line.length; k++) {
    const d = line[k];
    if (d === c) count++;
    else if (d !== ' ' && d !== '\t') return false;
  }
  return count >= 3;
}

/** A quote line's content (one space after `>` dropped), or null. */
function quoteContent(line: string): string | null {
  const { width, at } = indentOf(line);
  if (width > 3 || line[at] !== '>') return null;
  const rest = line.slice(at + 1);
  return rest[0] === ' ' || rest[0] === '\t' ? rest.slice(1) : rest;
}

/** `at`: the column its marker stands in; `content`: the column its text begins in, from which on a line's item is inside it. */
interface ListItem { ordered: boolean; start: number; text: string; at: number; content: number }

/** One item as it is drawn: its lines, then the lists inside it. */
interface DrawnItem { lines: string[]; lists: DrawnList[] }
interface DrawnList { ordered: boolean; start: number; items: DrawnItem[] }

/** The most lists inside one another; an item written deeper is an item of the deepest. */
const MAX_LIST_DEPTH = 32;

/** A list item's line: `-`, `*`, `+` or 1 to 9 digits and `.` or `)`, then a space or tab (or the line's end). */
function listItem(line: string): ListItem | null {
  const { width, at } = indentOf(line);
  const c = line[at];
  let k = at;
  let ordered = false;
  let start = 1;
  if (c === '-' || c === '*' || c === '+') {
    k = at + 1;
  } else {
    while (k < line.length && k - at < 10 && line[k] >= '0' && line[k] <= '9') k++;
    const digits = k - at;
    if (digits === 0 || digits > 9 || (line[k] !== '.' && line[k] !== ')')) return null;
    ordered = true;
    start = Number(line.slice(at, k));
    k++;
  }
  const after = line[k];
  if (after !== undefined && after !== ' ' && after !== '\t') return null;
  // The text begins after the marker and one to four columns of space; after more, or with no text, one column after it (CommonMark 5.2).
  const marker = width + (k - at);
  let gap = 0;
  let t = k;
  while (gap < 5 && (line[t] === ' ' || line[t] === '\t')) { gap += line[t] === ' ' ? 1 : 4 - ((marker + gap) % 4); t++; }
  const text = itemLine(line.slice(k));
  return { ordered, start, text, at: width, content: marker + (text === '' || gap > 4 ? 1 : gap) };
}

/** A list item's line: trimmed, but for the two spaces at its end that make a hard break when another line follows. */
function itemLine(line: string): string {
  const t = line.trim();
  return t !== '' && line.endsWith('  ') ? `${t}  ` : t;
}

/**
 * A table row's cells: split on `|` that is not escaped and not inside a code
 * span; one leading and one trailing pipe dropped; `\|` read as `|`.
 */
function tableCells(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let codeRun = 0;
  let lastWasPipe = false;
  let k = 0;
  const s = line.trim();
  if (s[0] === '|') k = 1;
  while (k < s.length) {
    const c = s[k];
    lastWasPipe = false;
    if (c === '\\' && s[k + 1] === '|') { cell += '|'; k += 2; continue; }
    if (c === '\\' && k + 1 < s.length) { cell += c + s[k + 1]; k += 2; continue; }
    if (c === '`') {
      let n = 0;
      while (s[k + n] === '`') n++;
      if (codeRun === 0) codeRun = n;
      else if (codeRun === n) codeRun = 0;
      cell += s.slice(k, k + n);
      k += n;
      continue;
    }
    if (c === '|' && codeRun === 0) { cells.push(cell.trim()); cell = ''; lastWasPipe = true; k++; continue; }
    cell += c;
    k++;
  }
  // A trailing pipe closes the last cell; text after the last pipe is a cell of its own.
  if (!lastWasPipe || cells.length === 0) cells.push(cell.trim());
  return cells;
}

function hasPipe(line: string): boolean {
  return line.indexOf('|') !== -1;
}

/** A table's delimiter row: every cell `:?-+:?`, and the line holds a pipe. */
function delimiterCells(line: string): number {
  if (!hasPipe(line)) return 0;
  const cells = tableCells(line);
  for (const cell of cells) if (!/^:?-+:?$/.test(cell)) return 0;
  return cells.length;
}

/** A text field's Markdown as HTML, by the standard's set. */
export function markdownToHtml(text: string, opts: MarkdownDrawOptions = {}): string {
  if (typeof text !== 'string' || text.trim() === '') return '';
  const breaks = opts.breaks ?? false;
  const lines = text.split(/\r\n|\r|\n/);
  const n = lines.length;
  const out: string[] = [];
  let para: string[] = [];
  // Cells padded into short table rows, across every table of the text (MAX_PADDED_CELLS).
  let padded = 0;
  const inline = (t: string): string => renderInline(t, opts, breaks);
  const flushPara = (): void => {
    if (para.length) out.push(`<p>${inline(para.join('\n'))}</p>`);
    para = [];
  };

  let i = 0;
  while (i < n) {
    const line = lines[i];
    if (isBlank(line)) { flushPara(); i++; continue; }

    const fence = fenceOpen(line);
    if (fence) {
      flushPara();
      const body: string[] = [];
      i++;
      while (i < n && !fenceCloses(lines[i], fence.c, fence.n)) { body.push(lines[i]); i++; }
      i++; // the closing fence, or past the end
      out.push(`<pre><code>${escapeHtmlText(body.join('\n'))}</code></pre>`);
      continue;
    }

    const h = heading(line);
    if (h) {
      flushPara();
      const tag = `h${Math.min(6, h.level + 2)}`;
      out.push(`<${tag}>${inline(h.text)}</${tag}>`);
      i++;
      continue;
    }

    if (isRule(line)) { flushPara(); out.push('<hr>'); i++; continue; }

    if (quoteContent(line) !== null) {
      flushPara();
      const body: string[] = [];
      while (i < n) {
        const q = quoteContent(lines[i]);
        if (q === null) break;
        body.push(q);
        i++;
      }
      const paras: string[] = [];
      let cur: string[] = [];
      for (const b of body) {
        if (isBlank(b)) { if (cur.length) paras.push(cur.join('\n')); cur = []; }
        else cur.push(b.replace(LEADING_SPACE_RE, ''));
      }
      if (cur.length) paras.push(cur.join('\n'));
      out.push(`<blockquote>${paras.map(p => `<p>${inline(p)}</p>`).join('')}</blockquote>`);
      continue;
    }

    const item = listItem(line);
    // An item interrupts a paragraph only with text, and an ordered one only from 1 (a lone `-` is a line of the paragraph).
    if (item && (para.length === 0 || (item.text !== '' && (!item.ordered || item.start === 1)))) {
      flushPara();
      const top: DrawnList = { ordered: item.ordered, start: item.start, items: [{ lines: [item.text], lists: [] }] };
      // The lists open at this line, the innermost last, each with the column its last item's text begins in.
      const open: { list: DrawnList; content: number }[] = [{ list: top, content: item.content }];
      i++;
      while (i < n) {
        let l = lines[i];
        // A blank line ends the list, unless the next line that is not blank is an item inside it.
        const blank = isBlank(l);
        let to = i;
        if (blank) {
          while (to < n && isBlank(lines[to])) to++;
          if (to === n) break;
          l = lines[to];
        }
        if (isRule(l)) break;
        const next = listItem(l);
        if (blank && !(next && next.at >= open[0].content)) break;
        i = to;
        if (next) {
          // The innermost open item that this one stands inside; every list deeper than it is over.
          let inside = open.length - 1;
          while (inside >= 0 && next.at < open[inside].content) inside--;
          const last = open[open.length - 1].list.items;
          // An item interrupts the text of the item it is in as it does a paragraph: with text, and an ordered one from 1.
          const opens = inside === open.length - 1;
          if (opens && !blank && last[last.length - 1].lines.some(x => x !== '') && (next.text === '' || (next.ordered && next.start !== 1))) {
            last[last.length - 1].lines.push(itemLine(l));
            i++;
            continue;
          }
          const depth = Math.min(inside + 1, MAX_LIST_DEPTH - 1);
          if (depth === 0 && next.ordered !== top.ordered) break;
          const drawn: DrawnItem = { lines: [next.text], lists: [] };
          const beside = open[depth]?.list;
          if (beside && beside.ordered === next.ordered) {
            beside.items.push(drawn);
            open.length = depth + 1;
            open[depth].content = next.content;
          } else {
            const list: DrawnList = { ordered: next.ordered, start: next.start, items: [drawn] };
            const parent = open[depth - 1].list.items;
            parent[parent.length - 1].lists.push(list);
            open.length = depth;
            open.push({ list, content: next.content });
          }
          i++;
          continue;
        }
        if (fenceOpen(l) || heading(l) || quoteContent(l) !== null) break;
        const items = open[open.length - 1].list.items;
        items[items.length - 1].lines.push(itemLine(l));
        i++;
      }
      // At most MAX_LIST_DEPTH calls deep.
      const drawList = (list: DrawnList): string => {
        const tag = list.ordered ? 'ol' : 'ul';
        const start = list.ordered && list.start !== 1 ? ` start="${list.start}"` : '';
        return `<${tag}${start}>${list.items.map(it => `<li>${inline(it.lines.filter(x => x !== '').join('\n').trimEnd())}${it.lists.map(drawList).join('')}</li>`).join('')}</${tag}>`;
      };
      out.push(drawList(top));
      continue;
    }

    if (hasPipe(line) && i + 1 < n) {
      const cols = delimiterCells(lines[i + 1]);
      const head = cols > 0 ? tableCells(line) : [];
      if (cols > 0 && head.length === cols) {
        flushPara();
        const rows: string[][] = [];
        i += 2;
        // The cells short rows are padded with are bounded across the whole text (markdown-it bounds each table
        // at 65,536): a short row that would pass the bound ends its table, and the lines from it on are read as
        // text, so short rows under a header of many cells, in one table or many, cannot draw output that grows as
        // rows times columns. A row wider than the header earns no padding back.
        while (i < n && !isBlank(lines[i]) && hasPipe(lines[i])) {
          const cells = tableCells(lines[i]);
          const pad = Math.max(0, cols - cells.length);
          if (pad > 0 && padded + pad > MAX_PADDED_CELLS) break;
          padded += pad;
          rows.push(cells);
          i++;
        }
        const cellsOf = (cells: string[], tag: 'th' | 'td'): string => {
          // A row with more cells than the header keeps them, in its last cell: no text is dropped.
          const fit = cells.length > cols ? [...cells.slice(0, cols - 1), cells.slice(cols - 1).join(' | ')] : cells.slice();
          while (fit.length < cols) fit.push('');
          return `<tr>${fit.map(c => `<${tag}>${inline(c)}</${tag}>`).join('')}</tr>`;
        };
        const body = rows.length ? `<tbody>${rows.map(r => cellsOf(r, 'td')).join('')}</tbody>` : '';
        out.push(`<div class="atlas-md-table"><table><thead>${cellsOf(head, 'th')}</thead>${body}</table></div>`);
        continue;
      }
    }

    // A paragraph line's leading spaces and tabs are not drawn (CommonMark, as the standard's set rules).
    para.push(line.replace(LEADING_SPACE_RE, ''));
    i++;
  }
  flushPara();
  return out.join('');
}

interface CodeSpan { start: number; end: number; contentStart: number; contentEnd: number }

/** A line's leading spaces and tabs. */
const LEADING_SPACE_RE = /^[ \t]+/;

/** The most cells short table rows are padded with in one text, every table together (markdown-it's MAX_AUTOCOMPLETED_CELLS, there per table). */
const MAX_PADDED_CELLS = 65536;

/** Is the character at `at` escaped (an odd run of backslashes before it)? */
function isEscaped(text: string, at: number): boolean {
  let k = at - 1;
  let count = 0;
  while (k >= 0 && text[k] === '\\') { count++; k--; }
  return count % 2 === 1;
}

/**
 * Code spans: a backtick run opens, the next run of the same length closes.
 * A backslash takes the first backtick of a run as text, so an escaped run
 * opens with what is left of it; it closes whole, since a backslash inside
 * code is text. One walk over the runs, a forward pointer per length.
 */
function codeSpans(text: string): CodeSpan[] {
  const runs: { at: number; len: number; escaped: boolean }[] = [];
  for (let k = 0; k < text.length; ) {
    if (text[k] !== '`') { k++; continue; }
    let len = 0;
    while (text[k + len] === '`') len++;
    runs.push({ at: k, len, escaped: isEscaped(text, k) });
    k += len;
  }
  if (runs.length < 2) return [];
  const byLen = new Map<number, number[]>();
  runs.forEach((r, idx) => { const l = byLen.get(r.len); if (l) l.push(idx); else byLen.set(r.len, [idx]); });
  const pointer = new Map<number, number>();
  const spans: CodeSpan[] = [];
  let r = 0;
  while (r < runs.length) {
    const at = runs[r].escaped ? runs[r].at + 1 : runs[r].at;
    const len = runs[r].escaped ? runs[r].len - 1 : runs[r].len;
    const same = byLen.get(len);
    if (same === undefined) { r++; continue; }
    let p = pointer.get(len) ?? 0;
    while (p < same.length && same[p] <= r) p++;
    pointer.set(len, p);
    if (p >= same.length) { r++; continue; }
    const closeIdx = same[p];
    const close = runs[closeIdx];
    spans.push({ start: at, end: close.at + close.len, contentStart: at + len, contentEnd: close.at });
    r = closeIdx + 1;
  }
  return spans;
}

/**
 * Code binds first: a link that a code span cuts into is text, unless the
 * span lies inside its label (the label is drawn as text anyway); a code
 * span inside a kept link is part of it. Both lists are in order and each
 * holds no overlap, so one sweep of two pointers settles them.
 */
function settleOverlaps(allLinks: MarkdownLink[], codes: CodeSpan[], images: ReadonlyMap<MarkdownLink, readonly MarkdownLink[]>): { links: MarkdownLink[]; keptCodes: CodeSpan[] } {
  const links: MarkdownLink[] = [];
  let cp = 0;
  // Links still to read, the next one last: images nest as deep as a text writes them, so no call waits on another.
  const todo = [...allLinks].reverse();
  for (let l = todo.pop(); l !== undefined; l = todo.pop()) {
    while (cp < codes.length && codes[cp].end <= l.start) cp++;
    let ok = true;
    for (let j = cp; j < codes.length && codes[j].start < l.end; j++) {
      const c = codes[j];
      if (!(c.start >= l.labelStart && c.end <= l.labelEnd)) { ok = false; break; }
    }
    if (ok) links.push(l);
    // A link a code span cuts into is text, and the images its label held are read in its place.
    else for (const img of [...(images.get(l) ?? [])].reverse()) todo.push(img);
  }
  const keptCodes: CodeSpan[] = [];
  let lp = 0;
  for (const c of codes) {
    while (lp < links.length && links[lp].end <= c.start) lp++;
    const l = links[lp];
    if (l && l.start < c.end) continue; // inside (or crossing) a kept link
    keptCodes.push(c);
  }
  return { links, keptCodes };
}

function drawCode(text: string, span: CodeSpan): string {
  let content = text.slice(span.contentStart, span.contentEnd).split('\n').join(' ');
  if (content.length >= 2 && content[0] === ' ' && content[content.length - 1] === ' ' && content.trim() !== '') {
    content = content.slice(1, -1);
  }
  return `<code>${escapeHtmlText(content)}</code>`;
}

/** A link's label as text: escapes read, and each image inside it as its own label (its alt text), as CommonMark draws one. */
function labelSource(text: string, l: MarkdownLink, images: ReadonlyMap<MarkdownLink, readonly MarkdownLink[]>): string {
  let out = '';
  // The labels being read, the innermost last: a list and not a call in a call, so no depth of images runs out of stack.
  const open = [{ label: l, at: l.labelStart, next: 0 }];
  while (open.length > 0) {
    const f = open[open.length - 1];
    const img = images.get(f.label)?.[f.next];
    if (img === undefined) {
      out += unescapePunct(text.slice(f.at, f.label.labelEnd));
      open.pop();
      continue;
    }
    out += unescapePunct(text.slice(f.at, img.start - 1));
    f.at = img.end;
    f.next++;
    open.push({ label: img, at: img.labelStart, next: 0 });
  }
  return out;
}

function drawLink(text: string, l: MarkdownLink, image: boolean, opts: MarkdownDrawOptions, images: ReadonlyMap<MarkdownLink, readonly MarkdownLink[]>): string {
  const source = labelSource(text, l, images);
  const label = escapeHtmlText(source.split('\n').join(' '));
  const address = text.slice(l.destStart, l.destEnd);
  const mail = MAILTO_RE.test(address) ? address.slice(7) : null;
  // A label with nothing to see would draw a link no one can see or name: its address is its text instead.
  const empty = source.trim() === '';
  if (mail !== null && !image) return empty || source.trim() === mail ? escapeHtmlText(mail) : `${label} (${escapeHtmlText(mail)})`;
  if (HTTP_RE.test(address)) {
    return `<a href="${escapeHtmlText(address)}" target="_blank" rel="noopener noreferrer">${empty ? escapeHtmlText(address) : label}</a>`;
  }
  if (image) return label;
  // Any other address goes to the caller, who reads element addresses (core/ow-links) and refuses the rest.
  return opts.owLink?.(address, label) ?? label;
}

/** A link's label as a reader draws it: a backslash before ASCII punctuation is that character (CommonMark 2.4), every other backslash stays. */
function unescapePunct(label: string): string {
  let out = '';
  for (let k = 0; k < label.length; k++) {
    const c = label[k];
    if (c === '\\' && k + 1 < label.length && ASCII_PUNCT.has(label[k + 1])) { out += label[k + 1]; k++; continue; }
    out += c;
  }
  return out;
}

/** Emphasis at a word's edge: no letter, digit or underscore on the outer side of either run. The first group is the character before, put back as it was: Safari before 16.4 can't read a lookbehind. */
const UNDER_STRONG_RE = /(^|[^\p{L}\p{N}_])__([^_]+?)__(?![\p{L}\p{N}_])/gu;
const UNDER_EM_RE = /(^|[^\p{L}\p{N}_])_([^_\n]+?)_(?![\p{L}\p{N}_])/gu;
const STAR_STRONG_RE = /\*\*([^*]+?)\*\*/g;
const STAR_EM_RE = /(^|[^*])\*([^*\n]+?)\*(?!\*)/g;
const STRIKE_RE = /~~([^~]+?)~~/g;

/**
 * One block's text, inline: code spans first, then links (a link that a code
 * span cuts into is text), then one scan of the rest for escapes and breaks,
 * then emphasis on the escaped text, then the held pieces back in one pass
 * that never reads what it puts in.
 */
function renderInline(text: string, opts: MarkdownDrawOptions, breaks: boolean): string {
  const held: string[] = [];
  const hold = (html: string): string => `${HELD_OPEN}${held.push(html) - 1}${HELD_CLOSE}`;

  const codes = codeSpans(text);
  const read = markdownLinkReading(text);
  const { links, keptCodes } = settleOverlaps(read.links, codes, read.images);
  const pieces: { start: number; end: number; draw: () => string; link?: MarkdownLink }[] = [
    ...keptCodes.map(c => ({ start: c.start, end: c.end, draw: () => drawCode(text, c) })),
    ...links.map(l => ({ start: l.start, end: l.end, draw: () => '', link: l })),
  ].sort((a, b) => a.start - b.start);

  let s = '';
  let last = 0;
  for (const p of pieces) {
    let segEnd = p.start;
    let image = false;
    if (p.link && p.start > last && text[p.start - 1] === '!' && !isEscaped(text, p.start - 1)) {
      image = true;
      segEnd = p.start - 1;
    }
    s += scanText(text.slice(last, segEnd), hold, breaks);
    s += hold(p.link ? drawLink(text, p.link, image, opts, read.images) : p.draw());
    last = p.end;
  }
  s += scanText(text.slice(last), hold, breaks);

  s = s.replace(STAR_STRONG_RE, '<strong>$1</strong>');
  s = s.replace(UNDER_STRONG_RE, '$1<strong>$2</strong>');
  s = s.replace(STAR_EM_RE, '$1<em>$2</em>');
  s = s.replace(UNDER_EM_RE, '$1<em>$2</em>');
  s = s.replace(STAR_STRONG_RE, '<strong>$1</strong>');
  s = s.replace(STRIKE_RE, '<del>$1</del>');

  return s.replace(HELD_RE, (_, k: string) => held[Number(k)] ?? '');
}

/**
 * Plain text between the drawn pieces: a backslash before ASCII punctuation
 * is that character (held, so no later pass reads it as a mark); a backslash
 * or two or more spaces before a line break is a `<br>`; any other line break
 * kept or a space; everything else escaped.
 */
function scanText(seg: string, hold: (html: string) => string, breaks: boolean): string {
  let out = '';
  let buf = '';
  const flush = (): void => { out += escapeHtmlText(buf); buf = ''; };
  for (let k = 0; k < seg.length; k++) {
    const c = seg[k];
    if (c === '\\') {
      const next = seg[k + 1];
      if (next === '\n') { flush(); out += hold('<br>'); k++; continue; }
      if (next !== undefined && ASCII_PUNCT.has(next)) { flush(); out += hold(escapeHtmlText(next)); k++; continue; }
      buf += c;
      continue;
    }
    if (c === '\n') {
      let spaces = 0;
      while (spaces < buf.length && buf[buf.length - 1 - spaces] === ' ') spaces++;
      if (spaces >= 2) {
        buf = buf.slice(0, buf.length - spaces);
        flush();
        out += hold('<br>');
        continue;
      }
      flush();
      out += breaks ? '\n' : ' ';
      continue;
    }
    buf += c;
  }
  flush();
  return out;
}
