/**
 * `@onlyworlds/sdk/mcp`: the hosted MCP door's read tools, answered on this computer from world folders.
 * `folderMcpTools(worlds)` gives the tool definitions, resources and templates the door lists, and a
 * `callTool` and a `readResource` that answer as the door answers, each world read through an
 * `OwV2Client` on `folderFetch(entries)`. No transport, no MCP library, no file system: a server wraps
 * it (stdio, a pipe, HTTP), and the same layer answers for a folder on disk, a `.owworld` file's entries
 * or a browser's folder handle.
 *
 * ```ts
 * import { entriesFromDirectory } from '@onlyworlds/sdk/folder';
 * import { folderMcpTools } from '@onlyworlds/sdk/mcp';
 *
 * const mcp = folderMcpTools([{ entries: await entriesFromDirectory('./my-world') }]);
 * mcp.tools;                                              // as tools/list carries them
 * await mcp.callTool('list_elements', { type: 'character' }); // a CallToolResult, as the door's
 * ```
 *
 * The tools are the door's read tools a folder can answer, by the door's names, parameters and
 * answers: `list_element_types`, `get_element_schema`, `search_schema`, `list_worlds`, `get_me`, `get_world`,
 * `list_elements`, `count_elements`, `get_element` and `search_elements`; the resources `onlyworlds://schema` and
 * `onlyworlds://world`, the templates `onlyworlds://schema/{type}` and
 * `onlyworlds://element/{type}/{id}`. What a folder cannot answer (`get_changes`, `get_draught`,
 * `list_files`, `read_file`, the writes) is not listed, and a call to it is the door's answer to a
 * tool it does not have. `world` on a call is the id in the world's `world.json` (as `list_worlds`
 * lists it); left out, it is the one world served. The definitions and the schema tools' answers were read from the
 * live door when the package was built (`door.json`, `schemaVersion`), never retyped.
 *
 * Every read goes through each world's client, as its owner reads it: the list, the element and the
 * world; the search is the server's word rule (the folder source's) over the elements the client serves, so
 * what `include_room` and `include_proposed` leave out is left out before the limit, as the door does.
 */

import { refuseUnknownOptions } from '../options';
import { OwV2Client } from '../v2/client';
import type { ElementType } from '../v2/types.generated';
import type { OwWorldFileEntry } from '../world-file';
import { fold, isCharterElement, isRoomElement } from '../room';
import { charterOf } from '../charter';
import { strandOf } from '../strand';
import { PROPOSED_MARK, handsOnAsProposed } from '../review';
import { folderFetch } from '../folder/index';
import { byCodePoint, uuidKey } from '../folder/read';
import {
  NOT_IN_A_FOLDER, NOT_IN_A_FOLDER_DOC, keelAnswerOf, pyStrip, searchAsk, searchHits, searchRow, type SearchAsk, validateFields, sortText,
} from '../folder/serve';
import { brokenCount, checkArgs } from './args';
import { ADDRESS_MAX, cut } from '../folder/quoted';
import { addDateLabels, addWorldLabels, namedCalendarId } from './date-labels';
import { cutRepr, pyDumps, pyStrRepr } from './py';
import doorJson from './door.json';

export type { OwWorldFileEntry };

// --- the vendored door ---------------------------------------------------------------------------

interface DoorTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations: Record<string, unknown>;
  here: string;
}

interface ElementSchema {
  type: string;
  text: string[];
  integer: string[];
  single_link: string[];
  multi_link: string[];
  generic: { element_type_field: string; element_id_field: string }[];
  link_targets: Record<string, string>;
  output_order: string[];
}

interface Door {
  read_at: string;
  schema_version: string;
  tools: DoorTool[];
  resources: OwMcpResource[];
  resourceTemplates: OwMcpResourceTemplate[];
  list_element_types: Record<string, string>;
  element_schemas: Record<string, ElementSchema>;
}

const DOOR = doorJson as unknown as Door;
const TYPE_SLUGS = Object.keys(DOOR.list_element_types) as ElementType[];
/** get_me's `front_door.charter_text`: at most this many code points of the Charter's description, as the server cuts it. */
const CHARTER_TEXT_MAX = 20000;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

// --- the public shapes ----------------------------------------------------------------------------

/**
 * What the tools ask of a world's client, all reads: an `OwV2Client` is one, on `folderFetch(entries)` for
 * a folder. Written as its shape, so a client from the package's main entry fits it.
 */
export interface OwMcpReader {
  list(type: string, params: { limit?: number; cursor?: string; filter?: Record<string, string>; ids?: string[]; createdBy?: string }): Promise<{ data: object[]; has_more: boolean; next_cursor: string | null }>;
  get(type: string, id: string): Promise<object>;
  getWorld(): Promise<object>;
}

/**
 * One world the tools serve: its files (`entries`, as `folderFetch` takes them), or a client that reads it.
 * Its id, name and slug are its own body's (`GET /world`, a folder's `world.json`), read on the first call.
 */
export interface OwMcpWorld {
  /** The world's files, `{ path, data }` relative to its folder: read through `folderFetch(entries)`. */
  entries?: readonly OwWorldFileEntry[];
  /** A client that reads the world as its owner: an `OwV2Client` (on `folderFetch` for a folder). Give `entries` or `client`, not both. */
  client?: OwMcpReader;
}

export interface OwMcpToolsOptions {
  /**
   * True: each tool exactly as the hosted door serves it. Default false: each description opens with the sentence
   * saying it answers on this computer, and what the door says of worlds open to everyone, which only a sign-in there
   * reads, is left out (the `world` argument's words, `openWorldHint`, a paragraph of `list_worlds`).
   */
  asServed?: boolean;
}

