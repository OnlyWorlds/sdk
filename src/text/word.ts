/**
 * A Word file (.docx) as Markdown: what a person sees who opens it, with every tracked change taken as accepted.
 *
 * The reader goes only where text is known to be shown. What is deleted, hidden or a comment is never in the text, it
 * is counted; text anywhere this does not know is counted as `other`, never guessed at. Not read at all: headers and
 * footers, the file's properties, alternative texts, and what a field was made from.
 *
 * Module-internal: not in the package's exports.
 */
import { inline, joined, noHeading, push, table, unbroken, webAddress, type Block, type Item, type Piece, type Tally } from './markdown';
import type { Parts, Relation } from './parts';
import { Refused, work } from './refused';
import { WHITE, type Ground } from './look';
import { drawn, flag, hiddenShape, shapeGround, Styles, type CellLook } from './word-look';
import { child, elements, ownText, some, type XmlNode } from './xml';

/** Why a passage stays out, once it does: everything inside it stays out with it. */
type Mute = 'deleted' | 'hidden' | null;

/** A field on its way: first its code, which nobody sees, then what it shows. A field in the code of another is code too. */
interface Field {
  code: boolean;
  inCode: boolean;
  instruction: string;
  href?: string;
}

/** A run of text that stands by itself: the body, a note, a text box. */
interface Story {
  fields: Field[];
  /** Field marks with no partner, which Word passes over. */
  stray: ReadonlySet<XmlNode>;
}

/** Where blocks go; `carry` is a paragraph whose end is deleted or hidden, so that the next one goes on with it. */
interface Sink {
  blocks: Block[];
  carry: Piece[];
}

/** Where a walk stands. */
interface Place {
  story: Story;
  cell: CellLook;
  inTable: boolean;
}

/** The paragraph being read. */
interface Line {
  place: Place;
  pieces: Piece[];
  /** The text boxes anchored in it, which come after it. */
  boxes: Block[];
  styles: readonly XmlNode[];
  props: XmlNode | undefined;
  heading: boolean;
}

interface Level {
  format: string;
  start: number;
  restarts: boolean;
  style: string | undefined;
}

const WORDS = new Set(['w:t', 'a:t', 'm:t']);
const holdsWords = (node: XmlNode): boolean => some(node, (n) => WORDS.has(n.name) && /\S/.test(ownText(n)));
const number = (text: string | undefined, otherwise: number): number => (/^\d{1,9}$/.test(text ?? '') ? Number(text) : otherwise);

/** The address in a HYPERLINK field's code. */
function linkOf(instruction: string): string | undefined {
  const m = /^\s*HYPERLINK\s+(?:"([^"]*)"|([^\s"\\]\S*))/i.exec(instruction);
  return m === null ? undefined : webAddress(m[1] ?? m[2]);
}

export function readWord(parts: Parts, main: string, root: XmlNode, tally: Tally): string {
  return new Word(parts, main, root, tally).read();
}

class Word {
  private readonly relations: Map<string, Relation>;
  private readonly styles: Styles;
  private readonly lists: Lists;
  private readonly page: CellLook;
  private readonly notes = new Map<string, XmlNode>();
  /** The notes the text points at, in order, each with its number. */
  private readonly called = new Map<string, number>();
  /** The parts a control may take its text from, as text without white space. */
  private stores: { id: string; text: string }[] | null = null;

  constructor(private readonly parts: Parts, main: string, private readonly root: XmlNode, private readonly tally: Tally) {
    this.relations = parts.relations(main);
    this.styles = new Styles(this.part('styles'));
    this.lists = new Lists(this.part('numbering'), this.styles);
    for (const kind of ['footnote', 'endnote']) {
      for (const note of elements(this.part(`${kind}s`) ?? undefined, `w:${kind}`)) {
        // The others are the lines drawn above the notes.
        if ((note.attrs['w:type'] ?? 'normal') === 'normal') this.notes.set(`${kind} ${note.attrs['w:id']}`, note);
      }
    }
    tally.add('comments', elements(this.part('comments') ?? undefined, 'w:comment').length);
    this.page = { looks: [], ground: this.pageGround() };
    const shown = new Set<string>();
    some(root, (n) => { if (n.name === 'w:headerReference' || n.name === 'w:footerReference') shown.add(n.attrs['r:id'] ?? ''); return false; });
    for (const id of shown) {
      const at = this.relations.get(id);
      if (at !== undefined && !at.outside && holdsWords(parts.xml(at.target) ?? root)) tally.add('headers');
    }
  }

