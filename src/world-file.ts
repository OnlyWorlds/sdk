/**
 * The world file, `.owworld` (Folder Format spec §4.7; a `.zip` by another
 * name): one archive holding one whole world as a portable copy (§4.1), and
 * the reader that opens one back. Absorbed from Atlas's
 * `src/store/world-file.ts` (Atlas 1.17), so Atlas, Lantern and any
 * script read one file the same way; brought to §4.7's checks OW-1 to OW-22
 * and their fixture set.
 *
 * THE READER takes bytes and returns bytes: no DOM, `File` or file system, so
 * it runs in a browser and in Node alike. It reads the central directory
 * itself (zip64 included) and runs every check on names, kinds, methods and
 * sizes before it inflates anything. Each refusal names one cause
 * (`OwWorldFileReason`), checked in the reference checker's order:
 * - `not_openable`: not a zip, a spanned one, a broken entry or CRC.
 * - `unsafe_path` (OW-16, OW-19): a name that is not a plain relative path
 *   (`\`, an empty, `.` or `..` segment, absolute, a drive), or a path that is
 *   both a file and a folder.
 * - `link` (OW-20): a Unix mode that is not a regular file or a directory.
 * - `method` (OW-21): encrypted, or a method other than stored or deflate.
 * - `name` (OW-22): a Windows device name, a trailing dot or space, one of
 *   `<>:"|?*` or a control character, a non-ASCII name without the UTF-8 flag.
 * - `duplicate` (OW-17), `collision` (OW-18: NFC, then simple case folding,
 *   both Unicode 15.1's from its own files, never the runtime's).
 * - `too_many`, `too_big` (OW-14, OW-15): past the budget by count or declared
 *   size, or an entry that inflates past the size it declares.
 * - `name_case` (folder spec 4.8): `world.json`, `elements/` or `spatial/` held
 *   only in another case, and not the name itself (one alone; two side by side are
 *   `collision`). The cause is said, never read as a world with none.
 * - `marker` (OW-6): a root `mimetype` entry with other bytes than the media
 *   type. A marker is never required.
 * - `not_a_world`, `more_than_one` (OW-2, OW-3, OW-5): no world, two worlds, a
 *   second `world.json` inside the world (one under `records/` is a
 *   producer's data; one under a dot-folder is a tool's, since a dot-folder is
 *   never a world), a `world.json` that will not parse or has no string id.
 * Files beside the world's folder and archive junk (`__MACOSX`, `.DS_Store`,
 * `Thumbs.db`) are ignored (OW-4), still checked and counted.
 *
 * THE WRITER emits a portable copy (OW-7, OW-12, OW-13): the `mimetype` marker
 * first and stored, then only the folder's parts, every entry stamped
 * 1980-01-01 00:00, in the UTF-8 byte order of its name, JSON deflated and
 * everything else stored. It never emits `__MACOSX`, `.DS_Store` or
 * `Thumbs.db` at any depth (OW-4, as the reader ignores them).
 * `records/` travels whole and byte-exact, except the
 * producers `records/RECORDS.json` marks private, left out whole unless the
 * caller asks (OW-8, §4.5 rule 11). Element files marked hidden travel too,
 * unless the caller says the file is a share (`includeHidden: false`, §4.8),
 * which also leaves out every file under `media/` that nothing in it names and
 * every tool's dot-folder.
 * Element files leave out the author fields, which record which member and
 * which tool wrote each element and by which way it came in, and `world.json`
 * its own `came_in`, unless the caller asks (`includeAuthorFields`).
 *
 * A tool's own `.<tool>/` folder is the tool's (spec §4): the reader returns
 * it like any file (a caller leaves files out with `skip`), and the writer
 * carries one it is handed, which makes the file a private copy (OW-7, OW-9).
 * A share carries none (§4.8).
 */

import { Inflate, inflateSync, zipSync, type Zippable } from 'fflate';
import { refuseUnknownOptions } from './options';
import { AUTHOR_FIELDS } from './server-fields.generated';
import { nfc } from './nfc';
import { picturesAmong } from './own-picture';
import { simpleCaseFold } from './case-fold';
import { readFolder, misnamedFixedName, type FolderElement, type FolderSnapshot, type OwFolderWorldFault } from './folder/read';
import { OUTSIDE_JSON_MAX_DEPTH, parseOutsideJson, textTooDeep } from './outside-json';

const WORLD_FILE = 'world.json';
const MARKER_NAME = 'mimetype';

/** The `mimetype` marker's exact bytes (spec §4.7, OW-6): ASCII, no newline. */
export const WORLD_FILE_MEDIA_TYPE = 'application/vnd.onlyworlds.world+zip';

/** The budget, uncompressed: the floor every reader accepts (spec §4.7, OW-15). */
export const WORLD_FILE_MAX_BYTES = 2 * 1024 ** 3;
export const WORLD_FILE_MAX_ENTRIES = 500_000;

export type OwWorldFileReason =
  | 'unsafe_path'
  | 'too_big'
  | 'too_many'
  | 'not_a_world'
  | 'more_than_one'
  | 'not_openable'
  | 'duplicate'
  | 'collision'
  | 'link'
  | 'method'
  | 'name'
  | 'marker'
  | 'name_case';

const MESSAGES: Record<OwWorldFileReason, string> = {
  unsafe_path: 'The world file holds a path that cannot be written safely.',
  too_big: 'The world file is bigger than the budget allows, or a file in it is bigger than it says.',
  too_many: 'The world file holds more files than the budget allows.',
  not_a_world: 'The file is not a world: it has no readable world.json with an id.',
  more_than_one: 'The file holds more than one world.',
  not_openable: 'The file is not a zip that can be read.',
  duplicate: 'The world file holds two entries with the same name.',
  collision: 'The world file holds two names that differ only in case or in how an accent is written.',
  link: 'The world file holds a link or a special file.',
  method: 'The world file holds an encrypted entry, or one compressed other than stored or deflate.',
  name_case: 'world.json, elements/, spatial/ or records/RECORDS.json is there, but in another case.',
  name: 'The world file holds a name that some disk cannot hold.',
  marker: 'The world file\'s mimetype entry is not the OnlyWorlds media type.',
};

/**
 * A world file was refused; nothing was returned. `reason` says why, for a tool to word its own message.
 * `worldFault` says, for a `not_a_world` whose `world.json` is there but cannot be read, what is wrong with it
 * (`too_deep`, nested past the line; `not_json`), in the folder read report's words; it is absent otherwise.
 */
export class OwWorldFileError extends Error {
  readonly reason: OwWorldFileReason;
  readonly worldFault?: OwFolderWorldFault;
  constructor(reason: OwWorldFileReason, message: string = MESSAGES[reason], worldFault?: OwFolderWorldFault) {
    super(message);
    this.name = 'OwWorldFileError';
    this.reason = reason;
    if (worldFault !== undefined) this.worldFault = worldFault;
  }
}

export interface OwWorldFileEntry {
  /** Relative to the world's folder, `/`-separated. */
  path: string;
  data: Uint8Array;
}

export interface OwReadWorldFile {
  worldId: string;
  /** `world.json`'s `name` as the file has it; `''` when it has none. */
  name: string;
  /** `world.json`, parsed, without `api`. */
  world: Record<string, unknown>;
  /** The world's files, relative to its folder, `world.json` included (without `api`), in code point order. */
  files: OwWorldFileEntry[];
}

export interface OwReadWorldFileOptions {
  maxBytes?: number;
  maxEntries?: number;
  /** Leave a file out of `files` (a path relative to the world's folder). It is still checked and counted. */
  skip?: (path: string) => boolean;
}