/** A tool as `tools/list` carries it. */
export interface OwMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations: Record<string, unknown>;
}

/** A resource as `resources/list` carries it. */
export interface OwMcpResource {
  name: string;
  uri: string;
  description: string;
  mimeType: string;
}

/** A resource template as `resources/templates/list` carries it. */
export interface OwMcpResourceTemplate {
  name: string;
  uriTemplate: string;
  description: string;
  mimeType: string;
}

/** One text content item. */
export interface OwMcpTextContent {
  type: 'text';
  text: string;
}

/**
 * A tool's answer, shaped as MCP's `CallToolResult` and as the door answers: the JSON as text content
 * and as `structuredContent`, the same value; a refusal as text alone, with `isError` true.
 */
export interface OwMcpCallToolResult {
  content: OwMcpTextContent[];
  structuredContent?: Record<string, unknown>;
  isError: boolean;
}

/** A resource read's answer, as MCP's `ReadResourceResult`: the JSON as the door writes it (Python's `json.dumps`). */
export interface OwMcpReadResourceResult {
  contents: { uri: string; mimeType: string; text: string }[];
}

/**
 * The JSON-RPC error code a resource read that names nothing answers with on the MCP versions with a
 * handshake (2025-11-25 and earlier), as the door does. On 2026-07-28, which retired it, the door
 * answers such a read `MCP_INVALID_PARAMS` with the URI in `data`.
 */
export const MCP_RESOURCE_NOT_FOUND = -32002;

/**
 * JSON-RPC's invalid params (since 4.238.0): what the door answers on every MCP version for a URI that
 * matches none of its resources and templates, and on 2026-07-28 for any read that names nothing.
 */
export const MCP_INVALID_PARAMS = -32602;

/**
 * A resource read the door answers with a JSON-RPC error. `code` is `MCP_INVALID_PARAMS` for a URI
 * that matches no resource or template, `MCP_RESOURCE_NOT_FOUND` for one that matches a template and
 * names nothing (a type that is none, an id that is no UUID or no element), and 0 for any other
 * refusal, as the door's server sends them on the versions with a handshake. Both not-found errors
 * carry the URI in `data` (since 4.238.0). A server speaking MCP 2026-07-28 answers every error with
 * `data` as `MCP_INVALID_PARAMS`, as the door does; otherwise it sends `code` and `data` as they are.
 */
export class OwMcpError extends Error {
  readonly code: number;
  /** The URI a not-found read named (since 4.238.0); absent on a refusal with code 0. */
  readonly data?: { uri: string };

  /** `uri`, when given, becomes `data` (`{ uri }`). */
  constructor(code: number, message: string, uri?: string) {
    super(message);
    this.name = 'OwMcpError';
    this.code = code;
    if (uri !== undefined) this.data = { uri };
  }
}

export interface OwMcpTools {
  /** The read tools, as `tools/list` carries them, in the door's order. */
  readonly tools: OwMcpTool[];
  /** As `resources/list` carries them. */
  readonly resources: OwMcpResource[];
  /** As `resources/templates/list` carries them. */
  readonly resourceTemplates: OwMcpResourceTemplate[];
  /** The schema version (X-OW-Schema-Version) the schema tools' vendored answers were read at. */
  readonly schemaVersion: string;
  /** `tools/call`: the tool's answer; a refusal is an answer too (`isError`), never a rejection. */
  callTool(name: string, args?: Record<string, unknown> | null): Promise<OwMcpCallToolResult>;
  /** `resources/read`: the resource's text, or an `OwMcpError` for the JSON-RPC error the door answers. */
  readResource(uri: string): Promise<OwMcpReadResourceResult>;
}

// --- refusals -------------------------------------------------------------------------------------

/** A tool's refusal: the text the door answers with. `namesNothing` marks the one a resource read answers as not found. */
class Refusal extends Error {
  constructor(readonly text: string, readonly namesNothing = false) {
    super(text);
  }
}

const unknownType = (type: string) => `Unknown element type: ${cutRepr(type)}. Call list_element_types for the 22 valid slugs.`;

/** What a list_elements row keeps whatever its `fields` asks (the server's ROW_HEAD and ROW_MARKS). */
const ROW_HEAD = ['id', 'type', 'supertype', 'subtype'];
const ROW_MARKS = [PROPOSED_MARK, 'x_record', 'x_room_of', 'x_charter_of'];

/**
 * A served body cut to `kept`, as the server's serializer cuts one under ?fields=: the reader's own marks stay by
 * themselves (`known_of` and `hidden` when true, `x_served_trimmed` naming only the fields still there).
 */
function onlyFields(body: Record<string, unknown>, kept: readonly string[]): Record<string, unknown> {
  const keep = new Set(kept);
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(body)) if (keep.has(key)) out[key] = v;
  if (body.known_of === true) out.known_of = true;
  const trimmed = body.x_served_trimmed;
  if (Array.isArray(trimmed)) {
    const has = (f: string) => Object.prototype.hasOwnProperty.call(out, f);
    const named = trimmed.filter((f) => typeof f === 'string' && (has(f) || (f === 'notes' && has('x_lens'))));
    if (named.length) out.x_served_trimmed = named;
  }
  if (body.hidden === true) out.hidden = true;
  return out;
}

/** The server's `refusal_text`: the envelope as one JSON object, the message first, what rides beside it kept. */
function refusalText(envelope: unknown, retryAfter: number | null = null): string {
  const body = (envelope && typeof envelope === 'object' ? envelope : {}) as Record<string, unknown>;
  const error = (body.error && typeof body.error === 'object' ? body.error : {}) as Record<string, unknown>;
  const { message, ...rest } = error;
  const out: Record<string, unknown> = { error: { message, ...rest } };
  for (const [k, v] of Object.entries(body)) if (k !== 'error') out[k] = v;
  if (retryAfter !== null) out.retry_after = retryAfter;
  return pyDumps(out, false);
}

