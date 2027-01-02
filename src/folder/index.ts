/**
 * `@onlyworlds/sdk/folder`: a world folder as the client's source. `folderFetch(entries)` is a
 * `fetch` that answers the client's reads from a folder's files, as the platform answers them for
 * the world's owner, so a tool that reads through `OwV2Client` reads a folder by changing one line:
 *
 * ```ts
 * import { OwV2Client } from '@onlyworlds/sdk';
 * import { folderFetch, entriesFromDirectory } from '@onlyworlds/sdk/folder';
 *
 * const client = new OwV2Client({ fetch: folderFetch(await entriesFromDirectory('./my-world')) });
 * const page = await client.list('character');
 * ```
 *
 * `entries` is the list `readWorldFile` returns, so a `.owworld` file is a source too:
 * `folderFetch(readWorldFile(bytes).files)`. The source reads its entries once, on the first
 * request, and answers from that snapshot: when the folder changes, make a new fetch.
 *
 * What it answers: `GET /world/`, `GET /{type}/` (the platform's filters, order, cursor, `fields`
 * and `expand`), `GET /{type}/{id}/`, `GET /search` and `GET /health/`. Everything else refuses with
 * one answer, a 501 whose error code is `not_in_a_folder` (an `OwApiError` with that status and
 * code): every write, before anything is read; `/changes`, `/me`, members, files, proposals, the
 * draught, the account routes; and `as=` or `world=` on a read, which name a reader or a world on
 * the platform. Hidden elements are served with their `hidden: true`, since a folder is its
 * holder's own view. Leave the client's `world` option unset: it sends `world=`.
 *
 * The client needs no key with this fetch (nothing leaves the process); one given is never read.
 * `entriesFromDirectory` is for Node and loads `node:fs` only when called, so a browser imports
 * this subpath safely; there a tool builds the entries from its own files. A tool that watches a
 * folder asks `countsPath(path)` whether a new file is one the source reads, before reading again.
 */

import { refuseUnknownOptions } from '../options';
import { LOCAL_FETCH } from '../v2/local-fetch';
import { foldName as fold, segmentFault, type OwWorldFileEntry } from '../world-file';
import { elementFilename, elementFilenameFullId, unsafeIdWhy } from '../convert/folder';
import { picturesAmong } from '../own-picture';
import type { OutsideJsonFault } from '../outside-json';
import { countsPath, readFolder, type FolderSnapshot, type OwFolderReadReport } from './read';
import { readDirectory } from './disk';
import {
  NOT_IN_A_FOLDER, NOT_IN_A_FOLDER_MESSAGE, NOT_IN_A_FOLDER_STATUS, Query, Served, asksThePlatform, getAnswer, isType,
  listAnswer, refusal, searchAnswer, unreadable, worldAnswer, type Answer,
} from './serve';

export { NOT_IN_A_FOLDER, NOT_IN_A_FOLDER_MESSAGE, NOT_IN_A_FOLDER_STATUS, countsPath };

const needString = (fn: string, what: string, value: unknown): void => {
  if (typeof value !== 'string') throw new TypeError(`${fn}: ${what} must be a string, got ${value === null ? 'null' : typeof value}`);
};
const needName = (fn: string, name: unknown): string | null => {
  if (name === undefined || name === null) return null;
  needString(fn, 'name', name);
  return name as string;
};

/**
 * Why an element id cannot name a file in a world folder, or null when it can (folder spec §3.2, since 4.226.0):
 * it is empty, holds `/` or `\`, a colon or a control character from U+0000 to U+001F, is `.` or `..`, or
 * `<id>.json` is a name the world file's check refuses (`fileNameFault`). Checked on the id alone, whatever the
 * element's name, since the collision rule can fall back to the full id. The words are those of the folder
 * writer's refusal (`worldFolderFiles`), which calls this same check.
 */
export function elementIdFault(id: string): string | null {
  needString('elementIdFault', 'id', id);
  return unsafeIdWhy(id);
}

/**
 * Why one file name would not land on every disk, by the world file's check (OW-22), or null (since 4.226.0):
 * it holds `<`, `>`, `:`, `"`, `|`, `?`, `*` or a control character, ends in a dot or a space, or is a Windows
 * device name before its first dot (`con.json`). One name, no `/`. `writeWorldFile` refuses a path holding such
 * a name, and `elementIdFault` asks it of `<id>.json`.
 */
export function fileNameFault(name: string): string | null {
  needString('fileNameFault', 'name', name);
  return segmentFault(name);
}

/** What `ownPictures` returns: hand it an `image_url`, and it gives the path of the file that is the picture, or null. */
export type OwPictureLookup = (imageUrl: unknown) => string | null;

