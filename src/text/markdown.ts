/** What the document readers share: the count of what stays out, and pieces of text as Markdown. Module-internal. */
import { escapeLinkLabel } from '../markdown-link-label';

/** Something a file holds that its text leaves out. */
export type OwTextLeftOut =
  | 'pictures'
  /** Comments beside the text, replies counted too. */
  | 'comments'
  /** Passages somebody deleted while changes were tracked, or moved away from there. */
  | 'deleted'
  /** Passages a person who opens the file does not see: hidden text, and text in its background's colour or too small to read. */
  | 'hidden'
  /** In a workbook: sheets, rows and columns that are hidden and hold something. */
  | 'hidden_sheets'
  | 'hidden_rows'
  | 'hidden_columns'
  /** Cells with a formula whose value the file does not hold. */
  | 'formulas'
  /** Headers and footers with words in them. */
  | 'headers'
  /** Footnotes and endnotes nothing in the text points at any more. */
  | 'notes'
  | 'charts'
  | 'diagrams'
  /** Other files inside this one. */
  | 'embedded'
  /** Characters of a picture font, which mean nothing in another. */
  | 'symbols'
  /** Text in a part of the file that is not read. */
  | 'other';

/** Counts what stays out. Passages that touch count as one: Word cuts a sentence into many runs. */
export class Tally {
  private readonly counts = new Map<OwTextLeftOut, number>();
  private passage: OwTextLeftOut | null = null;

  add(what: OwTextLeftOut, n = 1): void {
    if (n > 0) this.counts.set(what, (this.counts.get(what) ?? 0) + n);
  }

  /** A passage that stays out. */
  skip(what: OwTextLeftOut): void {
    if (this.passage !== what) this.add(what);
    this.passage = what;
  }

  /** Text came through: the passage before it has ended. */
  kept(): void {
    this.passage = null;
  }

  list(): { what: OwTextLeftOut; count: number }[] {
    return [...this.counts].map(([what, count]) => ({ what, count }));
  }
}

/** A run of text of one look. */
export interface Piece {
  text: string;
  bold?: boolean;
  italic?: boolean;
  struck?: boolean;
  /** Where it leads. */
  href?: string;
}

const same = (a: Piece, b: Piece): boolean => !a.bold === !b.bold && !a.italic === !b.italic && !a.struck === !b.struck && a.href === b.href;

export function push(pieces: Piece[], piece: Piece): void {
  const last = pieces[pieces.length - 1];
  if (last !== undefined && same(last, piece)) last.text += piece.text;
  else pieces.push({ ...piece });
}

/** `mark` round the text, not round the white space at its ends, and none round text without a letter or a digit. */
function marked(text: string, mark: string): string {
  if (mark === '' || !/[\p{L}\p{N}]/u.test(text)) return text;
  const core = text.trim();
  const at = text.indexOf(core);
  return text.slice(0, at) + mark + core + [...mark].reverse().join('') + text.slice(at + core.length);
}

/**
 * A paragraph that is no heading and no code, although somebody typed the signs of one: a backslash keeps it from being
 * read as one, which would take the text below it along.
 */
export const noHeading = (text: string): string => text.replace(/^(?=#{1,6}(?:[ \t]|$)|```|~~~)/gm, '\\');

/** A text with every run of white space that holds a line end as `by`. Each run is read once, a long one with no line end in it too. */
export const unbroken = (text: string, by: string): string => (text.includes('\n') ? text.replace(/\s+/g, (m) => (m.includes('\n') ? by : m)) : text);

/** The pieces of one paragraph as Markdown, its lines trimmed. The words stand as written, but for `noHeading`. */
export function inline(pieces: readonly Piece[], plain = false): string {
  let out = '';
  for (let i = 0; i < pieces.length;) {
    const { href } = pieces[i];
    let text = '';
    for (; i < pieces.length && pieces[i].href === href; i++) {
      const p = pieces[i];
      text += marked(p.text, `${p.struck ? '~~' : ''}${p.bold && !plain ? '**' : ''}${p.italic && !plain ? '*' : ''}`);
    }
    const label = text.trim();
    if (href === undefined || label === '' || label === href) { out += text; continue; }
    const at = text.indexOf(label);
    out += `${text.slice(0, at)}[${unbroken(escapeLinkLabel(label), ' ')}](${href})${text.slice(at + label.length)}`;
  }
  return out.split('\n').map((line) => line.trim()).join('\n').trim();
}

/** An address a reader may follow, as a link writes it; undefined for any other, whose words then stand without it. */
export function webAddress(target: string): string | undefined {
  const t = target.trim();
  if (!/^(?:https?:\/\/|mailto:)[^\s]/i.test(t) || t.length > 2000) return undefined;
  return t.replace(/[\0-\x20()<>\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

/** A block of a document: a paragraph, a heading, a table, or an item of a list. */
export interface Block {
  text: string;
  item?: Item;
}

export interface Item {
  /** Which list it is of. */
  list: string;
  level: number;
  /** What stands before it: `-` or `3.` */
  mark: string;
}

const indented = (text: string, by: number): string => text.replace(/\n(?=[^\n])/g, `\n${' '.repeat(by)}`);

/** Blocks as one text: a blank line between them, none between the items of one list, each item under the one it belongs to. */
export function joined(blocks: readonly Block[]): string {
  let out = '';
  let open: { level: number; width: number }[] = [];
  let list: string | null = null;
  for (const { text, item } of blocks) {
    if (text === '') continue;
    if (item === undefined) {
      open = [];
      list = null;
      out += `${out === '' ? '' : '\n\n'}${text}`;
    } else {
      open = open.filter((o) => o.level < item.level);
      // An item under another is in that one's list, whatever list it is of itself.
      const goesOn = list !== null && (open.length > 0 || list === item.list);
      if (open.length === 0) list = item.list;
      const indent = open.reduce((sum, o) => sum + o.width, 0);
      const width = item.mark.length + 1;
      out += `${out === '' ? '' : goesOn ? '\n' : '\n\n'}${' '.repeat(indent)}${item.mark} ${indented(text, indent + width)}`;
      open.push({ level: item.level, width });
    }
  }
  return out;
}

/** The most empty cells filled into one table's short rows, so that a small file cannot ask for a huge table. */
const PADDED_MAX = 65536;

/** Rows as a Markdown table, the first as its head. A cell's own lines are parted by `<br>`. */
export function table(rows: readonly (readonly string[])[]): string {
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  let room = PADDED_MAX;
  const line = (cells: readonly string[]): string => {
    const pad = Math.min(width - cells.length, room);
    room -= pad;
    const all = [...cells, ...Array<string>(pad).fill('')];
    return `| ${all.map((c) => unbroken(c.replace(/\|/g, '\\|'), '<br>')).join(' | ')} |`;
  };
  return width === 0 ? '' : [line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n');
}