const noResource = (uri: string) => new OwMcpError(MCP_INVALID_PARAMS, `Resource not found: ${pyStrRepr(cut(uri, ADDRESS_MAX))}`, cut(uri, ADDRESS_MAX));

const isApiError = (e: unknown): e is { name: string; status: number; detail: unknown; retryAfter: number | null } =>
  !!e && typeof e === 'object' && (e as { name?: unknown }).name === 'OwApiError' && typeof (e as { status?: unknown }).status === 'number';

/** The server's envelope of the folder's own refusal, for a `world` that names no world served here. */
function notServed(value: string, ids: string[]): Refusal {
  return new Refusal(refusalText({
    error: {
      message: ids.length
        ? `No world served here is named ${cutRepr(value)}: the worlds served here are ${ids.join(', ')}.`
        : `No world served here is named ${cutRepr(value)}: no world is served here yet.`,
      type: 'api_error', code: NOT_IN_A_FOLDER, param: 'world', doc_url: NOT_IN_A_FOLDER_DOC,
    },
  }));
}

// --- the worlds -----------------------------------------------------------------------------------

interface Held {
  id: string;
  name: string;
  slug: string | null;
  client: OwMcpReader;
}

type Body = Record<string, unknown>;

/** One whole type through the client, every page, as its owner reads it (the platform's filters given). */
async function readType(client: OwMcpReader, type: string, ask: { filter?: Record<string, string>; ids?: string[]; createdBy?: string } = {}): Promise<Body[]> {
  const out: Body[] = [];
  let cursor: string | undefined;
  do {
    const page = await client.list(type, {
      limit: 1000,
      ...(cursor ? { cursor } : {}),
      ...(ask.filter && Object.keys(ask.filter).length ? { filter: ask.filter } : {}),
      ...(ask.ids ? { ids: ask.ids } : {}),
      ...(ask.createdBy !== undefined ? { createdBy: ask.createdBy } : {}),
    });
    out.push(...(page.data as unknown as Body[]));
    cursor = page.has_more && page.next_cursor ? page.next_cursor : undefined;
  } while (cursor);
  return out;
}

/** A row the lore views leave out while `include_room` is off: a room element or a reading aid (the server's `without_aside`). */
const aside = (b: Body) => isRoomElement(b as { type?: string }) || isCharterElement(b);

/**
 * The rows a list serves with its two flags as given, and what turning each on adds with the other as it stands: a row
 * both aside and proposed is in neither number until the other flag is on (the server's `_tally`, `left_out_counts`).
 */
function lore(all: Body[], a: Record<string, unknown>): { kept: Body[]; proposedLeftOut: number; roomLeftOut: number } {
  const settled = a.include_proposed === true ? all : all.filter((b) => !handsOnAsProposed(b));
  const near = a.include_room === true ? all : all.filter((b) => !aside(b));
  const kept = a.include_room === true ? settled : settled.filter((b) => !aside(b));
  return { kept, proposedLeftOut: near.length - kept.length, roomLeftOut: settled.length - kept.length };
}

// --- newest-created first (the server: order_by("-created_at", "id")) ------------------------------------

const STAMP = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[Tt ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:[.,]([0-9]+))?)?([Zz]|[+-][0-9]{2}(?::?[0-9]{2})?)?$/;

/** An ISO 8601 date and time as microseconds since the epoch, or null when it is none (no stamp, or one that does not read). */
function instantOf(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = STAMP.exec(v.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, frac, zone] = m;
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  if (!Number.isFinite(ms)) return null;
  let offset = 0;
  if (zone && zone.toUpperCase() !== 'Z') {
    const digits = zone.slice(1).replace(':', '');
    offset = (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4) || 0)) * (zone[0] === '-' ? -1 : 1);
  }
  const micro = Number(((frac ?? '') + '000000').slice(0, 6));
  return (ms - offset * 60000) * 1000 + micro;
}

/** Newest-created first, then by id; an element with no `created_at` after every stamped one, by its id in code point order. */
function newestFirst(rows: Body[]): Body[] {
  const placed = rows.map((b) => ({ b, t: instantOf(b.created_at), id: String(b.id) }));
  placed.sort((x, y) => {
    if (x.t !== null && y.t !== null && x.t !== y.t) return y.t - x.t;
    if ((x.t === null) !== (y.t === null)) return x.t === null ? 1 : -1;
    return byCodePoint(x.id, y.id);
  });
  return placed.map((p) => p.b);
}

/**
 * The database's name order, as near as a collator comes: its collation passes over spaces and punctuation
 * first ("Oldham" before "Old Zebra"), so this one ignores them too.
 */
const collator = new Intl.Collator('en', { ignorePunctuation: true });

/**
 * list_worlds' rows, in the door's order: by name, case aside, then by id (every world here is the caller's own,
 * so the door's "own worlds first" is the whole list). The door orders by its database's collation; this uses the
 * collator the world index orders names by. No `change_seq`: a folder holds no write counter, so the key is left
 * out rather than made up. The several-worlds refusal carries the same rows, as the door's does.
 */
function worldRows(all: readonly Held[]): { id: string; slug: string | null; name: string; role: 'owner' }[] {
  return [...all]
    .sort((x, y) => collator.compare(x.name.toLowerCase(), y.name.toLowerCase()) || byCodePoint(x.name.toLowerCase(), y.name.toLowerCase()) || byCodePoint(x.id, y.id))
    .map((h) => ({ id: h.id, slug: h.slug, name: h.name, role: 'owner' }));
}