/** Every key `readWorldFile`'s options take; any other is refused by name, never dropped (`maxbytes` would read with the 2 GiB budget). */
const READ_OPTION_KEYS: readonly (keyof OwReadWorldFileOptions)[] = ['maxBytes', 'maxEntries', 'skip'];

const refuse = (reason: OwWorldFileReason, message?: string): never => {
  throw new OwWorldFileError(reason, message);
};

// --- names ------------------------------------------------------------------

/** OW-16, strict: why a name is not a plain relative path, or null. */
function pathFault(name: string): string | null {
  if (name.includes('\\')) return 'holds a backslash';
  if (name.startsWith('/')) return 'is absolute';
  if (/^[A-Za-z]:/.test(name)) return 'names a drive';
  if (name.split('/').some(seg => seg === '' || seg === '.' || seg === '..')) return 'has an empty, . or .. segment';
  return null;
}

const RESERVED = new Set(['CON', 'PRN', 'AUX', 'NUL',
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(i => [`COM${i}`, `LPT${i}`])]);
const BAD_CHAR = /[<>:"|?*\p{Cc}]/u;

// Half of a surrogate pair, alone: a name that is not well-formed Unicode, which no archive name (UTF-8) can carry;
// written out it would become another name (U+FFFD). Not `isWellFormed`, which Node 18 lacks.
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/**
 * OW-22 for one segment: why it would not land on every disk, or null. The words name no segment, so the
 * folder writer's id check (`unsafeIdWhy`, on `<id>.json`) says the same reason as an archive's.
 */
export function segmentFault(seg: string): string | null {
  if (LONE_SURROGATE.test(seg)) return 'is not well-formed Unicode: it holds half of a surrogate pair';
  if (BAD_CHAR.test(seg)) return 'holds a reserved or control character';
  if (seg.endsWith('.') || seg.endsWith(' ')) return 'ends in a dot or a space';
  if (RESERVED.has(seg.split('.')[0].toUpperCase())) return 'is a Windows device name';
  return null;
}

/** OW-22: why a name would not land on every disk, or null. */
function nameFault(name: string): string | null {
  for (const seg of name.split('/')) {
    const fault = segmentFault(seg);
    if (fault) return `segment ${JSON.stringify(seg)} ${fault}`;
  }
  return null;
}

/** Archive junk a re-zipped folder picks up on the way: never part of a world. */
function isJunk(path: string): boolean {
  return path.split('/').some(seg => seg === '__MACOSX' || seg === '.DS_Store' || seg === 'Thumbs.db');
}

/**
 * OW-18's one fold for every reader: NFC, then simple case folding, both at
 * Unicode 15.1 from its own files (`nfc`, `simpleCaseFold`). `/` folds to itself.
 * Module-internal (the folder writer's case refusal asks it too): not in the package's exports.
 */
export function foldName(name: string): string {
  return simpleCaseFold(nfc(name));
}

/** Order by the UTF-8 bytes of the name, which is code point order (OW-13), never UTF-16 units. */
function byCodePoint(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a.codePointAt(i)!;
    const y = b.codePointAt(i)!;
    if (x !== y) return x - y;
    if (x > 0xffff) i++;
  }
  return a.length - b.length;
}

// --- the central directory ---------------------------------------------------

/** One entry of a zip's central directory. Module-internal (the import doors read an export zip through it): not in the package's exports. */
export interface CdEntry {
  name: string;
  flags: number;
  method: number;
  crc: number;
  csize: number;
  usize: number;
  offset: number;
  external: number;
  /** The name's bytes hold a byte past ASCII. */
  nonAscii: boolean;
  /** The UTF-8 flag is set and the name is not UTF-8. */
  badUtf8: boolean;
  /** The entry's extra fields, as they stand. */
  extra: Uint8Array;
}

const u16 = (b: Uint8Array, o: number): number => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number): number => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
const u64 = (b: Uint8Array, o: number): number => u32(b, o) + u32(b, o + 4) * 0x100000000;

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const SIG_END64 = 0x06064b50;
const SIG_LOCATOR64 = 0x07064b50;
const MAX32 = 0xffffffff;

const utf8 = new TextDecoder('utf-8', { fatal: true });
const latin1 = (b: Uint8Array): string => { let s = ''; for (const x of b) s += String.fromCharCode(x); return s; };

/** Every entry of the central directory, zip64 included, or `not_openable`. Inflates nothing. Module-internal: not in the package's exports. */
export function centralDirectory(bytes: Uint8Array): CdEntry[] {
  const len = bytes.length;
  let end = -1;
  for (let i = len - 22; i >= Math.max(0, len - 22 - 0xffff); i--) {
    if (u32(bytes, i) === SIG_END) { end = i; break; }
  }
  if (end < 0) refuse('not_openable', 'The file is not a zip: it has no end of central directory.');
  const thisDisk = u16(bytes, end + 4);
  const cdDisk = u16(bytes, end + 6);
  if (!((thisDisk === 0 && cdDisk === 0) || (thisDisk === 0xffff && cdDisk === 0xffff))) {
    refuse('not_openable', `The zip spans disks (its end record says disk ${thisDisk}, the directory on disk ${cdDisk}).`);
  }
  let cdSize = u32(bytes, end + 12);
  let cdOffset = u32(bytes, end + 16);
  const loc = end - 20;
  if (loc >= 0 && u32(bytes, loc) === SIG_LOCATOR64) {
    if (u32(bytes, loc + 4) !== 0 || u32(bytes, loc + 16) > 1) refuse('not_openable', 'The zip spans disks (zip64).');
    const rec = u64(bytes, loc + 8);
    if (rec + 56 > len || u32(bytes, rec) !== SIG_END64) refuse('not_openable', 'The zip64 end record is missing.');
    if (u32(bytes, rec + 16) !== 0 || u32(bytes, rec + 20) !== 0) refuse('not_openable', 'The zip spans disks (zip64).');
    cdSize = u64(bytes, rec + 40);
    cdOffset = u64(bytes, rec + 48);
  }
  const cdEnd = cdOffset + cdSize;
  if (cdEnd > len) refuse('not_openable', 'The central directory lies past the end of the file.');
  const out: CdEntry[] = [];
  let p = cdOffset;
  while (p < cdEnd) {
    if (p + 46 > cdEnd || u32(bytes, p) !== SIG_CENTRAL) refuse('not_openable', 'The central directory is broken.');
    const flags = u16(bytes, p + 8);
    const nlen = u16(bytes, p + 28);
    const elen = u16(bytes, p + 30);
    const clen = u16(bytes, p + 32);
    const nameBytes = bytes.subarray(p + 46, p + 46 + nlen);
    const extra = bytes.subarray(p + 46 + nlen, p + 46 + nlen + elen);
    let usize = u32(bytes, p + 24);
    let csize = u32(bytes, p + 20);
    let offset = u32(bytes, p + 42);
    if (usize === MAX32 || csize === MAX32 || offset === MAX32) {
      for (let q = 0; q + 4 <= extra.length; q += 4 + u16(extra, q + 2)) {
        if (u16(extra, q) !== 0x0001) continue;
        let r = q + 4;
        const stop = r + u16(extra, q + 2);
        const next = (): number => {
          if (r + 8 > stop) refuse('not_openable', 'A zip64 extra field is short.');
          const v = u64(extra, r);
          r += 8;
          return v;
        };
        if (usize === MAX32) usize = next();
        if (csize === MAX32) csize = next();
        if (offset === MAX32) offset = next();
        break;
      }
    }
    const nonAscii = nameBytes.some(x => x > 0x7f);
    let name: string;
    let badUtf8 = false;
    if (flags & 0x0800) {
      try { name = utf8.decode(nameBytes); } catch { name = latin1(nameBytes); badUtf8 = true; }
    } else {
      name = latin1(nameBytes);
    }
    out.push({
      name, flags, method: u16(bytes, p + 10), crc: u32(bytes, p + 16), csize, usize, offset,
      external: u32(bytes, p + 38), nonAscii, badUtf8, extra,
    });
    p += 46 + nlen + elen + clen;
  }
  if (p !== cdEnd) refuse('not_openable', 'The central directory is broken.');
  return out;
}

