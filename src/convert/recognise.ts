/**
 * Which app's export is this file? Told by what is in it, never by its name or its ending: somebody drops what they
 * have, and the tool says what it is before it opens anything. The rules came from Atlas, which reads them on real
 * exports of each app; the Python package's `onlyworlds.bring.recognise` answers the same, and one list of cases
 * (`export-files.cases.json`) holds both.
 *
 * It looks and changes nothing: no zip is unpacked but for a few small members, no gzip past its beginning, and no
 * request is made.
 */
import { Inflate, unzipSync } from 'fflate';

/** The apps whose export is known here, each with a converter in the Python package. */
export type OwExportApp = 'kanka' | 'worldanvil' | 'legendkeeper' | 'campfire' | 'notion' | 'cartovox';

/** What a file is. A page says it in its own words: these are for a program. */
export type OwExportReading =
  /** An app's export, in the format its converter reads. */
  | { kind: 'export'; app: OwExportApp }
  /** An app's export, or a page of it, that no converter reads: `found` is the format it is in, `choose` the one to export. */
  | { kind: 'wrong-format'; app: OwExportApp; found: string; choose: string }
  /** Somebody's own text: plain or Markdown (`text`, a web page and a zip of them too), a document (`word`), or a `pdf`. */
  | { kind: 'notes'; in: 'text' | 'word' | 'pdf' }
  /** A zip that holds a `world.json`: a world file, or a world's folder zipped. Whether it is whole is its reader's to say. */
  | { kind: 'world' }
  /** Nothing in it; a zip with nothing in it too. */
  | { kind: 'empty' }
  /** A zip or a gzip that cannot be unpacked: cut short, most often. */
  | { kind: 'damaged' }
  /** Nothing here knows it. That says nothing against the file. */
  | { kind: 'unknown' };

const UNKNOWN: OwExportReading = { kind: 'unknown' };
const notes = (where: 'text' | 'word' | 'pdf'): OwExportReading => ({ kind: 'notes', in: where });
const from = (app: OwExportApp): OwExportReading => ({ kind: 'export', app });
const other = (app: OwExportApp, found: string, choose: string): OwExportReading => ({ kind: 'wrong-format', app, found, choose });

/** How much of a text is looked at; where a web page says what it is (scripts can stand before its title). */
const HEAD = 4 * 1024 * 1024;
const PAGE_HEAD = 20_000;
/** How many of a zip's pages are looked into, and the largest. */
const PAGES = 40;
const MEMBER = 1024 * 1024;
/** How much of a gzip goes in at a time. One byte can stand for 1,032, so what comes out never runs far past `HEAD`. */
const PIECE = 4096;

