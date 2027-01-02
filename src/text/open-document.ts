/**
 * An OpenDocument file (.odt, .ods) as Markdown and as tables: what a person sees who opens it.
 *
 * As with a Word file the reader goes only where text is known to be shown. What somebody deleted lies in a list of its
 * own at the start of such a file and is never read from, only counted.
 *
 * Module-internal: not in the package's exports.
 */
import { hex, lostOn, PAGE, TINY_POINTS, type Ground, type Rgb } from './look';
import { inline, joined, noHeading, push, table, unbroken, webAddress, type Block, type Item, type Piece, type Tally } from './markdown';
import { general } from './number-format';
import type { Parts } from './parts';
import { withoutUndrawn } from './plain';
import { Refused, work } from './refused';
import { CELLS_MAX, sheetOf, type OwSheet } from './sheet';
import { child, elements, some, type XmlNode } from './xml';

type Mute = 'deleted' | 'hidden' | null;

const TYPE = 'application/vnd.oasis.opendocument.';

/** Which OpenDocument file it is, by what it says of itself in its first part. */
export function openDocument(parts: Parts): 'text' | 'sheet' | null {
  if (parts.has('encrypted-package') && parts.has('mimetype')) throw new Refused('locked', 'the whole file is encrypted');
  const said = parts.has('mimetype') && parts.has('content.xml') ? new TextDecoder().decode(parts.read('mimetype')!.subarray(0, 200)).trim() : '';
  const kind = said.startsWith(TYPE) ? said.slice(TYPE.length).replace(/-template$/, '') : '';
  return kind === 'text' || kind === 'text-master' ? 'text' : kind === 'spreadsheet' ? 'sheet' : null;
}

/** A file whose parts ask for a password says so in its list of parts. An old one's has a document type, so it is read as a text. */
function unlocked(parts: Parts): void {
  const list = parts.read('META-INF/manifest.xml');
  if (list !== null && /[<:]encryption-data\b/.test(new TextDecoder().decode(list))) throw new Refused('locked', 'its parts are encrypted');
}

export function readOpenText(parts: Parts, tally: Tally): string {
  unlocked(parts);
  return new Open(parts, tally).text();
}

export function readOpenSheets(parts: Parts, tally: Tally): OwSheet[] {
  unlocked(parts);
  return new Open(parts, tally).sheets();
}

/** What stands in a paragraph and shows its own text: the fields a writer can put in. */
const SHOWN = new Set(['span', 'meta', 'meta-field', 'date', 'time', 'page-number', 'page-count', 'page-continuation', 'paragraph-count', 'word-count', 'character-count',
  'table-count', 'image-count', 'object-count', 'author-name', 'author-initials', 'sender-firstname', 'sender-lastname', 'sender-initials', 'sender-title',
  'sender-position', 'sender-email', 'sender-phone-private', 'sender-fax', 'sender-company', 'sender-phone-work', 'sender-street', 'sender-city',
  'sender-postal-code', 'sender-country', 'sender-state-or-province', 'chapter', 'file-name', 'template-name', 'sheet-name', 'variable-set', 'variable-get',
  'variable-input', 'user-field-get', 'user-field-input', 'sequence', 'expression', 'text-input', 'initial-creator', 'creation-date', 'creation-time', 'description',
  'user-defined', 'print-time', 'print-date', 'printed-by', 'title', 'subject', 'keywords', 'editing-cycles', 'editing-duration', 'modification-time',
  'modification-date', 'creator', 'database-display', 'database-row-number', 'database-name', 'page-variable-get', 'placeholder', 'conditional-text', 'reference-ref',
  'bookmark-ref', 'note-ref', 'sequence-ref', 'dde-connection', 'measure', 'table-formula', 'drop-down', 'bibliography-mark', 'execute-macro'].map((n) => `text:${n}`)
  .concat(['loext:content-control', 'presentation:date-time']));

/** What stands between paragraphs and only groups them. */
const GROUPS = new Set(['text:section', 'text:table-of-content', 'text:illustration-index', 'text:table-index', 'text:object-index', 'text:user-index',
  'text:alphabetical-index', 'text:bibliography', 'text:index-body', 'text:index-title', 'text:numbered-paragraph']);

