/**
 * An Excel file (.xlsx) as tables: each sheet a person can see, its cells as the sheet shows them.
 *
 * A formula gives its last value, never its own text. Hidden sheets, rows and columns stay out and are counted, and so
 * is a cell whose format, colour or size shows nothing of it. Not read at all: defined names, the lists and hints of
 * input rules, the data behind a pivot table, and other workbooks this one draws on.
 *
 * Module-internal: not in the package's exports.
 */
import { lostOn, PAGE, TINY_POINTS, WHITE, hex, type Ground, type Rgb } from './look';
import { inline, push, webAddress, type Piece, type Tally } from './markdown';
import { builtInFormat, Formats } from './number-format';
import type { Parts, Relation } from './parts';
import { withoutUndrawn } from './plain';
import { Refused, work } from './refused';
import { sheetOf, type OwSheet } from './sheet';
import { hiddenShape } from './word-look';
import { child, elements, ownText, some, type XmlNode } from './xml';

const yes = (v: string | undefined): boolean => v === '1' || v === 'true' || v === 'on';
const no = (v: string | undefined): boolean => v === '0' || v === 'false' || v === 'off';
const count = (v: string | undefined, otherwise = 0): number => (/^\d{1,9}$/.test(v ?? '') ? Number(v) : otherwise);

const ROWS = 1_048_576;
const COLUMNS = 16_384;

/** `C7` as [6, 2]: row and column, counted from 0. */
function place(ref: string): [number, number] | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d{1,7})$/.exec(ref);
  if (m === null) return null;
  let c = 0;
  for (const l of m[1]) c = c * 26 + l.charCodeAt(0) - 64;
  const r = Number(m[2]);
  return r < 1 || r > ROWS || c > COLUMNS ? null : [r - 1, c - 1];
}

