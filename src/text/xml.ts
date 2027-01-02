/**
 * The XML of an office file as a tree, strictly: what is not well-formed is refused, and so is any document type
 * (`<!DOCTYPE`), which no office program writes and which is where an entity would be declared. Nothing is expanded
 * but XML's own five names and character numbers, and nothing is fetched.
 *
 * Names are told by their namespace, never by the prefix a file happens to use: each comes out under the one prefix of
 * `SPACES`, and a name of any other namespace as `?:name` (`??:name` for one of Microsoft's that is not listed), which
 * no reader looks for.
 *
 * Module-internal: not in the package's exports.
 */
import { Refused, work } from './refused';

export interface XmlNode {
  name: string;
  attrs: Readonly<Record<string, string>>;
  kids: (XmlNode | string)[];
}

/** The deepest nesting read, and the most elements of one part. A table in a table in a text box is some forty deep. */
export const XML_MAX_DEPTH = 256;
export const XML_MAX_NODES = 2_000_000;

const OPEN = 'http://schemas.openxmlformats.org/';
const STRICT = 'http://purl.oclc.org/ooxml/';
const MS = 'http://schemas.microsoft.com/office/';

/** Each namespace a reader knows, and its prefix here. The ones Word understands are all in it: see `mc:Choice` below. */
const SPACES = new Map<string, string>([
  ['http://www.w3.org/XML/1998/namespace', 'xml'],
  [`${OPEN}package/2006/relationships`, 'rel'],
  [`${OPEN}markup-compatibility/2006`, 'mc'],
  [`${OPEN}officeDocument/2006/customXml`, 'ds'], [`${STRICT}officeDocument/customXml`, 'ds'],
  [`${OPEN}officeDocument/2006/relationships`, 'r'], [`${STRICT}officeDocument/relationships`, 'r'],
  [`${OPEN}officeDocument/2006/math`, 'm'], [`${STRICT}officeDocument/math`, 'm'],
  [`${OPEN}wordprocessingml/2006/main`, 'w'], [`${STRICT}wordprocessingml/main`, 'w'],
  [`${OPEN}drawingml/2006/main`, 'a'], [`${STRICT}drawingml/main`, 'a'],
  [`${OPEN}drawingml/2006/picture`, 'pic'], [`${STRICT}drawingml/picture`, 'pic'],
  [`${OPEN}drawingml/2006/chart`, 'c'], [`${STRICT}drawingml/chart`, 'c'],
  [`${OPEN}drawingml/2006/diagram`, 'dgm'], [`${STRICT}drawingml/diagram`, 'dgm'],
  [`${OPEN}drawingml/2006/wordprocessingDrawing`, 'wp'], [`${STRICT}drawingml/wordprocessingDrawing`, 'wp'],
  ['urn:schemas-microsoft-com:vml', 'v'],
  ['urn:schemas-microsoft-com:office:office', 'o'],
  ['urn:schemas-microsoft-com:office:word', 'w10'],
  [`${MS}word/2006/wordml`, 'wne'],
  [`${MS}word/2010/wordml`, 'w14'],
  [`${MS}word/2012/wordml`, 'w15'],
  [`${MS}word/2018/wordml`, 'w16'],
  [`${MS}word/2016/wordml/cid`, 'w16cid'],
  [`${MS}word/2018/wordml/cex`, 'w16cex'],
  [`${MS}word/2015/wordml/symex`, 'w16se'],
  [`${MS}word/2020/wordml/sdtdatahash`, 'w16sdtdh'],
  [`${MS}word/2023/wordml/word16du`, 'w16du'],
  [`${MS}word/2024/wordml/sdtformatlock`, 'w16sdtfl'],
  [`${MS}word/2010/wordprocessingDrawing`, 'wp14'],
  [`${MS}word/2010/wordprocessingShape`, 'wps'],
  [`${MS}word/2010/wordprocessingGroup`, 'wpg'],
  [`${MS}word/2010/wordprocessingCanvas`, 'wpc'],
  [`${MS}word/2010/wordprocessingInk`, 'wpi'],
  [`${OPEN}spreadsheetml/2006/main`, 's'], [`${STRICT}spreadsheetml/main`, 's'],
  [`${OPEN}drawingml/2006/spreadsheetDrawing`, 'xdr'], [`${STRICT}drawingml/spreadsheetDrawing`, 'xdr'],
  [`${MS}spreadsheetml/2009/9/main`, 'x14'],
  [`${MS}excel/2006/main`, 'xm'],
  [`${MS}spreadsheetml/2018/threadedcomments`, 'tc'],
  ...[['office', 'office'], ['style', 'style'], ['text', 'text'], ['table', 'table'], ['drawing', 'draw'], ['dr3d', 'dr3d'], ['presentation', 'presentation'],
    ['xsl-fo-compatible', 'fo'], ['svg-compatible', 'svg'], ['form', 'form'], ['datastyle', 'number']].map(([name, prefix]): [string, string] => [`urn:oasis:names:tc:opendocument:xmlns:${name}:1.0`, prefix]),
  ['urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0', 'loext'],
  ['urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0', 'calcext'],
  ['http://www.w3.org/1999/xlink', 'xlink'],
  [`${MS}drawing/2010/main`, 'a14'],
  [`${MS}drawing/2016/ink`, 'aink'],
  [`${MS}drawing/2017/model3d`, 'am3d'],
  [`${MS}drawing/2014/chartex`, 'cx'],
  [`${MS}drawing/2015/9/8/chartex`, 'cx'],
  [`${MS}drawing/2015/10/21/chartex`, 'cx'],
  ...['9', '10', '11', '12', '13', '14'].map((day): [string, string] => [`${MS}drawing/2016/5/${day}/chartex`, 'cx']),
]);