const SHAPES = /^draw:(?:frame|g|custom-shape|rect|ellipse|circle|line|connector|polyline|polygon|path|regular-polygon|caption|measure|a|page-thumbnail|text-box|image|object|object-ole|plugin|applet|floating-frame|control)$|^dr3d:scene$/;

const holdsWords = (node: XmlNode): boolean => node.kids.some((k) => (typeof k === 'string' ? /\S/.test(k) : holdsWords(k)));
const whole = (text: string | undefined, otherwise: number): number => (/^\d{1,9}$/.test(text ?? '') ? Number(text) : otherwise);

/** A style's own word on a text: undefined where it says nothing. */
interface Says {
  hidden?: boolean;
  color?: Rgb | null;
  points?: number;
  narrow?: boolean;
  clear?: boolean;
  bold?: boolean;
  italic?: boolean;
  struck?: boolean;
  /** Behind the letters, the paragraph, the cell or the shape; null where it cannot be told. */
  ground?: Ground;
}

/** Where a walk stands: what the text says so far, and what lies behind it. */
interface Look extends Says {
  mute: Mute;
}

interface Line {
  pieces: Piece[];
  boxes: Block[];
  heading: boolean;
  /** The last character put into it, a blank before the first. */
  end: string;
}

const CHAIN_MAX = 100;

class Open {
  private readonly content: XmlNode;
  private readonly styles = new Map<string, XmlNode>();
  private readonly defaults = new Map<string, XmlNode>();
  /** Formats that show nothing of a value. */
  private readonly blank = new Set<string>();
  private readonly says = new Map<string, Says>();
  /** Each style with those it is based on, and what each says by itself: both asked for again at every paragraph. */
  private readonly chains = new Map<string, XmlNode[]>();
  private readonly own = new Map<XmlNode, Says>();
  private readonly lists = new Map<string, Map<number, { bullet: boolean; none: boolean; start: number }>>();
  private readonly page: Ground;
  private readonly notes: string[] = [];
  /** How far each list has counted, by its id, for one that says it goes on. */
  private lastCount = new Map<string, number>();

  constructor(private readonly parts: Parts, private readonly tally: Tally) {
    const named = parts.xml('styles.xml');
    this.content = parts.xml('content.xml')!;
    if (this.content.name !== 'office:document-content') throw new Refused('damaged', 'content.xml is no content');
    let page: Ground = PAGE;
    // The file's named styles first, then those its text made on the way, which go by the same names over them.
    for (const root of [named, this.content]) {
      for (const group of elements(root ?? undefined)) {
        if (!/^office:(?:automatic-)?styles$/.test(group.name)) continue;
        for (const s of elements(group)) {
          const family = s.attrs['style:family'] ?? '';
          if (s.name === 'style:default-style') this.defaults.set(family, s);
          else if (s.name === 'style:style') this.styles.set(`${family} ${s.attrs['style:name']}`, s);
          else if (s.name.startsWith('number:')) { if (elements(s).every((k) => k.name === 'style:map' || k.name === 'style:text-properties')) this.blank.add(s.attrs['style:name'] ?? ''); }
          else if (s.name === 'text:list-style') this.lists.set(s.attrs['style:name'] ?? '', levelsOf(s));
          else if (s.name === 'style:page-layout') {
            const g = groundOf(child(s, 'style:page-layout-properties'));
            if (g !== undefined && page !== null) page = g === null ? null : page === PAGE ? g : [...page, ...g];
          }
        }
      }
    }
    this.page = page;
    this.headers(elements(child(named ?? undefined, 'office:master-styles'), 'style:master-page'));
  }

  /** Counts the headers and footers of the pages the file uses; a new file holds more of them, made of fields alone. */
  private headers(pages: XmlNode[]): void {
    const by = new Map(pages.map((p) => [p.attrs['style:name'] ?? '', p]));
    const used = new Set([...this.styles.values()].map((s) => s.attrs['style:master-page-name'] ?? '').filter((n) => by.has(n)));
    if (pages.length > 0) used.add(by.has('Standard') ? 'Standard' : by.has('Default') ? 'Default' : pages[0].attrs['style:name'] ?? '');
    for (const name of used) { const next = by.get(name)?.attrs['style:next-style-name']; if (next !== undefined && by.has(next)) used.add(next); }
    const written = (node: XmlNode): boolean => node.kids.some((k) => (typeof k === 'string' ? /[\p{L}\p{N}]/u.test(k) : !/^text:(?:sheet-name|page-number|page-count|date|time|title|file-name)$/.test(k.name) && written(k)));
    for (const name of used) {
      for (const line of elements(by.get(name))) {
        if (/^style:(?:header|footer)(?:-left|-first)?$/.test(line.name) && line.attrs['style:display'] !== 'false' && some(line, (n) => /^text:[ph]$/.test(n.name) && written(n))) this.tally.add('headers');
      }
    }
  }