/** A cell's text writes some characters by their number, `_x000D_`. One no text may hold is left out. */
const unescaped = (text: string): string => (!text.includes('_x') ? text : text.replace(/_x([0-9A-Fa-f]{4})_/g, (_, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ''));

/** What is said of ranges of cells, found by the cell. */
class Ranges<T> {
  private readonly rows = new Map<number, { from: number; to: number; what: T }[]>();
  private readonly long: { top: number; bottom: number; from: number; to: number; what: T }[] = [];
  private work = 0;

  add(refs: string, what: T): void {
    for (const ref of refs.split(/\s+/)) {
      const [a, b = a] = ref.split(':').map((r) => place(r) ?? whole(r));
      if (!a || !b) continue;
      const [top, bottom] = [a[0], Number.isNaN(b[0]) ? ROWS - 1 : b[0]].map((n) => (Number.isNaN(n) ? 0 : n));
      const [from, to] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
      this.work += Math.min(1000, bottom - top + 1);
      if (bottom - top > 1000) this.long.push({ top, bottom, from, to, what });
      else for (let r = top; r <= bottom; r++) (this.rows.get(r) ?? this.rows.set(r, []).get(r)!).push({ from, to, what });
      if (this.work > 5_000_000 || this.long.length > 2000) throw new Refused('too_large', 'more ranges than are read');
    }
  }

  at(r: number, c: number): T[] {
    const row = this.rows.get(r) ?? [];
    work(row.length + this.long.length);
    const near = row.filter((x) => x.from <= c && c <= x.to);
    return [...near, ...this.long.filter((x) => x.top <= r && r <= x.bottom && x.from <= c && c <= x.to)].map((x) => x.what);
  }
}

/**
 * The first place from here on that is not `in` a set which only grows. What was passed once is jumped over the next
 * time, so a long run of hidden rows is not walked again from each of them.
 */
function nextOf(isIn: (at: number) => boolean): (from: number) => number {
  const jump = new Map<number, number>();
  return (from) => {
    let to = from;
    while (isIn(to)) to = jump.get(to) ?? to + 1;
    for (let at = from; at < to;) {
      const next = jump.get(at) ?? at + 1;
      jump.set(at, to);
      at = next;
    }
    return to;
  };
}

/** A whole column, `C`, as a range may name it. */
const whole = (ref: string): [number, number] | null => {
  const at = /^\$?[A-Z]{1,3}$/.test(ref) ? place(`${ref}1`) : null;
  return at === null ? null : [NaN, at[1]];
};

/** Excel's own palette, 8 to 63; 0 to 7 are its first eight again. */
const PALETTE = '000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF800000008000000080808000800080008080C0C0C08080809999FF993366FFFFCCCCFFFF660066FF80800066CCCCCCFF000080FF00FFFFFF0000FFFF8000808000000080800000FF00CCFFCCFFFFCCFFCCFFFF9999CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF6600666699969696003366339966003300333300993300993366333399333333';

interface Font {
  /** Null where it cannot be told, undefined for the automatic one. */
  color: Rgb | null | undefined;
  points: number | undefined;
  struck: boolean;
}

/** How a cell or a rule draws: what it does not say is undefined. */
interface Look {
  color?: Rgb | null;
  points?: number;
  struck?: boolean;
  ground?: Ground;
  format?: string;
}

class Looks {
  readonly cells: Look[];
  readonly rules: Look[];
  private readonly theme: (Rgb | undefined)[];
  private readonly palette: (Rgb | undefined)[];

  constructor(root: XmlNode | null, theme: XmlNode | null) {
    const scheme = elements(child(child(theme ?? undefined, 'a:themeElements'), 'a:clrScheme'));
    const inks = scheme.map((c) => elements(c)[0]).map((c) => hex(c?.attrs.val) ?? hex(c?.attrs.lastClr));
    // The file names them dark, light, dark, light; a cell's colour counts light first.
    this.theme = [inks[1] ?? WHITE, inks[0] ?? [0, 0, 0], inks[3], inks[2], ...inks.slice(4)];
    const own = elements(child(child(root ?? undefined, 's:colors'), 's:indexedColors')).map((c) => hex(c.attrs.rgb?.slice(-6)));
    this.palette = own.length > 0 ? own : Array.from({ length: 64 }, (_, i) => hex(PALETTE.slice((i < 8 ? i : i - 8) * 6, (i < 8 ? i : i - 8) * 6 + 6)));

    const formats = new Map(elements(child(root ?? undefined, 's:numFmts'), 's:numFmt').map((f) => [count(f.attrs.numFmtId), f.attrs.formatCode ?? 'General']));
    const fonts = elements(child(root ?? undefined, 's:fonts'), 's:font').map((f) => this.font(f));
    const fills = elements(child(root ?? undefined, 's:fills'), 's:fill').map((f) => this.fill(f));
    this.cells = elements(child(root ?? undefined, 's:cellXfs'), 's:xf').map((x) => {
      const id = count(x.attrs.numFmtId);
      const font = fonts[count(x.attrs.fontId)];
      return { ...font, ground: fills[count(x.attrs.fillId)], format: formats.get(id) ?? builtInFormat(id) };
    });
    this.rules = elements(child(root ?? undefined, 's:dxfs'), 's:dxf').map((d) => this.rule(d));
  }

  color(node: XmlNode | undefined): Rgb | null | undefined {
    if (node === undefined || yes(node.attrs.auto)) return undefined;
    const { rgb, theme, indexed, tint } = node.attrs;
    let found: Rgb | undefined;
    if (rgb !== undefined) found = hex(rgb.slice(-6));
    else if (theme !== undefined) found = this.theme[count(theme, 99)];
    else if (indexed !== undefined) {
      const at = count(indexed, 99);
      if (at === 64) return undefined;
      found = at === 65 ? WHITE : this.palette[at];
    }
    if (found === undefined) return null;
    const t = Number(tint ?? 0);
    return !(t >= -1 && t <= 1) ? null : (found.map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t)) as unknown as Rgb);
  }

  font(node: XmlNode | undefined): Font {
    const points = Number(child(node, 's:sz')?.attrs.val ?? NaN);
    const strike = child(node, 's:strike');
    return { color: this.color(child(node, 's:color')), points: Number.isNaN(points) ? undefined : points, struck: strike !== undefined && !no(strike.attrs.val) };
  }

  /** Undefined for no fill, null for one of several colours. A rule names its one colour where a cell names the second. */
  private fill(node: XmlNode | undefined, ofRule = false): Ground | undefined {
    if (child(node, 's:gradientFill') !== undefined) return null;
    const pattern = child(node, 's:patternFill');
    const type = pattern?.attrs.patternType ?? (ofRule && pattern !== undefined ? 'solid' : 'none');
    if (type === 'none') return undefined;
    if (type !== 'solid') return null;
    const color = this.color(ofRule ? child(pattern, 's:bgColor') ?? child(pattern, 's:fgColor') : child(pattern, 's:fgColor'));
    return color === undefined || color === null ? null : [color];
  }

  rule(node: XmlNode): Look {
    const font = child(node, 's:font');
    const out: Look = {};
    if (font !== undefined) {
      const { color, points } = this.font(font);
      if (child(font, 's:color') !== undefined) out.color = color ?? null;
      if (points !== undefined) out.points = points;
    }
    const ground = this.fill(child(node, 's:fill'), true);
    if (ground !== undefined) out.ground = ground;
    const format = child(node, 's:numFmt')?.attrs.formatCode;
    if (format !== undefined) out.format = format;
    return out;
  }
}

