/**
 * A world folder read off the disk, through no link: what `entriesFromDirectory` does. `node:fs` is
 * loaded only when it is called, so a browser imports this file safely.
 *
 * Module-internal: not in the package's exports.
 */

import type { BigIntStats } from 'node:fs';
import { foldName, type OwWorldFileEntry } from '../world-file';
import { byCodePoint, isTransientPath } from './read';

/** How many times a folder that changes while it is read is listed before the read fails, and a file read each time. */
const TRIES = 5;
/** Files read side by side. */
const WIDTH = 32;
const BIG = { bigint: true } as const;

/** A link stands, or stood, on the way to a file of the world. */
class Linked extends Error {}
/** Not there (any more); a link that leads round to itself is no file either. */
const isGone = (e: unknown): boolean => ['ENOENT', 'ENOTDIR', 'ELOOP'].includes((e as NodeJS.ErrnoException)?.code ?? '');
const sameId = (a: BigIntStats, b: BigIntStats): boolean => a.dev === b.dev && a.ino === b.ino;

/**
 * Each round lists the folder and reads the files it does not hold yet; the first round in which every
 * file listed was read is the answer, that list and nothing else: a file read before and renamed since is
 * there under its new name only. A file gone at its turn is left out unless the next list has it,
 * a file saved meanwhile is read again alone, and with the world's own folder away the list itself fails.
 */
export async function readDirectory(path: string): Promise<OwWorldFileEntry[]> {
  const fs = await import('node:fs/promises');
  const { realpath } = await import('node:fs');
  const { dirname, join } = await import('node:path');

  // The caller's path may be a link: it is resolved here, once. Some drives give no final path (`final`
  // false): there Node's own walk down the links finds the folder.
  let final = true;
  const root = await fs.realpath(path).catch(() => {
    final = false;
    return new Promise<string>((ok, no) => realpath(path, (e, real) => (e ? no(e) : ok(real))));
  });
  // False once the drive is seen to number an open file otherwise than the same file by its path.
  let numbered = true;
  /** What this round listed and could not read. */
  let missed: string | null = null;

  /** Every part of the way to a file, from the drive down, looked at and not followed: the file is the last. */
  const wayTo = async (file: string): Promise<BigIntStats[]> => {
    const parts: string[] = [];
    for (let p = file; p !== dirname(p); p = dirname(p)) parts.unshift(p);
    const seen: BigIntStats[] = [];
    for (const p of parts) {
      seen.push(await fs.lstat(p, BIG));
      if (seen[seen.length - 1].isSymbolicLink()) throw new Linked();
    }
    return seen;
  };

  /**
   * Throws when a folder is not where its path says: its final path is another, or a part of the way down is
   * a link. A drive that spells the final path in another case is looked at part by part.
   */
  const inItsPlace = async (dir: string): Promise<void> => {
    const real = final ? await fs.realpath(dir) : '';
    if (real === dir) return;
    if (final && foldName(real) !== foldName(dir)) throw new Linked();
    await wayTo(dir);
  };

  /** The paths of the files that count, links passed over. */
  const list = async (): Promise<string[]> => {
    const out: string[] = [];
    const walk = async (dir: string, prefix: string, depth: number): Promise<void> => {
      const found = await fs.readdir(dir, { withFileTypes: true }).catch((e) => {
        if (!prefix || !isGone(e)) throw e;
        missed = dir;
        return [];
      });
      for (const d of found) {
        if (d.name.startsWith('.')) continue;
        const rel = prefix ? `${prefix}/${d.name}` : d.name;
        // At the top, a name is taken by its fold, so one written in another case reaches misnamedFixedName.
        const top = depth === 0 ? foldName(d.name) : '';
        if (d.isDirectory() && depth < 2 && (depth > 0 || top === 'elements' || top === 'spatial')) await walk(join(dir, d.name), rel, depth + 1);
        else if (d.isFile() && (top === 'world.json' || (depth === 2 && d.name.endsWith('.json'))) && !isTransientPath(rel)) out.push(rel);
      }
    };
    await walk(root, '', 0);
    await inItsPlace(root);
    return out;
  };

  /**
   * Whether the drive numbers an open file otherwise than the same file by its path (`at`): the file is
   * opened again, five times, and each time the two differ while the number by its path stands still. A
   * file saved meanwhile has a new number by its path too.
   */
  const numbersOtherwise = async (file: string, at: BigIntStats): Promise<boolean> => {
    for (let n = 0; n < TRIES; n++) {
      const fh = await fs.open(file, 'r');
      try {
        if (sameId(await fh.stat(BIG), at) || !sameId(await fs.lstat(file, BIG), at)) return false;
      } finally {
        await fh.close();
      }
    }
    return true;
  };

  /**
   * One file's bytes, or null when the file opened is not known to be the one at its place in the world.
   * The final path is asked of the file's folder, since a file with two names (a hard link) may answer by
   * the other; the file itself is then looked at, no link and the one that is open. So a link that is there
   * is seen, and one that was there when the file was opened and is gone again. What is left is a link put
   * in, taken out and put in again between the single steps of one file's reading.
   */
  const read = async (file: string): Promise<Uint8Array | null> => {
    const byId = numbered;
    const before = final && byId ? null : await wayTo(file);
    const fh = await fs.open(file, 'r');
    try {
      const open = await fh.stat(BIG);
      if (final) await inItsPlace(dirname(file));
      const way = before ? await wayTo(file) : [await fs.lstat(file, BIG)];
      const at = way[way.length - 1];
      if (before && !before.every((st, i) => sameId(st, way[i]))) return null;
      if (byId && !sameId(open, at)) {
        if (await numbersOtherwise(file, at)) numbered = false;
        return null;
      }
      // Without the number, the size and the time of the last write must agree.
      if (!byId && (open.size !== at.size || open.mtimeMs !== at.mtimeMs)) return null;
      return new Uint8Array(await fh.readFile());
    } finally {
      await fh.close();
    }
  };

  const held = new Map<string, Uint8Array>();
  for (let n = 1; ; n++) {
    missed = null;
    let linked: string | null = null;
    const listed = await list().catch((e): string[] => {
      if (!(e instanceof Linked)) throw e;
      linked = root;
      return [];
    });
    const names = new Set(listed);
    for (const rel of held.keys()) if (!names.has(rel)) held.delete(rel);
    const rest = listed.filter((rel) => !held.has(rel));
    let next = 0;
    let failed: unknown;
    // Every reader ends, its file closed, before the folder is listed again or the read fails.
    await Promise.all(Array.from({ length: WIDTH }, async () => {
      while (!linked && !failed && next < rest.length) {
        const rel = rest[next++];
        const file = join(root, rel);
        let data: Uint8Array | null = null;
        let refused: unknown;
        for (let t = 0; !data && !linked && t < TRIES; t++) {
          data = await read(file).catch((e) => {
            if (e instanceof Linked) linked = file;
            else if (!isGone(e)) refused = e;
            return null;
          });
        }
        if (data) held.set(rel, data);
        else {
          missed = file;
          // Windows refuses a file in the middle of a save too, so only one refused in every round fails the read.
          failed ??= refused;
        }
      }
    }));
    // Read afresh: a folder that is a link now is passed over whole, none of its files kept from before.
    if (linked) held.clear();
    const unread = linked ?? missed;
    if (!unread) break;
    if (n === TRIES) throw failed ?? new Error(`entriesFromDirectory: ${unread} was changed, or a link put in its place, each time it was read; no link is read through`);
  }
  return [...held].map(([rel, data]) => ({ path: rel, data })).sort((a, b) => byCodePoint(a.path, b.path));
}