  // --- what a style says ------------------------------------------------------

  private chain(family: string, name: string | undefined): XmlNode[] {
    const key = `${family} ${name}`;
    const known = this.chains.get(key);
    if (known !== undefined) return known;
    const out: XmlNode[] = [];
    for (let at = name; at !== undefined && out.length < CHAIN_MAX;) {
      const style = this.styles.get(`${family} ${at}`);
      if (style === undefined || out.includes(style)) break;
      out.push(style);
      at = style.attrs['style:parent-style-name'];
    }
    this.chains.set(key, out);
    return out;
  }

  private saysItself(style: XmlNode): Says {
    let out = this.own.get(style);
    if (out === undefined) this.own.set(style, out = saysOf(style));
    return out;
  }

  /** What a style says, with what it is based on, and the file's default for its family where `name` is of a paragraph. */
  private of(family: string, name: string | undefined): Says {
    const key = `${family} ${name ?? ''}`;
    let out = this.says.get(key);
    if (out === undefined) {
      out = {};
      const chain = this.chain(family, name);
      const fallback = family === 'text' ? undefined : this.defaults.get(family);
      for (const style of fallback === undefined ? chain : [...chain, fallback]) {
        for (const [k, v] of Object.entries(this.saysItself(style))) if (!(k in out)) Object.assign(out, { [k]: v });
        // A style that turns into another by a condition: where that one hides, this may be hidden.
        for (const map of elements(style, 'style:map')) {
          const other = this.chain(family, map.attrs['style:apply-style-name']).map((s) => this.saysItself(s));
          work(4 * other.length);
          const color = other.find((o) => o.color !== undefined)?.color;
          const ground = other.find((o) => o.ground !== undefined)?.ground;
          if (other.some((o) => o.hidden) || (color && ground !== null && lostOn(color, ground ?? PAGE))) out.hidden = true;
        }
      }
      this.says.set(key, out);
    }
    return out;
  }

  private on(look: Look, family: string, name: string | undefined): Look {
    return name === undefined && family === 'text' ? look : { ...look, ...this.of(family, name) };
  }

  /** Whether nothing of a text with this look can be seen. */
  private unseen(look: Look): boolean {
    return look.hidden === true || look.clear === true || look.narrow === true || (look.points ?? 12) <= TINY_POINTS || (!!look.color && lostOn(look.color, look.ground === undefined ? this.page : look.ground));
  }

  // --- a text -----------------------------------------------------------------

  text(): string {
    const body = child(child(this.content, 'office:body'), 'office:text');
    if (body === undefined) throw new Refused('damaged', 'a text with no body');
    const text = joined(this.blocks(body, { mute: null }, false));
    return [text, ...this.notes].filter((t) => t !== '').join('\n\n');
  }

  private blocks(node: XmlNode, look: Look, inTable: boolean): Block[] {
    const out: Block[] = [];
    for (const kid of elements(node)) {
      if (kid.name === 'text:p' || kid.name === 'text:h') out.push(...this.paragraph(kid, look, inTable));
      else if (kid.name === 'text:list') this.list(kid, look, inTable, out, undefined, 0);
      else if (kid.name === 'table:table') out.push(...this.table(kid, look, inTable));
      else if (kid.name === 'text:tracked-changes') this.changes(kid);
      else if (GROUPS.has(kid.name)) out.push(...this.blocks(kid, this.section(kid, look), inTable));
      else if (SHAPES.test(kid.name)) this.shape(kid, look, out);
      else if (kid.name === 'office:annotation') this.comment(look);
      else if (!/^(?:text:[\w-]+-decls|text:[\w-]+-source|office:forms|text:soft-page-break|text:change(?:-start|-end)?|table:[\w-]+|calcext:[\w-]+)$/.test(kid.name) && holdsWords(kid)) this.tally.skip(look.mute ?? 'other');
    }
    return out;
  }