// --- inflating ---------------------------------------------------------------

let crcTable: Int32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

/** A deflate input this long or shorter inflates whole (deflate stops near 1032:1); longer streams in chunks. */
const CHUNK = 64 * 1024;

/** The most bytes one byte of a deflate stream can stand for (258 bytes in two bits). */
const DEFLATE_MAX_RATIO = 1032;

/**
 * `inflateSync` into a buffer one byte longer than `size`, so a small entry costs its own size and not the 128 KiB
 * fflate reserves when it is told none. The spare byte is what tells an entry that holds more than it declares:
 * fflate never grows a buffer it was given and drops what runs past it. The answer is what `inflateSync(payload)`
 * gives, cut at `size + 1` bytes, and may be a view on a longer buffer. Two cases go to that call itself: an empty
 * payload (fflate answers the buffer it was given, whole) and a stored block past the end (it throws a RangeError
 * where a compressed one is dropped, and only the whole stream says whether it is broken too).
 */
function inflateWithin(payload: Uint8Array, size: number): Uint8Array {
  if (payload.length === 0) return inflateSync(payload);
  const room = Math.min(size, payload.length * DEFLATE_MAX_RATIO) + 1;
  try {
    return inflateSync(payload, { out: new Uint8Array(room) });
  } catch (err) {
    if (err instanceof RangeError) return inflateSync(payload);
    throw err;
  }
}

/**
 * Whether `run` throws, its error never kept. Where the engine lets the stack's length be set (V8), the error is made
 * without one: `endsEarly` meets a throw for every sound entry, and on a world of 20,000 elements the stacks nobody
 * read cost more than all its inflating. Put back before anything else runs; a refusal of ours keeps its stack.
 */
function throws(run: () => void): boolean {
  const engine = Error as { stackTraceLimit?: number };
  const limit = engine.stackTraceLimit;
  const set = (n: number) => { try { engine.stackTraceLimit = n; } catch { /* a frozen Error: its stacks are made */ } };
  if (typeof limit === 'number') set(0);
  try { run(); return false; } catch { return true; } finally { if (typeof limit === 'number') set(limit); }
}

/**
 * Whether a deflate stream ends before the payload its entry declares does (OW-14: the size bullet speaks of the
 * compressed size too, ruled 2026-10-24). fflate stops at the stream's end and never says where that was, so the
 * payload is inflated again short of its last byte: a stream that ends at its declared size needs that byte and runs
 * out, which fflate refuses; one that ends sooner still inflates. Called once the whole payload inflated to its
 * declared size, so the shortened stream gives at most that many bytes; a long one goes in chunks, its output dropped.
 */
function endsEarly(payload: Uint8Array, size: number): boolean {
  const short = payload.subarray(0, payload.length - 1);
  return !throws(() => {
    if (short.length <= CHUNK) {
      inflateWithin(short, size);
    } else {
      const inf = new Inflate(() => {});
      for (let i = 0; i < short.length; i += CHUNK) {
        const stop = Math.min(i + CHUNK, short.length);
        inf.push(short.subarray(i, stop), stop === short.length);
      }
    }
  });
}

/** An entry's bytes, never inflated much past the size it declares (OW-14's lying size). Module-internal: not in the package's exports. */
export function inflateEntry(bytes: Uint8Array, e: CdEntry): Uint8Array {
  const off = e.offset;
  if (off + 30 > bytes.length || u32(bytes, off) !== SIG_LOCAL) refuse('not_openable', `${e.name}: no local header at its offset.`);
  const start = off + 30 + u16(bytes, off + 26) + u16(bytes, off + 28);
  const payload = bytes.subarray(start, start + e.csize);
  let data: Uint8Array;
  if (e.method === 0) {
    data = payload;
  } else if (payload.length <= CHUNK) {
    try { data = inflateWithin(payload, e.usize); } catch { return refuse('not_openable', `${e.name}: its deflate stream is broken.`); }
  } else {
    const out = new Uint8Array(e.usize);
    let n = 0;
    let over = false;
    const inf = new Inflate((chunk) => {
      if (n + chunk.length > e.usize) { over = true; throw new Error('past its size'); }
      out.set(chunk, n);
      n += chunk.length;
    });
    try {
      for (let i = 0; i < payload.length; i += CHUNK) {
        const stop = Math.min(i + CHUNK, payload.length);
        inf.push(payload.subarray(i, stop), stop === payload.length);
      }
    } catch {
      if (!over) refuse('not_openable', `${e.name}: its deflate stream is broken.`);
    }
    data = over ? new Uint8Array(e.usize + 1) : out.subarray(0, n);
  }
  if (data.length > e.usize) refuse('too_big', `${e.name} holds more than the ${e.usize} bytes it declares.`);
  if (data.length !== e.usize) refuse('not_openable', `${e.name} holds ${data.length} bytes and declares ${e.usize}.`);
  if (e.method !== 0 && payload.length > 0 && endsEarly(payload, e.usize)) {
    refuse('not_openable', `${e.name}: its deflate stream ends before its declared compressed size.`);
  }
  if (crc32(data) !== e.crc) refuse('not_openable', `${e.name} fails its CRC.`);
  // Handed out in a buffer of its own size: a stored entry is a view of the caller's archive, and an inflated one can
  // have the spare byte behind it.
  return data.buffer.byteLength === data.length ? data : data.slice();
}

// --- the world ---------------------------------------------------------------

function parseWorld(data: Uint8Array): Record<string, unknown> {
  let meta: unknown;
  const text = new TextDecoder().decode(data);
  // Counted in the text before the parse, as an element file is (serial 148): a world.json past the line is one
  // this reader cannot read, so the archive is no world, and the message says why.
  if (textTooDeep(text)) {
    throw new OwWorldFileError('not_a_world', `${MESSAGES.not_a_world} Its world.json is nested more than ${OUTSIDE_JSON_MAX_DEPTH} deep.`, 'too_deep');
  }
  try {
    meta = JSON.parse(text);
  } catch {
    throw new OwWorldFileError('not_a_world', MESSAGES.not_a_world, 'not_json');
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new OwWorldFileError('not_a_world');
  const id = (meta as { id?: unknown }).id;
  if (typeof id !== 'string' || !id.trim()) throw new OwWorldFileError('not_a_world');
  return meta as Record<string, unknown>;
}

/**
 * `world.json` without its `api` block: the link and its key never travel. Untouched bytes when there is none. One that
 * writes an integer no double holds loses the block out of its text, since writing it anew would change that number.
 */
function withoutLink(data: Uint8Array, meta: Record<string, unknown>): { data: Uint8Array; world: Record<string, unknown> } {
  if (!('api' in meta)) return { data, world: meta };
  const { api: _link, ...rest } = meta;
  const text = writesUnheldInteger(data) ? withoutMember(utf8.decode(data), 'api') : JSON.stringify(rest, null, 2) + '\n';
  return { data: new TextEncoder().encode(text), world: rest };
}

/** The text of a JSON object without its own member `key`, each one when it is written twice; the rest as written. */
function withoutMember(text: string, key: string): string {
  const out: string[] = []; // its members, each from behind the brace or comma before it to the one that ends it
  let depth = 0;
  let start = 0;
  let end = text.length;
  let name: string | null = null; // of the member being read
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      const from = i;
      for (i++; text[i] !== '"'; i++) if (text[i] === '\\') i++;
      if (depth === 1 && name === null) name = JSON.parse(text.slice(from, i + 1)) as string;
    } else if (c === '{' || c === '[') {
      if (++depth === 1) start = i + 1;
    } else if (c === '}' || c === ']' || (c === ',' && depth === 1)) {
      if (depth === 1) {
        if (name !== null && name !== key) out.push(text.slice(start, i));
        start = i + 1;
        name = null;
        if (c !== ',') end = i;
      }
      if (c !== ',') depth--;
    }
  }
  return `${text.slice(0, text.indexOf('{') + 1)}${out.join(',')}${text.slice(end)}`;
}

