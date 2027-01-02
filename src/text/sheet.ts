/** A sheet's cells as a table, whatever file they come from, and a file of comma-separated values. Module-internal. */
import { table } from './markdown';
import { Refused } from './refused';

/** At most this many different values are few: `OwColumnFigures` lists them. */
export const TEXT_FEW_VALUES = 20;

/** What a column holds, in figures: one of 40 rows and 3 different values is likely a link to something else. */
export interface OwColumnFigures {
  /** Its name, as in `columns`. */
  name: string;
  /** How many different values stand in it, as written: two spellings are two values. Empty cells are none. */
  different: number;
  /** How many of its cells are empty. */
  empty: number;
  /** The values themselves, each once, in the order they first come, while there are at most `TEXT_FEW_VALUES`; else null. */
  values: string[] | null;
}

/** A table with its rows by column: a sheet of a workbook, or a file of comma-separated values. */
export interface OwSheet {
  /** The sheet's name; empty for a file that has none. */
  name: string;
  /** The names in its first row when every column has one there, else the columns' letters: A, B, C. */
  columns: string[];
  /** Each row's values by those names, as the sheet shows them; an empty cell is an empty text. */
  rows: Record<string, string>[];
  /** Each column in figures, in the order of `columns`. */
  figures: OwColumnFigures[];
}

/** The most cells one table may have, empty ones counted: a few cells far apart would ask for a huge one. */
export const CELLS_MAX = 2_000_000;

/**
 * The most characters the cells of one table may hold: a file can name one long text as the value of each of them. Eight
 * times the text a file may give (`TEXT_MAX_BYTES_OUT`), since line ends inside a cell come to less in the text.
 */
const CHARS_MAX = 16 * 1024 * 1024;

/** A, B, … Z, AA: the name of a column, counted from 0. */
export function letters(column: number): string {
  let out = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + (n - 1) % 26) + out;
  return out;
}

/** What is shown, by row and by column. Rows and columns with nothing in them are left out. */
export type Cells = ReadonlyMap<number, ReadonlyMap<number, string>>;

/** The cells as a table, or null when there is nothing in any. */
export function sheetOf(name: string, cells: Cells): OwSheet | null {
  const rows = [...cells].filter(([, row]) => [...row.values()].some((v) => v !== '')).sort((a, b) => a[0] - b[0]).map(([, row]) => row);
  const used = new Set<number>();
  let chars = 0;
  for (const row of rows) {
    for (const [c, v] of row) {
      if (v === '') continue;
      used.add(c);
      chars += v.length;
    }
    if (chars > CHARS_MAX) throw new Refused('too_large', 'a table of more text than is read');
  }
  const at = [...used].sort((a, b) => a - b);
  if (rows.length === 0) return null;
  if (rows.length * at.length > CELLS_MAX) throw new Refused('too_large', 'a table of more cells than are read');
  const first = at.map((c) => rows[0].get(c) ?? '');
  const isHead = first.every((v) => v !== '') && first.some((v) => /\p{L}/u.test(v));
  const columns = isHead ? apart(first.map((v) => v.replace(/\s+/g, ' ').trim())) : at.map(letters);
  const under = rows.slice(isHead ? 1 : 0);
  return {
    name,
    columns,
    rows: under.map((row) => Object.fromEntries(at.map((c, i) => [columns[i], row.get(c) ?? '']))),
    figures: at.map((c, i) => {
      const values = new Set<string>();
      let empty = 0;
      for (const row of under) {
        const v = row.get(c) ?? '';
        if (v === '') empty++;
        else values.add(v);
      }
      return { name: columns[i], different: values.size, empty, values: values.size <= TEXT_FEW_VALUES ? [...values] : null };
    }),
  };
}

/** A name that stands twice gets a number the second time: no column is lost behind another. */
function apart(names: readonly string[]): string[] {
  const taken = new Set(names);
  const seen = new Set<string>();
  const next = new Map<string, number>();
  return names.map((name) => {
    let own = name;
    if (seen.has(name)) {
      let n = next.get(name) ?? 2;
      while (taken.has(`${name} (${n})`)) n++;
      own = `${name} (${n})`;
      next.set(name, n + 1);
      taken.add(own);
    }
    seen.add(own);
    return own;
  });
}

/** Tables as Markdown, each under its name. */
export function sheetsText(sheets: readonly OwSheet[]): string {
  return sheets.map((s) => {
    const rows = table([s.columns, ...s.rows.map((r) => s.columns.map((c) => r[c]))]);
    const name = s.name.replace(/\s+/g, ' ').trim();
    return name === '' ? rows : `## ${name}\n\n${rows}`;
  }).join('\n\n');
}

/** A text's fields by rows, quotes read; null when it is not written by the rules. */
function fields(text: string, by: string): { rows: string[][]; spaced: number; quoted: number } | null {
  const rows: string[][] = [[]];
  let spaced = 0;
  let quoted = 0;
  let i = 0;
  while (i < text.length) {
    let value: string;
    if (text[i] === '"') {
      const parts: string[] = [];
      for (let from = i + 1; ; from = i + 1) {
        const end = text.indexOf('"', from);
        if (end < 0) return null;
        parts.push(text.slice(from, end));
        i = end + 1;
        if (text[i] !== '"') break;
      }
      value = parts.join('"');
      quoted++;
      if (i < text.length && text[i] !== by && text[i] !== '\n') return null;
    } else {
      let end = i;
      while (end < text.length && text[end] !== by && text[end] !== '\n') end++;
      value = text.slice(i, end);
      i = end;
    }
    const row = rows[rows.length - 1];
    row.push(value);
    if (text[i] === by) {
      i++;
      if (text[i] === ' ') spaced++;
      if (i === text.length || text[i] === '\n') row.push('');
    }
    if (text[i] === '\n') {
      i++;
      if (i < text.length) rows.push([]);
    }
  }
  // An empty line is none of the table's.
  return { rows: rows.filter((r) => r.length > 1 || (r[0] ?? '') !== ''), spaced, quoted };
}

/**
 * A text of comma-, semicolon- or tab-separated values as a table, told by the text itself. Lines of prose hold commas
 * too: it is a table only when every row has as many fields as the first, and its commas are not followed by a space
 * as they are in a sentence. In doubt it is null, a text like any other.
 */
export function separated(text: string): OwSheet | null {
  const said = /^sep=([,;\t])\n/.exec(text);
  const body = said === null ? text : text.slice(said[0].length);
  for (const by of said === null ? ['\t', ';', ','] : [said[1]]) {
    if (!body.includes(by)) continue;
    const read = fields(body, by);
    if (read === null) continue;
    const { rows, spaced, quoted } = read;
    const width = rows[0]?.length ?? 0;
    if (rows.length < 2 || width < 2 || rows.some((r) => r.length !== width)) continue;
    if (by !== '\t' && quoted === 0 && spaced * 2 > rows.length * (width - 1)) continue;
    // Lines that only begin with a tab are paragraphs set in, and a first line that ends as a sentence does is no head.
    if (rows.every((r) => r[0] === '') || (by !== '\t' && quoted === 0 && rows.every((r) => /[.!?…]["'”’)]?$/.test(r[width - 1].trim())))) continue;
    return sheetOf('', new Map(rows.map((r, n) => [n, new Map(r.map((v, c) => [c, v.trim()]))])));
  }
  return null;
}