  /** A section may be hidden, or hidden by a condition, whose answer this does not know. */
  private section(node: XmlNode, look: Look): Look {
    const display = node.attrs['text:display'];
    return display === undefined || display === 'true' ? look : { ...look, mute: look.mute ?? 'hidden' };
  }

  /** What was deleted under tracked changes, each as often as somebody deleted something. */
  private changes(node: XmlNode): void {
    const gone = elements(node, 'text:changed-region').filter((r) => elements(r, 'text:deletion').some((d) => elements(d).some((k) => k.name !== 'office:change-info' && holdsWords(k))));
    this.tally.add('deleted', gone.length);
  }

  private comment(look: Look): void {
    if (look.mute === null) this.tally.add('comments');
  }

  private paragraph(node: XmlNode, outer: Look, inTable: boolean, item?: Item): Block[] {
    const name = node.attrs['text:style-name'];
    const chain = this.chain('paragraph', name);
    const level = node.name === 'text:h' ? Math.min(6, Math.max(1, whole(node.attrs['text:outline-level'], 1))) : chain.some((s) => s.attrs['style:name'] === 'Title') ? 1 : 0;
    const gone = elements(node, 'text:hidden-paragraph').some((h) => h.attrs['text:is-hidden'] !== 'false');
    const look = this.on({ ...outer, mute: outer.mute ?? (gone ? 'hidden' : null), bold: undefined, italic: undefined, struck: undefined }, 'paragraph', name);
    const heading = level > 0 && !inTable;
    // What a whole paragraph's style says of bold and italic is its look, no stress.
    const line: Line = { pieces: [], boxes: [], heading, end: ' ' };
    this.inlines(node, { ...look, bold: false, italic: false }, line);
    const text = inline(line.pieces);
    const block: Block = heading ? { text: text === '' ? '' : `${'#'.repeat(level)} ${unbroken(text, ' ')}` } : { text: inTable ? text : noHeading(text) };
    if (item !== undefined) block.item = item;
    return [block, ...line.boxes];
  }

  private inlines(node: XmlNode, look: Look, line: Line, href?: string): void {
    const put = (raw: string): void => {
      if (raw === '') return;
      const words = /\S/.test(raw);
      const mute = look.mute ?? (this.unseen(look) ? 'hidden' : null);
      if (mute !== null) { if (words) this.tally.skip(mute); return; }
      if (words) this.tally.kept();
      push(line.pieces, { text: raw, bold: look.bold && !line.heading, italic: look.italic, struck: look.struck, href });
      line.end = raw.slice(-1);
    };
    for (const kid of node.kids) {
      if (typeof kid === 'string') {
        // White space counts once, as in a web page; more of it is written as elements of its own.
        const text = kid.replace(/[ \t\r\n]+/g, ' ');
        put(/\s/.test(line.end) ? text.replace(/^ /, '') : text);
        continue;
      }
      const gone = kid.attrs['text:display'];
      const inner: Look = gone !== undefined && !['true', 'value', 'formula', 'name', 'number', 'number-and-name', 'plain-number', 'plain-number-and-name', 'full', 'path', 'name-and-extension'].includes(gone) ? { ...look, mute: look.mute ?? 'hidden' } : look;
      switch (kid.name) {
        case 'text:s': put(' '); break;
        case 'text:tab': put('\t'); break;
        case 'text:line-break': put('\n'); break;
        case 'text:a': this.inlines(kid, this.on(inner, 'text', kid.attrs['text:style-name']), line, webAddress(kid.attrs['xlink:href'] ?? '')); break;
        case 'text:note': this.note(kid, look, line); break;
        case 'office:annotation': this.comment(look); break;
        case 'text:hidden-text': this.inlines(kid, kid.attrs['text:is-hidden'] === 'false' ? inner : { ...inner, mute: inner.mute ?? 'hidden' }, line, href); break;
        case 'text:hidden-paragraph': break;
        case 'text:ruby': {
          const above: Line = { ...line, pieces: [], end: ' ' };
          for (const k of elements(kid, 'text:ruby-base')) this.inlines(k, inner, line, href);
          for (const k of elements(kid, 'text:ruby-text')) this.inlines(k, inner, above, href);
          if (above.pieces.length > 0) { put(' ('); for (const p of above.pieces) push(line.pieces, p); line.end = above.end; put(')'); }
          break;
        }
        default:
          if (SHOWN.has(kid.name)) this.inlines(kid.name === 'text:drop-down' ? { ...kid, kids: kid.kids.filter((k) => typeof k === 'string') } : kid, this.on(inner, 'text', kid.attrs['text:style-name']), line, href);
          else if (SHAPES.test(kid.name)) this.shape(kid, look, line.boxes);
          else if (holdsWords(kid)) this.tally.skip(look.mute ?? 'other');
      }
    }
  }