/**
 * Which file of a world folder is an element's own picture.
 *
 * An `image_url` is most often an address on the web. In a world folder, and in an `.owworld` file, it may instead be
 * the path of a file that lies there, under `media/`: `"image_url": "media/mara.png"`. The world's own `image_url`, in
 * `world.json`, may be one too. To show such a picture you need the file it means, and the path alone is not always the
 * file's name to the letter: it can be percent-encoded, or write an accent in another way than the disk does.
 *
 * ```ts
 * import { readWorldFile } from '@onlyworlds/sdk';
 * import { ownPictures } from '@onlyworlds/sdk/folder';
 *
 * const { files } = readWorldFile(bytes);
 * const pictureOf = ownPictures(files.map((f) => f.path));
 * const path = pictureOf(element.image_url); // 'media/mara.png', or null
 * const picture = files.find((f) => f.path === path)?.data;
 * ```
 *
 * **In:** the paths of the folder's files, from the folder, with `/` between the parts. All of them will do; only those
 * under `media/` can be named. `entriesFromDirectory` does not list `media/`, so for a folder on a disk list it
 * yourself. The list is read once: when files come or go, make a new lookup.
 *
 * **Out, for each `image_url` you ask:** the path of the file, spelled as in your list. Or null, when there is no such
 * file, when the path leads out of the folder (`..`), and for every value that does not begin with `media/`, a web
 * address among them. So where a value begins with `media/` and the answer is null, show no picture, never a broken one.
 *
 * - **The file may be no picture.** Nobody looks into it here: `media/letter.txt` is found as well. Look at what it
 *   holds before you draw it.
 * - **Never send the path online.** It means something only beside its folder, and on onlyworlds.com it would be a
 *   broken picture. Upload the file (`uploadImage`) and send the address you get, or leave `image_url` out and say that
 *   the picture stayed behind. An element with no picture online is then no reason to take the path out of the folder.
 *
 * How it looks: for the path as written, upper and lower case told apart; then percent-decoded; then both once more with
 * every accent written one way (Unicode NFC). Two files that only that last look can't tell apart are neither.
 */
export function ownPictures(paths: Iterable<string>): OwPictureLookup {
  const all = typeof paths === 'string' || paths === null || paths === undefined || typeof paths[Symbol.iterator] !== 'function' ? null : [...paths];
  if (!all?.every((p) => typeof p === 'string')) throw new TypeError('ownPictures takes the paths of a folder\'s files, a list of strings: files.map((f) => f.path)');
  return picturesAmong(all);
}

/**
 * A name as the folder format compares names (since 4.226.0): NFC, then simple case folding, both at Unicode
 * 15.1 (OW-18). Two file names in one type folder whose folds are equal are one name to a case-insensitive disk;
 * the folder writer's collision rule and its case refusal compare by this.
 */
export function foldName(name: string): string {
  needString('foldName', 'name', name);
  return fold(name);
}

/**
 * The short file name the folder format gives an element (folder spec §3.2, since 4.226.0): `<slug>--<tail>.json`,
 * the slug made from the name and the tail the id's last eight code points (dashes dropped first when the cut
 * would begin with one or hold two), or `<id>.json` when the name gives no slug. It does not check the id: ask
 * `elementIdFault` first.
 */
export function elementFileName(id: string, name?: string | null): string {
  needString('elementFileName', 'id', id);
  return elementFilename(id, needName('elementFileName', name));
}

/**
 * The long file name the collision rule gives every element of a group but the first (folder spec §3.2, since
 * 4.226.0): `<slug>--<id>.json`, or `<id>.json` when the name gives no slug. It does not check the id.
 */
export function elementFileNameFullId(id: string, name?: string | null): string {
  needString('elementFileNameFullId', 'id', id);
  return elementFilenameFullId(id, needName('elementFileNameFullId', name));
}
export type { OwFolderReadReport, OwFolderServed, OwFolderSkip, OwFolderSkipReason, OwFolderWorldFault } from './read';
export { elementIdFor } from './element-id';
export type { OwWorldFileEntry };
/** The 22 element type slugs, as a served file's `type` names one (the main entry's `ElementType`). */
export type { ElementType } from '../v2/types.generated';

export interface OwFolderFetchOptions {
  /** Called once, when the first request reads the entries: each file served (its path, type, id and name), and each file skipped with why. */
  onRead?: (report: OwFolderReadReport) => void;
}

/** The path a request names, as the platform's routes read it: after `/api/v2` when the URL holds it, no trailing slash. */
function routeOf(url: URL): string[] {
  let path = url.pathname;
  const at = path.indexOf('/api/v2/');
  if (at !== -1) path = path.slice(at + '/api/v2'.length);
  else if (path.endsWith('/api/v2')) path = '/';
  return path.split('/').filter((s, i, all) => !(s === '' && (i === 0 || i === all.length - 1))).map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
}

