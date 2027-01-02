/**
 * How a Word file's text looks, as far as it decides what a person sees of it: its styles, and whether a run is hidden
 * or drawn so that nobody can read it. Module-internal: not in the package's exports.
 */
import { hex, lostOn, TINY_POINTS, WHITE, type Ground, type Rgb } from './look';
import { work } from './refused';
import { child, elements, some, type XmlNode } from './xml';

/** A switch such as `<w:b/>`: on, off, or not said. Said twice, the last one counts, as in Word. */
export function flag(props: XmlNode | undefined, name: string): boolean | undefined {
  const mark = child(props, name, true);
  return mark === undefined ? undefined : !['0', 'false', 'off'].includes(mark.attrs['w:val'] ?? '1');
}

const value = (props: XmlNode | undefined, name: string): string | undefined => child(props, name, true)?.attrs['w:val'];

const HIGHLIGHT: Readonly<Record<string, Rgb>> = {
  black: [0, 0, 0], blue: [0, 0, 255], cyan: [0, 255, 255], green: [0, 255, 0], magenta: [255, 0, 255], red: [255, 0, 0],
  yellow: [255, 255, 0], white: WHITE, darkBlue: [0, 0, 128], darkCyan: [0, 128, 128], darkGreen: [0, 128, 0],
  darkMagenta: [128, 0, 128], darkRed: [128, 0, 0], darkYellow: [128, 128, 0], darkGray: [128, 128, 128], lightGray: [192, 192, 192],
};

/** The colour of a `w:shd`: undefined when it has none, null when it cannot be told. */
function shade(shd: XmlNode | undefined): Rgb | null | undefined {
  if (shd === undefined) return undefined;
  const pattern = shd.attrs['w:val'] ?? 'clear';
  const fill = hex(shd.attrs['w:fill']);
  if (pattern === 'nil') return undefined;
  if (pattern === 'solid') return hex(shd.attrs['w:color']) ?? [0, 0, 0];
  if (pattern !== 'clear' || (fill === undefined && shd.attrs['w:themeFill'] !== undefined)) return null;
  return fill;
}

/** A text's own colour: undefined when nothing says one, null for Word's automatic one, which it always sets off. */
function ink(props: XmlNode): Rgb | null | undefined {
  const fill = child(child(props, 'w14:textFill'), 'w14:solidFill');
  const drawn = hex(child(fill, 'w14:srgbClr')?.attrs['w14:val']);
  if (drawn !== undefined) return drawn;
  const color = child(props, 'w:color', true);
  if (color === undefined) return undefined;
  const theme = color.attrs['w:themeColor'];
  if ((theme === 'background1' || theme === 'light1') && color.attrs['w:themeShade'] === undefined && color.attrs['w:themeTint'] === undefined) return WHITE;
  return hex(color.attrs['w:val']) ?? null;
}

/** Drawn with no fill, or one that lets everything through, and with no outline either. */
function clear(props: XmlNode): boolean | undefined {
  const fill = child(props, 'w14:textFill');
  if (fill === undefined) return undefined;
  const through = some(fill, (n) => n.name === 'w14:alpha' && Number(n.attrs['w14:val']) >= 95_000);
  const outline = child(props, 'w14:textOutline');
  return (child(fill, 'w14:noFill') !== undefined || through) && (outline === undefined || child(outline, 'w14:noFill') !== undefined);
}

/** In half-points, as Word counts. And at most this much of a letter's width. */
const TINY = 2 * TINY_POINTS;
const NARROW = 10;

/** The most styles one may be based on, one after the other: many times what Word allows. */
const CHAIN_MAX = 100;

interface Style {
  type: string;
  based: string | undefined;
  node: XmlNode;
}

/** What a table's style says of one cell: the parts of it that reach there, the nearest first. */
export interface CellLook {
  looks: readonly XmlNode[];
  ground: Ground;
}

export class Styles {
  private readonly byId = new Map<string, Style>();
  private readonly defaults = new Map<string, string>();
  private readonly chains = new Map<string, readonly XmlNode[]>();
  private readonly runs = new WeakMap<readonly XmlNode[], readonly XmlNode[]>();
  private readonly base: XmlNode | undefined;

