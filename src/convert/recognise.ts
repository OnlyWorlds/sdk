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
import { textTooDeep } from '../outside-json';

/** The apps whose export is known here, each with a converter in the Python package. */
export type OwExportApp = 'kanka' | 'worldanvil' | 'legendkeeper' | 'campfire' | 'notion' | 'cartovox' | 'sillytavern';

/** What a file is. A page says it in its own words: these are for a program. */
export type OwExportReading =
  /** An app's export, in the format its converter reads. */
  | { kind: 'export'; app: OwExportApp }
  /** An app's export, or a page of it, that no converter reads: `found` is the format it is in, `choose` the one to export. */
  | { kind: 'wrong-format'; app: OwExportApp; found: string; choose: string }
  /**
   * Somebody's own text: plain or Markdown (`text`, a web page and a zip of them too), a document (`word`), or a `pdf`.
   * `found` is there for an OnlyWorlds world kept as notes, as the plugin for Obsidian writes it: no reader of world
   * files takes that, and the plugin's command "Export as OnlyWorlds folder" makes a world folder of it.
   */
  | { kind: 'notes'; in: 'text' | 'word' | 'pdf'; found?: 'onlyworlds' }
  /**
   * A zip that holds a `world.json`: a world file, or a world's folder zipped. Whether it is whole is its reader's to
   * say. One with notes that are part of no world folder is `notes`.
   */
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
const PAGE = /\.(?:md|csv|html)$/i;
const WORLD_JSON = /(?:^|\/)world\.json$/;
/** Where a world's elements lie in its folder, in any case: another case than the format's is its reader's to refuse. */
const ELEMENTS = /^(?:[^]*\/)?(?=(?:elements|spatial)\/)/i;
/** A Markdown file that is somebody's note, and not a page about the folder, for people or for an AI. */
const NOTE = /(?:^|\/)(?!(?:readme|agents|claude)\.)[^/]*\.(?:md|markdown)$/i;
/** A note of an OnlyWorlds element: its front matter has an `id` that is a UUID, as the Markdown profile writes it. */
const ELEMENT_NOTE = /^\uFEFF?---[ \t]*\r?\n(?:(?!---)[^\n]*\n){0,200}?id:[ \t]*["']?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}["']?[ \t]*\r?\n/;
const WRITTEN = /\.(?:(md|markdown|txt)|docx?|odt|rtf)$/i;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** How many pieces of a picture are walked. A large one in the smallest pieces encoders make comes to some ten thousand. */
const CHUNKS = 100_000;
const WS = '[ \\t\\r\\n]{0,20}';
/** No SillyTavern card and no lorebook is without one of these, so most other JSON is not read to see that it is none. */
const MARKS = new RegExp(`"chara_card_v[23]"|"lorebook_v3"|"(?:entries|mes_example)"${WS}:`);
/** What tells one that is not read for it: too large, or nested deeper than the package reads anybody's JSON. */
const PLAIN = new RegExp(`"spec"${WS}:${WS}"(?:chara_card_v[23]|lorebook_v3)"|^\\{${WS}"entries"${WS}:${WS}\\{`);
/** How large a JSON is read whole to be told, in bytes. */
const TOLD_BY_READING = 64 * 1024 * 1024;

/** Which app's export a file is, by its bytes. Never throws for what is in the file. */
export function recogniseExport(data: Uint8Array): OwExportReading {
  if (!(data instanceof Uint8Array)) throw new TypeError('recogniseExport: data is the file\'s bytes, a Uint8Array.');
  const starts = (...bytes: number[]): boolean => bytes.every((b, i) => data[i] === b);
  if (starts(0x50, 0x4b, 3, 4) || starts(0x50, 0x4b, 5, 6)) return ofZip(data);
  if (starts(0x1f, 0x8b)) return ofGzip(data);
  if (starts(0x25, 0x50, 0x44, 0x46)) return notes('pdf');
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return notes('word'); // Word before 2007
  if (starts(...PNG)) return hasCard(data) ? from('sillytavern') : UNKNOWN;
  let text: string;
  try {
    // A cut can fall inside a character: `stream` leaves that one out instead of calling the text broken.
    text = new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, HEAD), { stream: data.length > HEAD });
  } catch {
    return UNKNOWN;
  }
  if (/^[\0\s]*$/.test(text)) return { kind: 'empty' };
  return ofText(text, () => {
    if (data.length <= HEAD) return text;
    if (data.length > TOLD_BY_READING) return null;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { return ''; }
  });
}

/** The same of a text somebody pasted, or one already read. */
export function recogniseExportText(text: string): OwExportReading {
  return ofText(text, () => (text.length > TOLD_BY_READING ? null : text));
}