function respond(answer: Answer): Response {
  return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
}

function answerFor(
  served: Served | null, url: URL, misnamed: { found: string; wanted: string } | null = null, worldFault: OutsideJsonFault | null = null,
): Answer {
  const route = routeOf(url);
  const q = new Query(url.searchParams);
  if (route.length === 1 && route[0] === 'health') return served ? { status: 200, body: { status: 'ok' } } : unreadable(misnamed, worldFault);
  const known = (route.length === 1 && (route[0] === 'world' || route[0] === 'search' || isType(route[0])))
    || (route.length === 2 && isType(route[0]));
  if (!known) return refusal();
  if (!served) return unreadable(misnamed, worldFault);
  if (asksThePlatform(q)) return refusal();
  if (route[0] === 'world') return worldAnswer(served);
  if (route[0] === 'search') return searchAnswer(served, q);
  const type = route[0];
  if (!isType(type)) return refusal();
  return route.length === 1 ? listAnswer(served, type, q) : getAnswer(served, type, route[1], q);
}

function checkEntries(entries: unknown): OwWorldFileEntry[] {
  if (!Array.isArray(entries)) throw new TypeError('folderFetch takes the folder\'s files, an array of { path, data }; nothing was read');
  for (const e of entries) {
    if (!e || typeof e !== 'object' || typeof (e as OwWorldFileEntry).path !== 'string' || !((e as OwWorldFileEntry).data instanceof Uint8Array)) {
      throw new TypeError('folderFetch: each entry is { path: string, data: Uint8Array }, its path relative to the world\'s folder and /-separated');
    }
  }
  return [...entries];
}

/**
 * A `fetch` answering the client's reads from a world folder's files (`{path, data}`, relative to
 * the world's folder, `/`-separated): pass it as `new OwV2Client({ fetch: folderFetch(entries) })`.
 * Read once, on the first request. A write, or a route only the platform can answer, is refused
 * with a 501 `not_in_a_folder`.
 */
export function folderFetch(entries: readonly OwWorldFileEntry[], opts: OwFolderFetchOptions = {}): typeof globalThis.fetch {
  refuseUnknownOptions('folderFetch', opts, ['onRead']);
  if (opts.onRead !== undefined && typeof opts.onRead !== 'function') throw new TypeError('folderFetch: onRead is a function');
  const files = checkEntries(entries);
  let served: Served | null | undefined;
  let misnamed: { found: string; wanted: string } | null = null;
  let worldFault: OutsideJsonFault | null = null;
  const read = (): Served | null => {
    if (served === undefined) {
      const snapshot: FolderSnapshot = readFolder(files);
      misnamed = snapshot.report.misnamed;
      worldFault = snapshot.report.worldFault ?? null;
      served = snapshot.world ? new Served(snapshot) : null;
      opts.onRead?.(snapshot.report);
    }
    return served;
  };
  const fetchFolder = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = typeof input === 'object' && input !== null && !(input instanceof URL) ? (input as Request) : undefined;
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    // Reads only: every other method is refused before anything is read.
    if (method !== 'GET') return respond(refusal());
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : (request as Request).url;
    const s = read();
    return respond(answerFor(s, new URL(href, 'http://folder.invalid/'), misnamed, worldFault));
  };
  Object.defineProperty(fetchFolder, LOCAL_FETCH, { value: true });
  return fetchFolder as typeof globalThis.fetch;
}

/**
 * Node only: the files of the world folder at `path` that the folder source reads (`world.json`,
 * `elements/`, and the legacy `spatial/`), as the entries `folderFetch` takes, in code point order.
 * Dot-prefixed folders and files are never read, nor a browser's or editor's swap file. `node:fs` is
 * loaded only when this is called.
 *
 * `path` may be a link itself, or lie under one: it is resolved once, at the start. Under it nothing is
 * read through a link (a symbolic link, a Windows junction or mount point): one at `world.json`,
 * `elements`, `spatial`, a type folder or a file is passed over without a word, and for one put there
 * while the folder is read, the folder is read again. A file deleted meanwhile is left out, and one saved
 * meanwhile is read again. When that still goes on at the fifth time, this throws an Error naming the path.
 *
 * A top-level name the folder format fixes, written in another case (`Elements/`, `World.json`), is
 * collected as written, so the folder source reports it as `misnamed` and reads no elements, as a
 * world file with the same name does.
 */
export async function entriesFromDirectory(path: string): Promise<OwWorldFileEntry[]> {
  if (typeof path !== 'string' || path === '') throw new TypeError('entriesFromDirectory takes the path of a world folder, a string');
  return readDirectory(path);
}