  constructor(root: XmlNode | null) {
    this.base = child(child(child(root ?? undefined, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr');
    for (const node of elements(root ?? undefined, 'w:style')) {
      const id = node.attrs['w:styleId'];
      const type = node.attrs['w:type'] ?? 'paragraph';
      if (id === undefined) continue;
      this.byId.set(id, { type, based: value(node, 'w:basedOn'), node });
      if (/^(?:1|true|on)$/.test(node.attrs['w:default'] ?? '')) this.defaults.set(type, id);
    }
  }

  /** A style and each one it is based on, itself first. A name nothing defines is the default of its type, as in Word. */
  chain(type: 'paragraph' | 'character' | 'table', id: string | undefined): readonly XmlNode[] {
    const known = id !== undefined && this.byId.get(id)?.type === type ? id : this.defaults.get(type);
    if (known === undefined) return [];
    const name = `${type} ${known}`;
    let chain = this.chains.get(name);
    if (chain === undefined) {
      const ids = new Set<string>();
      for (let at: string | undefined = known; at !== undefined && ids.size < CHAIN_MAX && !ids.has(at) && this.byId.has(at); at = this.byId.get(at)!.based) ids.add(at);
      chain = [...ids].map((i) => this.byId.get(i)!.node);
      this.chains.set(name, chain);
    }
    return chain;
  }

  /** What each style of a chain says of a run, where it says anything: asked for at every run, so kept. */
  private ofRuns(chain: readonly XmlNode[]): readonly XmlNode[] {
    let found = this.runs.get(chain);
    if (found === undefined) this.runs.set(chain, found = chain.map((s) => child(s, 'w:rPr')).filter(isNode));
    return found;
  }

  /** What a style chain says first under `name` (`w:pPr`, then a child of it). */
  first(chain: readonly XmlNode[], props: 'w:pPr' | 'w:rPr', name: string): XmlNode | undefined {
    for (const style of chain) {
      const found = child(child(style, props), name, true);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** A mark such as bold, as the run itself or its character style says. What a whole paragraph's style says is its look, no stress. */
  marked(run: XmlNode | undefined, name: string): boolean {
    const own = flag(run, name);
    if (own !== undefined) return own;
    for (const props of this.ofRuns(this.chain('character', value(run, 'w:rStyle')))) {
      const said = flag(props, name);
      if (said !== undefined) return said;
    }
    return false;
  }

  /** The font of a run's plain letters, where the run or its character style names one. */
  font(run: XmlNode | undefined): string | undefined {
    const props = [run, ...this.ofRuns(this.chain('character', value(run, 'w:rStyle')))];
    return props.map((p) => child(p, 'w:rFonts')?.attrs['w:ascii']).find((f) => f !== undefined);
  }

  /**
   * Whether a person who opens the file sees nothing of a run: it is marked hidden, by itself or by any style that
   * reaches it, or it is drawn without colour, in the colour of what lies behind it, or too small to read.
   */
  unseen(run: XmlNode | undefined, paragraph: readonly XmlNode[], cell: CellLook, behind: XmlNode | undefined): boolean {
    const own = run === undefined ? [] : [run];
    const ofStyle = this.ofRuns(this.chain('character', value(run, 'w:rStyle')));
    const ofParagraph = this.ofRuns(paragraph);
    const base = this.base === undefined ? [] : [this.base];
    const levels = [own, ofStyle, ofParagraph, cell.looks, base];
    const said = <T>(of: (props: XmlNode) => T | undefined, over = levels): T | undefined => {
      for (const level of over) for (const props of level) { const v = of(props); if (v !== undefined) return v; }
      return undefined;
    };

    // Where a paragraph's style and a run's both hide, Word shows the run again. What one program may hide stays out.
    const hides = (props: XmlNode): boolean | undefined => flag(props, 'w:vanish');
    const direct = said(hides, [own]);
    if (direct ?? [ofStyle, ofParagraph, base].some((level) => said(hides, [level]) === true)) return true;
    if (direct === undefined && cell.looks.some((l) => hides(l) === true)) return true;

    const number = (name: string) => (props: XmlNode): number | undefined => {
      const v = value(props, name);
      return v === undefined || !/^\d+(?:\.\d+)?(?:pt|%)?$/.test(v) ? undefined : parseFloat(v) * (v.endsWith('pt') ? 2 : 1);
    };
    if ((said(number('w:sz')) ?? 20) <= TINY || (said(number('w:w')) ?? 100) <= NARROW || said(clear)) return true;

    // A colour a table's style gives counts for the cells it may reach, each one: which wins is Word's own reckoning.
    const color = said(ink, [own, ofStyle, ofParagraph]);
    const inks = color !== undefined ? [color] : [...cell.looks.map(ink), said(ink, [base])].filter((c) => c !== undefined);
    if (!inks.some((c) => c !== null)) return false;
    const ground = this.ground([own, ofStyle], ofParagraph, paragraph, behind, cell.ground);
    return inks.some((c) => c !== null && c !== undefined && lostOn(c, ground));
  }

  /** What lies right behind a run: its highlighting, its shading, its paragraph's, or what its cell or page has. */
  private ground(run: readonly (readonly XmlNode[])[], ofParagraph: readonly XmlNode[], paragraph: readonly XmlNode[], behind: XmlNode | undefined, outer: Ground): Ground {
    for (const props of [...run.flat(), ...ofParagraph]) {
      const pen = value(props, 'w:highlight');
      if (pen !== undefined && pen !== 'none') return HIGHLIGHT[pen] === undefined ? null : [HIGHLIGHT[pen]];
      const shd = shade(child(props, 'w:shd', true));
      if (shd !== undefined) return shd === null ? null : [shd];
    }
    for (const props of [behind, ...paragraph.map((s) => child(s, 'w:pPr'))]) {
      const shd = shade(child(props, 'w:shd', true));
      if (shd !== undefined) return shd === null ? null : [shd];
    }
    return outer;
  }

  /**
   * How a cell looks by its own shading and its table's. Where the table's style shades some rows or columns, each
   * shade that may lie there counts: text is called unseen only when it would be on every one of them.
   */
  cell(table: XmlNode | undefined, props: XmlNode | undefined, at: { row: number; rows: number; column: number; columns: number }, outer: Ground): CellLook {
    const chain = this.chain('table', value(table, 'w:tblStyle'));
    const look = child(table, 'w:tblLook')?.attrs ?? {};
    const bits = parseInt(look['w:val'] ?? '', 16) || 0;
    const on = (name: string, bit: number): boolean => (look[name] === undefined ? (bits & bit) !== 0 : /^(?:1|true|on)$/.test(look[name]));
    const first = { row: at.row === 0 && on('w:firstRow', 0x20), column: at.column === 0 && on('w:firstColumn', 0x80) };
    const last = { row: at.row === at.rows - 1 && on('w:lastRow', 0x40), column: at.column === at.columns - 1 && on('w:lastColumn', 0x100) };
    const reaches = (type: string | undefined): boolean => {
      switch (type) {
        case 'firstRow': return first.row;
        case 'lastRow': return last.row;
        case 'firstCol': return first.column;
        case 'lastCol': return last.column;
        case 'nwCell': return first.row && first.column;
        case 'neCell': return first.row && last.column;
        case 'swCell': return last.row && first.column;
        case 'seCell': return last.row && last.column;
        case 'band1Horz': case 'band2Horz': return !on('w:noHBand', 0x200);
        case 'band1Vert': case 'band2Vert': return !on('w:noVBand', 0x400);
        default: return true;
      }
    };
    const reaching = chain.flatMap((style) => [...elements(style, 'w:tblStylePr').filter((p) => reaches(p.attrs['w:type'])), style]);
    work(20 * reaching.length); // each is looked through several times: what its parts say, and of what
    const looks = reaching.map((part) => child(part, 'w:rPr')).filter(isNode);
    const own = shade(child(props, 'w:shd', true));
    if (own !== undefined) return { looks, ground: own === null ? null : [own] };
    const shades = [...reaching.flatMap((part) => [child(part, 'w:tcPr'), child(part, 'w:tblPr')]), table].map((p) => shade(child(p, 'w:shd', true)));
    if (shades.includes(null)) return { looks, ground: null };
    const known = shades.filter((s): s is Rgb => s !== undefined && s !== null);
    return { looks, ground: known.length > 0 ? known : outer };
  }
}

/** The fonts that draw a picture where a letter stands. */
const PICTURE_FONT = /^(?:wingdings(?: [23])?|webdings|zapf ?dingbats|marlett|mt extra)$/i;

/** What the font Symbol draws for the letters A to Z and a to z, and for its commonest signs. */
const SYMBOL_LETTERS = 'ΑΒΧ∆ΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ[∴]⊥_ αβχδεφγηιϕκλμνοπθρστυϖωξψζ{|}∼';
const SYMBOL_SIGNS: Readonly<Record<number, string>> = {
  0x22: '∀', 0x24: '∃', 0x40: '≅', 0xa3: '≤', 0xa5: '∞', 0xab: '↔', 0xac: '←', 0xad: '↑', 0xae: '→', 0xaf: '↓', 0xb0: '°', 0xb1: '±',
  0xb3: '≥', 0xb4: '×', 0xb7: '•', 0xb8: '÷', 0xb9: '≠', 0xbb: '≈', 0xc6: '∅', 0xce: '∈', 0xde: '⇒',
};

/** A text as its font draws it, and how many of its characters mean nothing without that font. */
export function drawn(text: string, font: string | undefined): { text: string; lost: number } {
  const symbol = /^symbol$/i.test(font ?? '');
  const picture = PICTURE_FONT.test(font ?? '');
  if (!symbol && !picture && !/[\uE000-\uF8FF]/.test(text)) return { text, lost: 0 };
  let lost = 0;
  const out = text.replace(/[^\s]/gu, (c) => {
    const code = c.codePointAt(0)!;
    const own = code >= 0xe000 && code <= 0xf8ff;
    if (!own && (code > 0xff || !(symbol || picture))) return c;
    const at = own ? code - 0xf000 : code;
    const sign = !symbol ? undefined : SYMBOL_SIGNS[at] ?? (at >= 0x41 && at <= 0x7e ? SYMBOL_LETTERS[at - 0x41] : at > 0x20 && at < 0x40 ? String.fromCharCode(at) : undefined);
    if (sign === undefined) lost++;
    return sign ?? '';
  });
  return { text: out, lost };
}

const isNode = (n: XmlNode | undefined): n is XmlNode => n !== undefined;

/** The ground a shape gives the text in it: its fill, or what lies behind it when it has none. */
export function shapeGround(shape: XmlNode, outer: Ground): Ground {
  const props = child(shape, 'wps:spPr');
  if (props !== undefined) {
    if (child(props, 'a:noFill') !== undefined) return outer;
    const fill = child(props, 'a:solidFill');
    const color = hex(child(fill, 'a:srgbClr')?.attrs.val);
    if (color !== undefined) return [color];
    const scheme = child(fill, 'a:schemeClr');
    if (scheme !== undefined && /^(?:bg1|lt1)$/.test(scheme.attrs.val ?? '') && scheme.kids.length === 0) return [WHITE];
    const filled = elements(props).some((k) => /^a:.*Fill$/.test(k.name)) || child(shape, 'wps:style') !== undefined;
    return filled ? null : outer;
  }
  if (!shape.name.startsWith('v:')) return outer;
  if (/^f/i.test(shape.attrs.filled ?? '')) return outer;
  if (child(shape, 'v:fill') !== undefined) return null;
  const color = (shape.attrs.fillcolor ?? 'white').split(' ', 1)[0];
  return color === 'white' || color === 'window' ? [WHITE] : hex(color) === undefined ? null : [hex(color)!];
}

/** Whether a drawing or a shape is marked as not shown. */
export function hiddenShape(node: XmlNode): boolean {
  const yes = (v: string | undefined): boolean => v === '1' || v === 'true';
  if (yes(node.attrs.hidden) || /visibility\s*:\s*hidden|display\s*:\s*none|mso-hide\s*:\s*all/i.test(node.attrs.style ?? '')) return true;
  return elements(node).some((k) => /:(?:docPr|cNvPr)$/.test(k.name) && yes(k.attrs.hidden));
}
