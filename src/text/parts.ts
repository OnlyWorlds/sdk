/**
 * An office file as its parts: a zip whose members are unpacked one by one, only when a reader asks, and never past a
 * limit. Module-internal: not in the package's exports.
 */
import { centralDirectory, inflateEntry, type CdEntry } from '../world-file';
import { Refused } from './refused';
import { elements, parseXml, type XmlNode } from './xml';

/** What the parts that are read may unpack to, all together. A long novel in Word is some 10 MB. */
export const UNPACKED_MAX = 64 * 1024 * 1024;

export interface Relation {
  type: string;
  /** The part it leads to, or an address outside the file. */
  target: string;
  outside: boolean;
}

export class Parts {
  private readonly entries = new Map<string, CdEntry>();
  private left = UNPACKED_MAX;

  constructor(private readonly bytes: Uint8Array) {
    let all: CdEntry[];
    try {
      all = centralDirectory(bytes);
    } catch {
      throw new Refused('damaged', 'a zip that cannot be opened');
    }
    for (const e of all) {
      const name = key(e.name);
      // Two parts of one name: one program would show the first, another the second. Nobody's file has that by accident.
      if (this.entries.has(name)) throw new Refused('damaged', `${e.name} is in it twice`);
      if (otherNames(bytes, e).some((n) => key(n) !== name)) throw new Refused('damaged', `${e.name} has another name as well`);
      this.entries.set(name, e);
    }
  }

  has(name: string): boolean {
    return this.entries.has(key(name));
  }

  /** Whether a part of such a name is in it. Names come in lower case. */
  some(test: RegExp): boolean {
    return [...this.entries.keys()].some((name) => test.test(name));
  }

  /** A part's bytes, or null when the file has none of that name. */
  read(name: string): Uint8Array | null {
    const entry = this.entries.get(key(name));
    if (entry === undefined) return null;
    if (entry.flags & 1) throw new Refused('locked', `${name} is encrypted`);
    // The size it says is asked first, and unpacking stops when it turns out to be more.
    if (entry.usize > this.left) throw new Refused('too_large', `${name} unpacks to more than is read`);
    this.left -= entry.usize;
    try {
      return inflateEntry(this.bytes, entry);
    } catch {
      throw new Refused('damaged', `${name} cannot be unpacked`);
    }
  }

  xml(name: string): XmlNode | null {
    const data = this.read(name);
    return data === null ? null : parseXml(data);
  }

  /** The part that holds the document itself, in an Office file; null in any other. */
  main(): { name: string; root: XmlNode } | null {
    const said = [...this.relations('').values()].find((r) => r.type === 'officeDocument' && !r.outside)?.target;
    const name = [said, 'word/document.xml', 'xl/workbook.xml'].find((n) => n !== undefined && this.has(n));
    // Another ending is Excel's binary form.
    return name === undefined || !/\.xml$/i.test(name) ? null : { name, root: this.xml(name)! };
  }

  /** What a part points at, by id. `''` is the file itself. */
  relations(part: string): Map<string, Relation> {
    const slash = part.lastIndexOf('/') + 1;
    const folder = part.slice(0, slash);
    const out = new Map<string, Relation>();
    const root = this.xml(`${folder}_rels/${part.slice(slash)}.rels`);
    for (const r of elements(root ?? undefined, 'rel:Relationship')) {
      const { Id, Type = '', Target = '', TargetMode } = r.attrs;
      if (Id === undefined) continue;
      const outside = TargetMode === 'External';
      out.set(Id, { type: Type.slice(Type.lastIndexOf('/') + 1), target: outside ? Target : resolve(folder, Target), outside });
    }
    return out;
  }
}

/**
 * The other places a zip names an entry: before its bytes, and in a field some programs go by (Info-ZIP's Unicode path,
 * 0x7075). Where one differs, two programs open two different files.
 */
function otherNames(bytes: Uint8Array, e: CdEntry): string[] {
  const text = (b: Uint8Array): string => new TextDecoder(e.flags & 0x0800 || !e.nonAscii ? 'utf-8' : 'latin1').decode(b);
  const u16 = (b: Uint8Array, at: number): number => b[at] | (b[at + 1] << 8);
  const start = e.offset + 30;
  const out = e.nonAscii ? [] : [text(bytes.subarray(start, start + u16(bytes, e.offset + 26)))];
  for (let at = 0; at + 4 <= e.extra.length; at += 4 + u16(e.extra, at + 2)) {
    if (u16(e.extra, at) === 0x7075) out.push(new TextDecoder().decode(e.extra.subarray(at + 9, at + 4 + u16(e.extra, at + 2))));
  }
  return out;
}

/** One spelling of a part's name: these formats compare names without regard to case. */
const key = (name: string): string => name.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();

function resolve(folder: string, target: string): string {
  const out: string[] = [];
  let path = target.split(/[?#]/, 1)[0];
  try { path = decodeURIComponent(path); } catch { /* as written */ }
  for (const step of (path.startsWith('/') ? path : folder + path).split('/')) {
    if (step === '..') out.pop();
    else if (step !== '' && step !== '.') out.push(step);
  }
  return out.join('/');
}