/** Nothing of it can be read, as `over` draws it where that says something: too small, or in the colour of what lies behind it. */
function lost(look: Look, over: Look = {}): boolean {
  const { points = look.points, color = look.color, ground = look.ground } = over;
  return (points ?? 11) <= TINY_POINTS || (!!color && lostOn(color, ground === undefined ? PAGE : ground));
}

/** A rule that draws some cells otherwise. */
interface Rule {
  type: string | undefined;
  operator: string | undefined;
  /** The text it asks for, in lower case. */
  given: string | undefined;
  /** The one or two values it holds a cell against, where they are no formulas. */
  values: (number | string | undefined)[];
  look: Look;
  /** It shows a bar or a sign in the value's place. */
  instead: boolean;
}

/** A cell as the file holds it. */
interface Cell {
  pieces: readonly { text: string; font?: Font }[];
  value: number | null;
  error: boolean;
}

/** A value in a rule: a number or a text, undefined for a formula. */
function literal(node: XmlNode): number | string | undefined {
  const t = ownText(node).trim();
  return /^-?\d+(?:\.\d+)?$/.test(t) ? Number(t) : /^"(?:[^"]|"")*"$/.test(t) ? t.slice(1, -1).replace(/""/g, '"').toLowerCase() : undefined;
}

/** Whether a rule holds for a cell with this text (and the same in lower case); undefined where that takes a formula to say. */
function holds({ type, operator, given, values }: Rule, cell: Cell, text: string, lower: string): boolean | undefined {
  work(3 + (text.length >> 2));
  switch (type) {
    case 'containsText': return given === undefined ? undefined : lower.includes(given);
    case 'notContainsText': return given === undefined ? undefined : !lower.includes(given);
    case 'beginsWith': return given === undefined ? undefined : lower.startsWith(given);
    case 'endsWith': return given === undefined ? undefined : lower.endsWith(given);
    case 'containsBlanks': return text.trim() === '';
    case 'notContainsBlanks': return text.trim() !== '';
    case 'containsErrors': return cell.error;
    case 'notContainsErrors': return !cell.error;
    case 'cellIs': {
      const [a, b] = values;
      const v = cell.value ?? lower;
      if (a === undefined) return undefined;
      // Any text stands above any number.
      const than = (x: number | string): number => (typeof v === typeof x ? (v < x ? -1 : v > x ? 1 : 0) : typeof v === 'string' ? 1 : -1);
      switch (operator) {
        case 'equal': return than(a) === 0;
        case 'notEqual': return than(a) !== 0;
        case 'greaterThan': return than(a) > 0;
        case 'greaterThanOrEqual': return than(a) >= 0;
        case 'lessThan': return than(a) < 0;
        case 'lessThanOrEqual': return than(a) <= 0;
        case 'between': return b === undefined ? undefined : than(a) >= 0 && than(b) <= 0;
        case 'notBetween': return b === undefined ? undefined : than(a) < 0 || than(b) > 0;
      }
    }
  }
  return undefined;
}