const broken = (why: string): never => { throw new Refused('damaged', why); };

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function unescape(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&([^;&]{0,12});?/g, (whole, name: string) => {
    const named = whole.endsWith(';') && Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : undefined;
    if (named !== undefined) return named;
    const digits = /^#(?:x([0-9a-fA-F]{1,6})|([0-9]{1,7}))$/.exec(name);
    const code = digits === null ? -1 : digits[1] !== undefined ? parseInt(digits[1], 16) : Number(digits[2]);
    // The characters XML allows: no other control character, no half of a pair.
    const allowed = code === 9 || code === 10 || code === 13 || (code >= 0x20 && code < 0xd800) || (code >= 0xe000 && code <= 0x10ffff);
    return whole.endsWith(';') && allowed ? String.fromCodePoint(code) : broken('an entity it does not declare');
  });
}

/** The text of an XML part. UTF-8, or UTF-16 with its mark: what these formats allow. */
function decode(data: Uint8Array): string {
  const utf16 = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : null;
  let text: string;
  try {
    text = new TextDecoder(utf16 ?? 'utf-8', { fatal: true }).decode(data);
  } catch {
    return broken('a part in another encoding than it may have');
  }
  const said = /^<\?xml[^>]{0,200}?\sencoding\s*=\s*["']([^"']*)/.exec(text)?.[1].toLowerCase();
  if (said !== undefined && !(utf16 === null ? ['utf-8', 'utf8', 'us-ascii'] : ['utf-16', 'utf-16le', 'utf-16be']).includes(said)) {
    broken('a part that says another encoding than it has');
  }
  return text;
}

const NO_ATTRS: Readonly<Record<string, string>> = Object.freeze(Object.create(null));
const TAG = /<([^\s/>"'=<]+)/y;
const ATTR = /\s+([^\s/>"'=<]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const TAG_END = /\s*(\/?)>/y;

/** The prefixes an element declares, and those of the elements round it: nothing is copied from one to the next. */
interface Scope {
  own: ReadonlyMap<string, string>;
  outer: Scope | null;
}

/** What a prefix stands for where an element is: as the nearest one round it that declares it says. */
function meant(scope: Scope, prefix: string): string | undefined {
  for (let at: Scope | null = scope; at !== null; at = at.outer) {
    const space = at.own.get(prefix);
    if (space !== undefined) return space;
  }
  return undefined;
}

/** The root element of a part. */
export function parseXml(data: Uint8Array): XmlNode {
  const text = decode(data);
  const at = (re: RegExp, i: number): RegExpExecArray | null => { re.lastIndex = i; return re.exec(text); };
  const stack: { node: XmlNode; raw: string; scope: Scope }[] = [];
  let scope: Scope = { own: new Map([['xml', 'xml'], ['', '']]), outer: null };
  let root: XmlNode | null = null;
  let count = 0;

  const spelled = (raw: string, isAttr: boolean): string => {
    const colon = raw.indexOf(':');
    if (colon < 0 && isAttr) return raw;
    const prefix = colon < 0 ? '' : raw.slice(0, colon);
    const space = meant(scope, prefix) ?? broken(`the prefix ${prefix} is not declared`);
    return space === '' ? raw.slice(colon + 1) : `${space}:${raw.slice(colon + 1)}`;
  };
  const add = (what: string): void => {
    if (what === '') return;
    if (stack.length > 0) stack[stack.length - 1].node.kids.push(what);
    else if (/[^\s\uFEFF]/.test(what)) broken('text outside its root');
  };

  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('<', i);
    if (open < 0) { add(unescape(text.slice(i))); break; }
    if (open > i) add(unescape(text.slice(i, open)));
    i = open;
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      i = end < 0 ? broken('a comment with no end') : end + 3;
    } else if (text.startsWith('<![CDATA[', i)) {
      const end = text.indexOf(']]>', i + 9);
      if (end < 0) broken('a CDATA section with no end');
      add(text.slice(i + 9, end));
      i = end + 3;
    } else if (text.startsWith('<?', i)) {
      const end = text.indexOf('?>', i + 2);
      i = end < 0 ? broken('an instruction with no end') : end + 2;
    } else if (text.startsWith('<!', i)) {
      broken('a document type, where entities are declared');
    } else if (text.startsWith('</', i)) {
      const end = text.indexOf('>', i);
      const top = stack.pop();
      if (end < 0 || top === undefined || text.slice(i + 2, end).trimEnd() !== top.raw) broken('a tag closed that is not open');
      scope = top!.scope;
      i = end + 1;
    } else {
      const tag = at(TAG, i) ?? broken('a < that opens no tag');
      i += tag[0].length;
      const outer = scope;
      const raws: [string, string][] = [];
      let own: Map<string, string> | null = null;
      for (let m = at(ATTR, i); m !== null; m = at(ATTR, i)) {
        i += m[0].length;
        const value = unescape((m[2] ?? m[3]).replace(/[\t\r\n]/g, ' '));
        if (m[1] === 'xmlns' || m[1].startsWith('xmlns:')) {
          own ??= new Map();
          own.set(m[1].slice(6), value === '' ? '' : SPACES.get(value) ?? (value.startsWith(MS) ? '??' : '?'));
        } else {
          raws.push([m[1], value]);
        }
      }
      const close = at(TAG_END, i) ?? broken('a tag with no end');
      i += close[0].length;
      if (own !== null) scope = { own, outer };
      const node: XmlNode = { name: spelled(tag[1], false), attrs: NO_ATTRS, kids: [] };
      if (raws.length > 0) {
        const attrs: Record<string, string> = Object.create(null);
        for (const [raw, value] of raws) {
          const name = spelled(raw, true);
          if (name in attrs && !name.startsWith('?')) broken(`the attribute ${name} twice`);
          attrs[name] = value;
        }
        // The prefixes an alternative asks for, as names of `SPACES`: only here is it known what they stand for.
        if (node.name === 'mc:Choice' && attrs.Requires !== undefined) {
          attrs.Requires = attrs.Requires.split(/\s+/).filter(Boolean).map((p) => meant(scope, p) ?? '?').join(' ');
        }
        node.attrs = attrs;
      }
      if (++count > XML_MAX_NODES) throw new Refused('too_large', 'more elements than are read');
      if (stack.length > 0) stack[stack.length - 1].node.kids.push(node);
      else if (root !== null) broken('a second root');
      else root = node;
      if (close[1] === '/') scope = outer;
      else if (stack.push({ node, raw: tag[1], scope: outer }) > XML_MAX_DEPTH) broken('nested deeper than is read');
    }
  }
  if (stack.length > 0 || root === null) return broken('a part cut short');
  return root;
}

/** The first child of this name; the last one with `last`, which is the one Word obeys where a mark stands twice. */
export function child(node: XmlNode | undefined, name: string, last = false): XmlNode | undefined {
  const kids = node?.kids ?? [];
  let at = last ? kids.length - 1 : 0;
  const step = last ? -1 : 1;
  let found: XmlNode | undefined;
  let steps = 2;
  for (; found === undefined && at >= 0 && at < kids.length; at += step, steps++) {
    const kid = kids[at];
    if (typeof kid !== 'string' && kid.name === name) found = kid;
  }
  work(steps);
  return found;
}

/** The children that are elements; only those of one name when it is given. */
export function elements(node: XmlNode | undefined, name?: string): XmlNode[] {
  work(node?.kids.length ?? 0);
  return (node?.kids ?? []).filter((k): k is XmlNode => typeof k !== 'string' && (name === undefined || k.name === name));
}

/** The text right inside an element. */
export function ownText(node: XmlNode): string {
  return node.kids.filter((k): k is string => typeof k === 'string').join('');
}

/** Whether `test` holds for the element or anything in it. */
export function some(node: XmlNode, test: (n: XmlNode) => boolean): boolean {
  work(1);
  return test(node) || node.kids.some((k) => typeof k !== 'string' && some(k, test));
}