const JSON_START = /^(?:\{|\[\s{0,20}[{"])/;
/** JSON somebody broke, or an AI's answer round a piece of it: no notes, and no export either. */
const JSON_IN_IT = /"\s{0,20}:|(?:```|~~~)(?:json)?\s{0,20}[[{]/i;
const CAMPFIRE = /<meta[^>]{0,200}content="Campfire\b/i;
const WORLD_ANVIL = /<title>[^<]{0,300}\|\s{0,20}World Anvil\s{0,20}</i;
/** Who made a Word file, as Campfire's own says it. A title or another author may hold the word and be anybody's. */
const CAMPFIRE_WORD = /<dc:creator(?:\s[^>]{0,200})?>\s{0,20}Campfire Technology LLC\s{0,20}<\/dc:creator>/;
const SAVED_PAGE = /^(?:from:|mime-version:|snapshot-content-location:)/i;
const NOTION_NAME = / [0-9a-f]{32}(?:_all)?\.(md|csv|html)$/i;
const NOTION_PART = /(?:^|\/)ExportBlock-[^/]*\.zip$/i;
const WRITTEN = /\.(?:(md|markdown|txt)|docx?|odt|rtf)$/i;

/** Which app's export a file is, by its bytes. Never throws for what is in the file. */
export function recogniseExport(data: Uint8Array): OwExportReading {
  if (!(data instanceof Uint8Array)) throw new TypeError('recogniseExport: data is the file\'s bytes, a Uint8Array.');
  const starts = (...bytes: number[]): boolean => bytes.every((b, i) => data[i] === b);
  if (starts(0x50, 0x4b, 3, 4) || starts(0x50, 0x4b, 5, 6)) return ofZip(data);
  if (starts(0x1f, 0x8b)) return ofGzip(data);
  if (starts(0x25, 0x50, 0x44, 0x46)) return notes('pdf');
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return notes('word'); // Word before 2007
  let text: string;
  try {
    // A cut can fall inside a character: `stream` leaves that one out instead of calling the text broken.
    text = new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, HEAD), { stream: data.length > HEAD });
  } catch {
    return UNKNOWN;
  }
  return /^[\0\s]*$/.test(text) ? { kind: 'empty' } : recogniseExportText(text);
}

/** The same of a text somebody pasted, or one already read. */
export function recogniseExportText(whole: string): OwExportReading {
  const text = whole.replace(/^\uFEFF/, '').trimStart();
  if (text === '') return { kind: 'empty' };
  if (text.includes('\0')) return UNKNOWN;
  if (text.startsWith('%PDF')) return notes('pdf');
  if (text.startsWith('{\\rtf')) return notes('word');
  if (JSON_START.test(text)) return isLegendKeeper(text) ? from('legendkeeper') : UNKNOWN;
  if (text.startsWith('<')) {
    const head = text.slice(0, PAGE_HEAD);
    if (CAMPFIRE.test(head) || text.includes('class="export-item')) return from('campfire');
    if (text.includes('World Codex') || text.includes('article-print-container')) return from('worldanvil');
    // A page of the site, and not the one its export opens.
    return WORLD_ANVIL.test(head) ? other('worldanvil', 'page', 'html') : notes('text');
  }
  // A browser's "web page, single file": the page is in it, in pieces no converter puts together.
  if (SAVED_PAGE.test(text)) return text.includes('worldanvil.com') ? other('worldanvil', 'mhtml', 'html') : notes('text');
  return JSON_IN_IT.test(text) ? UNKNOWN : notes('text');
}

/** LegendKeeper's JSON, told by two of its keys; both stand in its first hundred characters. */
function isLegendKeeper(json: string): boolean {
  const text = json.replace(/^\uFEFF/, '').trimStart();
  return JSON_START.test(text) && /"exportId"\s{0,20}:/.test(text) && /"resources"\s{0,20}:/.test(text);
}

/** Where a gzip's packed bytes begin, past its header (RFC 1952); -1 when it has none, or is packed another way. */
function gzipBody(data: Uint8Array): number {
  const flags = data[3];
  if (data[2] !== 8) return -1;
  let at = 10;
  if (flags & 4) at += 2 + data[at] + 256 * data[at + 1];
  for (const text of [8, 16]) { // the file's name, then a comment, each up to a zero byte
    if (!(flags & text)) continue;
    const end = data.indexOf(0, at);
    if (end < 0) return -1;
    at = end + 1;
  }
  if (flags & 2) at += 2;
  return at < data.length ? at : -1;
}

/**
 * LegendKeeper's .lk is its JSON, gzipped; any other gzip, a .tar.gz too, is nobody's here. It is unpacked only as far
 * as it takes to see that, and never much past `HEAD`, whatever a small file would grow to. One that breaks before
 * that is damaged; one that breaks later is still told here, and its converter says so.
 */
function ofGzip(data: Uint8Array): OwExportReading {
  const start = gzipBody(data);
  if (start < 0) return { kind: 'damaged' };
  const parts: Uint8Array[] = [];
  let size = 0;
  let look = 1;
  let quiet = 0;
  const known = (): boolean => {
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return isLegendKeeper(new TextDecoder().decode(out.subarray(0, HEAD)));
  };
  const unpack = new Inflate((p) => { quiet = p.length > 0 ? 0 : quiet + 1; if (p.length > 0) { parts.push(p); size += p.length; } });
  // Its last eight bytes go in alone, as the end: only then does fflate say that a stream was cut short. They count
  // only when they end it, as in the Python twin.
  const last = Math.max(start, data.length - 8);
  let whole = false;
  try {
    // Nothing came out of twenty pieces: the stream has ended, and what follows is not its own.
    for (let at = start; at < last && size < HEAD && quiet < 20; at += PIECE) {
      unpack.push(data.subarray(at, Math.min(at + PIECE, last)));
      if (size < look) continue;
      if (known()) return from('legendkeeper');
      look = 2 * size;
    }
    if (size < HEAD && quiet < 20) unpack.push(data.subarray(last), true);
    whole = true;
  } catch { /* said below, unless what came out before the break is enough */ }
  return known() ? from('legendkeeper') : whole ? UNKNOWN : { kind: 'damaged' };
}

const litter = (name: string): boolean => name.split('/').some((p) => p === '__MACOSX' || p.startsWith('.'));

function ofZip(data: Uint8Array): OwExportReading {
  const sizes = new Map<string, number>();
  // Of several entries with one name the last counts, and only that one is unpacked: a few bytes name one again.
  const last = new Map<string, number>();
  let n = 0;
  try {
    unzipSync(data, { filter: (f) => { if (!f.name.endsWith('/') && !litter(f.name)) { sizes.set(f.name, f.originalSize); last.set(f.name, n); } n++; return false; } });
    return ofNames(sizes, (names) => {
      const small = new Set(names.filter((name) => (sizes.get(name) ?? Infinity) <= MEMBER).map((name) => last.get(name)));
      if (small.size === 0) return [];
      let at = 0;
      return Object.values(unzipSync(data, { filter: () => small.has(at++) })).map((b) => new TextDecoder().decode(b));
    });
  } catch {
    return { kind: 'damaged' };
  }
}

function ofNames(files: ReadonlyMap<string, number>, read: (names: string[]) => string[]): OwExportReading {
  const names = [...files.keys()];
  if (names.length === 0) return { kind: 'empty' };
  // The folder somebody zipped, when everything lies in one.
  const first = names[0].split('/', 1)[0];
  const top = names.every((n) => n.startsWith(`${first}/`)) ? `${first}/` : '';
  if (files.has('atlas-project.json')) return from('cartovox');
  if (files.has(`${top}world.json`)) return { kind: 'world' }; // whatever else lies beside it
  if (files.has(`${top}campaign.json`) && names.some((n) => n.startsWith(`${top}settings/`) || n === `${top}info.json`)) return from('kanka');
  if (names.some((n) => n.slice(n.lastIndexOf('/') + 1) === 'world.json')) return { kind: 'world' };
  const pages = new Set(names.map((n) => NOTION_NAME.exec(n)?.[1].toLowerCase()));
  if (pages.has('md') || pages.has('csv') || names.some((n) => NOTION_PART.test(n))) return from('notion');
  if (pages.has('html')) return other('notion', 'html', 'markdown-csv');
  if (files.has('word/document.xml')) {
    return read(['docProps/core.xml']).some((t) => CAMPFIRE_WORD.test(t)) ? other('campfire', 'docx', 'html') : notes('word');
  }
  // OpenDocument, and Apple's Pages.
  if ((files.has('mimetype') && files.has('content.xml')) || names.some((n) => n.endsWith('.iwa'))) return notes('word');
  const written = names.filter((n) => WRITTEN.test(n));
  const plain = written.filter((n) => WRITTEN.exec(n)?.[1] !== undefined);
  // What LegendKeeper's editor cannot say in Markdown stands in its pages as this.
  if (read(plain.slice(0, PAGES)).some((t) => t.includes('data-node-type="'))) return other('legendkeeper', 'markdown', 'lk');
  return plain.length > 0 ? notes('text') : written.length > 0 ? notes('word') : UNKNOWN;
}