/** OW-18 over every name and every folder a name implies: two that fold to one refuse. */
function checkCollisions(names: Iterable<string>): void {
  const byFold = new Map<string, string>();
  const segFold = new Map<string, string>();
  const done = new Set<string>();
  for (const raw of names) {
    const segs = (raw.endsWith('/') ? raw.slice(0, -1) : raw).split('/');
    let prefix = '';
    let folded = '';
    for (let i = 0; i < segs.length; i++) {
      let f = segFold.get(segs[i]);
      if (f === undefined) { f = foldName(segs[i]); segFold.set(segs[i], f); }
      prefix = i ? `${prefix}/${segs[i]}` : segs[i];
      folded = i ? `${folded}/${f}` : f;
      if (done.has(prefix)) continue;
      done.add(prefix);
      const other = byFold.get(folded);
      if (other !== undefined) {
        refuse('collision', `The names ${JSON.stringify(other)} and ${JSON.stringify(prefix)} are one name after NFC and case folding.`);
      }
      byFold.set(folded, prefix);
    }
  }
}

/** OW-19: a path that is a file and also a folder of another file cannot land on a disk. */
function checkFileAndFolder(files: Set<string>): void {
  const seen = new Set<string>();
  for (const n of files) {
    const segs = n.split('/');
    let prefix = '';
    for (let i = 0; i < segs.length - 1; i++) {
      prefix = i ? `${prefix}/${segs[i]}` : segs[i];
      if (seen.has(prefix)) continue;
      seen.add(prefix);
      if (files.has(prefix)) refuse('unsafe_path', `${JSON.stringify(prefix)} is a file and a folder.`);
    }
  }
}

/**
 * Read a world file. Throws `OwWorldFileError` saying why, having returned
 * nothing; the caller writes only what this returns. An unknown option is a
 * `TypeError` before the bytes are looked at.
 */
export function readWorldFile(bytes: Uint8Array, opts: OwReadWorldFileOptions = {}): OwReadWorldFile {
  refuseUnknownOptions('readWorldFile', opts, READ_OPTION_KEYS, 'Nothing was read.');
  const maxBytes = opts.maxBytes ?? WORLD_FILE_MAX_BYTES;
  const maxEntries = opts.maxEntries ?? WORLD_FILE_MAX_ENTRIES;
  const entries = centralDirectory(bytes);

  // Every entry from the central directory alone, before anything is inflated.
  const seen = new Set<string>();
  const files: CdEntry[] = [];
  let declared = 0;
  for (const e of entries) {
    const name = e.name;
    const isDir = name.endsWith('/');
    const bare = isDir ? name.slice(0, -1) : name;
    const quoted = JSON.stringify(name);
    const fault = pathFault(bare);
    if (fault) refuse('unsafe_path', `The entry ${quoted} ${fault}.`);
    const kind = (e.external >>> 16) & 0o170000;
    if (kind !== 0 && kind !== 0o100000 && kind !== 0o040000) refuse('link', `The entry ${quoted} is a link or a special file.`);
    if (e.flags & 0x0041) refuse('method', `The entry ${quoted} is encrypted.`);
    if (e.method !== 0 && e.method !== 8) refuse('method', `The entry ${quoted} uses method ${e.method} (only stored and deflate).`);
    if (e.badUtf8) refuse('name', `The entry ${quoted} is flagged UTF-8 and is not.`);
    if (e.nonAscii && !(e.flags & 0x0800)) refuse('name', `The entry ${quoted} is not ASCII and lacks the UTF-8 flag.`);
    const bad = nameFault(bare);
    if (bad) refuse('name', `The entry ${quoted}: ${bad}.`);
    if (seen.has(name)) refuse('duplicate', `The entry ${quoted} appears twice.`);
    seen.add(name);
    if (isDir) continue;
    files.push(e);
    if (files.length > maxEntries) refuse('too_many', `The world file holds more than ${maxEntries} files.`);
    declared += e.usize;
    if (declared > maxBytes) refuse('too_big', `The world file declares more than ${maxBytes} bytes.`);
  }
  checkCollisions(seen);
  const names = new Set(files.map(e => e.name));
  checkFileAndFolder(names);

  // OW-6: a marker is never required; one with other bytes refuses. Its shape is the writer's.
  const marker = files.find(e => e.name === MARKER_NAME);
  // Bytes, never decoded text: TextDecoder's default strips a byte order mark, and a BOM is other bytes (OW-6).
  if (marker && new TextDecoder('utf-8', { ignoreBOM: true }).decode(inflateEntry(bytes, marker)) !== WORLD_FILE_MEDIA_TYPE) {
    refuse('marker', 'The mimetype entry holds other bytes than the OnlyWorlds media type.');
  }

  // Exactly one world (OW-2); what sits beside its folder is ignored (OW-4), a dot-folder is never a world.
  const candidates = [...names].filter(n => n !== MARKER_NAME && !isJunk(n));
  let prefix: string;
  if (candidates.includes(WORLD_FILE)) {
    prefix = '';
  } else {
    const roots = new Set(candidates
      .filter(n => n.split('/').length === 2 && n.endsWith(`/${WORLD_FILE}`) && !n.startsWith('.'))
      .map(n => n.slice(0, -WORLD_FILE.length)));
    if (roots.size === 0) {
      // A world.json in another case, at the root or in one top-level folder, is said as such (folder spec 4.8).
      const odd = candidates.find(n => { const s = n.split('/'); return s.length <= 2 && !s[0].startsWith('.') && s[s.length - 1] !== WORLD_FILE && simpleCaseFold(nfc(s[s.length - 1])) === WORLD_FILE; });
      if (odd) refuse('name_case', `It holds ${odd} where the folder format names ${odd.slice(0, odd.length - WORLD_FILE.length)}${WORLD_FILE}.`);
      refuse('not_a_world', 'There is no world.json at the root or in one top-level folder.');
    }
    if (roots.size > 1) refuse('more_than_one', `The file holds worlds in ${[...roots].join(', ')}.`);
    prefix = [...roots][0];
  }
  // OW-5: no world.json inside the world but its own, except a producer's under records/. A dot-folder is
  // never a world, wherever it sits: a tool's own world.json under one is not looked at here, as a folder
  // reader never reads it. Only this check skips those paths; every check above ran on them.
  const inside = new Set(candidates.filter(n => n.startsWith(prefix)));
  for (const n of inside) {
    const rel = n.slice(prefix.length);
    if (rel.split('/').slice(0, -1).some(seg => seg.startsWith('.'))) continue;
    if (rel !== WORLD_FILE && rel.endsWith(`/${WORLD_FILE}`) && !rel.startsWith('records/')) {
      refuse('more_than_one', `A second world.json sits inside the world: ${n}.`);
    }
  }

  // elements/ or spatial/ only in another case is refused, never read as a world with none (folder spec 4.8).
  const misnamed = misnamedFixedName([...inside].map(n => n.slice(prefix.length)));
  if (misnamed) refuse('name_case', `It holds ${prefix}${misnamed.found} where the folder format names ${prefix}${misnamed.wanted}.`);

  // Every entry inflated within what it declares (OW-14), kept only when it is the world's.
  const content = new Map<string, Uint8Array>();
  for (const e of files) {
    const data = inflateEntry(bytes, e);
    if (inside.has(e.name)) content.set(e.name, data);
  }
  const worldName = `${prefix}${WORLD_FILE}`;
  const parsed = withoutLink(content.get(worldName)!, parseWorld(content.get(worldName)!));
  const out: OwWorldFileEntry[] = [];
  for (const [n, data] of content) {
    const path = n.slice(prefix.length);
    if (opts.skip?.(path)) continue;
    out.push({ path, data: n === worldName ? parsed.data : data });
  }
  out.sort((a, b) => byCodePoint(a.path, b.path));
  const name = parsed.world.name;
  return {
    worldId: parsed.world.id as string,
    name: typeof name === 'string' ? name : '',
    world: parsed.world,
    files: out,
  };
}