  private note(node: XmlNode, look: Look, line: Line): void {
    const body = child(node, 'text:note-body');
    if (body === undefined) return;
    if (look.mute !== null || this.unseen(look)) { if (holdsWords(body)) this.tally.add('notes'); return; }
    const n = this.notes.push('');
    push(line.pieces, { text: `[^${n}]` });
    line.end = ']';
    const said = joined(this.blocks(body, { mute: null }, false));
    if (said !== '') this.notes[n - 1] = `[^${n}]: ${said.replace(/\n(?=[^\n])/g, '\n    ')}`;
  }

  // --- lists --------------------------------------------------------------------

  private list(node: XmlNode, look: Look, inTable: boolean, out: Block[], outer: string | undefined, level: number): void {
    const style = node.attrs['text:style-name'] ?? outer;
    const id = node.attrs['xml:id'] ?? '';
    const kind = this.lists.get(style ?? '')?.get(Math.min(level, 9)) ?? { bullet: true, none: false, start: 1 };
    const before = node.attrs['text:continue-list'] ?? (node.attrs['text:continue-numbering'] === 'true' ? `last ${style}` : undefined);
    let n = (before === undefined ? undefined : this.lastCount.get(before)) ?? kind.start - 1;
    const name = `${before ?? id}|${style}|${out.length}`;
    for (const item of elements(node)) {
      if (item.name !== 'text:list-item' && item.name !== 'text:list-header') continue;
      const counted = item.name === 'text:list-item';
      if (counted) n = item.attrs['text:start-value'] === undefined ? n + 1 : whole(item.attrs['text:start-value'], 1);
      let first = counted && !kind.none;
      for (const kid of elements(item)) {
        if (kid.name === 'text:p' || kid.name === 'text:h') {
          const made = this.paragraph(kid, look, inTable, first && kid.name === 'text:p' ? { list: name, level, mark: kind.bullet ? '-' : `${n}.` } : undefined);
          first = false;
          // What follows in the same item belongs to it: its lines go on under the first.
          const last = out[out.length - 1];
          if (made[0].item === undefined && kid.name === 'text:p' && last?.item !== undefined && last.item.list === name && counted && made[0].text !== '') last.text += `\n${made.shift()!.text}`;
          out.push(...made);
        } else if (kid.name === 'text:list') {
          this.list(kid, look, inTable, out, style, level + 1);
        } else {
          out.push(...this.blocks({ ...item, kids: [kid] }, look, inTable));
        }
      }
    }
    if (id !== '') this.lastCount.set(id, n);
    if (level === 0) this.lastCount.set(`last ${style}`, n);
  }

  // --- tables -------------------------------------------------------------------

  /** A table's rows, through what groups them, each with whether it is shown. */
  private rows(node: XmlNode, shown = true): { node: XmlNode; shown: boolean }[] {
    return elements(node).flatMap((k) => {
      if (k.name === 'table:table-row') return [{ node: k, shown: shown && (k.attrs['table:visibility'] ?? 'visible') === 'visible' }];
      return /^table:table-(?:header-rows|rows|row-group)$/.test(k.name) ? this.rows(k, shown && k.attrs['table:display'] !== 'false') : [];
    });
  }