  private part(type: string): XmlNode | null {
    const at = [...this.relations.values()].find((r) => r.type === type && !r.outside);
    return at === undefined ? null : this.parts.xml(at.target);
  }

  /** The page is white, unless the file gives it a colour and says to show it. */
  private pageGround(): Ground {
    const background = child(this.root, 'w:background');
    if (background === undefined || flag(this.part('settings') ?? undefined, 'w:displayBackgroundShape') !== true) return [WHITE];
    const m = /^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background.attrs['w:color'] ?? '');
    return m === null || background.kids.length > 0 ? null : [[parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]];
  }

  read(): string {
    const body = child(this.root, 'w:body');
    if (body === undefined) throw new Refused('damaged', 'a Word file with no body');
    const text = [joined(this.container(body, this.page, false, null))];
    for (const [name, n] of this.called) { // one that a note points at joins them on the way
      const said = joined(this.container(this.notes.get(name)!, this.page, false, null));
      if (said !== '') text.push(`[^${n}]: ${said.replace(/\n(?=[^\n])/g, '\n    ')}`);
    }
    for (const [name, note] of this.notes) if (!this.called.has(name) && holdsWords(note)) this.tally.add('notes');
    return text.filter((t) => t !== '').join('\n\n');
  }

  // --- blocks ---------------------------------------------------------------

  /** Everything in one story, or in one cell of its tables when `story` is given. */
  private container(node: XmlNode, cell: CellLook, inTable: boolean, mute: Mute, story = storyOf(node)): Block[] {
    const sink: Sink = { blocks: [], carry: [] };
    this.blocks(node.kids, sink, { story, cell, inTable }, mute);
    this.flush(sink);
    return sink.blocks;
  }

  private flush(sink: Sink): void {
    if (sink.carry.length > 0) sink.blocks.push({ text: inline(sink.carry) });
    sink.carry = [];
  }

  private blocks(kids: readonly (XmlNode | string)[], sink: Sink, place: Place, mute: Mute): void {
    for (const kid of kids) {
      if (typeof kid === 'string') continue;
      switch (kid.name) {
        case 'w:p': this.paragraph(kid, sink, place, mute); break;
        case 'w:tbl': this.flush(sink); this.table(kid, sink, place, mute); break;
        case 'w:altChunk': if (mute === null) this.tally.add('embedded'); break;
        default: {
          const inner = this.through(kid, mute);
          if (inner !== null) this.blocks(inner.kids, sink, place, inner.mute);
          else if (kid.name.startsWith('m:oMath')) this.paragraph({ name: 'w:p', attrs: {}, kids: [kid] }, sink, place, mute);
          else this.unknown(kid, mute);
        }
      }
    }
  }

  /** The elements that only stand round others: what they hold, and whether it stays out. Null for any other element. */
  private through(node: XmlNode, mute: Mute): { kids: readonly (XmlNode | string)[]; mute: Mute } | null {
    switch (node.name) {
      case 'w:ins': case 'w:moveTo': case 'w:customXml': case 'w:smartTag': case 'w:dir': case 'w:bdo':
        return { kids: node.kids, mute };
      case 'w:del': case 'w:moveFrom':
        return { kids: node.kids, mute: mute ?? 'deleted' };
      case 'w:sdt':
        if (this.stale(node)) { if (mute === null) this.tally.add('other'); return { kids: [], mute }; }
        return { kids: child(node, 'w:sdtContent')?.kids ?? [], mute };
      case 'mc:AlternateContent':
        return { kids: this.chosen(node), mute };
      default:
        return null;
    }
  }

  /** The one alternative Word shows: the first whose every requirement it knows, else the fallback. */
  private chosen(node: XmlNode): readonly (XmlNode | string)[] {
    for (const choice of elements(node, 'mc:Choice')) {
      const needs = (choice.attrs.Requires ?? '?').split(' ');
      if (!needs.some((n) => n.startsWith('?'))) return choice.kids;
      // One of Microsoft's own that is not on the list: a newer Word may show this, an older one the fallback.
      if (needs.includes('??') && !needs.includes('?') && some(node, (n) => WORDS.has(n.name))) { this.tally.add('other'); return []; }
    }
    return child(node, 'mc:Fallback')?.kids ?? [];
  }

  private unknown(node: XmlNode, mute: Mute): void {
    if (holdsWords(node)) this.tally.skip(mute ?? 'other');
  }

  /**
   * A control that takes its text from a part of the file: Word shows what that part says, and the text that stands in
   * the control may be another. Only text the part holds as well is taken. A date is written there in another form.
   */
  private stale(control: XmlNode): boolean {
    const props = child(control, 'w:sdtPr');
    const binding = child(props, 'w:dataBinding') ?? child(props, 'w15:dataBinding');
    if (binding === undefined || child(props, 'w:date') !== undefined || child(props, 'w:showingPlcHdr') !== undefined) return false;
    const id = (binding.attrs['w:storeItemID'] ?? '').toLowerCase();
    this.stores ??= this.readStores();
    const from = this.stores.filter((s) => s.id === id);
    if (from.length === 0) return false;
    const shown = squeeze(wordsOf(child(control, 'w:sdtContent')));
    return !from.some((s) => { work(s.text.length); return s.text.includes(shown); });
  }

  private readStores(): { id: string; text: string }[] {
    const all = (node: XmlNode | null): string => (node === null ? '' : node.kids.map((k) => (typeof k === 'string' ? k : all(k))).join('\n') + Object.values(node.attrs).join('\n'));
    const out: { id: string; text: string }[] = [];
    for (const r of this.relations.values()) {
      if (r.type !== 'customXml' || r.outside) continue;
      const about = [...this.parts.relations(r.target).values()].find((p) => p.type === 'customXmlProps');
      const id = about === undefined ? undefined : this.parts.xml(about.target)?.attrs['ds:itemID'];
      if (id !== undefined) out.push({ id: id.toLowerCase(), text: squeeze(all(this.parts.xml(r.target))) });
    }
    const root = [...this.parts.relations('').values()];
    for (const [type, id] of [['core-properties', '{6c3c8bc8-f283-45ae-878a-bab7291924a1}'], ['extended-properties', '{6668398d-a668-4e3e-a5eb-62b293d839f1}']]) {
      const at = root.find((r) => r.type === type && !r.outside);
      if (at !== undefined) out.push({ id, text: squeeze(all(this.parts.xml(at.target))) });
    }
    return out;
  }

  private paragraph(p: XmlNode, sink: Sink, place: Place, mute: Mute): void {
    const props = child(p, 'w:pPr');
    const styleId = child(props, 'w:pStyle', true)?.attrs['w:val'];
    const styles = this.styles.chain('paragraph', styleId);
    const level = this.headingLevel(props, styles);
    const line: Line = { place, pieces: [], boxes: [], styles, props, heading: level > 0 };
    this.inlines(p.kids, line, mute);

    const end = child(props, 'w:rPr');
    const goesOn = mute !== null || child(end, 'w:del') !== undefined || child(end, 'w:moveFrom') !== undefined
      || flag(end, 'w:vanish') === true
      // A large first letter stands in a paragraph of its own, before the one it belongs to.
      || ['drop', 'margin'].includes(child(props, 'w:framePr')?.attrs['w:dropCap'] ?? '');
    const pieces = [...sink.carry];
    for (const piece of line.pieces) push(pieces, piece);
    sink.carry = [];
    if (goesOn) {
      sink.carry = pieces;
    } else {
      const text = place.inTable ? inline(pieces) : noHeading(inline(pieces));
      const item = level > 0 ? null : this.lists.item(props, styles, styleId);
      if (level > 0 && !place.inTable) {
        const words = inline(pieces.map((x) => ({ ...x, bold: false })));
        sink.blocks.push({ text: words === '' ? '' : `${'#'.repeat(Math.min(level, 6))} ${unbroken(words, ' ')}` });
      } else {
        sink.blocks.push(item === null ? { text } : { text, item });
      }
    }
    sink.blocks.push(...line.boxes);
  }

  /** 1 to 9 for a heading, 0 for any other paragraph. A style says it by its outline level, in whatever language its name is. */
  private headingLevel(props: XmlNode | undefined, styles: readonly XmlNode[]): number {
    const said = child(props, 'w:outlineLvl', true) ?? this.styles.first(styles, 'w:pPr', 'w:outlineLvl');
    if (said !== undefined) {
      const level = number(said.attrs['w:val'], 9) + 1;
      return level <= 9 ? level : 0;
    }
    for (const style of styles) {
      const name = (child(style, 'w:name')?.attrs['w:val'] ?? '').toLowerCase();
      const m = /^heading ([1-9])$/.exec(name);
      if (m !== null) return Number(m[1]);
      if (name === 'title') return 1;
    }
    return 0;
  }

  // --- tables ---------------------------------------------------------------

  /** The rows of a table or the cells of a row, through whatever stands round them. */
  private inside(kids: readonly (XmlNode | string)[], name: 'w:tr' | 'w:tc', mute: Mute): { node: XmlNode; mute: Mute }[] {
    const out: { node: XmlNode; mute: Mute }[] = [];
    for (const kid of kids) {
      if (typeof kid === 'string') continue;
      if (kid.name === name) { out.push({ node: kid, mute }); continue; }
      const inner = this.through(kid, mute);
      if (inner !== null) out.push(...this.inside(inner.kids, name, inner.mute));
      else this.unknown(kid, mute);
    }
    return out;
  }

  private table(t: XmlNode, sink: Sink, place: Place, mute: Mute): void {
    const look = child(t, 'w:tblPr');
    const rows = this.inside(t.kids, 'w:tr', mute);
    const lines: string[][] = [];
    const only: Block[][] = [];
    rows.forEach((row, r) => {
      const props = child(row.node, 'w:trPr');
      // `w:hidden` hides the mark at a row's end, not the row.
      const rowMute: Mute = row.mute ?? (child(props, 'w:del') !== undefined ? 'deleted' : null);
      const cells = this.inside(row.node.kids, 'w:tc', rowMute);
      const line: string[] = Array<string>(span(child(props, 'w:gridBefore'), 0)).fill('');
      cells.forEach((cell, c) => {
        const own = child(cell.node, 'w:tcPr');
        // Merged into the cell above or before it: whatever still stands in it, that one is what is shown.
        const merged = [child(own, 'w:vMerge'), child(own, 'w:hMerge')].some((m) => m !== undefined && (m.attrs['w:val'] ?? 'continue') === 'continue');
        const cellMute: Mute = cell.mute ?? (child(own, 'w:cellDel') !== undefined ? 'deleted' : merged ? 'hidden' : null);
        const at = { row: r, rows: rows.length, column: c, columns: cells.length };
        const blocks = this.container(cell.node, this.styles.cell(look, own, at, place.cell.ground), true, cellMute, place.story);
        only.push(blocks);
        line.push(joined(blocks), ...Array<string>(span(child(own, 'w:gridSpan'), 1) - 1).fill(''));
      });
      if (rowMute === null && line.some((text) => text !== '')) lines.push(line);
    });
    if (lines.length === 0) return;
    // A table of one cell is a frame round a text.
    if (rows.length === 1 && only.length === 1) sink.blocks.push(...only[0]);
    else if (place.inTable) sink.blocks.push({ text: lines.map((l) => l.map((c) => unbroken(c, ' ')).join(' | ')).join('\n') });
    else sink.blocks.push({ text: table(lines) });
  }

  // --- a paragraph's text ---------------------------------------------------

  private inlines(kids: readonly (XmlNode | string)[], line: Line, mute: Mute, href?: string): void {
    for (const kid of kids) {
      if (typeof kid === 'string') continue;
      switch (kid.name) {
        case 'w:r': this.run(kid, line, mute, href); break;
        case 'w:hyperlink': {
          const to = this.relations.get(kid.attrs['r:id'] ?? '');
          this.inlines(kid.kids, line, mute, to?.outside ? webAddress(to.target) : href);
          break;
        }
        case 'm:oMathPara': {
          // Equations set apart, each on a line of its own.
          let ends = line.pieces[line.pieces.length - 1]?.text.endsWith('\n') ?? false;
          for (const each of elements(kid, 'm:oMath')) {
            // Each is put together by itself: the end of a line that grows is not asked for again at each of them.
            const own: Line = { ...line, pieces: [] };
            this.math(each, own, mute, href);
            const last = line.pieces[line.pieces.length - 1];
            if (last !== undefined && !ends && mute === null) push(line.pieces, { text: '\n' });
            for (const piece of own.pieces) push(line.pieces, piece);
            const end = own.pieces[own.pieces.length - 1]?.text;
            if (end) ends = end.endsWith('\n');
            else if (end === '') ends = line.pieces[line.pieces.length - 1].text.endsWith('\n');
            else if (last !== undefined && mute === null) ends = true;
          }
          if (mute === null && line.pieces.length > 0) push(line.pieces, { text: '\n' });
          break;
        }
        case 'w:fldSimple': this.inlines(kid.kids, line, mute, linkOf(kid.attrs['w:instr'] ?? '') ?? href); break;
        case 'w:subDoc': if (mute === null) this.tally.add('embedded'); break;
        default: {
          const inner = this.through(kid, mute);
          if (inner !== null) this.inlines(inner.kids, line, inner.mute, href);
          else if (kid.name.startsWith('m:')) this.math(kid, line, mute, href);
          else this.unknown(kid, mute);
        }
      }
    }
  }

  private run(r: XmlNode, line: Line, mute: Mute, href?: string): void {
    const props = child(r, 'w:rPr');
    const out = mute ?? (this.styles.unseen(props, line.styles, line.place.cell, line.props) ? 'hidden' : null);
    const look = {
      bold: !line.heading && this.styles.marked(props, 'w:b'),
      italic: this.styles.marked(props, 'w:i'),
      struck: this.styles.marked(props, 'w:strike') || this.styles.marked(props, 'w:dstrike'),
      href,
    };
    this.runKids(r.kids, line, out, look, this.styles.font(props));
  }

  private runKids(kids: readonly (XmlNode | string)[], line: Line, mute: Mute, look: Omit<Piece, 'text'>, font?: string): void {
    const { fields, stray } = line.place.story;
    const put = (text: string, out: Mute = mute): void => this.put(text, line, out, look);
    const putDrawn = (raw: string, by: string | undefined): void => {
      const { text, lost } = drawn(raw, by);
      if (mute === null) this.tally.add('symbols', lost);
      put(text);
    };
    for (const kid of kids) {
      if (typeof kid === 'string') continue;
      switch (kid.name) {
        case 'w:t': putDrawn(ownText(kid).replace(/[\t\r\n]+/g, ' '), font); break;
        case 'w:delText': put(ownText(kid), mute ?? 'deleted'); break;
        case 'w:tab': case 'w:ptab': put('\t'); break;
        case 'w:br': case 'w:cr': put('\n'); break;
        case 'w:noBreakHyphen': put('-'); break;
        case 'w:sym': {
          const code = parseInt(kid.attrs['w:char'] ?? '', 16);
          if (code >= 0x20 && code <= 0xfffd && (code < 0xd800 || code > 0xdfff)) putDrawn(String.fromCharCode(code), kid.attrs['w:font'] ?? font);
          break;
        }
        // A field's marks count wherever they stand: one begun in a hidden run still ends after it.
        case 'w:fldChar': {
          const type = kid.attrs['w:fldCharType'];
          const top = fields[fields.length - 1];
          if (stray.has(kid)) break;
          if (type === 'begin') fields.push({ code: true, inCode: codeOf(fields), instruction: '', href: top?.href });
          // Said twice, the second one changes nothing: a field's code is over with the first.
          else if (type === 'separate' && top?.code) { top.code = false; top.href = linkOf(top.instruction) ?? top.href; }
          else if (type === 'end') fields.pop();
          break;
        }
        case 'w:instrText': {
          const top = fields[fields.length - 1];
          if (top?.code) top.instruction += ownText(kid);
          break;
        }
        case 'w:footnoteReference': case 'w:endnoteReference': {
          const name = `${kid.name.slice(2, -9)} ${kid.attrs['w:id']}`;
          if (mute !== null || codeOf(fields) || !this.notes.has(name)) break;
          if (!this.called.has(name)) this.called.set(name, this.called.size + 1);
          push(line.pieces, { text: `[^${this.called.get(name)}]` });
          break;
        }
        case 'w:ruby': {
          // A word and how it is said, written small above it.
          const [base, above] = ['w:rubyBase', 'w:rt'].map((n) => child(kid, n)?.kids ?? []);
          this.inlines(base, line, mute, look.href);
          const aside: Line = { ...line, pieces: [] };
          this.inlines(above, aside, mute, look.href);
          if (aside.pieces.length === 0) break;
          put(' (');
          for (const piece of aside.pieces) push(line.pieces, piece);
          put(')');
          break;
        }
        case 'w:drawing': case 'w:pict': case 'w:object': this.drawing(kid, line, mute); break;
        default: {
          const inner = this.through(kid, mute);
          if (inner !== null) this.runKids(inner.kids, line, inner.mute, look, font);
          else this.unknown(kid, mute);
        }
      }
    }
  }

  private put(text: string, line: Line, mute: Mute, look: Omit<Piece, 'text'>): void {
    const { fields } = line.place.story;
    const out = mute ?? (codeOf(fields) ? 'hidden' : null);
    const words = /\S/.test(text);
    if (out !== null) {
      if (words) this.tally.skip(out);
      return;
    }
    if (words) this.tally.kept();
    push(line.pieces, { ...look, text, href: fields[fields.length - 1]?.href ?? look.href });
  }

  /** An equation on one line: `(a)/(b)`, `x^2`. */
  private math(node: XmlNode, line: Line, mute: Mute, href?: string): void {
    const put = (text: string): void => { if (mute === null) this.put(text, line, mute, {}); };
    /** A part of it with what stands round it; nothing at all when the part is empty. */
    const go = (name: string, before = '', after = ''): void => {
      const aside: Line = { ...line, pieces: [] };
      const part = child(node, `m:${name}`);
      if (part !== undefined) this.math(part, aside, mute, href);
      if (aside.pieces.length === 0) return;
      put(before);
      for (const piece of aside.pieces) push(line.pieces, piece);
      put(after);
    };
    const said = (name: string): string | undefined => child(child(node, `${node.name}Pr`), `m:${name}`)?.attrs['m:val'];
    switch (node.name) {
      case 'm:r': {
        const unseen = mute ?? (this.styles.unseen(child(node, 'w:rPr'), line.styles, line.place.cell, line.props) ? 'hidden' : null);
        for (const k of elements(node)) if (k.name === 'm:t' || k.name === 'w:t') this.put(ownText(k), line, unseen, {});
        return;
      }
      case 'm:f': go('num', '(', ')'); go('den', '/(', ')'); return;
      case 'm:sSup': go('e'); go('sup', '^'); return;
      case 'm:sSub': go('e'); go('sub', '_'); return;
      case 'm:sSubSup': go('e'); go('sub', '_'); go('sup', '^'); return;
      case 'm:rad': go('deg'); go('e', '√(', ')'); return;
      case 'm:d': put(said('begChr') ?? '('); this.maths(elements(node, 'm:e'), line, mute, href); put(said('endChr') ?? ')'); return;
      case 'm:nary': put(said('chr') ?? '∫'); go('sub', '_'); go('sup', '^'); go('e', ' '); return;
      case 'm:phant':
        if (['0', 'off', 'false'].includes(said('show') ?? '1')) { this.maths(elements(node, 'm:e'), line, mute ?? 'hidden', href); return; }
    }
    this.maths(elements(node), line, mute, href);
  }

  private maths(nodes: readonly XmlNode[], line: Line, mute: Mute, href?: string): void {
    for (const kid of nodes) {
      if (/^m:\w+Pr$/.test(kid.name)) continue;
      if (kid.name.startsWith('m:')) this.math(kid, line, mute, href);
      else this.inlines([kid], line, mute, href);
    }
  }

  // --- drawings -------------------------------------------------------------

  /** A drawing's text boxes come after the paragraph it stands in; its pictures and charts are counted. */
  private drawing(node: XmlNode, line: Line, mute: Mute, ground: Ground = line.place.cell.ground): void {
    const out: Mute = mute ?? (hiddenShape(node) || codeOf(line.place.story.fields) ? 'hidden' : null);
    const count = (what: 'pictures' | 'charts' | 'diagrams' | 'embedded'): void => { if (out === null) this.tally.add(what); };
    switch (node.name) {
      case 'w:object': count('embedded'); return;
      case 'pic:pic': case 'v:imagedata': count('pictures'); return;
      case 'c:chart': case 'cx:chart': count('charts'); return;
      case 'dgm:relIds': count('diagrams'); return;
      case 'w:txbxContent': {
        const blocks = this.container(node, { looks: [], ground }, line.place.inTable, out);
        line.boxes.push(...blocks);
        return;
      }
      case 'v:textpath': {
        const text = (node.attrs.string ?? '').replace(/\s+/g, ' ').trim();
        if (text === '') return;
        if (out !== null) this.tally.skip(out);
        else { this.tally.kept(); line.boxes.push({ text }); }
        return;
      }
      case 'a:t': this.unknown(node, out); return;
      case 'mc:AlternateContent':
        for (const kid of this.chosen(node)) if (typeof kid !== 'string') this.drawing(kid, line, out, ground);
        return;
    }
    const inner = shapeGround(node, ground);
    for (const kid of elements(node)) this.drawing(kid, line, out, inner);
  }
}