// --- the writer --------------------------------------------------------------

/** The folder's parts, the only things a portable copy holds (spec §4.7, OW-7). */
const PARTS = new Set(['elements', 'spatial', 'media', 'records']);

/**
 * Whether a path belongs in the copy: `world.json`, a part (no dot-names or
 * `.meta` in a content folder; `records/` whole), or a tool's dot-folder the
 * caller handed over, which makes the file a private copy; never a path with a
 * segment `__MACOSX`, `.DS_Store` or `Thumbs.db` (OW-4), wherever it sits.
 */
function carried(path: string): boolean {
  // OW-4 (ruled 2026-12-20): the three names an operating system writes are never part of a world, at any depth,
  // `records/` and `media/` included; the reader ignores them, so a writer that carried them would lose them on
  // its own round trip.
  if (isJunk(path)) return false;
  if (path === WORLD_FILE) return true;
  const segs = path.split('/');
  if (segs.length < 2) return false;
  if (segs[0].startsWith('.')) return true;
  if (!PARTS.has(segs[0])) return false;
  if (segs[0] === 'records') return true;
  return !segs.some(s => s.startsWith('.')) && !path.endsWith('.meta');
}

/**
 * Whether a carried path lies in a tool's dot-folder, at the top of the world's folder: it can hold whole copies of
 * hidden elements, and no share carries one (spec §4.8). One under `records/` is its producer's, and travels.
 */
function inDotFolder(path: string): boolean {
  return path.startsWith('.');
}

/** 1980-01-01 00:00 in the DOS fields (fflate reads the local clock's parts): one input, one set of bytes (OW-12). */
const STAMP = new Date(1980, 0, 1, 0, 0, 0);

export interface OwWriteWorldFileOptions {
  /**
   * Carry the producers marked private in `records/RECORDS.json` (spec §4.5
   * rule 11, OW-8). Left out or false, their directories are left out whole.
   */
  includePrivateRecords?: boolean;
  /**
   * Carry element files marked hidden (spec §4.8). Left out or true, they
   * travel byte for byte: a world file is a copy. Pass false when the file is
   * a share, made to hand to someone else: then every element file whose JSON
   * carries the hidden mark is left out whole, and so is every other file
   * under `elements/` or `spatial/` that was not read as an element, every
   * file under `media/` that nothing in the share names, and every tool's
   * dot-folder; `report` tells of all four. The default is the opposite of
   * `includePrivateRecords`'s on purpose.
   */
  includeHidden?: boolean;
  /**
   * Carry the author fields of every element file: `created_by`,
   * `changed_by`, `changed_via`, `changed_client`, `doors` and `came_in`,
   * which record which member and which tool wrote it (a membership id, a
   * door) and by which way it came into the world it was read from, and mean
   * nothing to someone the world is handed to. Left out or false, each
   * element file holding any of them is rewritten without them (two-space
   * indent, a trailing newline, the other keys in their order), and `report`
   * counts them; `world.json` loses its own `came_in` the same way. Pass true
   * for a byte copy of your own folder.
   */
  includeAuthorFields?: boolean;
  /** Called once with what the write left out, after the archive is made and before it is returned; never on a refusal. */
  report?: (report: OwWriteWorldFileReport) => void;
}

/** What `writeWorldFile` left out, handed to its `report` option. */
export interface OwWriteWorldFileReport {
  /** Element files left out for the hidden mark (`includeHidden: false`); 0 otherwise. */
  hiddenLeftOut: number;
  /** Files under `elements/` or `spatial/` written without their author fields (the default); 0 with `includeAuthorFields: true`. */
  authorFieldsLeftOut: number;
  /**
   * Files under `elements/` or `spatial/` left out of a share (`includeHidden: false`) because the package's
   * folder reader does not serve them as an element, so their hidden mark could not be told: not UTF-8 JSON
   * (a write cut short, or text after the one JSON value), nested more than 200 deep, holding a number too
   * large for a double, not an object, without a non-empty string `id`, with another extension than `.json`,
   * deeper than a type folder, or in a folder that is no type. And where several files hold one id, each but
   * the one the reader serves, or all of them when any is hidden.
   * 0 otherwise. Counted apart from `hiddenLeftOut`: these are files a person may want to mend or move.
   */
  unreadLeftOut: number;
  /** Their paths, in code point order. */
  unreadPaths: string[];
  /**
   * The paths of the files under `media/` left out of a share because nothing that travels names them, in code
   * point order; empty for a copy. A picture you wanted in the share: write its path into the element it belongs to.
   */
  mediaLeftOut: string[];
  /**
   * The paths of the files left out of a share because they lie in a tool's dot-folder at the top of the world's
   * folder (`.atlas/`), in code point order; empty for a copy. A tool keeps its own things there, whole copies of
   * hidden elements among them.
   */
  toolFilesLeftOut: string[];
}

/** Every key `writeWorldFile`'s options take; any other is refused by name, never dropped. A new option joins this list in the same commit. */
const WRITE_OPTION_KEYS: readonly (keyof OwWriteWorldFileOptions)[] = ['includePrivateRecords', 'includeHidden', 'includeAuthorFields', 'report'];

const RECORDS_MANIFEST = 'records/RECORDS.json';

interface WriteOptions {
  includePrivate: boolean;
  includeHidden: boolean;
  includeAuthorFields: boolean;
  report?: (report: OwWriteWorldFileReport) => void;
}

/** The caller's options, read; refuses an unknown key, a flag that is not a boolean or a `report` that is not a function, before anything else. */
function writeOptions(opts: unknown): WriteOptions {
  if (opts === undefined || opts === null) return { includePrivate: false, includeHidden: true, includeAuthorFields: false };
  if (typeof opts !== 'object') throw new TypeError(`writeWorldFile: options must be an object, such as { includePrivateRecords: true }. Nothing was written.`);
  refuseUnknownOptions('writeWorldFile', opts, WRITE_OPTION_KEYS, 'Nothing was written.');
  const o = opts as OwWriteWorldFileOptions;
  for (const key of ['includePrivateRecords', 'includeHidden', 'includeAuthorFields'] as const) {
    const asked = o[key];
    if (asked !== undefined && typeof asked !== 'boolean') {
      throw new TypeError(`writeWorldFile: ${key} must be true or false; got ${JSON.stringify(asked) ?? String(asked)}. Nothing was written.`);
    }
  }
  if (o.report !== undefined && typeof o.report !== 'function') {
    throw new TypeError(`writeWorldFile: report must be a function; got ${JSON.stringify(o.report) ?? String(o.report)}. Nothing was written.`);
  }
  return {
    includePrivate: o.includePrivateRecords === true,
    includeHidden: o.includeHidden !== false,
    includeAuthorFields: o.includeAuthorFields === true,
    report: o.report,
  };
}

/** Whether a path sits under `elements/` or the legacy `spatial/`, where a share carries only what was read as an element. */
function underElementFolders(path: string): boolean {
  return path.startsWith('elements/') || path.startsWith('spatial/');
}