export function readExcel(parts: Parts, main: string, root: XmlNode, tally: Tally): OwSheet[] {
  const relations = parts.relations(main);
  const part = (type: string): XmlNode | null => {
    const at = [...relations.values()].find((r) => r.type === type && !r.outside);
    return at === undefined ? null : parts.xml(at.target);
  };
  const views = elements(child(root, 's:bookViews'), 's:workbookView');
  const closed = views.length > 0 && views.every((v) => /^(?:veryH|h)idden$/.test(v.attrs.visibility ?? ''));
  const book: Book = {
    parts, tally,
    formats: new Formats(yes(child(root, 's:workbookPr')?.attrs.date1904)),
    looks: new Looks(part('styles'), part('theme')),
    strings: elements(part('sharedStrings') ?? undefined, 's:si'),
  };
  const out: OwSheet[] = [];
  for (const sheet of elements(child(root, 's:sheets'), 's:sheet')) {
    const at = relations.get(sheet.attrs['r:id'] ?? '');
    if (closed || (sheet.attrs.state ?? 'visible') !== 'visible') { tally.add('hidden_sheets'); continue; }
    if (at?.type === 'chartsheet') { tally.add('charts'); continue; }
    if (at?.type !== 'worksheet' || at.outside) { tally.add('other'); continue; }
    const node = parts.xml(at.target);
    if (node?.name !== 's:worksheet') throw new Refused('damaged', `${at.target} is no sheet`);
    const read = new Sheet(book, node, parts.relations(at.target)).read(sheet.attrs.name ?? '');
    if (read !== null) out.push(read);
  }
  return out;
}

interface Book {
  parts: Parts;
  tally: Tally;
  formats: Formats;
  looks: Looks;
  strings: XmlNode[];
}

/** Cells made one: what it holds stands in the first. */
interface Merged {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

class Sheet {
  private readonly merged = new Ranges<Merged>();
  private readonly rules = new Ranges<Rule>();
  private readonly links = new Ranges<string>();
  private readonly tables = new Ranges<{ top: number; bottom: number; heads: number; totals: number; dark: boolean }>();
  private readonly noZeros: boolean;