/** Whether what comes now is a field's code. */
const codeOf = (fields: readonly Field[]): boolean => {
  const top = fields[fields.length - 1];
  return top !== undefined && (top.code || top.inCode);
};

const squeeze = (text: string): string => text.replace(/\s+/g, '');

/** How many columns a cell takes, never more than a Word table can have. */
const span = (node: XmlNode | undefined, otherwise: number): number => Math.min(63, Math.max(otherwise, number(node?.attrs['w:val'], otherwise)));

const wordsOf = (node: XmlNode | undefined): string => (node === undefined ? '' : node.name === 'w:t' ? ownText(node) : elements(node).map(wordsOf).join(''));

/** A story, with the field marks in it that have no partner. */
function storyOf(root: XmlNode): Story {
  const stray = new Set<XmlNode>();
  const open: XmlNode[] = [];
  const walk = (node: XmlNode): void => {
    for (const kid of elements(node)) {
      if (kid.name === 'w:txbxContent') continue; // a story of its own
      if (kid.name !== 'w:fldChar') { walk(kid); continue; }
      const type = kid.attrs['w:fldCharType'];
      if (type === 'begin') open.push(kid);
      else if (type === 'end' && open.pop() === undefined) stray.add(kid);
    }
  };
  walk(root);
  for (const mark of open) stray.add(mark);
  return { fields: [], stray };
}