/**
 * Whether an element file's object carries the hidden mark (spec §4.8): a
 * top-level `hidden` that is present and neither `null` nor `false` (a
 * doubtful value, `"true"` or 1, counts as marked: a share leaves a doubt out
 * rather than handing it on, as the Python package's `is_hidden` does).
 */
function hasHiddenMark(doc: Record<string, unknown>): boolean {
  const mark = doc.hidden;
  return mark !== undefined && mark !== null && mark !== false;
}

/**
 * What a share does with the files under `elements/` and `spatial/` (spec §4.8), by the package's own folder
 * reader, so "read as an element" and "the one a reader serves" are one verdict in the package: the elements
 * whose files travel, and the paths of the hidden elements' files. Every other file there is unread: the
 * reader does not serve it as an element, or an earlier file holds its id. Where several files hold one id the
 * one the reader serves travels, and none when any of them is hidden: which file's mark is the element's
 * cannot be said, so then all of them are unread.
 */
function judged(files: OwWorldFileEntry[], { elements, report }: FolderSnapshot): { stay: FolderElement[]; hidden: Set<string> } {
  const marked = new Set(elements.filter(e => hasHiddenMark(e.body)).map(e => e.id));
  // The reader's own identity: the id as written.
  const ids = new Map(report.skipped.filter(s => s.reason === 'duplicate').map(s => [s.path, s.id as string]));
  const twice = new Set(ids.values());
  if (ids.size > 0) {
    for (const f of files) {
      const id = ids.get(f.path);
      if (id === undefined || marked.has(id)) continue;
      const doc = unreadObject(f.data);
      if (doc === undefined || hasHiddenMark(doc)) marked.add(id);
    }
  }
  return {
    stay: elements.filter(e => !marked.has(e.id)),
    hidden: new Set(elements.filter(e => marked.has(e.id) && !twice.has(e.id)).map(e => e.path)),
  };
}

/** Every string among the values, as deep as it stands; never a key. */
function* textsIn(values: unknown[]): Generator<string> {
  const stack = [...values];
  while (stack.length > 0) {
    const v = stack.pop();
    if (typeof v === 'string') yield v;
    else if (v !== null && typeof v === 'object') for (const child of Object.values(v)) stack.push(child);
  }
}

const escapes = new TextDecoder('utf-8', { ignoreBOM: true });

/** The text with its percent escapes read as UTF-8. A `%` that begins none stays, and bytes that are not UTF-8 become U+FFFD: it never throws. */
function unescaped(text: string): string {
  return text.replace(/(?:%[0-9a-f]{2})+/gi, run =>
    escapes.decode(Uint8Array.from({ length: run.length / 3 }, (_, i) => parseInt(run.slice(i * 3 + 1, i * 3 + 3), 16))));
}

const MEDIA = 'media/';

/**
 * Those of `paths`, each under `media/`, that stand anywhere in one of the texts, as written or percent-encoded.
 * Each place a text says `media/` names one, the longest that fits there (`media/gate.png.jpg`, and not
 * `media/gate.png` with it).
 *
 * A text is read decoded, which leaves every path in it that holds no `%` itself. As written it is read for the
 * others alone, so `media/gate.png%20old.jpg` names `media/gate.png old.jpg` and not `media/gate.png` too.
 */
function namedIn(texts: Iterable<string>, paths: string[]): Set<string> {
  const named = new Set<string>();
  const decoded = finder(paths, named);
  const asWritten = finder(paths.filter(p => p.includes('%')), named);
  for (const text of texts) {
    if (text.includes('%')) {
      decoded(unescaped(text));
      asWritten(text);
    } else {
      decoded(text);
    }
  }
  return named;
}

/**
 * What adds to `named`, for each place a text says `media/`, the longest of `paths` that fits there. It is looked
 * up among the sorted paths, so the work grows with the texts, never with texts times paths.
 */
function finder(paths: string[], named: Set<string>): (text: string) => void {
  const order = [...paths].sort(); // by UTF-16 units, as `<=` below compares
  const longest = order.reduce((n, p) => Math.max(n, p.length), 0);
  // Each path's longest beginning that is a path too. The longest that a text begins with is then the last path that
  // does not sort after it, or the first that fits among that path's ever shorter beginnings.
  const shorter = new Map<string, string | undefined>();
  let before: string | undefined;
  for (const path of order) {
    while (before !== undefined && !path.startsWith(before)) before = shorter.get(before);
    shorter.set(path, before);
    before = path;
  }
  return text => {
    if (order.length === 0) return;
    for (let at = text.indexOf(MEDIA); at >= 0; at = text.indexOf(MEDIA, at + 1)) {
      const rest = text.slice(at, at + longest);
      let low = 0;
      let high = order.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (order[mid] <= rest) low = mid + 1;
        else high = mid;
      }
      let near: string | undefined = order[low - 1];
      while (near !== undefined && !rest.startsWith(near)) near = shorter.get(near);
      if (near !== undefined) named.add(near);
    }
  };
}

/** A Map's picture `<id>` has a note beside it, `<id>.meta.json`, whose `filename` is the picture's. */
const NOTE = '.meta.json';

/**
 * The pictures Maps hold by their ids (`image_media_id`), each with its note. A note that is no JSON object, whose
 * `filename` is no plain file name, or beside which no such file lies names nothing, and so do two notes with one id.
 */
function mapPictures(media: Map<string, Uint8Array>, stay: FolderElement[]): Set<string> {
  const notes = new Map<unknown, string[]>();
  for (const path of media.keys()) {
    if (!path.endsWith(NOTE)) continue;
    const id = path.slice(path.lastIndexOf('/') + 1, -NOTE.length);
    const same = notes.get(id);
    if (same) same.push(path);
    else notes.set(id, [path]);
  }
  const named = new Set<string>();
  for (const id of new Set(stay.filter(e => e.type === 'map').map(e => e.body.image_media_id))) {
    const found = notes.get(id);
    if (found?.length !== 1) continue;
    const [note] = found;
    const filename = unreadObject(media.get(note)!)?.filename;
    if (typeof filename !== 'string' || /[/\\]|\.\./.test(filename)) continue;
    const picture = note.slice(0, note.lastIndexOf('/') + 1) + filename;
    if (media.has(picture)) named.add(note).add(picture);
  }
  return named;
}

/**
 * A carried file under `elements/` or `spatial/` that the folder reader did
 * not serve as an element (a name or a depth it passes over, no id, an id two
 * files hold), or a picture's note, read as the reader reads JSON
 * (`parseOutsideJson`: UTF-8, at most 200 deep, every number a double holds),
 * when it holds one JSON object.
 * Undefined otherwise: an array, text that is not JSON, or JSON the reader
 * refuses, which this write cannot rewrite without changing it, so it
 * travels byte for byte.
 */
function unreadObject(data: Uint8Array): Record<string, unknown> | undefined {
  let text: string;
  try {
    text = utf8.decode(data);
  } catch {
    return undefined;
  }
  const r = parseOutsideJson(text);
  if (!r.ok || r.value === null || typeof r.value !== 'object' || Array.isArray(r.value)) return undefined;
  return r.value as Record<string, unknown>;
}

/**
 * Whether a file's text writes an integer no double holds (`9007199254740993`,
 * which every JSON reader in JavaScript reads as `...992`): rewriting such a
 * file from its parse would change a number nobody edited, so it travels byte
 * for byte, its author fields with it (the author-fields fixture's case 8).
 * An integer past 2^53 that a double holds exactly (`9007199254740994`) is
 * read as written and does not count. Only integer literals: a decimal is read
 * as the nearest double by every reader alike. Strings are skipped, escapes
 * included; text that is not UTF-8 is no object to rewrite anyway.
 */