  /** A table's columns: whether one is hidden, and the style of its cells that name none of their own. */
  private columns(node: XmlNode): { gone: (c: number) => boolean; style: (c: number) => string | undefined } {
    const gone: [number, number][] = [];
    const styles: [number, number, string][] = [];
    let at = 0;
    const walk = (n: XmlNode, shown: boolean): void => {
      for (const k of elements(n)) {
        if (k.name === 'table:table-column') {
          const to = at + whole(k.attrs['table:number-columns-repeated'], 1);
          if (to === at) continue;
          if (!shown || (k.attrs['table:visibility'] ?? 'visible') !== 'visible') gone.push([at, to]);
          const style = k.attrs['table:default-cell-style-name'];
          if (style !== undefined) styles.push([at, to, style]);
          at = to;
        } else if (/^table:table-(?:header-columns|columns|column-group)$/.test(k.name)) walk(k, shown && k.attrs['table:display'] !== 'false');
      }
    };
    walk(node, true);
    return { gone: (c) => spanOf(gone, c) !== undefined, style: (c) => spanOf(styles, c)?.[2] };
  }

  private closed(node: XmlNode): boolean {
    return this.chain('table', node.attrs['table:style-name']).some((s) => child(s, 'style:table-properties')?.attrs['table:display'] === 'false');
  }

  private table(node: XmlNode, outer: Look, inTable: boolean): Block[] {
    const look: Look = this.closed(node) ? { ...outer, mute: outer.mute ?? 'hidden' } : outer;
    const { gone, style } = this.columns(node);
    const lines: string[][] = [];
    let cells = 0;
    let only: Block[] = [];
    for (const { node: row, shown } of this.rows(node)) {
      const line: string[] = [];
      for (const cell of elements(row)) {
        if (cell.name !== 'table:table-cell' && cell.name !== 'table:covered-table-cell') continue;
        const mute = look.mute ?? (shown && !gone(line.length) && cell.name === 'table:table-cell' ? null : 'hidden');
        const own = this.of('table-cell', cell.attrs['table:style-name'] ?? row.attrs['table:default-cell-style-name'] ?? style(line.length));
        only = this.blocks(cell, { ...look, ground: own.ground !== undefined ? own.ground : look.ground, mute }, true);
        cells++;
        line.push(joined(only));
        for (let more = Math.min(63, whole(cell.attrs['table:number-columns-repeated'], 1)); more > 1; more--) line.push('');
      }
      if (line.some((t) => t !== '')) lines.push(line);
    }
    if (lines.length === 0) return [];
    if (cells === 1) return only;
    return [{ text: inTable ? lines.map((l) => l.map((c) => unbroken(c, ' ')).join(' | ')).join('\n') : table(lines) }];
  }

  // --- drawings -----------------------------------------------------------------