/** One world id and another: equal as UUIDs when both are one (the server's `_parse_world(raw) == world.id`), else equal in either case. */
function sameId(a: string, b: string): boolean {
  const x = uuidKey(a);
  const y = uuidKey(b);
  return x !== null && y !== null ? x === y : a.toLowerCase() === b.toLowerCase();
}

/** A world's name as two are compared: trimmed, accents in one form (NFC), the case of its letters aside; what stands inside it counts (the server's `_plain`). */
const plainName = (name: string): string => fold(name.normalize('NFC')).normalize('NFC');

/** A read that leaves open which of several worlds it means: refused by every tool but get_me, which answers `worlds` and `next`. */
class WhichWorld extends Refusal {
  constructor(message: string, readonly rows: ReturnType<typeof worldRows>, readonly next: string) {
    super(refusalText({
      error: { message, type: 'invalid_request', code: 'invalid_request', param: 'world', doc_url: 'https://docs.onlyworlds.com/api/errors/#invalid_request' },
      worlds: rows,
    }));
  }
}

// --- the layer ------------------------------------------------------------------------------------

const WORLD_KEYS = ['entries', 'client'];
/** The answer of a world read while no world is served: the schema tools and list_worlds still answer. */
const NO_WORLD = 'No world is served here yet: list_worlds lists none. The schema tools answer without one.';
/** The `world` argument's words here; the door's name page addresses and worlds open to everyone, which no folder can read. */
const LOCAL_WORLD_ARGUMENT = "The world to read: its name, or the id in its folder's world.json. A name can come to mean another world: once get_me or list_worlds gave you the id, use the id. Leave it out when one world is served; list_worlds names them.";
/** The end of the door's list_worlds: where a world open to everyone is listed. Left out here (a test holds that none of it stays). */
const PUBLIC_WORLDS_LISTED = /\nA world its makers opened to everyone is listed only[^]*$/;
const IDS_MAX = 200;
const LIST_MAX = 1000;
/** The server's mcp_server.tools_read.LINK_NEEDS_TYPE, count_elements' refusal of a `link` with no `type`. */
const LINK_NEEDS_TYPE = "link filters by one type's single-link fields: name that type.";
const INDEX_PER_TYPE = 100;

/**
 * The hosted door's read tools over `worlds`, each a world folder's `entries` or a client that reads
 * it. Nothing is read until the first call; each call reads through the world's client then. With one
 * world served, a call without `world` reads it; with more, it names one (`list_worlds` lists them). With
 * none (a server that starts before a folder is added), the schema tools answer, `list_worlds` answers an
 * empty list, and every read of a world is refused by one sentence.
 * `opts.asServed` keeps the descriptions exactly as the door serves them. A key it does not know is
 * refused with a TypeError, as is a world without `entries` or `client`, or with both, and a `worlds` that is no list.
 */