function writesUnheldInteger(data: Uint8Array): boolean {
  let text: string;
  try {
    text = utf8.decode(data);
  } catch {
    return false;
  }
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) { // a string: to its closing quote, over escapes
      for (i++; i < n && text.charCodeAt(i) !== 34; i++) if (text.charCodeAt(i) === 92) i++;
      continue;
    }
    if (c === 45 || (c >= 48 && c <= 57)) {
      let j = i + 1;
      while (j < n && /[0-9.eE+-]/.test(text[j])) j++;
      const token = text.slice(i, j);
      i = j - 1;
      if (/^-?(0|[1-9][0-9]*)$/.test(token) && token.replace('-', '').length > 15) {
        const read = Number(token);
        if (!Number.isFinite(read) || BigInt(read) !== BigInt(token)) return true;
      }
    }
  }
  return false;
}

/**
 * An element-folder file without its author fields, in the folder's own form
 * (`JSON.stringify(doc, null, 2)` and a newline, the other keys in their
 * order), or null when it holds none of them or holds no JSON object
 * (`doc` undefined): then it travels byte for byte. Only top-level keys go;
 * an `x_*` value that holds one of the names is the extension's, and stays.
 */
function withoutAuthorFields(doc: Record<string, unknown> | undefined): Uint8Array | null {
  if (doc === undefined) return null;
  const present = AUTHOR_FIELDS.filter(k => k in doc);
  if (!present.length) return null;
  // The object is this write's own read of the file, so the keys go from it in place.
  for (const k of present) delete doc[k];
  return new TextEncoder().encode(JSON.stringify(doc, null, 2) + '\n');
}

/**
 * `world.json` without its `came_in`: how many elements came in by which way, which a server tells a visitor of
 * the world that was read, and which says nothing of the copy. Every other key stays (OW-11). Untouched bytes
 * when there is none, or when a rewrite would change an integer no double holds, as with an element's file.
 */
function withoutWays(made: { data: Uint8Array; world: Record<string, unknown> }, raw: Uint8Array): Uint8Array {
  if (!('came_in' in made.world) || writesUnheldInteger(raw)) return made.data;
  const { came_in: _ways, ...rest } = made.world;
  return new TextEncoder().encode(JSON.stringify(rest, null, 2) + '\n');
}

/**
 * The producers `records/RECORDS.json` marks private (`"private": true`, the
 * boolean only), or none when there is no manifest. A manifest that is not a
 * JSON array of entries, or a private entry whose `producer` is not a name, is
 * refused: which records are private cannot be read, and none is left out by
 * guess (OW-8).
 */
function privateProducers(files: OwWorldFileEntry[]): string[] {
  const manifest = files.find(f => f.path === RECORDS_MANIFEST);
  if (!manifest) {
    // Written otherwise it would be no manifest, and every record in it that is marked private would travel.
    const odd = files.find(f => f.path.startsWith('records/') && foldName(f.path) === foldName(RECORDS_MANIFEST));
    if (odd) {
      throw new OwWorldFileError('name_case', `${odd.path} has to be called RECORDS.json: under its own name nothing says which records are private. Rename it, or pass { includePrivateRecords: true } to carry every record. Nothing was written.`);
    }
    return [];
  }
  const unreadable = (why: string): never => {
    throw new TypeError(`writeWorldFile: ${RECORDS_MANIFEST} ${why}, so which records are private cannot be read and none is left out by guess (spec §4.7, OW-8). Fix the manifest, or pass { includePrivateRecords: true } to carry every record. Nothing was written.`);
  };
  let doc: unknown;
  try {
    doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifest.data));
  } catch {
    unreadable('is not JSON');
  }
  if (!Array.isArray(doc)) unreadable('is not a JSON array of entries');
  const out: string[] = [];
  for (const entry of doc as unknown[]) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) unreadable('holds an entry that is not an object');
    const { producer, private: isPrivate } = entry as { producer?: unknown; private?: unknown };
    if (isPrivate !== true) continue;
    if (typeof producer !== 'string' || producer === '') unreadable('marks an entry private without a producer name');
    out.push(producer as string);
  }
  return out;
}

/**
 * Write a world file under one top-level folder `topDir`: the `mimetype`
 * marker first and stored, then `world.json` (without `api`) and the folder's
 * parts, in UTF-8 byte order, every entry stamped 1980-01-01 00:00, JSON
 * deflated and everything else stored (spec §4.7, OW-6, OW-7, OW-12, OW-13).
 * Any other file is left out. A tool's dot-folder in `files` travels, and
 * makes the result a private copy, not a portable `.owworld` (OW-7): leave it
 * out of `files` for a portable one. A share never carries one.
 *
 * `records/` travels byte-exact, except private records (OW-8, spec §4.5 rule
 * 11): every `records/<producer>/` whose entry in `records/RECORDS.json` says
 * `"private": true` (the boolean; `"true"` is not private; the name matched by
 * OW-18's fold, so `Fold` names `records/fold/`) is left out whole,
 * and `RECORDS.json` itself travels byte-exact, its private entries kept, so a
 * reader learns a producer was left out. Pass `{ includePrivateRecords: true }`
 * to carry them; then the manifest is not read and every record travels. No
 * manifest, nothing is private; one whose name differs only in case is refused
 * (`name_case`, since 4.302.2), since it would be read by nobody.
 *
 * Element files marked hidden (spec §4.8) travel byte for byte by default: a
 * world file is a copy, also of a person's own world. A share is the offering
 * tool's question: pass `{ includeHidden: false }` for a file made to hand to
 * someone else, and every element file whose JSON carries a top-level
 * `hidden` (anything but absent, `null` or `false`) is left out whole. A
 * share carries a file under `elements/` or the legacy `spatial/` only when
 * it was read as an element and no mark was found, and "read as an element"
 * is the folder reader's own verdict (the reader behind
 * `@onlyworlds/sdk/folder`): a `.json` file directly in a type folder, one
 * JSON object with a non-empty string `id`. Every
 * other file there is left out too, counted apart, since its mark cannot be
 * told: one that is not UTF-8 JSON (a write cut short, or text after the one
 * JSON value), nested more than 200 deep, holding a number too large for a
 * double, not an object, without an id, with another extension, deeper than
 * a type folder (a hidden element's file moved into `old/` by hand) or in a
 * folder that is no type. Of several files with one id the one the folder
 * reader serves travels and the others are counted there too; when any of
 * them is hidden none travels, since which file's mark is the element's
 * cannot be said (4.197.0 to 4.295.1 left all of them out, hidden or not).
 * Versions before 4.197.0 carried a file with another extension, or one
 * not directly in a type folder, whatever it held, and judged a file of
 * the other kinds by its own mark alone, so a hidden element's second,
 * unmarked file travelled; versions before 4.196.0 carried one that was not
 * JSON, and 4.195.0 threw on one too deep. A copy carries every such file
 * byte for byte and never rewrites it, as it is how a person moves their own
 * world, broken file included. Nothing else is rewritten: a visible
 * element's link to a hidden one keeps its id, which then names no file.
 * Pass `report: r => …` to learn `r.hiddenLeftOut`, the count left out, and
 * `r.unreadLeftOut` with `r.unreadPaths`, the files not read as an element.
 *
 * A share carries a file under `media/` only when something that travels names
 * it, so a picture that only a hidden element shows stays out with it (versions
 * to 4.295.1 carried all of `media/`). An element, or `world.json`, names a
 * file when its path (`media/gate.png`) stands in one of its strings, as
 * written or percent-encoded; where several fit at one place, the longest is
 * the one named. An `image_url` names its file also where the two write an
 * accent in two ways. A Map names its picture by `image_media_id`: the note
 * `<that id>.meta.json` anywhere under `media/` holds the picture's
 * `filename`, and the two travel together. A note that cannot be read, whose
 * `filename` is no plain file name or has no such file beside it, or that is
 * one of two with the same id, names nothing, and the share is made all the
 * same. What a file under `records/` names is not looked for.
 * `r.mediaLeftOut` lists the paths left out. A copy carries all of `media/`.
 *
 * A share carries no tool's dot-folder (`.atlas/`), whoever hands it over: a
 * tool keeps its own things there, whole copies of hidden elements among them.
 * `r.toolFilesLeftOut` lists the paths (versions 4.70.0 to 4.296.0 carried them
 * all). A dot-folder under `records/` is its producer's and travels with the
 * rest there.
 *
 * The author fields (OW-26), `created_by`, `changed_by`, `changed_via`,
 * `changed_client`, `doors` and `came_in`, record which member and which tool
 * wrote each element (a membership id, a door) and by which way it came into
 * the world it was read from, which means nothing to someone the world is
 * handed to (versions to 4.300.0 carried `came_in`). So by default every carried file under `elements/` or
 * `spatial/` that holds one JSON object leaves them out, whether or not the
 * folder reader serves it as an element (a file it passes over can still hold
 * them); `created_at` and `updated_at` stay. A file holding any of them is
 * rewritten without them in the folder's own form (two-space indent, a
 * trailing newline, the other keys in their order); one holding none, one
 * that holds an array or is not JSON, and one whose JSON the folder reader
 * refuses (nested more than 200 deep, or a number too large for a double) travel
 * byte for byte; so does one that writes a whole number no double holds exactly
 * (the first is 9007199254740993), which a rewrite would change. Outside those
 * two folders only `world.json` is touched: it loses `came_in`, the numbers a
 * visitor is served, unless it writes such a number, and its `api` block
 * always, and keeps every other key. `r.authorFieldsLeftOut` counts the element files
 * rewritten. Pass `{ includeAuthorFields: true }` for a byte copy of your own
 * folder, as an archive of your own world.
 *
 * Throws a `TypeError`, having written nothing, for an unknown option, an
 * `includePrivateRecords`, `includeHidden` or `includeAuthorFields` that is
 * not a boolean, a `report` that is not a function, and (unless private
 * records are asked for) a `RECORDS.json` that is not a JSON array of objects or that
 * marks an entry private without a producer name. Refuses (`OwWorldFileError`)
 * an unsafe path or `topDir`, a duplicate path, a name some disk cannot hold,
 * two names that fold to one, `world.json`, `elements/` or `spatial/` held only
 * in another case (`name_case`, as the readers refuse it; since 4.212.3), and a
 * world.json that is missing, will not parse (it may hold a key, so it is never
 * zipped raw) or has no `id`.
 */