  private shape(node: XmlNode, outer: Look, out: Block[]): void {
    const hidden = /^(?:none|printer)$/.test(node.attrs['draw:display'] ?? '') || node.attrs['draw:visible'] === 'false' || node.attrs['loext:visible'] === 'false';
    const own = this.of('graphic', node.attrs['draw:style-name']).ground;
    const look: Look = { mute: outer.mute ?? (hidden ? 'hidden' : null), ground: own !== undefined ? own : outer.ground };
    const add = (what: 'pictures' | 'charts' | 'embedded' | 'diagrams'): void => { if (look.mute === null) this.tally.add(what); };
    if (node.name === 'draw:frame') {
      // One thing in several forms: the first is what is shown, the others stand in for it.
      const form = elements(node).find((k) => SHAPES.test(k.name) || k.name === 'table:table');
      if (form?.name === 'draw:object') {
        const at = (form.attrs['xlink:href'] ?? '').replace(/^\.\//, '');
        // Only what kind of thing it is: an old equation has a document type, and is no reason to refuse the text round it.
        const inside = this.parts.read(`${at}/content.xml`);
        const chart = inside !== null && /<(?:\w+:)?chart[\s/>]/.test(new TextDecoder().decode(inside));
        add(chart ? 'charts' : 'embedded');
      } else if (form !== undefined) {
        if (form.name === 'table:table') out.push(...this.table(form, look, false));
        else this.shape(form, look, out);
      }
      return;
    }
    if (node.name === 'draw:image') return add('pictures');
    if (/^draw:(?:object|object-ole|plugin|applet|floating-frame)$/.test(node.name)) return add('embedded');
    if (node.name === 'draw:control') return;
    if (/^draw:(?:g|a)$/.test(node.name)) { for (const k of elements(node)) if (SHAPES.test(k.name)) this.shape(k, look, out); return; }
    out.push(...this.blocks(node, look, false).map((b) => ({ text: b.item === undefined ? b.text : `${b.item.mark} ${b.text}` })));
  }

  // --- sheets -------------------------------------------------------------------

  sheets(): OwSheet[] {
    const book = child(child(this.content, 'office:body'), 'office:spreadsheet');
    if (book === undefined) throw new Refused('damaged', 'a workbook with no sheets');
    const out: OwSheet[] = [];
    for (const sheet of elements(book)) {
      if (sheet.name === 'table:tracked-changes') continue;
      if (sheet.name !== 'table:table') continue;
      if (this.closed(sheet)) { this.tally.add('hidden_sheets'); continue; }
      const { gone, style } = this.columns(sheet);
      const lost = new Set<number>();
      const cells = new Map<number, Map<number, string>>();
      let size = 0;
      let r = 0;
      for (const { node: row, shown } of this.rows(sheet)) {
        const line = new Map<number, string>();
        let c = 0;
        let lostRow = false;
        for (const cell of elements(row)) {
          if (cell.name !== 'table:table-cell' && cell.name !== 'table:covered-table-cell') continue;
          const times = whole(cell.attrs['table:number-columns-repeated'], 1);
          const has = elements(cell, 'text:p').some(holdsWords) || valueOf(cell) !== '';
          const many = has ? times : 0;
          if (has && !shown) lostRow = true;
          else if (has) {
            work(10 * Math.min(many, CELLS_MAX)); // those in hidden columns too, which no count of cells holds
            const open = Array.from({ length: Math.min(many, CELLS_MAX) }, (_, i) => c + i).filter((at) => { if (gone(at)) lost.add(at); return !gone(at); });
            const text = open.length === 0 ? '' : this.cell(cell, cell.attrs['table:style-name'] ?? row.attrs['table:default-cell-style-name'] ?? style(c), sheet);
            for (const at of open) line.set(at, text);
            size += open.length;
          } else if (shown && !gone(c)) {
            this.tally.add('comments', elements(cell, 'office:annotation').length);
          }
          for (const k of elements(cell)) if (shown && SHAPES.test(k.name)) this.beside(k);
          if (size > CELLS_MAX) throw new Refused('too_large', 'more cells than are read');
          c += times;
        }
        const times = whole(row.attrs['table:number-rows-repeated'], 1);
        if (lostRow) this.tally.add('hidden_rows', times);
        if (line.size > 0) {
          size += line.size * (times - 1);
          if (size > CELLS_MAX) throw new Refused('too_large', 'more cells than are read');
          for (let i = 0; i < times; i++) cells.set(r + i, line);
        }
        r += times;
      }
      this.tally.add('hidden_columns', lost.size);
      for (const k of elements(child(sheet, 'table:shapes'))) this.beside(k);
      const name = withoutUndrawn(sheet.attrs['table:name'] ?? '');
      this.tally.add('hidden', name.passages);
      const read = sheetOf(name.text, cells);
      if (read !== null) out.push(read);
    }
    return out;
  }

  /** A cell's text, which the file holds as it is shown. */
  private cell(cell: XmlNode, style: string | undefined, sheet: XmlNode): string {
    const look: Look = { mute: cell.name === 'table:table-cell' ? null : 'hidden', ...this.of('table-cell', style) };
    const shut = sheet.attrs['table:protected'] === 'true' && this.chain('table-cell', style).some((s) => child(s, 'style:table-cell-properties')?.attrs['style:cell-protect'] === 'hidden-and-protected');
    if (shut) look.mute = 'hidden';
    this.tally.kept();
    const value = valueOf(cell);
    // An empty text beside a value is what its format shows of it, and so is an empty format.
    const empty = value !== '' && (elements(cell, 'text:p').length > 0 || this.chain('table-cell', style).some((s) => this.blank.has(s.attrs['style:data-style-name'] ?? '')));
    if (empty) { this.tally.add('hidden'); return ''; }
    if (value !== '') cell = { ...cell, kids: [...cell.kids, { name: 'text:p', attrs: {}, kids: [value] }] };
    const lines = elements(cell).flatMap((k) => {
      if (k.name === 'office:annotation') { this.comment(look); return []; }
      if (k.name !== 'text:p') return [];
      const line: Line = { pieces: [], boxes: [], heading: false, end: ' ' };
      this.inlines(k, look, line);
      return [inline(line.pieces, true)]; // bold and italic are a cell's look, no stress
    });
    const { text, passages } = withoutUndrawn(lines.join('\n').trim());
    this.tally.add('hidden', passages);
    return text;
  }

  /** A drawing on a sheet: counted, and its words as text that is not read. */
  private beside(node: XmlNode): void {
    const boxes: Block[] = [];
    this.shape(node, { mute: null }, boxes);
    if (boxes.some((b) => b.text !== '')) this.tally.add('other');
  }
}

/** The one of these spans, in order and none over another, that a place lies in. */
function spanOf<T extends readonly [number, number, ...unknown[]]>(spans: readonly T[], at: number): T | undefined {
  let [low, high] = [0, spans.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (spans[middle][0] <= at) low = middle + 1;
    else high = middle;
  }
  const found = spans[low - 1];
  return found !== undefined && at < found[1] ? found : undefined;
}

/** The value of a cell that holds no words: some programs write no text beside it, and the sheet shows the value. */
function valueOf(cell: XmlNode): string {
  if (elements(cell, 'text:p').some(holdsWords)) return '';
  const { 'office:value': v, 'office:string-value': text, 'office:date-value': date, 'office:time-value': time, 'office:boolean-value': yes } = cell.attrs;
  if (v !== undefined) return v.trim() !== '' && Number.isFinite(Number(v)) ? general(Number(v)) : '';
  return (text ?? date ?? time ?? yes?.toUpperCase() ?? '').trim();
}

/** The colour a style lays behind a text; undefined for none, null for one that cannot be told. */
function groundOf(props: XmlNode | undefined): Ground | undefined {
  if (props === undefined) return undefined;
  const { 'draw:fill': fill, 'draw:fill-color': own, 'fo:background-color': back } = props.attrs;
  if (child(props, 'style:background-image')?.attrs['xlink:href'] !== undefined) return null;
  if (fill !== undefined && fill !== 'none' && fill !== 'solid') return null;
  const color = fill === 'solid' ? own ?? back : back;
  if (color === undefined || color === 'transparent') return undefined;
  const rgb = hex(color);
  return rgb === undefined ? null : [rgb];
}

function saysOf(style: XmlNode): Says {
  const out: Says = {};
  const text = child(style, 'style:text-properties')?.attrs ?? {};
  if (text['text:display'] !== undefined) out.hidden = text['text:display'] !== 'true';
  if (text['style:use-window-font-color'] === 'true') out.color = null;
  else if (text['fo:color'] !== undefined) out.color = hex(text['fo:color']) ?? null;
  const opacity = text['loext:opacity'];
  // LibreOffice writes 0% beside its automatic colour too, which is always drawn.
  if (out.color === null) out.clear = false;
  else if (opacity !== undefined) out.clear = parseFloat(opacity) <= 5;
  const size = /^(\d+(?:\.\d+)?)(pt|cm|mm|in)$/.exec(text['fo:font-size'] ?? '');
  if (size !== null) out.points = Number(size[1]) * { pt: 1, cm: 28.35, mm: 2.835, in: 72 }[size[2]]!;
  const scale = text['style:text-scale'];
  if (scale !== undefined) out.narrow = parseFloat(scale) <= 10;
  if (text['fo:font-weight'] !== undefined) out.bold = /^(?:bold|[6-9]00)$/.test(text['fo:font-weight']);
  if (text['fo:font-style'] !== undefined) out.italic = text['fo:font-style'] !== 'normal';
  if (text['style:text-line-through-style'] !== undefined) out.struck = text['style:text-line-through-style'] !== 'none';
  const grounds = ['style:text-properties', 'style:paragraph-properties', 'style:table-cell-properties', 'style:graphic-properties'].map((p) => groundOf(child(style, p)));
  const ground = grounds.find((g) => g !== undefined);
  if (ground !== undefined) out.ground = ground;
  return out;
}

function levelsOf(style: XmlNode): Map<number, { bullet: boolean; none: boolean; start: number }> {
  return new Map(elements(style).map((l) => {
    const counts = l.name === 'text:list-level-style-number';
    return [whole(l.attrs['text:level'], 1) - 1, { bullet: !counts, none: counts && (l.attrs['style:num-format'] ?? '') === '', start: whole(l.attrs['text:start-value'], 1) }];
  }));
}