export function folderMcpTools(worlds: readonly OwMcpWorld[], opts: OwMcpToolsOptions = {}): OwMcpTools {
  refuseUnknownOptions('folderMcpTools', opts, ['asServed']);
  if (opts.asServed !== undefined && typeof opts.asServed !== 'boolean') throw new TypeError('folderMcpTools: asServed is true or false');
  if (!Array.isArray(worlds)) throw new TypeError('folderMcpTools takes the worlds it serves, a list of { entries } or { client } (empty while none is held)');
  const given = worlds.map((w, i) => {
    if (!w || typeof w !== 'object') throw new TypeError(`folderMcpTools: world ${i} is { entries } or { client }`);
    refuseUnknownOptions(`folderMcpTools: world ${i}`, w, WORLD_KEYS);
    if ((w.entries === undefined) === (w.client === undefined)) throw new TypeError(`folderMcpTools: world ${i} gives entries or a client, one of the two`);
    if (w.client !== undefined && (!w.client || typeof w.client.list !== 'function' || typeof w.client.get !== 'function' || typeof w.client.getWorld !== 'function')) throw new TypeError(`folderMcpTools: world ${i}'s client is an OwV2Client`);
    const client: OwMcpReader = w.client ?? new OwV2Client({ fetch: folderFetch(w.entries as readonly OwWorldFileEntry[]), pageSize: LIST_MAX });
    return { w, client };
  });

  /** A client call; the platform's refusal (an OwApiError) becomes the door's text. */
  const through = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      if (isApiError(e)) throw new Refusal(refusalText(e.detail, e.retryAfter));
      throw e;
    }
  };

  let held: Promise<Held[]> | undefined;
  const ready = (): Promise<Held[]> => {
    held ??= (async () => {
      const out: Held[] = [];
      for (const { client } of given) {
        // A folder whose world.json does not read answers its own refusal, as every read of it would.
        const body = (await through(() => client.getWorld())) as unknown as Body;
        const id = String(body.id);
        const name = typeof body.name === 'string' ? body.name : '';
        const slug = typeof body.slug === 'string' && body.slug ? body.slug : null;
        if (out.some((h) => sameId(h.id, id))) throw new TypeError(`folderMcpTools: two worlds have the id ${id}`);
        out.push({ id, name, slug, client });
      }
      return out;
    })();
    held.catch(() => { held = undefined; });
    return held;
  };

  /**
   * The world `world` names: the id in its world.json, compared as the server compares a key's own world (as a UUID,
   * when both are one; else in either case), else its name or its slug (`plainName`), when one world goes by it; with
   * none named, the one world served. A UUID is never read as a name. Any other value is refused, never taken to mean
   * the folder.
   */
  const worldFor = async (world: unknown): Promise<Held> => {
    const all = await ready();
    if (world === null || world === undefined) {
      if (all.length === 1) return all[0];
      if (all.length === 0) throw new Refusal(NO_WORLD);
      // The door's several-worlds refusal: the bad-request envelope on `world`, the list_worlds rows beside it.
      throw new WhichWorld('More than one world is served here: name one as world; list_worlds shows them.', worldRows(all),
        'More than one world is served here, so this answer is about none of them yet. Call get_me again with world set to the id of the one the person means, and use that id in the calls after it; if they have not said which, ask.');
    }
    const value = pyStrip(String(world));
    const found = all.find((h) => sameId(h.id, value));
    if (found) return found;
    const word = plainName(value);
    const named = uuidKey(value) !== null || !word ? [] : all.filter((h) => plainName(h.name) === word || (h.slug !== null && plainName(h.slug) === word));
    if (named.length > 1) {
      throw new WhichWorld('More than one world served here goes by that name. Ask the person which one they mean, then set world to its id.', worldRows(named),
        'More than one world served here goes by that name. Ask the person which one they mean, then call get_me again with world set to its id, and use that id in the calls after it.');
    }
    if (!named.length) throw notServed(String(world), all.map((h) => h.id));
    return named[0];
  };

  // --- the tools ----------------------------------------------------------------------------------

  const elementSchema = (type: string): ElementSchema => {
    if (typeof type !== 'string' || !own(DOOR.element_schemas, type)) throw new Refusal(unknownType(String(type)));
    return clone(DOOR.element_schemas[type]);
  };

  const searchSchema = (query: string): Record<string, string[]> => {
    const q = pyStrip(query).toLowerCase();
    if (!q) throw new Refusal('query must be a non-empty string.');
    const hits: Record<string, string[]> = {};
    for (const slug of TYPE_SLUGS) {
      const k = DOOR.element_schemas[slug];
      const fields = [...k.text, ...k.integer, ...k.single_link, ...k.multi_link, ...k.generic.flatMap((g) => [g.element_type_field, g.element_id_field])];
      const matched = fields.filter((f) => f.toLowerCase().includes(q));
      if (slug.toLowerCase().includes(q) || matched.length) hits[slug] = matched;
    }
    return hits;
  };

  const listWorlds = async () => ({ data: worldRows(await ready()) });

  const listElements = async (a: Record<string, unknown>) => {
    const type = a.type as string;
    if (!TYPE_SLUGS.includes(type as ElementType)) throw new Refusal(unknownType(type));
    let limit = a.limit as number;
    const offset = a.offset as number;
    if (limit < 1) throw new Refusal('limit must be a positive integer.');
    limit = Math.min(limit, LIST_MAX);
    if (offset < 0) throw new Refusal('offset must be zero or a positive integer.');
    const fields = keptFields(type as ElementType, a.fields);
    const w = await worldFor(a.world);
    const { kept: rows, proposedLeftOut, roomLeftOut } = lore(await listed(w, type, a), a);
    // One past the page, to say has_more, as the door reads it; `total` is the whole list's length (server change 630).
    const cut = newestFirst(rows).slice(offset, offset + limit + 1);
    const data = cut.slice(0, limit).map((b) => (fields ? onlyFields(b, fields) : b));
    await labelled(w, data.map((b) => [type, b] as const));
    return { data, limit, offset, has_more: cut.length > limit, total: rows.length, proposed_left_out: proposedLeftOut, room_left_out: roomLeftOut };
  };

  /**
   * list_elements' `fields` (server change 657, its `_kept_fields`): null or [] serves every field; else each item is
   * one field name, checked here first, then the names by the route's own ?fields= rule (its refusal the
   * route's envelope; an extension name passes), and a row keeps the head and the marks whatever was asked.
   */
  const keptFields = (type: ElementType, fields: unknown): string[] | null => {
    if (fields === null || fields === undefined || (Array.isArray(fields) && !fields.length)) return null;
    if (!Array.isArray(fields)) throw new Refusal('fields must be a list of field names.');
    for (const one of fields) {
      if (typeof one !== 'string' || one.includes(',') || !pyStrip(one)) {
        throw new Refusal(`fields must be a list of field names, one name per item; ${cutRepr(one)} is not one.`);
      }
    }
    const asked = (fields as string[]).map((one) => pyStrip(one)).filter((one) => one !== 'type');
    if (asked.length) {
      try {
        validateFields(type, asked.join(','));
      } catch (e) {
        const answer = keelAnswerOf(e);
        if (!answer) throw e;
        throw new Refusal(refusalText(answer.body));
      }
    }
    return [...new Set([...asked, ...ROW_HEAD, ...ROW_MARKS])];
  };

  /**
   * The door's `date_labels` on served bodies (the server's mcp_server/date_labels.py; `./date-labels`): the
   * World's `x_calendar` read through the client, then the element it names, in any of the 22 types.
   */
  const labelled = async (w: Held, items: ReadonlyArray<readonly [string, Body]>): Promise<void> => {
    await addDateLabels(items.map(([type, b]) => [DOOR.element_schemas[type].integer, b] as const),
      async () => calendarNamedBy(w, (await through(() => w.client.getWorld())) as unknown as Body));
  };

  /** The element whose id a World's body names in `x_calendar`, in any of the 22 types; null when it names none, or none is there. */
  const calendarNamedBy = async (w: Held, world: Body): Promise<Body | null> => {
    const named = namedCalendarId(world);
    if (named === null) return null;
    for (const type of ['construct', ...TYPE_SLUGS.filter((t) => t !== 'construct')]) {
      try {
        return (await w.client.get(type, named)) as unknown as Body;
      } catch (e) {
        if (isApiError(e) && e.status === 404) continue;
        if (isApiError(e)) throw new Refusal(refusalText(e.detail, e.retryAfter));
        throw e;
      }
    }
    return null;
  };

  /** get_world (server change 852): GET /world's body, then the words of its own dates, as the door adds them after the route's. */
  const getWorld = async (a: Record<string, unknown>): Promise<Body> => {
    const w = await worldFor(a.world);
    const body = { ...((await through(() => w.client.getWorld())) as unknown as Body) };
    await addWorldLabels(body, () => calendarNamedBy(w, body));
    return body;
  };

  /**
   * Every element of one type that list_elements' filters keep (`name_contains`, `supertype`, `subtype`, `ids`,
   * `created_by`, `link`), before `include_room` and `include_proposed` cut: the server's `_listed`, shared by
   * list_elements and count_elements as there.
   */
  const listed = async (w: Held, type: string, a: Record<string, unknown>): Promise<Body[]> => {
    // The server's _list_filters: the door's own checks first, then the route's (their refusals the route's envelope).
    const link = a.link as Record<string, unknown> | null;
    const singles = DOOR.element_schemas[type].single_link;
    if (link !== null) {
      for (const [field, raw] of Object.entries(link)) {
        if (!singles.includes(field)) {
          const takes = singles.length ? `its single-link fields are ${singles.join(', ')}` : 'it has no single-link fields';
          throw new Refusal(`link names ${cutRepr(field)}, which is no single-link field of ${type}: ${takes}.`);
        }
        if (typeof raw !== 'string') throw new Refusal(`link ${field} must be an element id, or "" for the elements with none; got ${cutRepr(raw)}.`);
      }
    }
    const ids = a.ids as unknown[] | null;
    if (ids !== null) {
      if (!Array.isArray(ids) || !ids.length) throw new Refusal(`ids must be a list of 1 to ${IDS_MAX} element ids.`);
      if (ids.length > IDS_MAX) throw new Refusal(`ids takes at most ${IDS_MAX} ids (got ${ids.length}).`);
      for (const one of ids) {
        if (typeof one !== 'string' || one.includes(',') || !pyStrip(one)) {
          throw new Refusal(`ids must be a list of element ids, one id per item; ${cutRepr(one)} is not one.`);
        }
      }
    }
    const invalid = (message: string, param: string) => new Refusal(refusalText({
      error: { message, type: 'invalid_request', code: 'invalid_request', param, doc_url: 'https://docs.onlyworlds.com/api/errors/#invalid_request' },
    }));
    const filter: Record<string, string> = {};
    if (a.name_contains) filter.name__icontains = a.name_contains as string;
    if (a.supertype !== null) filter.supertype = a.supertype as string;
    if (a.subtype !== null) filter.subtype = a.subtype as string;
    for (const [field, raw] of Object.entries(link ?? {})) {
      const value = pyStrip(raw as string);
      if (value && uuidKey(value) === null) throw invalid(`${field} must be a UUID.`, field);
      filter[field] = raw as string;
    }
    let idKeys: string[] | undefined;
    if (ids !== null) {
      idKeys = [];
      for (const one of ids as string[]) {
        const p = pyStrip(one);
        const key = uuidKey(p);
        if (key === null) throw invalid(`ids must be a list of ids; ${cutRepr(p)} is not one.`, 'ids');
        if (!idKeys.includes(key)) idKeys.push(key);
      }
    }
    let createdBy: string | undefined;
    if (a.created_by !== null) {
      createdBy = pyStrip(a.created_by as string);
      if (createdBy !== 'owner' && uuidKey(createdBy) === null) {
        throw invalid('created_by must be a membership id (as GET /members lists them) or owner.', 'created_by');
      }
    }

    return through(() => readType(w.client, type, { filter, ids: idKeys, createdBy }));
  };

  /**
   * count_elements (server change 630): how many elements list_elements serves, by type, with its own filters; with no
   * `type`, all 22, 0 included. `room_left_out` is what `include_room` adds and `proposed_left_out` what
   * `include_proposed` adds, each with the other flag as given, as the server's `_tally` counts them.
   */
  const countElements = async (a: Record<string, unknown>) => {
    const type = (a.type as string | null) ?? null;
    if (type !== null && !TYPE_SLUGS.includes(type as ElementType)) throw new Refusal(unknownType(type));
    if (a.link !== null && a.link !== undefined && type === null) throw new Refusal(LINK_NEEDS_TYPE);
    const w = await worldFor(a.world);
    const counts: Record<string, number> = {};
    let proposedLeftOut = 0;
    let roomLeftOut = 0;
    for (const slug of type === null ? TYPE_SLUGS : [type as ElementType]) {
      const one = lore(await listed(w, slug, a), a);
      counts[slug] = one.kept.length;
      proposedLeftOut += one.proposedLeftOut;
      roomLeftOut += one.roomLeftOut;
    }
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    return { counts, total, proposed_left_out: proposedLeftOut, room_left_out: roomLeftOut };
  };

  const getElement = async (a: Record<string, unknown>) => {
    const type = a.type as string;
    if (!TYPE_SLUGS.includes(type as ElementType)) throw new Refusal(unknownType(type), true);
    const w = await worldFor(a.world);
    const id = a.id as string;
    const key = uuidKey(id);
    if (key === null) throw new Refusal(`id must be a UUID; got ${cutRepr(id)}.`, true);
    let body: Body;
    try {
      body = (await w.client.get(type, key)) as unknown as Body;
    } catch (e) {
      if (isApiError(e) && e.status === 404) throw new Refusal(`${type} '${cut(id)}' not found: no such element in this world, or none this key may see.`, true);
      if (isApiError(e)) throw new Refusal(refusalText(e.detail, e.retryAfter));
      throw e;
    }
    await labelled(w, [[type, body]]);
    return body;
  };

  /**
   * get_me: GET /me's body for the folder's owner. What the charter profile defines (the Charter, the Objects
   * its description names, the Guide, the Domains) is `charterOf`'s reading, and the strand `strandOf`'s, both
   * for the owner, over every element the client serves; the server's account state, which a folder does not hold,
   * is the owner's with nothing in it: no membership, Character, sponsor, seats or lenses; scope read. A call that
   * leaves open which of several worlds it means is answered, not refused: `worlds` and `next`, and no `world`.
   */
  const getMe = async (a: Record<string, unknown>) => {
    let w: Held;
    try {
      w = await worldFor(a.world);
    } catch (e) {
      if (e instanceof WhichWorld) return { worlds: e.rows, next: e.next };
      throw e;
    }
    const worldBody = (await through(() => w.client.getWorld())) as unknown as Body;
    const elements = [...(await readTypes(w, null)).values()].flat();
    const owner = { rung: 'owner' as const };
    const aids = charterOf({ elements }, owner);
    const strand = strandOf({ elements, x_strand: worldBody.x_strand }, owner);
    const skill = aids.charter ? aids.charter.skill : [];
    // The Charter's own text, as the server's front door carries it: the Law's description, its first
    // CHARTER_TEXT_MAX code points, and whether there was more; null where there is no Charter.
    let charterText: string | null = null;
    let charterTextMore: boolean | null = null;
    if (aids.charter) {
      const id = aids.charter.id;
      const law = elements.find((e) => e.id === id);
      const points = Array.from(typeof law?.description === 'string' ? law.description : '');
      charterTextMore = points.length > CHARTER_TEXT_MAX;
      charterText = points.slice(0, CHARTER_TEXT_MAX).join('');
    }
    return {
      world: { id: w.id, name: w.name },
      scope: 'read',
      kind: 'owner',
      role: 'owner',
      membership: null,
      character: null,
      lenses_from: 'chosen',
      lenses: [],
      front_door: {
        sponsor: null,
        sponsor_character: null,
        my_character: null,
        my_seats: [],
        charter: aids.charter ? aids.charter.id : null,
        charter_skill: [...skill],
        charter_element: aids.charter ? { type: 'law', id: aids.charter.id } : null,
        charter_skill_elements: skill.map((id) => ({ type: 'object', id })),
        charter_text: charterText,
        charter_text_more: charterTextMore,
      },
      reading_aids: { ...aids, strand },
    };
  };

  /** Every element of the types asked, through the client. */
  const readTypes = async (w: Held, only: ElementType | null): Promise<Map<ElementType, Body[]>> => {
    const out = new Map<ElementType, Body[]>();
    for (const type of TYPE_SLUGS) if (only === null || only === type) out.set(type, await through(() => readType(w.client, type)));
    return out;
  };

  const searchElements = async (a: Record<string, unknown>) => {
    const w = await worldFor(a.world);
    let ask: SearchAsk;
    try {
      ask = searchAsk(a.query, (a.type as string | null) ?? null, a.limit as number);
    } catch (e) {
      const answer = keelAnswerOf(e);
      if (!answer) throw e;
      // The route's refusal, with the tool's own argument name for its `q`.
      const body = answer.body as { error: Record<string, unknown> };
      if (body.error.param === 'q') {
        const message = String(body.error.message);
        body.error.message = message.startsWith('q ') ? `query ${message.slice(2)}` : message;
        body.error.param = 'query';
      }
      throw new Refusal(refusalText(body));
    }
    const byType = await readTypes(w, ask.only);
    const base = (type: ElementType) => (byType.get(type) ?? []).filter((b) => a.include_room === true || !aside(b));
    const settled = (rows: Body[]) => (a.include_proposed === true ? rows : rows.filter((b) => !handsOnAsProposed(b)));
    const hits = searchHits((type) => settled(base(type)), ask);
    // The two numbers, each left out where its flag is on, then 0 at the end: the keys stand in the server's order.
    const leftOut: Record<string, number> = {};
    if (a.include_proposed !== true) leftOut.proposed_left_out = searchHits((type) => base(type).filter(handsOnAsProposed), ask).length;
    if (a.include_room !== true) leftOut.room_left_out = searchHits((type) => settled((byType.get(type) ?? []).filter(aside)), ask).length;
    leftOut.proposed_left_out ??= 0;
    leftOut.room_left_out ??= 0;
    const results = hits.slice(0, ask.limit).map((hit) => {
      const row = searchRow(hit, ask);
      // The kept row says it is proposed (a stub shows no mark).
      if (hit.body.known_of !== true && handsOnAsProposed(hit.body)) row[PROPOSED_MARK] = hit.body[PROPOSED_MARK];
      // And that it is hidden, last, as the door's search has said since server change 848.
      if (hit.body.hidden === true) row.hidden = true;
      return row;
    });
    return { query: ask.text, results, count: results.length, truncated: hits.length > ask.limit, ...leftOut };
  };

  /** The resource onlyworlds://world: names and ids by type, the default view (no room, no reading aids, no proposed). */
  const worldIndex = async () => {
    const w = await worldFor(null);
    const types: Record<string, { elements: Body[]; has_more: boolean }> = {};
    let proposedLeftOut = 0;
    let roomLeftOut = 0;
    for (const type of TYPE_SLUGS) {
      const one = lore(await through(() => readType(w.client, type)), {});
      const rows = one.kept;
      proposedLeftOut += one.proposedLeftOut;
      roomLeftOut += one.roomLeftOut;
      if (!rows.length) continue;
      rows.sort((x, y) => collator.compare(sortText(x.name), sortText(y.name)) || byCodePoint(sortText(x.name), sortText(y.name)) || byCodePoint(String(x.id), String(y.id)));
      types[type] = { elements: rows.slice(0, INDEX_PER_TYPE).map((b) => ({ id: String(b.id), name: b.name, ...(b.hidden === true ? { hidden: true } : {}) })), has_more: rows.length > INDEX_PER_TYPE };
    }
    return { world: { id: w.id, name: w.name }, types, limit_per_type: INDEX_PER_TYPE, proposed_left_out: proposedLeftOut, room_left_out: roomLeftOut };
  };

  const RUN: Record<string, (a: Record<string, unknown>) => unknown> = {
    list_element_types: () => clone(DOOR.list_element_types),
    get_element_schema: (a) => elementSchema(a.type as string),
    search_schema: (a) => searchSchema(a.query as string),
    list_worlds: () => listWorlds(),
    get_me: getMe,
    get_world: getWorld,
    list_elements: listElements,
    count_elements: countElements,
    get_element: getElement,
    search_elements: searchElements,
  };
  const defs = new Map(DOOR.tools.map((t) => [t.name, t]));

  const text = (t: string, isError: boolean, structured?: Record<string, unknown>): OwMcpCallToolResult =>
    structured ? { content: [{ type: 'text', text: t }], structuredContent: structured, isError } : { content: [{ type: 'text', text: t }], isError };

  const callTool = async (name: string, args?: Record<string, unknown> | null): Promise<OwMcpCallToolResult> => {
    if (args !== undefined && args !== null && (typeof args !== 'object' || Array.isArray(args))) throw new TypeError('callTool: the arguments are an object');
    const broken = brokenCount(args ?? {});
    if (broken !== null) return text(broken, true);
    const def = typeof name === 'string' ? defs.get(name) : undefined;
    if (!def) return text(`Unknown tool: ${cutRepr(String(name))}`, true);
    const checked = checkArgs(name, def.inputSchema, args ?? {});
    if (!checked.ok) return text(checked.text, true);
    try {
      const value = (await RUN[name](checked.values)) as Record<string, unknown>;
      return text(JSON.stringify(value), false, value);
    } catch (e) {
      if (e instanceof Refusal) return text(e.text, true);
      throw e;
    }
  };

  const readResource = async (uri: string): Promise<OwMcpReadResourceResult> => {
    if (typeof uri !== 'string') throw new TypeError('readResource takes a resource URI, a string');
    // An address longer than any real one is answered before it is looked up, as the door does.
    if (cut(uri, ADDRESS_MAX) !== uri) throw noResource(uri);
    const answer = (value: unknown) => ({ contents: [{ uri, mimeType: 'application/json', text: pyDumps(value) }] });
    const asError = (e: unknown, notFound: boolean): never => {
      if (e instanceof Refusal) {
        throw e.namesNothing && notFound ? new OwMcpError(MCP_RESOURCE_NOT_FOUND, `Resource not found: ${e.text}`, uri) : new OwMcpError(0, e.text);
      }
      throw e;
    };
    if (uri === 'onlyworlds://schema') return answer(clone(DOOR.list_element_types));
    if (uri === 'onlyworlds://world') {
      try {
        return answer(await worldIndex());
      } catch (e) {
        return asError(e, false);
      }
    }
    let m = /^onlyworlds:\/\/schema\/([^/]+)$/.exec(uri);
    if (m) {
      try {
        return answer(elementSchema(m[1]));
      } catch (e) {
        // A schema read is no read of the world: its refusal is the plain error, as the door's.
        return asError(e, false);
      }
    }
    m = /^onlyworlds:\/\/element\/([^/]+)\/([^/]+)$/.exec(uri);
    if (m) {
      try {
        return answer(await getElement({ type: m[1], id: m[2], world: null }));
      } catch (e) {
        return asError(e, true);
      }
    }
    // No resource or template matches: the door's MCP library answers it, on every version (read live 2026-12-07).
    throw noResource(uri);
  };

  /** The door's definition with this computer's truth in place of the public worlds only a sign-in there reads. */
  const localised = (t: DoorTool): OwMcpTool => {
    const inputSchema = clone(t.inputSchema);
    const world = (inputSchema.properties as Record<string, Record<string, unknown>> | undefined)?.world;
    if (world) world.description = LOCAL_WORLD_ARGUMENT;
    const description = t.description.replace(PUBLIC_WORLDS_LISTED, '');
    return { name: t.name, description: `${t.here}\n\n${description}`, inputSchema, annotations: { ...clone(t.annotations), openWorldHint: false } };
  };

  const describe = (t: DoorTool): OwMcpTool => {
    // The sentence saying where it answers goes first: a client that keeps only the start of a long
    // description (Claude Code keeps 4,096 characters) then cuts the door's text, never this fact.
    const out: OwMcpTool = opts.asServed ? { name: t.name, description: t.description, inputSchema: clone(t.inputSchema), annotations: clone(t.annotations) } : localised(t);
    if (t.outputSchema) out.outputSchema = clone(t.outputSchema);
    // tools/list's key order: name, description, inputSchema, outputSchema, annotations.
    return { name: out.name, description: out.description, inputSchema: out.inputSchema, ...(out.outputSchema ? { outputSchema: out.outputSchema } : {}), annotations: out.annotations };
  };

  // Each read of a list is a fresh copy: a caller that changes one changes nothing after it.
  return {
    get tools() {
      return DOOR.tools.map(describe);
    },
    get resources() {
      return clone(DOOR.resources);
    },
    get resourceTemplates() {
      return clone(DOOR.resourceTemplates);
    },
    schemaVersion: DOOR.schema_version,
    callTool,
    readResource,
  };
}