/** A file's lists: what stands before an item, and how the numbers run on. */
class Lists {
  private readonly missing: boolean;
  private readonly abstracts = new Map<string, Map<number, Level>>();
  private readonly nums = new Map<string, { list: string; starts: Map<number, number>; own: Map<number, Level> }>();
  private readonly counts = new Map<string, number[]>();
  private readonly begun = new Set<string>();
  private readonly byStyle = new Map<string, Map<string, number>>();

  constructor(root: XmlNode | null, private readonly styles: Styles) {
    this.missing = root === null;
    const links = new Map<string, string>();
    const all = elements(root ?? undefined, 'w:abstractNum');
    for (const a of all) {
      const style = child(a, 'w:styleLink')?.attrs['w:val'];
      if (style !== undefined) links.set(style, a.attrs['w:abstractNumId'] ?? '');
      this.abstracts.set(a.attrs['w:abstractNumId'] ?? '', new Map(elements(a, 'w:lvl').map((l) => [number(l.attrs['w:ilvl'], 0), levelOf(l)])));
    }
    // A list that takes its levels from a list style.
    for (const a of all) {
      const from = this.abstracts.get(links.get(child(a, 'w:numStyleLink')?.attrs['w:val'] ?? '') ?? '');
      if (from !== undefined) this.abstracts.set(a.attrs['w:abstractNumId'] ?? '', from);
    }
    for (const n of elements(root ?? undefined, 'w:num')) {
      const starts = new Map<number, number>();
      const own = new Map<number, Level>();
      for (const o of elements(n, 'w:lvlOverride')) {
        const at = number(o.attrs['w:ilvl'], 0);
        const start = child(o, 'w:startOverride')?.attrs['w:val'];
        const level = child(o, 'w:lvl');
        if (start !== undefined) starts.set(at, number(start, 1));
        if (level !== undefined) own.set(at, levelOf(level));
      }
      this.nums.set(n.attrs['w:numId'] ?? '', { list: child(n, 'w:abstractNumId')?.attrs['w:val'] ?? '', starts, own });
    }
  }