export function writeWorldFile(files: OwWorldFileEntry[], topDir: string, opts: OwWriteWorldFileOptions = {}): Uint8Array {
  const { includePrivate, includeHidden, includeAuthorFields, report } = writeOptions(opts);
  if (pathFault(topDir) || topDir.includes('/')) throw new OwWorldFileError('unsafe_path');
  const seen = new Set<string>();
  for (const f of files) {
    if (pathFault(f.path)) throw new OwWorldFileError('unsafe_path');
    if (seen.has(f.path)) throw new OwWorldFileError('unsafe_path', `The path ${f.path} is listed twice.`);
    seen.add(f.path);
  }
  // A folder holding world.json, elements/ or spatial/ only in another case is one the readers refuse (folder spec
  // 4.8): writing it would drop that folder from a full copy and every element from a share, so it is refused here
  // too, as the Python package's writer refuses it.
  const misnamed = misnamedFixedName(files.map((f) => f.path));
  if (misnamed) {
    throw new OwWorldFileError('name_case', `The folder holds ${misnamed.found} where the folder format names ${misnamed.wanted}. Nothing was written.`);
  }
  // Matched by OW-18's fold, not exactly: on a disk that ignores case, a manifest's `Fold`
  // names the directory `fold`, and an exact match would let its private records travel.
  const left = new Set(includePrivate ? [] : privateProducers(files).map(foldName));
  const inPrivate = (path: string): boolean => {
    const segs = path.split('/');
    return segs.length > 2 && segs[0] === 'records' && left.has(foldName(segs[1]));
  };
  let hiddenLeftOut = 0;
  const unreadPaths: string[] = [];
  const mediaLeftOut: string[] = [];
  const toolFilesLeftOut: string[] = [];
  // Read only when something is to be left out: a byte copy of everything reads no element file.
  const read = includeHidden && includeAuthorFields ? undefined : readFolder(files);
  const elements = new Map(read?.elements.map(e => [e.path, e.body]));
  let kept = files.filter(f => carried(f.path) && !inPrivate(f.path));
  const worldFile = kept.find(f => f.path === WORLD_FILE);
  if (!worldFile) throw new OwWorldFileError('not_a_world');
  if (!includeHidden && read) {
    // A share carries a file under elements/ or spatial/ only when it was read as an element and no mark was found,
    // and one under media/ only when something that travels names it.
    const { stay, hidden } = judged(files, read);
    const media = new Map(kept.filter(f => f.path.startsWith(MEDIA)).map(f => [f.path, f.data]));
    const travels = mapPictures(media, stay);
    if (media.size > 0) {
      const { world } = withoutLink(worldFile.data, parseWorld(worldFile.data));
      const bodies = [world, ...stay.map(e => e.body)];
      for (const path of namedIn(textsIn(bodies), [...media.keys()])) travels.add(path);
      const own = picturesAmong(media.keys());
      for (const body of bodies) {
        const path = own(body.image_url);
        if (path !== null) travels.add(path);
      }
    }
    for (const e of stay) travels.add(e.path);
    kept = kept.filter(f => {
      if (travels.has(f.path)) return true;
      if (inDotFolder(f.path)) toolFilesLeftOut.push(f.path);
      else if (media.has(f.path)) mediaLeftOut.push(f.path);
      else if (!underElementFolders(f.path)) return true;
      else if (hidden.has(f.path)) hiddenLeftOut++;
      else unreadPaths.push(f.path);
      return false;
    });
    unreadPaths.sort(byCodePoint);
    mediaLeftOut.sort(byCodePoint);
    toolFilesLeftOut.sort(byCodePoint);
  }
  const keys = kept.map(f => `${topDir}/${f.path}`);
  for (const key of keys) {
    const bad = nameFault(key);
    if (bad) throw new OwWorldFileError('name', `The path ${key}: ${bad}.`);
  }
  checkCollisions([MARKER_NAME, ...keys]);
  checkFileAndFolder(new Set([MARKER_NAME, ...keys]));

  const input: Zippable = {
    [MARKER_NAME]: [new TextEncoder().encode(WORLD_FILE_MEDIA_TYPE), { level: 0, mtime: STAMP }],
  };
  let authorFieldsLeftOut = 0;
  for (const f of [...kept].sort((a, b) => byCodePoint(a.path, b.path))) {
    let data = f.data;
    if (f.path === WORLD_FILE) {
      const made = withoutLink(data, parseWorld(data));
      data = includeAuthorFields ? made.data : withoutWays(made, data);
    } else if (!includeAuthorFields && !writesUnheldInteger(f.data)) {
      const doc = elements.get(f.path) ?? (underElementFolders(f.path) ? unreadObject(f.data) : undefined);
      const bare = withoutAuthorFields(doc);
      if (bare) { data = bare; authorFieldsLeftOut++; }
    }
    input[`${topDir}/${f.path}`] = [data, { level: /\.json$/i.test(f.path) ? 6 : 0, mtime: STAMP }];
  }
  const zip = zipSync(input);
  report?.({ hiddenLeftOut, authorFieldsLeftOut, unreadLeftOut: unreadPaths.length, unreadPaths, mediaLeftOut, toolFilesLeftOut });
  return zip;
}