/** `begins` is the text, or its first `HEAD` bytes; `whole` gives all of it, null where that is too much to read. */
function ofText(begins: string, whole: () => string | null): OwExportReading {
  const text = begins.replace(/^\uFEFF/, '').trimStart();
  if (text === '') return { kind: 'empty' };
  if (text.includes('\0')) return UNKNOWN;
  if (text.startsWith('%PDF')) return notes('pdf');
  if (text.startsWith('{\\rtf')) return notes('word');
  if (JSON_START.test(text)) return isLegendKeeper(text) ? from('legendkeeper') : isSillyTavern(text, whole()) ? from('sillytavern') : UNKNOWN;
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

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A SillyTavern character card or a lorebook, step by step as the Python package's door tells it (`_in_json`, `_kind`). */
function isSillyTavern(begins: string, whole: string | null): boolean {
  if (whole === null) return PLAIN.test(begins);
  const text = whole.replace(/^\uFEFF/, '').trimStart();
  if (!text.startsWith('{') || !MARKS.test(text)) return false;
  if (textTooDeep(text)) return PLAIN.test(text);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return false; }
  if (!isObject(raw)) return false;
  const { spec, data, entries } = raw;
  if (spec === 'chara_card_v2' || spec === 'chara_card_v3') return true;
  if (spec === 'lorebook_v3') return isObject(data) && typeof data.entries === 'object' && data.entries !== null;
  if (isObject(entries) && Object.keys(entries).length > 0) {
    return Object.values(entries).every((e) => isObject(e) && 'key' in e && 'content' in e);
  }
  return [raw.name, raw.first_mes, raw.mes_example].every((v) => typeof v === 'string'); // a card of before the specs
}

/** Is a SillyTavern card in this PNG: a `tEXt` chunk named for one, in any case. Whether it can be read is its converter's to say. */
function hasCard(data: Uint8Array): boolean {
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  const word = (from: number, to: number): string => String.fromCharCode(...data.subarray(from, to));
  let at = PNG.length;
  for (let n = 0; n < CHUNKS && at + 8 <= data.length; n++) {
    const start = at + 8, end = start + view.getUint32(at), type = word(at + 4, start);
    if (end + 4 > data.length || type === 'IEND') return false;
    if (type === 'tEXt' && /^(?:chara|ccv3)\0/i.test(word(start, Math.min(end, start + 6)))) return true;
    at = end + 4;
  }
  return false;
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
  const worlds = new Set(names.filter((n) => WORLD_JSON.test(n)).map((n) => n.slice(0, -'world.json'.length)));
  const own = worlds.size > 0 ? ownNotes(names, worlds) : [];
  if (worlds.has(top) && own.length === 0) return { kind: 'world' }; // whatever else lies beside it
  if (files.has(`${top}campaign.json`) && names.some((n) => n.startsWith(`${top}settings/`) || n === `${top}info.json`)) return from('kanka');
  if (worlds.size > 0 && own.length === 0) return { kind: 'world' };
  // Every page and table of Notion's has its mark, and so has one somebody took from there into notes of their own.
  const marked = names.flatMap((n) => NOTION_NAME.exec(n)?.[1].toLowerCase() ?? (NOTION_PART.test(n) ? 'part' : []));
  if (marked.length > 0 && 2 * marked.length >= names.filter((n) => PAGE.test(n) || NOTION_PART.test(n)).length) {
    return marked.every((m) => m === 'html') ? other('notion', 'html', 'markdown-csv') : from('notion');
  }
  if (files.has('word/document.xml')) {
    return read(['docProps/core.xml']).some((t) => CAMPFIRE_WORD.test(t)) ? other('campfire', 'docx', 'html') : notes('word');
  }
  // OpenDocument, and Apple's Pages.
  if ((files.has('mimetype') && files.has('content.xml')) || names.some((n) => n.endsWith('.iwa'))) return notes('word');
  const written = names.filter((n) => WRITTEN.test(n));
  const plain = written.filter((n) => WRITTEN.exec(n)?.[1] !== undefined);
  // What LegendKeeper's editor cannot say in Markdown stands in its pages as this.
  if (read(plain.slice(0, PAGES)).some((t) => t.includes('data-node-type="'))) return other('legendkeeper', 'markdown', 'lk');
  if (read(under(own, worlds, true).slice(0, PAGES)).some((t) => ELEMENT_NOTE.test(t))) return { kind: 'notes', in: 'text', found: 'onlyworlds' };
  return plain.length > 0 ? notes('text') : written.length > 0 ? notes('word') : UNKNOWN;
}

/**
 * The Markdown notes of a zip that are part of no world folder. `worlds` are the folders with a `world.json`: one that
 * has a file of an element is a world folder, with all that lies in it, and in any other the world's records and its
 * files are no notes.
 */
function ownNotes(names: readonly string[], worlds: ReadonlySet<string>): string[] {
  const held = [...worlds].flatMap((w) => [`${w}records/`, `${w}media/`]);
  for (const n of names) {
    const folder = /\.json$/i.test(n) && ELEMENTS.exec(n);
    if (folder && worlds.has(folder[0])) held.push(folder[0]);
  }
  return under(names.filter((n) => NOTE.test(n)), held, false);
}

/**
 * Those of `names` that lie in one of `folders` (each with its `/`; an empty one is the zip itself) at any depth, or
 * with `which` false those that lie in none. In their order a folder stands before all that lies in it, and nothing
 * else between.
 */
function under(names: readonly string[], folders: Iterable<string>, which: boolean): string[] {
  const holds = new Set(folders);
  const inside = new Set<string>();
  let folder: string | null = null;
  for (const n of [...names, ...holds].sort()) {
    if (folder !== null && n.startsWith(folder)) inside.add(n);
    else if (holds.has(n)) folder = n;
  }
  return names.filter((n) => inside.has(n) === which);
}