  /** The level each paragraph style stands for in a list, the first where two name one. */
  private ofStyle(list: string): ReadonlyMap<string, number> {
    let found = this.byStyle.get(list);
    if (found === undefined) {
      found = new Map();
      for (const [at, { style }] of this.abstracts.get(list) ?? []) if (style !== undefined && !found.has(style)) found.set(style, at);
      this.byStyle.set(list, found);
    }
    return found;
  }

  /** Counts a paragraph, when it is an item of a list, and says what stands before it. */
  item(props: XmlNode | undefined, chain: readonly XmlNode[], styleId: string | undefined): Item | null {
    const own = child(props, 'w:numPr', true);
    const ofStyle = this.styles.first(chain, 'w:pPr', 'w:numPr');
    const id = (child(own, 'w:numId') ?? child(ofStyle, 'w:numId'))?.attrs['w:val'];
    if (id === undefined || id === '0') return null;
    const num = this.nums.get(id);
    if (num === undefined && !this.missing) return null;
    const list = num?.list ?? '';
    const levels = this.abstracts.get(list);
    const said = (child(own, 'w:ilvl') ?? child(ofStyle, 'w:ilvl'))?.attrs['w:val'];
    const ofLevel = styleId === undefined ? undefined : this.ofStyle(list).get(styleId);
    const at = Math.min(8, said !== undefined ? number(said, 0) : ofLevel ?? 0);
    const level = num?.own.get(at) ?? levels?.get(at) ?? { format: 'decimal', start: 1, restarts: true, style: undefined };

    let counts = this.counts.get(list);
    if (counts === undefined) this.counts.set(list, counts = []);
    // Lists of one definition count on together, until one says where it starts.
    if (!this.begun.has(id)) {
      this.begun.add(id);
      for (const [l, start] of num?.starts ?? []) counts[l] = start - 1;
    }
    counts[at] = (counts[at] ?? level.start - 1) + 1;
    for (let deeper = at + 1; deeper < 9; deeper++) {
      if ((num?.own.get(deeper) ?? levels?.get(deeper))?.restarts !== false) delete counts[deeper];
    }
    if (level.format === 'none') return null;
    return { list: id, level: at, mark: level.format === 'bullet' ? '-' : `${counts[at]}.` };
  }
}

function levelOf(l: XmlNode): Level {
  const text = child(l, 'w:lvlText')?.attrs['w:val'];
  const format = child(l, 'w:numFmt')?.attrs['w:val'] ?? 'decimal';
  return {
    format: format !== 'bullet' && text === '' ? 'none' : format,
    start: number(child(l, 'w:start')?.attrs['w:val'], 0),
    restarts: child(l, 'w:lvlRestart')?.attrs['w:val'] !== '0',
    style: child(l, 'w:pStyle')?.attrs['w:val'],
  };
}