  constructor(private readonly book: Book, private readonly root: XmlNode, private readonly relations: Map<string, Relation>) {
    for (const m of elements(child(root, 's:mergeCells'), 's:mergeCell')) {
      const [a, b = a] = (m.attrs.ref ?? '').split(':').map(place);
      if (a && b) this.merged.add(m.attrs.ref, { top: a[0], left: a[1], bottom: b[0], right: b[1] });
    }
    for (const h of elements(child(root, 's:hyperlinks'), 's:hyperlink')) {
      const to = relations.get(h.attrs['r:id'] ?? '');
      const address = to?.outside ? webAddress(to.target) : undefined;
      if (address !== undefined) this.links.add(h.attrs.ref ?? '', address);
    }
    const ruled = (node: XmlNode): void => {
      for (const c of elements(node)) {
        const newer = c.name === 'x14:conditionalFormatting';
        if (!newer && c.name !== 's:conditionalFormatting') { if (/^s:extLst$|^s:ext$|^x14:conditionalFormattings$/.test(c.name)) ruled(c); continue; }
        for (const r of elements(c).filter((k) => /:cfRule$/.test(k.name))) {
          const own = child(r, 'x14:dxf');
          const look = own !== undefined ? book.looks.rule(own) : book.looks.rules[count(r.attrs.dxfId, -1)] ?? {};
          const instead = elements(r).some((k) => /:(?:dataBar|iconSet)$/.test(k.name) && no(k.attrs.showValue));
          this.rules.add(newer ? ownText(child(c, 'xm:sqref') ?? c) : c.attrs.sqref ?? '', {
            type: r.attrs.type, operator: r.attrs.operator, given: r.attrs.text?.toLowerCase(), look, instead,
            values: elements(r).filter((k) => k.name === 's:formula' || k.name === 'xm:f').slice(0, 2).map(literal),
          });
        }
      }
    };
    ruled(root);
    const view = elements(child(root, 's:sheetViews'), 's:sheetView')[0];
    this.noZeros = no(view?.attrs.showZeros);
    for (const r of relations.values()) if (!r.outside) this.beside(r);
    this.book.tally.add('embedded', elements(child(root, 's:oleObjects')).length);
    for (const line of elements(child(root, 's:headerFooter'))) {
      if (/[\p{L}\p{N}]/u.test(ownText(line).replace(/&"[^"]*"|&K[0-9A-Fa-f]{6}|&\d+|&[^&]/g, ' '))) this.book.tally.add('headers');
    }
  }

  /** What belongs to a sheet and stands in a part of its own. */
  private beside(r: Relation): void {
    const { tally, parts } = this.book;
    if (r.type === 'comments') {
      const node = parts.xml(r.target) ?? undefined;
      const authors = elements(child(node, 's:authors'), 's:author').map(ownText);
      // A conversation leaves a note beside it for older programs: it is counted once, by its own lines.
      tally.add('comments', elements(child(node, 's:commentList'), 's:comment').filter((c) => !(authors[count(c.attrs.authorId, -1)] ?? '').startsWith('tc=')).length);
    } else if (r.type === 'threadedComment') {
      tally.add('comments', elements(parts.xml(r.target) ?? undefined, 'tc:threadedComment').length);
    } else if (r.type === 'table') {
      const node = parts.xml(r.target);
      const [a, b = a] = (node?.attrs.ref ?? '').split(':').map(place);
      const style = child(node ?? undefined, 's:tableStyleInfo')?.attrs.name;
      if (!a || !b || style === undefined) return;
      this.tables.add(node!.attrs.ref, { top: a[0], bottom: b[0], heads: count(node!.attrs.headerRowCount, 1), totals: count(node!.attrs.totalsRowCount), dark: !/^TableStyle(?:Light|Medium)\d+$/.test(style) });
    } else if (r.type === 'drawing') {
      const walk = (node: XmlNode): void => {
        if (hiddenShape(node)) return;
        if (node.name === 'xdr:pic') return tally.add('pictures');
        if (node.name === 'c:chart' || node.name === 'cx:chart') return tally.add('charts');
        if (node.name === 'xdr:sp') { if (some(node, (n) => n.name === 'a:t' && /\S/.test(ownText(n)))) tally.add('other'); return; }
        for (const k of elements(node.name === 'mc:AlternateContent' ? child(node, 'mc:Choice') ?? child(node, 'mc:Fallback') : node)) walk(k);
      };
      const node = parts.xml(r.target);
      if (node !== null) walk(node);
    }
  }

  read(name: string): OwSheet | null {
    const { tally } = this.book;
    const hiddenColumns = this.hiddenColumns();
    const lostColumns = new Set<number>();
    const hiddenRows = new Set<number>();
    const cells = new Map<number, Map<number, string>>();
    const all: [number, XmlNode][] = [];
    let r = -1;
    for (const row of elements(child(this.root, 's:sheetData'), 's:row')) {
      r = row.attrs.r === undefined ? r + 1 : count(row.attrs.r) - 1;
      all.push([r, row]);
      if (yes(row.attrs.hidden) || Number(row.attrs.ht ?? 15) < 0.7) hiddenRows.add(r);
    }
    const shownRow = nextOf((row) => hiddenRows.has(row));
    const shownColumn = nextOf((c) => c < COLUMNS && hiddenColumns(c));
    /** A merged cell that begins in a hidden row or column is seen in the rest of it. */
    const seenAt = (row: number, c: number): [number, number] | null => {
      const m = this.merged.at(row, c).find((x) => x.top === row && x.left === c);
      if (m === undefined) return null;
      const [down, right] = [shownRow(row), shownColumn(c)];
      return down <= m.bottom && right <= m.right ? [down, right] : null;
    };
    const moved: [number, number, string][] = [];
    for (const [at, row] of all) {
      r = at;
      if (r < 0 || r >= ROWS || cells.has(r)) throw new Refused('damaged', 'a row that stands twice, or nowhere');
      const mine = new Map<number, string>();
      cells.set(r, mine);
      const hidden = hiddenRows.has(r);
      let lostRow = false;
      let c = -1;
      for (const node of elements(row, 's:c')) {
        const at = node.attrs.r === undefined ? [r, c + 1] : place(node.attrs.r);
        if (at === null || at[0] !== r || mine.has(at[1])) throw new Refused('damaged', 'a cell that stands twice, or nowhere');
        c = at[1];
        mine.set(c, '');
        const cell = this.cell(node);
        if (cell === null) continue;
        const look = this.book.looks.cells[count(node.attrs.s)] ?? {};
        const elsewhere = hidden || hiddenColumns(c) ? seenAt(r, c) : null;
        if (elsewhere !== null) moved.push([...elsewhere, this.shown(cell, r, c, look)]);
        else if (hidden) lostRow = true;
        else if (hiddenColumns(c)) lostColumns.add(c);
        else mine.set(c, this.shown(cell, r, c, look));
      }
      if (lostRow) tally.add('hidden_rows');
    }
    for (const [row, c, text] of moved) (cells.get(row) ?? cells.set(row, new Map()).get(row)!).set(c, text);
    tally.add('hidden_columns', lostColumns.size);
    const plain = withoutUndrawn(name);
    tally.add('hidden', plain.passages);
    return sheetOf(plain.text, cells);
  }

  private hiddenColumns(): (c: number) => boolean {
    const hidden = new Set<number>();
    const said = new Set<number>();
    // Each column is taken once into each of the two, however often the file says it.
    const notHidden = nextOf((c) => hidden.has(c));
    const notSaid = nextOf((c) => said.has(c));
    for (const col of elements(child(this.root, 's:cols'), 's:col')) {
      const gone = yes(col.attrs.hidden) || Number(col.attrs.width ?? 9) < 0.1;
      const [from, to] = [Math.max(0, count(col.attrs.min, 1) - 1), Math.min(COLUMNS, count(col.attrs.max, 1))];
      for (let c = notSaid(from); c < to; c = notSaid(c)) said.add(c);
      if (gone) for (let c = notHidden(from); c < to; c = notHidden(c)) hidden.add(c);
    }
    const others = Number(child(this.root, 's:sheetFormatPr')?.attrs.defaultColWidth ?? 9) < 0.1;
    return (c) => hidden.has(c) || (others && !said.has(c));
  }

  /** What a cell holds, or null when it holds nothing. */
  private cell(node: XmlNode): Cell | null {
    const v = child(node, 's:v');
    const raw = v === undefined ? '' : node.attrs.t === 'str' ? ownText(v) : ownText(v).trim();
    const rich = (holder: XmlNode | undefined): Cell | null => {
      const pieces: { text: string; font?: Font }[] = [];
      // What is said beside the characters, how a name is read (`rPh`), is no part of the text.
      for (const k of elements(holder)) {
        if (k.name === 's:t') pieces.push({ text: unescaped(ownText(k)) });
        else if (k.name === 's:r') pieces.push({ text: elements(k, 's:t').map((t) => unescaped(ownText(t))).join(''), font: child(k, 's:rPr') === undefined ? undefined : this.book.looks.font(child(k, 's:rPr')) });
      }
      // A workbook keeps each text once, and any number of cells name it.
      for (const p of pieces) work(4 * p.text.length);
      return pieces.some((p) => p.text !== '') ? { pieces, value: null, error: false } : null;
    };
    const plain = (text: string, error = false): Cell | null => (text === '' ? null : { pieces: [{ text }], value: null, error });
    if (v === undefined && child(node, 's:f') !== undefined) this.book.tally.add('formulas');
    switch (node.attrs.t) {
      case 's': return raw === '' ? null : rich(this.book.strings[count(raw, -1)] ?? undefined);
      case 'inlineStr': return rich(child(node, 's:is'));
      case 'str': return plain(unescaped(raw));
      case 'b': return plain(raw === '' ? '' : raw === '1' || raw === 'true' ? 'TRUE' : 'FALSE');
      case 'e': return plain(raw, true);
      case 'd': {
        const days = Date.parse(/T.*(?:Z|[+-]\d\d:?\d\d)$/.test(raw) || !raw.includes('T') ? raw : `${raw}Z`) / 86_400_000 + 25_569;
        return Number.isNaN(days) ? plain(raw) : { pieces: [{ text: raw }], value: days, error: false };
      }
    }
    const n = raw.trim() === '' ? NaN : Number(raw);
    return Number.isFinite(n) ? { pieces: [{ text: raw }], value: n, error: false } : plain(raw);
  }

  /** What a person sees of a cell. */
  private shown(cell: Cell, r: number, c: number, look: Look): string {
    const { tally, formats } = this.book;
    const words = cell.pieces.some((p) => /\S/.test(p.text));
    const out = (): string => { if (words) tally.add('hidden'); return ''; };
    const first = this.merged.at(r, c)[0];
    if (first !== undefined && (first.top !== r || first.left !== c)) return out();
    if (this.noZeros && cell.value === 0) return out();

    const inTable = this.tables.at(r, c)[0];
    // A table's style draws behind its cells, and only a light one's rows are known to be light.
    const ofTable: Ground | undefined = inTable === undefined ? undefined : inTable.dark || r < inTable.top + inTable.heads || r > inTable.bottom - inTable.totals ? null : PAGE;
    const base: Look = { ...look, ground: look.ground !== undefined ? look.ground : ofTable };
    const all = this.rules.at(r, c), text = all.length === 0 ? '' : cell.pieces.map((p) => p.text).join(''), lower = text.toLowerCase();
    const rules = all.filter((rule) => rule.instead || holds(rule, cell, text, lower) !== false);
    /** Nothing seen by its own look, or by a rule's that may hold; a rule that may set it off brings it back. */
    const unseen = (own: Look): boolean => {
      const ruled = rules.map((rule) => lost(own, rule.look));
      return ruled.includes(true) || (lost(own) && !rules.some((rule, i) => !ruled[i] && (rule.look.color !== undefined || rule.look.ground !== undefined)));
    };
    if (rules.some((rule) => rule.instead)) return out();

    const written = (format: string): string | null => {
      if (cell.value !== null) return formats.number(cell.value, format);
      const text = formats.text('\u0001', format);
      return text === '\u0001' ? null : text;
    };
    const format = look.format ?? 'General';
    const nothing = (f: string): boolean => { const w = written(f); return w !== null && !/\S/.test(w); };
    if (words && (nothing(format) || rules.some((rule) => rule.look.format !== undefined && nothing(rule.look.format)))) return out();
    const as = written(format);
    const pieces: Piece[] = [];
    tally.kept();
    const href = this.links.at(r, c)[0];
    const put = (raw: string, font: Font | undefined): void => {
      const { text, passages } = withoutUndrawn(raw.replace(/\r\n?/g, '\n'));
      tally.add('hidden', passages);
      const own: Look = font === undefined ? base : { ...base, color: font.color, points: font.points ?? base.points };
      if (unseen(own)) { if (/\S/.test(text)) tally.skip('hidden'); return; }
      if (/\S/.test(text)) tally.kept();
      push(pieces, { text, struck: font === undefined ? look.struck : font.struck, href });
    };
    if (cell.value !== null) {
      put(as!, undefined);
    } else if (as === null) {
      for (const p of cell.pieces) put(p.text, p.font);
    } else if (!as.includes('\u0001')) {
      put(as, undefined); // the format writes words of its own in the text's place
    } else {
      const [before, after] = as.split('\u0001');
      for (const p of [{ text: before, font: undefined }, ...cell.pieces, { text: after, font: undefined }]) put(p.text, p.font);
    }
    return inline(pieces);
  }
}
