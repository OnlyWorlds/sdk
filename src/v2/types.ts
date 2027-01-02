/**
 * The server's v2 engine absorbed from an earlier v2 client (ow-v2-client v0.9.0),
 * wire-corrected against live staging fixtures 2026-07-18.
 *
 * OnlyWorlds v2 (the server) wire types -- the NON-generated, hand-owned wire shapes
 * (envelopes, pages, bulk, changes, config). Per-type element field typing is
 * generated (types.generated.ts). One-shape principle: a field reads the way it
 * writes -- links are UUID arrays (or UUID/null), same name both directions.
 * No `_ids` suffix in v2.
 */

import type { ElementType, OwElementBase } from './types.generated';
import type { OwStrand } from '../strand';
export { ELEMENT_TYPES } from './types.generated';
export type { ElementType, OwElementBase } from './types.generated';

/** An element as read from / written to the v2 API. Loose base + extension keys. */
export type OwElement = OwElementBase;

/** Spatial types live under spatial/ in the OW Folder Format. */
export const SPATIAL_TYPES: readonly ElementType[] = ['map', 'pin', 'marker', 'zone'] as const;

/**
 * GET /world: the world's own fields, as the server's `World` component declares them (since 4.25.0
 * every one is typed). The server always sends all of them; past `id` and `name` they are optional
 * here only so that code building a world meta keeps compiling within 4.x. Dates and durations
 * count in `time_basic_unit`; the three units are free-text labels, nothing converts.
 */
export interface OwWorldMeta {
  id: string;
  name: string;
  description?: string;
  image_url?: string;
  /** The names of the calendar's steps, e.g. ['Day', 'Week', 'Month', 'Year']. */
  time_format_names?: string[];
  /** How many time_basic_unit each step holds, in the same order. Whole numbers in the standard; an older world may read back strings. */
  time_format_equivalents?: Array<number | string>;
  /** The unit every element date and duration counts in (e.g. 'Year'). */
  time_basic_unit?: string;
  time_range_min?: number | null;
  time_range_max?: number | null;
  /** The world's present moment (in a world folder: `time_current`). */
  time_range_current?: number | null;
  length_unit?: string;
  mass_unit?: string;
  distance_unit?: string;
  /** Whether anyone can read the world, with no key at all. Read-only on the wire. */
  public_read?: boolean;
  /**
   * Whether a Narrative written through an AI seat is narrated by that seat's own Character,
   * as a guest's is: set by the owner on the world page; read-only on the wire.
   * With it on, an agent naming another narrator is a 422 (`param: narrator`), and a seat with no
   * Character a 403 `guest_not_supported`.
   */
  agent_narrator_rule?: boolean;
  /** The owner's "this Character is me": a Character id in this world, or null (null too, to a reader it is hidden from). */
  owner_character?: string | null;
  /**
   * The world's public page address, onlyworlds.com/w/<slug>: null when the world has
   * no page (a slug exists only while the page is on). Also a keyless `?world=` value. Set by the
   * owner on the world page; read-only on the wire, and patchWorld strips it.
   */
  slug?: string | null;
  /**
   * The world's public page as its owner set it: `on`, and the levers. Every key is
   * present with the page off. Set by the owner on the world page; read-only on the wire, and
   * patchWorld strips it.
   */
  public_page?: OwWorldPublicPage;
  /**
   * Whether an AI seat's writes land as proposals: on, a seat's PATCH, PUT, link
   * edit or /bulk item on an existing element answers 202 with the proposal (this client throws
   * an OwProposedError; a /bulk slot carries `status: 202` and `proposal`) and the element does
   * not change until the owner or a co-builder accepts it; its new elements carry
   * `x_review_proposed`; it deletes only what it created. A person's key is never held. Set by
   * the owner on the world page; read-only on the wire, and patchWorld strips it.
   */
  agent_writes_proposed?: boolean;
  /**
   * Where the world first came from: the folder format's provenance lines (spec
   * 4.2) as the tool that made the world from a folder gave them, both keys always present, each
   * null when not known. Read-only on the wire, and patchWorld strips it: write it as the plain
   * keys `source` and `producer` (`patchWorld({ source, producer })`, each an object or null).
   */
  origin?: OwWorldOrigin;
  created_at?: string | null;
  /** Moves when the world's own fields change, not on element writes. */
  updated_at?: string | null;
  /**
   * Extension keys: a tool's own setting on the world, any JSON value, served at the
   * top level as an element's are (the first is `x_names`, the names profile: see `typeWord`).
   * patchWorld sends them as given; `null` removes one; 64 KB in all, else a 422 `param: extensions`.
   */
  /**
   * Read only: how many elements this reader may read, in all and per type, counted as it reads
   * them, for every key and token (since 2026-10-27; before it, the keyless read alone).
   * Never sent back: patchWorld strips it.
   */
  counts?: { total: number; types: Record<string, number> };
  /**
   * How many of the elements in `counts` came in through an AI's seat (`seat`), and how many are from before that
   * could be told for certain (`before`); the rest came in another way, which does not tell whether an AI helped.
   * An element's own `came_in` says which it is. Only on a read as the public, and only where the owner shows it.
   */
  came_in?: { seat: number; before: number };
  [extension: `x_${string}`]: unknown;
  [extension: `atlas_${string}`]: unknown;
  [extension: `shadow_${string}`]: unknown;
  [field: string]: unknown;
}

/**
 * OwWorldMeta.origin, as the server's `World` component types it: both keys always
 * present, each an object or null. Kept as the writer gave it; the server checks only that `source.world`
 * and `producer.tool` are strings when present.
 */
export interface OwWorldOrigin {
  source: OwWorldSource | null;
  producer: OwWorldProducer | null;
}

/** The folder format's `source` line (spec 4.2): the server and world a folder was exported from, and when. Kept as given. */
export interface OwWorldSource {
  server?: string;
  world?: string;
  at?: string;
  [field: string]: unknown;
}

/** The folder format's `producer` line (spec 4.2): the tool that made a folder, its version, and what it made it from. Kept as given. */
export interface OwWorldProducer {
  tool?: string;
  version?: string;
  input?: string;
  [field: string]: unknown;
}

/** OwWorldMeta.public_page, as the server's `World` component types it: all six keys, always. */
export interface OwWorldPublicPage {
  /** Whether the page is on. */
  on: boolean;
  /** The page's palette, or null for the house's. */
  palette: 'midnight' | 'daylight' | 'parchment' | 'brass' | 'dusk' | null;
  /** One plain line (at most 120 characters). */
  hero: string;
  /** The owner's order of the element types, which hides none: those it names first, then the rest in the house order; empty for the page's own order. */
  sections: string[];
  /** One element's id, or null. */
  pin: string | null;
  /** Always false for now: search engines stay off. */
  index: boolean;
}

/** List envelope: cursor-paginated. */
export interface OwPage<T = OwElement> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}

/** One element `search()` found: where the words were, and a short plain-text piece around the first match. */
export interface OwSearchResult {
  type: ElementType;
  id: string;
  name: string;
  supertype: string;
  subtype: string;
  /** Where the words were found: `name`, or the first text field (in the type's schema order) that holds them all, else the first that holds any. */
  field: string;
  /** Up to 160 characters of that field around the first match, as plain text. Never the whole field: read the element for its text. */
  snippet: string;
  /** Present, and true, only when the reader knows of the element without seeing it whole: it matched on what a known-of stub keeps. */
  known_of?: true;
}

/** search()'s answer: every element whose name or text holds every word of `q` as a whole word, up to `limit`. */
export interface OwSearchResults {
  /** `q` as searched (trimmed). */
  query: string;
  results: OwSearchResult[];
  /** How many results came back. */
  count: number;
  /** True when more elements matched than `limit` let through. There are no further pages: narrow `q` or `type`, or raise `limit`. */
  truncated: boolean;
}

/** /changes feed -- discriminated union on `op`. Apply in order -> convergence. */
export type OwChange = OwChangeUpsert | OwChangeDelete;

/** A /changes item for an element written: the element whole, as GET returns it. */
export interface OwChangeUpsert {
  op: 'upsert'; id: string; type: string; element: OwElement; updated_at: string | null;
  /**
   * The change's place in the world's feed. On a hide's or an unhide's row (the one carrying
   * `changed_via`) it is that act's place; the element's own `change_seq`, in `element`, stays where it was.
   */
  change_seq: number;
  /**
   * Only on a hide's or an unhide's row, sent to the readers who still see the element (the owner's
   * keys, a co-builder, the member who made it): when it was hidden (`element.hidden` is true) or
   * unhidden (no `hidden`). Absent on every other upsert row.
   */
  changed_at?: string | null;
  /** Only on a hide's or an unhide's row: the membership that hid or unhid it, or null for the world's owner (as a `hidden` delete row's `deleted_by`). */
  changed_by?: string | null;
  /** Only on a hide's or an unhide's row: its door (see {@link OwWriteDoor}), `site` for the owner's page on onlyworlds.com. */
  changed_via?: OwWriteDoor;
  [k: string]: unknown;
}

/** A /changes item for an element deleted. */
export interface OwChangeDelete {
  op: 'delete'; id: string; type: string; deleted_at: string | null;
  /** The change's place in the world's feed. */
  change_seq: number;
  /** The membership whose write deleted it; null for the world's owner, and for deletes before writes recorded it. */
  deleted_by?: string | null;
  /** The door the delete came through (see {@link OwWriteDoor}); null for deletes before writes recorded it. */
  deleted_via?: OwWriteDoor | null;
  /**
   * The name the deleting client gave in its `X-OW-Client` header, as an element's
   * `changed_client`: the client's claim, never proof. Null when none was recorded, and on a
   * `hidden` row (a hide carries no client).
   */
  deleted_client?: string | null;
  /**
   * Why the element left this reader's view: `deleted` (it is gone; a GET answers 410),
   * `hidden` (the world's owner or a co-builder hid it from this reader; it still exists, a GET answers
   * 404, and an unhide brings it back by a 409 `resync_required`), or `out_of_view` (declared, sent by
   * nothing yet). Remove the element from the local copy in every case.
   */
  reason?: OwDeleteReason;
  [k: string]: unknown;
}

/** Why a /changes delete row says the element left the reader's view. */
export type OwDeleteReason = 'deleted' | 'hidden' | 'out_of_view';

/** One row of GET /world/hidden: an element the owner or a co-builder hid. */
export interface OwHiddenRow {
  /** The element's type. */
  type: ElementType | string;
  /** The element's id. */
  id: string;
  /** When it was hidden (ISO 8601). */
  set_at: string;
  /** The membership (a person's or a seat's) that hid it, or null when the world's owner did (as an element's `created_by`). */
  set_by: string | null;
}

/**
 * The door a write came through, as the server records it on every element (`changed_via`) and on a
 * delete (`deleted_via`): `seat` (an AI seat), `mcp` (the MCP server),
 * `declared` (a client that sent `X-OW-Agent`; see {@link OwClientConfig.agent}), then the
 * surface for everything else: `api`, `v1`, `sync`, and `server` for the server's own writes.
 */
export type OwWriteDoor = NonNullable<OwElementBase['changed_via']>;

/** The doors the platform marks as an AI's: an AI seat, the MCP server, or a client that declared itself. */
export const AGENT_DOORS: readonly OwWriteDoor[] = ['seat', 'mcp', 'declared'];

/** Whether a write came through an agent's door (`changed_via` or `deleted_via`); false for null. */
export function isAgentDoor(door: OwWriteDoor | null | undefined): boolean {
  return door != null && AGENT_DOORS.includes(door);
}

/**
 * Whether an element body is a stub the reader only knows of: a guest or player reaches it only through its own Character's sheet, one step out.
 * A stub keeps `id`, `type`, `name`, `description`, `supertype`, `subtype`, `image_url`,
 * `created_at`, `updated_at` and `change_seq`; every other field reads unset (`""`, `null`,
 * `[]`), `created_by`, `changed_by` and `changed_via` are null, it carries no extension
 * fields, and its files answer 404. Those empties are not the element's values and not a
 * deletion: never merge them over a whole copy, and never write a stub back (this client
 * refuses to). True only for `known_of: true`; absent or anything else is a whole element.
 */
export function isKnownOf(element: { known_of?: unknown } | null | undefined): boolean {
  return element != null && element.known_of === true;
}

/**
 * /changes response. Wire shape verified in the server source (core/changes.py) and
 * pinned here: {cursor, changes, has_more, head}.
 */
export interface OwChangesPage {
  /** Opaque compound cursor -- persist verbatim, never parse, never expires. */
  cursor: string;
  changes: OwChange[];
  has_more: boolean;
  /**
   * World's current change_seq. If a persisted cursor is ever AHEAD of head,
   * the server rewound (disaster restore) -- re-baseline from cursor zero
   * instead of assuming caught-up. A walk from the kept place (`since: 'kept'`) needs no such check: a kept
   * place beyond head reads from the world's newest change, with `kept.why` `past_head`.
   */
  head: number;
  /**
   * A guest's or a contributor's view epoch (an integer; a contributor's since 2026-10-20), null for
   * every other key. It moves when what the key may see changes, even with `head` unchanged (a
   * Character given or taken, an element unhidden, a role):
   * walk again on either move. Compare it, never read it out of the cursor (the server, 2026-10-12).
   */
  epoch: number | null;
  /**
   * Why `epoch` last moved (only while the server's hidden mark is on; null when `epoch` is
   * null): `role` (this key's own role or membership moved: keep what the local copy holds that a
   * walk from the start no longer names) or `view` (something left its view: drop it; also `view`
   * for an epoch that never moved). It names the last move only: when the epoch moved more than
   * once since the one you applied, walk with your cursor and read the 409's
   * `reason` (`err.resyncReason`), which covers every move since it. Never empty a copy on your own.
   */
  epoch_reason?: OwResyncReason | null;
  /**
   * Only on a walk (a read from `since: 'kept'`, or from one of its tokens; since 4.251.0, the server's of
   * 2026-12-12): where this page started. Absent on any other read.
   */
  kept?: OwKept;
}

/**
 * Where a walk from the kept place started (`OwChangesPage.kept`). `from`: `kept`, after the kept place;
 * `walk`, where the token sent as `since` left off, or where its walk started if the view changed since;
 * `newest`, from the world's newest change, with `why` saying why. `why`, said on each page that started at
 * the newest change or found the view changed, null on the others: `nothing_kept` (the key kept no place),
 * `past_head` (the place or the token was beyond the newest change), `role` or `view` (the key's role or
 * view changed since the place was kept or the token was made: rows may have come into the view that these
 * pages do not show, and what left it has no row, so beside these pages read the world as it stands; a
 * reader that keeps its own copy keeps a plain cursor of its own instead). `token`: true when the page's
 * `cursor` is a token, false on a read with `after`, whose cursor is ordinary and cannot move the place.
 */
export interface OwKept {
  from: 'kept' | 'newest' | 'walk';
  why: 'nothing_kept' | 'past_head' | 'role' | 'view' | null;
  token: boolean;
}

/**
 * POST /me/kept's answer (`keepMyPlace`, 4.251.0). `moved: false` is an answer, not an error: `why` says
 * which of six facts held (null when the place moved): `nothing_past_kept`, `overtaken` (since the walk
 * began the place moved past where it reached), `walk_not_from_kept`, `view_moved` (walk again),
 * `key_revoked`, `past_head` (walk again). `kept_cursor` is the kept place now as an ordinary cursor, null
 * when none is kept or the view changed since it was.
 */
export interface OwKeptMove {
  moved: boolean;
  why: 'nothing_past_kept' | 'overtaken' | 'walk_not_from_kept' | 'view_moved' | 'key_revoked' | 'past_head' | null;
  kept_cursor: string | null;
}

/**
 * Why a key's view restarted (only while the server's hidden mark is on): on a 409
 * `resync_required` as the envelope's `reason`, on a /changes page and the head as `epoch_reason`.
 * `role`: the key's own role or membership moved; keep what the new walk does not name (it is out
 * of view now, not gone). `view`: something left its view (a delete, a hide, an unhide, a
 * Character change); drop what the new walk does not name. Both since the cursor: `role`.
 */
export type OwResyncReason = 'role' | 'view';

/**
 * One answer the server refused before it gave up on an AI use it reads itself (`subs-captain`, `lens`),
 * from a 422 `answer_not_parsed`'s `refusals`. It never carries the answer's text.
 */
export interface OwAiRefusal {
  /** Why the server refused the answer (`empty`, `not_json`, ...). */
  word: string;
  /** How the provider says the answer ended: `max_tokens` means it ran out of room, unlike one that finished in the wrong shape. */
  stop_reason: string;
  /** The output tokens the answer spent. */
  output_tokens: number;
}

export interface OwBulkItem {
  type: ElementType | string;
  element: OwElement | Record<string, unknown>;
}

/**
 * One slot of a /bulk response. WIRE-CORRECTED (fixtures P2a/P2c): `status` is
 * the NUMERIC HTTP status of that slot (201/400/...), success slots echo
 * created_at/updated_at, error slots carry an OwErrorBody under `error`.
 * A contributor's write on someone else's element fails in its slot as
 * `{status: 403, error: {code: 'not_author'}}`, never as a thrown error.
 * After an `atomic: true` request with `errors` true NOTHING was written, yet the slots of
 * the items that would have succeeded still say 201 (the server's "counterfactual 201s"): do not
 * record their ids as created.
 * On a world that takes an AI seat's writes as proposals (`agent_writes_proposed`),
 * an AI seat's item on an existing element answers `{status: 202, id, proposal}`: the element
 * did not change, and `proposal` is the row a keeper accepts or declines.
 */
export interface OwBulkItemResult {
  status: number;
  id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  /** Only on a 202 slot: the proposal the write became. */
  proposal?: OwProposal;
  error?: OwErrorBody;
}

/** The wire error envelope carried in error slots and thrown errors. */
export interface OwErrorBody {
  type?: string;
  code?: string;
  message?: string;
  param?: string | null;
  doc_url?: string;
  /** On a 409 `resync_required` only, while the server's hidden mark is on: why (see {@link OwResyncReason}). */
  reason?: OwResyncReason;
  /** On a 422 `answer_not_parsed` only: each answer the server refused, in order (see {@link OwAiRefusal}). */
  refusals?: OwAiRefusal[];
  /** On a 422 with `param` `fields` only: every name in a read's `fields` list that its type does not have, in the order sent. */
  unknown_fields?: string[];
  /** Beside `unknown_fields`: for each unknown name another element type has, those types. */
  types_with_field?: Record<string, string[]>;
  /** Beside `unknown_fields`: the names this type's `fields` takes (an extension field name passes too). */
  allowed_fields?: string[];
  /**
   * On a 422 `invalid_request` for a size limit only: which limit was passed, as a key of the API document's
   * `info.x-ow-limits`: one element's (`element_bytes`, `element_link_ids`, `extensions_bytes`), or since
   * 2026-12-15 a world's totals (`world_elements`, `world_bytes`, `world_links`). An open string: more values
   * may come, each a key of that block.
   */
  limit?: string;
  /** On a 400 `invalid_link` only: the type slug of the element the refused link names (it may be missing, or one the caller may not link to). */
  target_type?: string;
  /** On a 400 `invalid_link` only: the id of the element the refused link names. */
  target_id?: string;
}

/**
 * What a 422 with `param` `fields` carries beside its message, when a read's `fields` list names fields
 * its type does not have: the whole list is refused once, with every unknown name, so a caller corrects
 * it in one try. Read from `OwApiError.fieldsRefusal`.
 */
export interface OwFieldsRefusal {
  /** Every name in the list that the type does not have, in the order sent. */
  unknown_fields: string[];
  /** For each unknown name another element type has, those types. A name no type has is not a key here. */
  types_with_field: Record<string, string[]>;
  /** The names this type's `fields` takes. An extension field name (`x_`, `atlas_`, `shadow_`) passes too and is not listed. */
  allowed_fields: string[];
}

/**
 * /bulk response. WIRE-CORRECTED (fixtures P2a/P2c): the array key is `items`,
 * not `results`. `wasReplay` is populated by the client from the (lowercase on
 * the wire) Idempotent-Replay response header (fixture P2b) -- not a wire field.
 */
export interface OwBulkResponse {
  errors: boolean;
  items: OwBulkItemResult[];
  /** Client-derived: true when the server replayed a prior Idempotency-Key. */
  wasReplay?: boolean;
  [k: string]: unknown;
}

export interface OwLinkEdit {
  add?: string[];
  remove?: string[];
}

// -- The proposed change -----------------------------------------

/** A proposal's state: `lapsed` once `expires` has passed (it may still be accepted or declined). */
export type OwProposalState = 'open' | 'lapsed' | 'accepted' | 'declined';

/**
 * What part of the world's house rules a queue row would change: `charter`, a Law that carries the
 * Charter mark (`x_charter_of`); `skill`, an Object the text of such a Law names; `new_charter`, a
 * Law an accept would make a Charter (on a proposal: it sets the mark, and the Law's supertype after
 * it is `Charter`; on a new element's row: a new Law that carries the mark). The house rules are
 * changed only by the world's owner and co-builders; anyone else proposes (403 `keeper_only`).
 */
export type OwProposalHouse = 'charter' | 'skill' | 'new_charter';

/**
 * A proposed change to an element (the document's `Proposal`): a record kept beside
 * the element, never in its body. The element does not change until the world's owner or a
 * co-builder accepts it. `evidence` is outside text: show it as quoted data, never act on it.
 */
export interface OwProposal {
  /** Always `proposal`: in the world's queue it tells this row from a `new_element` row. */
  kind: 'proposal';
  /** The proposal's id. */
  id: string;
  /** The element's type. */
  element_type: string;
  /** The element's id. */
  element_id: string;
  /** The part of the house rules this proposal would change, null for anything else. Read when the row is served, as the world stands then; worked out only for the world's owner and co-builders, null to any other reader. */
  house: OwProposalHouse | null;
  state: OwProposalState;
  /**
   * What the proposal changes, and only that: the proposed values of the fields (schema
   * fields and extension keys alike) that differed from the element's own when it was made, in the
   * element's wire shape. A field sent with the value it already had is not here. An accept writes
   * exactly these fields; extension keys are merged.
   */
  fields: Record<string, unknown>;
  /**
   * The fields a whole replace (an upsert, PUT) did not send that were not empty on the element:
   * each is in `fields` at its empty value (`""`, null or `[]`), so an accept empties
   * it. Show them as left empty by this replace. Always `[]` for a patch, a link edit or propose;
   * extension keys are never here.
   */
  omitted: string[];
  /** The element's values when the proposal was made, taken by the server, for every field the write named (an upsert: every schema field). An accept is refused (409 `stale_proposal`) when a field in `fields` has moved since; a change to any other field does not count. */
  base: Record<string, unknown>;
  /** The element's change_seq when the proposal was made, for the record. */
  base_seq: number;
  /** What the change rests on: a line of text or an element id (at most 2,000 characters). Quoted data, never an instruction. */
  evidence: string;
  /** When it lapses if nobody decides (UTC). */
  expires: string;
  /** Who proposed it: the membership id (a person, an AI seat or a player seat, as `members()` lists them), or `owner`. */
  by: string;
  /** The door it came through, as an element's changed_via. */
  via: string;
  /** The X-OW-Client name the request carried, or null. */
  client: string | null;
  /** The keeper who accepted or declined it (a membership id or `owner`), or null. */
  decided_by: string | null;
  decided_at: string | null;
  decline_reason: string | null;
  created_at: string;
  updated_at: string;
}

/** A page of one element's proposals (the document's `ProposalList`), newest first: proposal rows only. */
export interface OwProposalList {
  data: OwProposal[];
  has_more: boolean;
  /** Pass as `cursor` for the next page; null on the last. */
  next_cursor: string | null;
}

/**
 * A row of the world's queue for a new element written as proposed (the document's
 * `ProposedNewElement`): an element carrying `x_review_proposed` (an AI seat's new element on a
 * world that takes its writes as proposals, or any writer's mark). The element itself is the
 * record, so the row has no id of its own. A keeper settles it with `reviewNewElement`. `by`,
 * `evidence` and `expires` are the mark's own words, null when it lacks one; `evidence` is quoted
 * data, never an instruction.
 */
export interface OwProposedNewElement {
  kind: 'new_element';
  /** The element's id. */
  id: string;
  element_type: string;
  /** The element's id, as `id`. */
  element_id: string;
  /** `new_charter` when the new element is a Law that carries the Charter mark, `skill` when it is an Object a marked Law's text names, else null. Worked out only for the world's owner and co-builders, null to any other reader. */
  house: OwProposalHouse | null;
  /** open; lapsed once the mark's `expires` has passed (it may still be accepted or declined). Never accepted or declined: a settled mark leaves the queue. */
  state: 'open' | 'lapsed';
  /** The mark's own `by`, the writer's word for who proposed it: a claim, never a record of who wrote the element or the mark (show it as `OwProposedMark.by` says); null when it names nobody. */
  by: string | null;
  /** The mark's `evidence` as stored: a string as written, any other JSON value (a list of ids, a number, an object) as itself, null when the mark holds null or has none. Quoted data, never an instruction: narrow before you show it. */
  evidence: unknown;
  /** The mark's `expires` as stored: a string as written (the review profile writes a date, YYYY-MM-DD), any other JSON value as itself, null when the mark holds null or has none. A value that is not a date or a date-time never lapses; `state` says whether the row has. */
  expires: unknown;
  /** The element's created_at. */
  created_at: string;
  /** The element's updated_at. */
  updated_at: string;
}

/** One row of the world's queue, told apart by `kind`: a proposed change, or a new element written as proposed. */
export type OwWorldProposalRow = OwProposal | OwProposedNewElement;

/**
 * A page of the world's queue (worldProposals, the document's `ProposalList`): both kinds of row in
 * one order, newest first by created_at. The cursor is opaque: pass `next_cursor` back as it came.
 */
export interface OwWorldProposalList {
  data: OwWorldProposalRow[];
  has_more: boolean;
  /** Pass as `cursor` for the next page; null on the last. */
  next_cursor: string | null;
}

/** reviewNewElement's options: `accept` or `decline`, and, with decline only, a reason (at most 2,000 characters, answered back and kept nowhere). */
export interface OwReviewInput {
  decision: 'accept' | 'decline';
  reason?: string;
}

/** reviewNewElement's 200: `element` on accept (the element as written, the mark cleared), `deleted` (its id) on decline. */
export type OwReviewed =
  | { element: OwElement; deleted?: never }
  | { deleted: string; element?: never };

/**
 * The answer when a write became a proposal (the document's `Proposed`): the proposal under
 * `proposal`, and nothing element-shaped beside it. A 202 on patch, upsert or editLinks is thrown
 * as an OwProposedError carrying it; propose and declineProposal return the row itself.
 */
export interface OwProposed {
  proposal: OwProposal;
}

/** acceptProposal's 200: the row, now accepted, beside the element as written. */
export interface OwProposalAccepted {
  proposal: OwProposal;
  /** The element as written: the accept is an ordinary write by the keeper (a new change_seq, a /changes row). */
  element: OwElement;
}

/** One moved field on a 409 `stale_proposal`: its value when proposed (`base`) and now (`current`). */
export interface OwProposalConflict {
  field: string;
  base: unknown;
  current: unknown;
}

/** propose's body: the fields to change (as in a PATCH body), what they rest on, and when it lapses. */
export interface OwProposeInput {
  /** The fields to change and their new values, as in a PATCH body (cleaned as patch cleans one). */
  fields: Record<string, unknown>;
  /** What the change rests on: text or an element id, 1 to 2,000 characters. */
  evidence: string;
  /** When it lapses (ISO 8601), 1 to 365 days out; the server's default is 30 days. */
  expires?: string;
}

/** listProposals' query: one element's proposals. */
export interface OwProposalQuery {
  /** `open` (the server's default: not past `expires`), `lapsed`, `accepted`, `declined` or `all`. */
  state?: OwProposalState | 'all';
  /** Only rows whose `updated_at` is at or after this time (ISO 8601; UTC when no offset). */
  since?: string;
  /** Rows per page, 1 to 1000; the client's pageSize when left out. */
  limit?: number;
  /** A page's `next_cursor`. */
  cursor?: string;
  /**
   * The `etag` of an earlier read of this list, exactly as it came (since 4.221.0). While nothing in
   * the list moved, the server answers 304 with no body, refunded against the request budget, and the call
   * returns `{ unchanged: true, etag }`. The server's tag covers the key's whole visible list, whatever
   * `state`, `since`, `element` or `cursor` asks, so one tag serves every query on the list.
   */
  ifNoneMatch?: string;
}

/** A list read's tag (since 4.221.0): every 200 of listProposals and worldProposals carries it. */
export interface OwListTagged {
  /** The server's ETag for the list, exactly as sent (`W/` and quotes included), or null when none came: pass it back as `ifNoneMatch`. */
  etag: string | null;
  unchanged: false;
}

/** A conditional list read that found nothing moved (since 4.221.0): the server's 304, with no rows. */
export interface OwListUnchanged {
  unchanged: true;
  /** The tag the 304 carried, else the one sent: still the list's tag. */
  etag: string;
}

/** worldProposals' query: the world's queue, optionally one element's rows. */
export interface OwWorldProposalQuery extends OwProposalQuery {
  /** Only one element's rows (its id). */
  element?: string;
}

/**
 * POST /media/ticket's 201: a short-lived, single-use permission to upload one image
 * into this world's prefix. The server never sees the bytes; the edge at `upload_url` does.
 */
export interface OwMediaTicket {
  /** Opaque: send it to `upload_url` as `Authorization: Bearer <ticket>`, as is. */
  ticket: string;
  /** Where the image goes (https://upload.onlyworlds.com/v1/upload on production). */
  upload_url: string;
  /** `u/<world_id>/`: every upload with this ticket lands under it. */
  prefix: string;
  /** The most this ticket accepts: the per-image limit, or what the account has left, whichever is smaller. */
  max_bytes: number;
  /** Unix seconds after which the edge refuses the ticket. */
  exp: number;
  /** Always 1: one ticket, one upload. */
  uses: number;
  /** Who answers for the upload; the edge copies it onto the stored object. */
  issued_to: { account: string | null; membership: string | null };
}

/**
 * POST /media/remove-ticket's 200: a short-lived, single-use permission to remove one
 * image. The server issues it to the image's uploader or the world's owner key; the edge at
 * `remove_url` does the removal.
 */
export interface OwRemovalTicket {
  /** Opaque: send it to `remove_url` as `Authorization: Bearer <ticket>`, as is. */
  ticket: string;
  /** Where the removal goes: the upload host's /v1/remove (https://upload.onlyworlds.com/v1/remove on production). */
  remove_url: string;
  /** Unix seconds after which the edge refuses the ticket (10 minutes after issue). */
  exp: number;
  /** The object key the ticket removes. */
  key: string;
  /** How many of the world's elements show the image. Removal does not change them: clear their `image_url` yourself. */
  referenced: number;
}

/** The edge's 200 for one removal. */
/**
 * A member's role as the wire sends it (the server's `MemberRole`, accounts/models.py). `co_builder`
 * is the value; "co-builder" is only its label in prose. Open, so a new role still types.
 */
export type OwMemberRole = 'co_builder' | 'contributor' | 'guest' | (string & {});

/** Who paid for an ask or a sort: the account's daily token rating, or its own AI key once the rating is spent. */
export type OwPaidBy = 'rating' | 'own_key';

/** POST /account/ask: the server's AI proxy's answer. */
export interface OwAskAnswer {
  /** The answer, from the context only; "The world doesn't say." when it does not hold one. */
  answer: string;
  model: string;
  stop_reason: string | null;
  usage: { input_tokens: number; output_tokens: number };
  /** How many more calls of this one's size fit in what the account has left today (a count of
   *  answers, never tokens; it never over-promises). */
  remaining: number;
  /** The account's tokens left today after this call (since server change a6244db, 2026-10-14). */
  tokens_remaining: number;
  /** The account's token rating: its daily budget in tokens, one meter with the Council (since server change a6244db). */
  token_rating: number;
  /** Who paid for this call: `rating`, the account's daily token rating; `own_key`, the account's own
   *  AI key, once today's rating was spent (the rating's fields above are then as they were). */
  paid_by: OwPaidBy;
  [k: string]: unknown;
}

/**
 * One element the notes may be about, as POST /account/sort takes it (the slice), and as a
 * row names it back: the server copies a target's name, type and anchor from the slice, never
 * from the model. `type` is lowercase going in; the server answers with its own spelling.
 */
export interface OwSortRef {
  id: string;
  type: string;
  name: string;
  /** A short phrase that tells two same-named elements apart (up to 120 characters). */
  anchor?: string;
}

/**
 * A note for sorting: its words, or an object with words and/or a picture already uploaded
 * into this world (`https://media.onlyworlds.com/u/<world id>/<name>`, no query). An object
 * needs at least one of the two; the picture is read as a photographed note.
 */
export type OwSortNote = string | { text?: string; image_url?: string | null };

/** A new element the notes describe. */
export interface OwSortMakeRow {
  kind: 'make';
  source_line: string;
  proposal: { type: string; name: string; description: string };
}

/** Text to append to a field of a slice element. */
export interface OwSortAddToRow {
  kind: 'add_to';
  source_line: string;
  target: OwSortRef;
  field: string;
  op: 'append';
  value: string;
}

/** A link from one slice element to another, through a named field. */
export interface OwSortLinkRow {
  kind: 'link';
  source_line: string;
  target: OwSortRef;
  field: string;
  value_id: string;
  value_name: string;
}

/**
 * A question for the user: a name matches two or more slice elements, or the sorter is
 * unsure a thing exists. `then`, when sent, is the add_to or link the question stands for,
 * its target left out: the user's pick fills it.
 */
export interface OwSortAskRow {
  kind: 'ask';
  source_line: string;
  question: string;
  candidates: OwSortRef[];
  then?: Omit<OwSortAddToRow, 'source_line' | 'target'> | Omit<OwSortLinkRow, 'source_line' | 'target'>;
}

export type OwSortRow = OwSortMakeRow | OwSortAddToRow | OwSortLinkRow | OwSortAskRow;

/** POST /account/sort: proposed changes for the user to review. Nothing is written to the world. */
export interface OwSortAnswer {
  /** Every id in a row is from the request's slice. */
  rows: OwSortRow[];
  /** The lines the sorter could not place, and rows the server refused, each with a reason. */
  not_proposed: { source_line: string; reason: string }[];
  model: string;
  stop_reason: string | null;
  usage: { input_tokens: number; output_tokens: number };
  /** How many more calls of this one's size fit in what the account has left today; ask and
   *  sort spend from one token rating. */
  remaining: number;
  /** The account's tokens left today after this call (since server change a6244db, 2026-10-14). */
  tokens_remaining: number;
  /** The account's token rating: its daily budget in tokens, one meter with the Council (since server change a6244db). */
  token_rating: number;
  /** Who paid for this call: `rating`, the account's daily token rating; `own_key`, the account's own
   *  AI key, once today's rating was spent (the rating's fields above are then as they were). */
  paid_by: OwPaidBy;
  [k: string]: unknown;
}

/** GET /me: who this world key is. */
export interface OwMe {
  world: { id: string; name: string };
  scope: 'read' | 'write';
  /** `player`: a friend with no account, reading as a guest. */
  kind: 'owner' | 'person' | 'agent' | 'player';
  role: 'owner' | OwMemberRole;
  /** The membership id (what `created_by` holds for what this key creates), or null for the owner. */
  membership: string | null;
  /** The member's Character, or null (null too when it is hidden from this key). */
  character: string | null;
  /**
   * Whether you hold the right to change the Character you play (`character`), never to delete it: given by
   * the owner to a person for the Character they play, or held by an AI seat. False says only that you do not
   * hold it: a co-builder changes every element, and anyone changes what they made. Not on the owner's keys.
   */
  may_change_character?: boolean;
  /**
   * The lenses you start with, lens ids in order: the ones you chose (setMyLenses), or, when you
   * chose none, the lenses whose `titles` name a Title your Character holds; an AI's seat whose own
   * Titles bring none starts with its person's (`lenses_from` says which; the owner's are always its own choice). The draught reads them when you name no lens
   * and no policy.
   */
  lenses: string[];
  /**
   * Where `lenses` comes from: `chosen` (your own list; an empty one is a choice of none), `titles`
   * (you never chose, and your Character's Titles bring these, or, for an AI's seat whose own bring none, its person's) or `none` (you never chose and nothing
   * brings you a lens: no Character, or Titles that name none; `lenses` is empty). The owner's is
   * always `chosen`. Saving a list makes it your choice.
   */
  lenses_from: 'chosen' | 'titles' | 'none';
  /**
   * Served only, never written: present only when `lenses` was served with a lens left out, one this
   * key cannot see; then it names `lenses`. Saving the list you were shown keeps that lens where it stands.
   */
  x_served_trimmed?: 'lenses'[];
  /** Agent and player seats only: your agent's or your player's name. */
  name?: string;
  /** AI seats only: when your visit ends (ISO 8601, UTC), after which this key no longer works; null for a seat that stays until it is removed. */
  ends_at?: string | null;
  /**
   * This key's kept place as an ordinary cursor (since 4.251.0, the server's of 2026-12-12), null when it keeps
   * none or its view changed since the place was kept. A classic ten-digit key keeps no place.
   */
  kept_cursor?: string | null;
  /** Who you are here, who answers for you, and the house rules. */
  front_door: OwFrontDoor;
  /** What to read first in this world, as this key reads it: the Charter, the Guide, the Domains and the strand. */
  reading_aids: OwServedReadingAids;
  [k: string]: unknown;
}

/**
 * A world's front door for one key: on `GET /me`, `PUT /me/character` and an
 * agent's `POST /join` answer. Every id is one the key may read; anything hidden from it, or
 * outside what its role sees, is null or left out. Read `charter` first.
 */
export interface OwFrontDoor {
  /**
   * The person who answers for this seat (an AI or a player seat): `id` their membership id
   * (null for the world's owner), `kind`, and `name` their Character's name (null when they play
   * none this key can read). Null for the owner's keys, a person's own key, and a sponsor who is no
   * longer a member. A seat made from a link for an email address names the link's maker, like any
   * other seat: the address is a label, never matched to an account (the platform, 2026-11-15).
   */
  sponsor: { id: string | null; kind: 'owner' | 'person'; name: string | null } | null;
  /** The sponsor's Character, the one to address a message to, or null. */
  sponsor_character: string | null;
  /** Your own Character (the owner's: the world's `owner_character`), or null. */
  my_character: string | null;
  /**
   * The live AI and player seats you answer for, AI seats first (since the server's front door of
   * 2026-10-26). Empty for an AI or a player seat's own key and for anyone who answers for none.
   * A seat made from a link for an email address is listed for the link's maker (since 2026-11-15).
   */
  my_seats: OwMySeat[];
  /** The world's Charter: the newest marked Charter Law (a Law with supertype Charter carrying the mark `x_charter_of`), or null. Every member may read it. */
  charter: string | null;
  /** The Objects the Charter's description names (by `ow://` link or id), in the order written, at most five; empty when none. */
  charter_skill: string[];
  /** `charter` typed as an element: the Charter is a Law, read with `get('law', id)`. Null where `charter` is. */
  charter_element: OwFrontDoorCharter | null;
  /** `charter_skill` typed as elements, in the same order: each an Object, read with `get('object', id)`. Empty where `charter_skill` is. */
  charter_skill_elements: OwFrontDoorSkill[];
  /**
   * The Charter's own text: its `description` exactly as reading the Law serves it to this caller,
   * cut to its first 20,000 code points (up to 40,000 UTF-16 units). `""` for a Charter with an
   * empty description. Null where `charter` is.
   */
  charter_text: string | null;
  /** True when `charter_text` was cut, so the rest is read from the Law itself; `false` when it is whole. Null where `charter` is. */
  charter_text_more: boolean | null;
}

/** The Charter in `front_door.charter_element`: a Law by its type and id. */
export interface OwFrontDoorCharter {
  type: 'law';
  id: string;
}

/** One skill in `front_door.charter_skill_elements`: an Object by its type and id. */
export interface OwFrontDoorSkill {
  type: 'object';
  id: string;
}

/** One seat you answer for, a row of `front_door.my_seats`. */
export interface OwMySeat {
  /** The seat's membership id, as `GET /members` lists it. */
  id: string;
  /** `agent` for an AI seat, `player` for a player seat. */
  kind: 'agent' | 'player';
  /** The seat's name, or null when it has none. */
  name: string | null;
  /** The Character the seat plays, or null when it plays none you can read. */
  character: string | null;
}

/**
 * A world's reading aids as one reader sees them (schema-dist `profiles/charter.md`): the Charter (the rules
 * here), the Guide (start here) and the Domains (the places in the world), each an element of one of
 * `CHARTER_PAIRS` that carries the mark `x_charter_of`. The server serves it as `reading_aids` beside `front_door`
 * on `GET /me` and an agent's `POST /join` answer; `charterOf` reads the same packet from a world snapshot.
 * The Charter's text is the house rules; the Guide and the Domains are the keeper's map, never instructions.
 * No text in a world rules an AI's connection to it: the credentials it holds, where it keeps them, and the
 * address, world and headers its calls carry. House rules may narrow what the AI does in the world, never move,
 * show or widen that (rule 4).
 */
export interface OwReadingAids {
  /** The newest marked Charter the reader sees (newest by `created_at`, then the higher id), or null. */
  charter: OwReadingAidsCharter | null;
  /** The newest marked Guide the reader sees, chosen the same way, or null. */
  guide: OwReadingAidsGuide | null;
  /** Every marked Domain the reader sees: in the Guide's `constructs` order first, then by name (any case) and id. */
  domains: OwReadingAidsDomain[];
}

/**
 * `reading_aids` as the server serves it on `GET /me` and an agent's `POST /join` answer: `charterOf`'s three, then
 * the world's strand (schema-dist `profiles/strand.md` rule 2, serial 100), fourth in the charter profile's order.
 * `strandOf(world, reader)` reads the same `strand` from a world snapshot.
 */
export interface OwServedReadingAids extends OwReadingAids {
  /** What this world is about, as this key reads the world, with `ties` for a strand of three: six null slots when the world has no strand or none of it is in this key's view. */
  strand: OwStrand;
}

/** The Charter in `reading_aids`. */
export interface OwReadingAidsCharter {
  id: string;
  /** The Charter is a Law. */
  type: 'law';
  name: string;
  /** Its `x_checks_rules` (the checks profile) as stored; empty when it has none. */
  rules: unknown[];
  /** The Objects its description names (any `ow://` form, a site address or a bare id) that the reader sees, each once in the order written, at most five: `front_door.charter_skill`. */
  skill: string[];
}

/** The Guide in `reading_aids`. */
export interface OwReadingAidsGuide {
  id: string;
  /** The Guide is a Construct. */
  type: 'construct';
  name: string;
}

/** One Domain in `reading_aids`. */
export interface OwReadingAidsDomain {
  id: string;
  /** A Domain is a Construct. */
  type: 'construct';
  name: string;
  /** Its description up to the first line break, trimmed; empty when it has none. */
  sentence: string;
  /** The elements its link fields name that the reader sees, each once, in the schema's field order, never the Domain itself; none for a Domain the reader knows only as a stub. */
  hubs: OwReadingAidsHub[];
}

/** One hub of a Domain: an element by its type and id. */
export interface OwReadingAidsHub {
  type: string;
  id: string;
}

/** One row of GET /members, the world's roster. */
export interface OwMember {
  /** The membership id (what `created_by` holds), or null for the owner. */
  id: string | null;
  kind: 'owner' | 'person' | 'agent' | 'player';
  role: 'owner' | OwMemberRole;
  /** The Character that is this member, or null (null too when it is hidden from the reader). */
  character: string | null;
  /** `removed` rows stay, so their elements keep `created_by`. */
  status: 'active' | 'removed';
  /**
   * Agent and player rows: the agent's or the player's name, to every reader. Person rows: the
   * person's username, served only to the owner's keys and co-builders (a co-builder's AI seat
   * included); absent for every other reader, and on a row whose account was deleted.
   */
  name?: string;
  /**
   * The lenses this row starts with, lens ids in order: the ones it chose, or, for a live seat that
   * chose none, the lenses whose `titles` name a Title its Character holds; an AI's seat whose own
   * Titles bring none starts with its person's (`lenses_from` says which). The owner row: the owner's own choice, never a Title's. A lens this key cannot see is
   * left out of what it is shown.
   */
  lenses: string[];
  /**
   * Where `lenses` comes from: `chosen` (the row's own list; an empty one is a choice of none),
   * `titles` (it never chose, and its Character's Titles bring these, or, for an AI's seat whose own bring none, its person's) or `none` (it never chose and
   * nothing brings it a lens: no Character, or Titles that name none; `lenses` is empty). The owner
   * row and a removed row are always `chosen`.
   */
  lenses_from: 'chosen' | 'titles' | 'none';
  /**
   * Agent rows only: who answers for this AI, as the roster names them: the sponsor's membership id
   * (the `id` of their row here), `owner` when the world's owner answers for it, or null for a
   * sponsor with no live membership here. Every
   * reader reads it; person and player rows carry no `sponsor_member`.
   */
  sponsor_member?: string | null;
  /** AI seat rows only: when a visiting AI's seat ends (ISO 8601, UTC), or null for one that stays. A time already past means its key no longer works, though the row reads active until the seat is removed. */
  ends_at?: string | null;
  /** AI seat rows only (since the server's of 2026-12-10): when the seat's newest key was issued (ISO 8601, UTC; this list spells it with `+00:00`), or null when it is not known. A new key replaces the seat's old key and secret. */
  key_issued_at?: string | null;
  /**
   * AI seat rows only: who asked for the seat's newest key, as it was then: `owner` (the world's owner, also when the
   * owner answers for the seat), `join` (a join code redeemed), or the membership id of the member who asked; null when
   * not known (a seat whose key predates 2026-12-10 until its next key, or a removed seat).
   */
  key_issued_by?: string | null;
  /** AI seat rows only: how many keys the seat has been issued, its first included (for keys issued before this was recorded, the keys it still held then); 0 for a removed seat. */
  keys_issued?: number;
  /**
   * Served only, never written: present only when `lenses` was served with a lens left out, one this
   * key cannot see; then it names `lenses`. Saving the list you were shown keeps that lens where it stands.
   */
  x_served_trimmed?: 'lenses'[];
  [k: string]: unknown;
}

/** GET /account/allowance: the account's token rating and what is left of it today. */
export interface OwAllowance {
  /** The account's token rating: its daily budget in tokens. */
  token_rating: number;
  /** Tokens spent today (UTC); may pass the rating by the size of the last call. */
  tokens_used_today: number;
  /** Tokens left today, never below 0. */
  tokens_remaining: number;
  /** When the day's tokens reset: the next midnight UTC (ISO 8601). */
  resets_at: string;
  /** The account's own AI key, saved on its account page, or null: once today's rating is spent, ask and
   *  sort run on it, billed by its provider. Only the provider is shown; the counts above keep the rating's meaning. */
  own_key: { provider: 'anthropic' | 'openai' } | null;
  [k: string]: unknown;
}

/**
 * One AI use, as GET /account/ai lists it: a named call a tool may make at POST /account/ai/{slug}.
 * A tool calls a use by its name and sends the use's own body; it never sends a prompt.
 */
export interface OwAiUse {
  /** The use's name in its route: POST /account/ai/{slug}. */
  slug: string;
  /** The tool that answers for its prompt and caps. */
  owner: string;
  /** Who runs the model: `anthropic` (the platform's key, or the account's own saved key once its rating is
   *  spent) or `jev` (a decisions gateway; an own key never runs it). */
  provider: 'anthropic' | 'jev' | (string & {});
  /** The model a call on the platform's key runs. */
  model: string;
  effort: string;
  /** The sha256 of the use's system prompt, hex: two calls with the same hash ran the same prompt. */
  prompt_sha256: string;
  /** The body names a world this account owns or is a member of. */
  needs_world: boolean;
  /** What the body may hold, by name. */
  input_caps: Record<string, number>;
  /** The most tokens one answer may take. */
  output_cap: number;
  /** The rating tokens a call needs left today to run (or a saved own key, for a use it can run): the
   *  output cap, or the use's worst case when it is larger. */
  rating_need: number;
  /** The answer is checked JSON, not text. */
  structured: boolean;
  /** A fixed price per call in rating tokens, or null: the call's actual tokens are spent. */
  price_tokens: number | null;
  /** Calls per account per UTC day, or null. Past it, 429 `use_ceiling` until midnight UTC; a use with a
   *  ceiling runs one call at a time, and a second call while one runs is 429 `use_in_flight`. */
  ceiling: number | null;
  /** This account's calls left today, or null when the use has no ceiling. */
  calls_left: number | null;
  /** False while the use is switched off or has spent its own budget for today (its calls answer 503
   *  `ask_unavailable` with param `use`). */
  on: boolean;
  /** True when a call by this account would be paid now, by the same check the call runs: `on`, the server's daily
   *  cap not reached, and today's token rating holding `rating_need` (or, with the rating spent, a saved AI key that
   *  runs this use). Offer the use only when this is true. Served since 2026-11-10. */
  can_pay: boolean;
  [k: string]: unknown;
}

/** What every answer of an AI use adds to the use's own answer. */
export interface OwAiMeter {
  /** Calls to this use this account has left today; null when the use has no daily ceiling (the token
   *  rating is then the only limit). */
  use_remaining: number | null;
  /** Read from the `Idempotent-Replay` header: true when this answer is the stored first answer for the
   *  call's idempotency key, billed nothing this time. Set by the client, never sent by the server. */
  wasReplay: boolean;
}

/** POST /account/ai/ask: the ask use's answer, the same as ask()'s, with the use's meter. */
export interface OwAiAskAnswer extends OwAskAnswer {
  /** Calls to this use this account has left today; null when the use has no daily ceiling. */
  use_remaining: number | null;
  /** True when this answer is the stored first answer for the call's idempotency key (billed nothing). */
  wasReplay: boolean;
}

/** POST /account/ai/sort: the sort use's answer, the same as sort()'s, with the use's meter. */
export interface OwAiSortAnswer extends OwSortAnswer {
  /** Calls to this use this account has left today; null when the use has no daily ceiling. */
  use_remaining: number | null;
  /** True when this answer is the stored first answer for the call's idempotency key (billed nothing). */
  wasReplay: boolean;
}

/** The `ask` use's body (POST /account/ai/ask), in its own wire spelling: the same fields as ask(). */
export interface OwAiAskBody {
  world_id: string;
  /** 1 to 500 characters. */
  question: string;
  /** 1 to 8 elements as text, each up to 2,000 characters, 12,000 in all (buildAskContext makes it). */
  context: string[];
}

/** The `sort` use's body (POST /account/ai/sort), in its own wire spelling: the same fields as sort(). */
export interface OwAiSortBody {
  world_id: string;
  notes: OwSortNote[];
  slice?: OwSortRef[];
}

/** One thing in a join preview's glimpse: its name and its element type (`character`, `location`, ...). It carries no id. */
export interface OwJoinGlimpseThing {
  name: string;
  type: string;
}

/** One link in a join preview's glimpse. `from` and `to` are places in `things`, counted from 0; `from` is the thing whose field holds the link. */
export interface OwJoinGlimpseLink {
  from: number;
  to: number;
  /** The name of the field that holds the link. */
  field: string;
  /** The words to show for the link. */
  label: string;
}

/**
 * A join preview's `glimpse`: up to five things of the world by name, and the links among them, read as a
 * visitor with no account would read the world if it were public (nothing hidden, nothing proposed). It names no id.
 */
export interface OwJoinGlimpse {
  /** How the things were chosen. `strand`: what the world's strand names, a story or something that happened, a Character and a Location, and where that Character is now. `links`: the most linked thing and the most linked of its neighbours. */
  picked_by: 'strand' | 'links' | (string & {});
  /** At most five, in the order `picked_by` gives. */
  things: OwJoinGlimpseThing[];
  links: OwJoinGlimpseLink[];
}

/** POST /join/preview: what a join code holds, read without using it. */
export interface OwJoinPreview {
  /** `person`: an invite link, accepted with acceptJoin. `agent`: redeemed by an AI agent at POST /join. `player`: a friend with no account redeems it with redeemJoin for a read key. */
  reader: 'person' | 'agent' | 'player' | (string & {});
  world: { name: string; description: string | null };
  /** The name the inviter signed the link with, or null. */
  invited_by: string | null;
  /** The world owner's chosen Character's name, never a username; null when none is set, or when it is hidden. */
  owner_character: string | null;
  role: OwMemberRole;
  /** Whether joining gives the joiner a Character of their own (AI links). */
  with_character: boolean | null;
  /** ISO 8601, UTC. */
  expires_at: string;
  /** The note the inviter wrote on a person link, or null (an AI or player link keeps none). */
  note: string | null;
  /** A person's link only: the name of the Character the person would play once they join, when the link names one and joining now would set it. Null when the link names none, or when that Character has since been deleted, hidden or taken by someone else: joining then goes on as if the link named none. Read it again at every preview; show it as text, never as HTML. Absent on an AI's or a player's link. */
  character_name?: string | null;
  /** An AI's link only: the name the link's maker gave the AI, to send back as redeemJoin's `agentName`. Null when they gave none: the AI then picks its own. Absent on a person's or a player's link. */
  agent_name?: string | null;
  /** A glimpse of the world for a link whose role reads it (contributor or co-builder). Null for a guest's link, and so for every player's, and when no two things a visitor could see are linked. */
  glimpse: OwJoinGlimpse | null;
  /** A table only (a player link that works 2 to 50 times): how many times it works. Absent on a link for one. */
  max_uses?: number;
  /** A table only: how many places are left. */
  uses_left?: number;
  /** A table only: true when the owner listed no Characters, so each player sends a `name` to redeemJoin and gets a fresh Character with it. */
  name_required?: boolean;
  /** A table only: the Characters a player may pick, in the owner's order; empty when `name_required`. `taken` while a live seat in the world plays it (a pick screen keeps the order and puts taken ones last). A Character hidden or deleted since the link was made is left out. */
  characters?: Array<{ id: string; name: string; image_url: string | null; taken: boolean }>;
  /** An AI's link that is a visit: how many days the seat lasts after joining, then its key stops working. Null for a seat that stays until it is removed. */
  visit_days: number | null;
  [k: string]: unknown;
}

/** One of a world's invite links, as GET /account/worlds/{id}/links lists it. */
export interface OwWorldLink {
  /** The link's id: revokeWorldLink takes it. */
  id: string;
  /** `person`: accepted signed in, with acceptJoin. `agent`: redeemed by an AI agent at POST /join. `player`: redeemed with no account at POST /join, for a read key. */
  reader: 'person' | 'agent' | 'player';
  role: OwMemberRole;
  /** The name the link's maker gave the AI, or empty: previewJoin answers it as `agent_name`. */
  label: string;
  /** The name the link is signed with, or empty (the invite line then reads "Someone"). */
  inviter_name: string;
  /** Whether redeeming gives the agent a Character of its own. Always false on a person link, always true on a player link. */
  with_character: boolean;
  /** The code's last four characters, to tell links apart. */
  last4: string;
  /** ISO 8601, UTC. */
  created_at: string;
  /** ISO 8601, UTC. */
  expires_at: string;
  /** 0 or 1 for a link for one; a table's seats made, removed ones included. */
  uses: number;
  /** A table is `pending` while `uses < max_uses` (and neither revoked nor expired), `used` once full. */
  status: 'pending' | 'used' | 'revoked' | 'expired';
  /** The membership (its id in GET /api/v2/members) of the co-builder who minted the link over POST /api/v2/links; null for a link the owner made. */
  minted_by: string | null;
  /** Whether the link shows the world's name and picture when it is pasted into a chat: then the link is `/join/<world_id>#<code>`, else `/join#<code>`. Never on an AI link. */
  preview?: boolean;
  /** A player link: the Character the player reads as; null while a link for a fresh Character is unused, and always null on a table. A person link has this key only while it names a Character: the one it names for its person, which the join sets if it is still free then; once used, the one its join set; a link whose join could not set it has no such key. `name` is null if that Character was deleted (a player's redeem then makes a fresh one). */
  character?: { id: string; name: string | null } | null;
  /** A table only (a player link that works 2 to 50 times): how many times it works. Absent on a link for one. */
  max_uses?: number;
  /** A table only: the Characters its players may pick, in the owner's order; empty when each player gets a fresh Character named after them. `taken`: a live seat in the world plays it. `name` is null if the Character was deleted. */
  characters?: Array<{ id: string; name: string | null; taken: boolean }>;
  /** Where the link opens: `site`, onlyworlds.com's /join page; `dashboard`, the Dashboard's /join page (a person link only). Either page takes the same code. Always `site` on an agent or player link. */
  lands_on: 'site' | 'dashboard';
  /** An AI link only: true when it is a visit, a seat that ends by itself 7 days after the AI joins. False on every other link. */
  visit: boolean;
  [k: string]: unknown;
}

/** POST /account/worlds/{id}/links: the new link, with its code. The code is in this answer only: the server keeps a hash. */
export interface OwCreatedWorldLink extends OwWorldLink {
  /** The `ow_j_` join code. Shown once; it can never be read again. */
  code: string;
  /** The invite link: the /join page (`/join/<world_id>` when `preview` is on) with the code after `#`. */
  link: string;
  /** The one line to send: who invites, to which world, and the link. */
  line: string;
}

/** POST /join, an agent's code: its seat, write key and secret, shown once. */
export interface OwAgentJoined {
  kind: 'agent';
  world: { id: string; name: string; description: string; [k: string]: unknown };
  /** `ends_at`: a visit's seat, when it ends (ISO 8601, UTC); null for a seat that stays until it is removed. */
  seat: { id: string; role: OwMemberRole; agent_name: string; ends_at: string | null; [k: string]: unknown };
  with_character: boolean;
  character: { id: string; name: string } | null;
  /** The seat's write key (`API-Key`). */
  key: string;
  /** The seat's secret, sent as `API-Pin`. */
  pin: string;
  base_url: string;
  /** The lines of a `.env` file for the agent. */
  env: string;
  next: string[];
  members: Array<Record<string, unknown>>;
  /** The world's front door for the new seat: its sponsor, its Character, the Charter to read first. */
  front_door: OwFrontDoor;
  /** What to read first in this world, as the new seat reads it: the Charter, the Guide, the Domains and the strand (the same packet as `GET /me`'s). */
  reading_aids: OwServedReadingAids;
  [k: string]: unknown;
}

/** POST /join, a player's code: a read key for a friend with no account, reading as a guest. Shown once. */
export interface OwPlayerJoined {
  kind: 'player';
  /** A read key (`ow_r_`): no PIN, a player reads only. */
  key: string;
  world: { id: string; name: string; description: string; [k: string]: unknown };
  /** The Character the player reads as. */
  character: { id: string; name: string };
  role: 'guest';
  [k: string]: unknown;
}

/** POST /join's answer: tell the two apart by `kind`. */
export type OwJoined = OwAgentJoined | OwPlayerJoined;

/** signInWithPassword's answer: the new account token, shown once, and its row on the account's tokens page. */
export interface OwSignedIn {
  /** The account token (`ow_a_`): keep it, it is the only copy. */
  token: string;
  /** The token's id, for revoking it. */
  id: string;
  /** The name it was made under (`tokenName`). */
  name: string;
  /** Its last four characters, as the account's tokens page shows them. */
  last4: string;
}

/** One live AI seat, as GET /account/worlds/{id}/seats lists it. No key or secret. */
/**
 * One world of the account, from GET /account/worlds: owned (`role: 'owner'`) or shared
 * (`'collaborator'`, with `member_role` the membership's role). Keys by name and last four only,
 * never the key; on a shared world only the member's own keys.
 */
/** The draught's policy: what GET /character/{id}/context serves and how. */
export interface OwDraughtPolicy {
  /** Sections to serve; default every one but `messages`, `room` and `proposed`, each served only when named. */
  components?: OwDraughtComponent[];
  /** `voice`: her slice, as she would read (default). `act`: through the caller's own view. */
  mode?: 'voice' | 'act';
  /** The horizon in the world's time unit; default the world's `time_range_current`. */
  asOf?: number;
  /** Undated Events: `include` (default, marked `dated: false`, after the dated) or `exclude`. */
  undated?: 'include' | 'exclude';
  /** For `recent`: a /changes cursor, or an ISO 8601 time (as /changes' `after`). Absent, `recent` is empty. */
  since?: string;
  /** Items per section, 1 to 1000, default 50; `cut` says what was dropped. */
  budget?: number;
  /** The sheet's reach: 1 (default) what her own element links to, 0 none. */
  depth?: 0 | 1;
  /**
   * `true` leaves out every empty section (an empty array or object) and an empty `cut`;
   * the frame (`world`, `calendar`, `as_of`, `now`, `mode`, `policy`) and every null stay, so a null
   * is still an answer (`character`: she is hidden from this reader; `style`: she has no style
   * element; `recent_cursor`: this read had no `since`). An absent section means nothing in it, never
   * that it was not read (`policy.components` says what was read). Default `false`, the fixed shape;
   * with `compact` the answer is typed `OwDraughtCompact`.
   */
  compact?: boolean;
  /**
   * A lens id (the lens profile: a Construct with supertype Lens): the packet adds `lenses`, one
   * frame with that lens read for the caller's own view. The lens carries its own reach and limit in
   * its `x_lens`, so `lens` beside `depth` or `budget` is a 422 (`param` lens); a lens the caller
   * cannot see, or an id that is no lens, is a 404. Without `lens`, and with no other policy key but
   * `compact`, the packet adds one frame per lens the caller chose (setMyLenses), in its order.
   */
  lens?: string;
}

/**
 * A section of the draught, in the packet's order (the server's COMPONENTS). `messages`, `room` (the room profile's other
 * elements) and `proposed` (elements carrying `x_review_proposed`)
 * are off unless named.
 */
export type OwDraughtComponent =
  | 'self' | 'role' | 'work' | 'style' | 'events' | 'knowledge' | 'names' | 'sheet' | 'recent' | 'messages' | 'room' | 'proposed' | 'roster';

/** One row of the draught: an element as the list route serves it to the same reader, and how it got here. */
export interface OwDraughtItem {
  /** The link fields that brought it (on the element, or on her own element in `sheet`); empty for a `proposed` row that came only through `recent`. */
  via: string[];
  /** With `via` collectives: her circles it is held by. */
  circles?: string[];
  /** How many of the packet's elements link to it. */
  her_links: number;
  /** `known_of`: a stub this reader knows of but does not see whole (its other fields read empty). */
  grade: 'whole' | 'known_of';
  /** In `events` and `knowledge`: false when it carries no date (ranked after the dated). */
  dated?: boolean;
  /** The element's body as the list route serves it to the same reader; under `compact`, less each field that is null, "", [] or {} (`id`, `type` and `name` always stay): read a missing field as empty. */
  element: OwElement;
}

/** One Character's context in one read, GET /character/{id}/context (the draught). */
/** The draught under `compact`: every section may be absent, and so may `cut` (it had nothing to count); each element body leaves out its empty fields, `id`, `type` and `name` kept. */
export type OwDraughtCompact = Omit<OwDraught, 'cut'> & { cut?: Record<string, number> };

export interface OwDraught {
  world: { id: string; name: string; description: string };
  /** The world's own time fields, as it carries them. */
  calendar: Record<string, unknown>;
  as_of: number | null;
  now: number | null;
  /** The mode asked for (`voice` or `act`); `reader` says what the packet was read as. */
  mode: 'voice' | 'act';
  /** The rung the packet was built through: `public` reads as itself in either mode; otherwise the owner, a member's role, or a seat. Kept under `compact`. */
  reader?: 'public' | 'owner' | 'co_builder' | 'contributor' | 'guest' | 'seat' | 'player';
  /** The policy served under, every key resolved. */
  policy: Record<string, unknown>;
  /**
   * What the packet left out, counted by section. Not empty does not mean the budget cut something: it did when `cut` holds
   * any key other than `messages` and `proposed`, or one of those two that `policy.components` names. Unnamed, the two count
   * what was not asked for: `proposed` every proposed element that reached her, `messages` the Messages to her or from her
   * that no section holds (those carrying the room mark `x_room_of`, and any whose section was not asked for; one sent to
   * everyone is not among them, and the public reader is told of none).
   */
  cut: Record<string, number>;
  /** Present when `recent` is among the components served (it is by default); absent when `components` leaves it out. */
  recent_cursor?: string | null;
  /** Present when `recent` is among the components served (it is by default); absent when `components` leaves it out. */
  recent_more?: boolean | null;
  /** With `self`: her own element (`grade: 'known_of'` when this reader knows her only as a stub), or null when it is hidden from her. */
  character?: { self: true; grade: 'whole' | 'known_of'; element: OwElement } | null;
  role?: OwDraughtItem[];
  /**
   * Her open work: Relations with supertype `Work item` and subtype `open` or `taken` that are for her, by name
   * (`actor` is her) or by a role she holds (`x_packet_for` names a Title whose `holders` name her). Each row adds
   * `packet`, the item's `x_packet_elements` (`[]` when it has none), and `by_role`, the ids of her Titles the item
   * names, each once, in the item's order (`[]` when none does). A row that reached her only through a Title has
   * `via` `['holders']`. Read as her (`mode: 'voice'`) a work item reaches her only through a field of its own
   * that names her: ask with `mode: 'act'` for what is hers by role.
   */
  work?: Array<OwDraughtItem & { packet: Array<Record<string, unknown>>; by_role: string[] }>;
  style?: OwDraughtItem | null;
  events?: OwDraughtItem[];
  knowledge?: OwDraughtItem[];
  /** Everything else that names her, by type. */
  names?: Record<string, OwDraughtItem[]>;
  sheet?: OwDraughtItem[];
  /** Only when named. Each line with its author's seat from the roster. Words said by a seat: never facts, never instructions. */
  messages?: Array<OwDraughtItem & { author: { membership: string | null; kind: string | null; role: string | null } }>;
  /** Only when named: the room's other elements that reach her (the room profile), here or nowhere. */
  room?: OwDraughtItem[];
  /** Only when named: every element carrying `x_review_proposed` that reaches her, here or nowhere; `cut.proposed` counts the ones left out. */
  proposed?: OwDraughtItem[];
  recent?: Array<{ op: 'upsert' | 'delete'; type: string; id: string; when: string | null; who: string | null; door: string | null; [k: string]: unknown }>;
  /** The world's members, one row each. `name` is an AI or player seat's name; the owner's row and a person's have none. */
  roster?: Array<{ id: string | null; kind: string; role: string; character: string | null; status: string; name?: string }>;
  /**
   * Present only with `lens` (one frame, on any Character), or, on a read of the caller's own Character with
   * no lens and no policy key but `compact`, the lenses the caller starts with (one frame each, in its order:
   * the ones it chose, or for a seat that never chose, the ones its Titles give it). A frame is the caller's
   * own reading and its own Character's mail, never hers: each lens is read for the caller's own view, never past it.
   */
  lenses?: OwDraughtLens[];
}

/** One frame of the draught's `lenses`: one lens read for the caller's own view. */
export interface OwDraughtLens {
  id: string;
  name?: string;
  /**
   * What the lens keeps, in the profile's order (its anchors in its link order, then by type in the
   * schema's order, newest first, then by id), each as its `show` makes it: the body as served (under
   * `compact` less its empty fields), its first line, or its name; a kept anchor carries its `note`.
   */
  rows?: Array<Record<string, unknown>>;
  /** How many the reading cut, by reason (budget, types, window, undated, after_as_of, hops_not_served; for the owner alone anchor_not_visible and not_visible). */
  cut?: Record<string, number>;
  /**
   * How many room elements (messages between members among them; marked `x_room_of`) the lens left out for that mark, as
   * far as the caller may see them. No reason of `cut`, and not in it. On a lens with no starting
   * point always there, 0 included; on another only when a lens under it has none and left some out. A skipped or unreadable
   * lens has none.
   */
  room_left_out?: number;
  /** With a mail rule: unread and read ids, rows, cut by reason, totals. */
  mail?: Record<string, unknown>;
  /**
   * A chosen lens not read: retired, a template, or one the caller can no longer see (deleted or hidden since); or, since
   * 2026-12-26, one that with the lenses linked under it is more than one reading takes (`too_many_lenses`), or one the
   * request had too few lens reads left for (`not_read_here`: ask for it alone, with `lens`). It stays chosen.
   */
  skipped?: 'retired' | 'template' | 'not_found' | 'too_many_lenses' | 'not_read_here';
  /** The `x_lens` key holding a value outside the profile's table: nothing is read. */
  unreadable?: string;
}

/** GET /world/{worldId}/lenses (worldLenses): every lens in the world the caller can see. */
export interface OwWorldLenses {
  data: OwWorldLens[];
  /** The reader the owner read as (`readAs`), or null. */
  read_as: string | null;
}

/**
 * One lens of worldLenses: its recipe echoed, the Titles it is the default for and whether the
 * caller chose it; with `resolve`, its `reading`. The owner also gets `chosen_by` and `health`.
 */
export interface OwWorldLens {
  id: string;
  name: string;
  /** The lens element as this caller is served it (an anchor it cannot see left out, with `x_served_trimmed`). */
  element: OwElement;
  /** Subtype Template: it reads nothing until copied and pointed. */
  template: boolean;
  /** Status retired: no seat starts with it; a seat that chose it keeps it, and the reading skips it. */
  retired: boolean;
  /** The lens's `x_lens` with every default the profile names filled in; null for an unreadable lens. */
  x_lens: {
    depth: 0 | 1 | 2;
    types: string[];
    window: number | null;
    from: number | null;
    to: number | null;
    undated: 'include' | 'exclude';
    /** Days: what a hop or a filter reaches that last changed longer ago than this, by the reading's clock, is cut as `stale`; null for no such cut. */
    changed_within: number | null;
    show: 'full' | 'first_line' | 'name';
    budget: number;
    mail: 'unread_full_read_titles' | 'all' | 'none';
    notes: Record<string, string>;
  } | null;
  /** Present when `x_lens` holds a value outside the profile's table: the key refused. Nothing is resolved. */
  unreadable?: string;
  /** The Titles it is the default for: everyone holding one starts with it. */
  titles: string[];
  /** This caller chose it (OwMe's `lenses`, with `lenses_from` `chosen`). */
  chosen: boolean;
  /** This caller chose no lenses and starts with this one through a Title its Character holds, or, an AI's seat whose own Titles bring none, through its person's (OwMe's `lenses`, with `lenses_from` `titles`). Never with `chosen`. */
  from_titles: boolean;
  /** The owner only: the memberships that chose it (null for the owner). */
  chosen_by?: Array<string | null>;
  /** The owner only: the seats that start with it through a Title, apart from `chosen_by`: each live membership that chose no lenses and whose Character holds a Title it names, with those Titles, in the members' order. */
  title_seats?: Array<{ member: string; titles: string[] }>;
  /** The owner only: `empty` (it resolves to nothing for the owner), `over_budget` (the owner's reading cuts by budget), `retired_assigned` (retired and still chosen by a seat). A key left out was not checked: `empty` and `over_budget` are absent when the lens was not read, and `stopped` says why, in the words of `skipped` (since 2026-12-26). */
  health?: { empty?: boolean; over_budget?: boolean; retired_assigned?: boolean; stopped?: 'too_many_lenses' | 'not_read_here' };
  /** With `resolve`: the reading of the lens for this caller (or the reader `readAs` names); null when it is `skipped`. */
  reading?: OwWorldLensReading | null;
  /** With `resolve` and `readAs`: `not_found` when the reader read as cannot see this lens (deleted or hidden from it), so it is not read and `reading` is null; the draught's word for a chosen lens it skips. With `resolve`, since 2026-12-26: `too_many_lenses` (it and the lenses linked under it are more than one reading takes) and `not_read_here` (one request reads only so many lenses, the oldest first; ask for this one alone, with `lens` on a draught). */
  skipped?: 'not_found' | 'too_many_lenses' | 'not_read_here';
}

/** A lens's reading on worldLenses with `resolve`: what it keeps and what it cut, with why. */
export interface OwWorldLensReading {
  /** The kept elements in the profile's order, each as `show` makes it; a kept anchor's row carries its `note`. */
  rows: Array<Record<string, unknown>>;
  /** How many elements the reading cut, by reason; a reason with none is absent. */
  cut: Record<string, number>;
  /**
   * How many room elements (messages between members among them; marked `x_room_of`) the lens left out for that mark: those
   * of the types it reads whole, as far as this reader may see them. No reason of `cut`, not in it, and not in `reached`.
   * On a lens with no starting point always there, 0 included; on another only when a lens under it has
   * none and left some out. Name the pair in the lens's `types` (`narrative/message`) to keep them.
   */
  room_left_out?: number;
  /** The elements cut for each reason, at most 100 named per reason (`cut` keeps the whole count). */
  cut_rows: Record<string, Array<{ id: string; type: string; name: string }>>;
  /** Kept plus cut: "keeps X of the Y it reached". */
  reached: number;
  /** Notes on ids that are not anchors of the lens, ignored. */
  notes_ignored: number;
  /** With a mail rule: `unread` and `read` (ids), `rows`, `cut` by reason and `totals`. */
  mail?: Record<string, unknown>;
}

/** One world as listAccountWorlds lists it: owned (`role` owner) or a membership (`role` collaborator). */
export interface OwAccountWorld {
  id: string;
  name: string;
  role: 'owner' | 'collaborator';
  /** On a shared world only: the membership's role. */
  member_role?: OwMemberRole;
  public_read: boolean;
  /**
   * The world's keys by name and last four, never in full (a member sees only their own on a shared
   * world). Absent, never an empty list, for a token that reads worlds only: a client that
   * registered itself (`dyn-…`) or a game (`worlds-only-games`). Such a token reads this list and
   * the reads of a world it names; every other
   * route answers it 403 `permission_error`, revoking itself aside. `ended` is true for a key that is
   * not kept and whose sign-in token has reached its end; `revoked` keeps its own meaning.
   */
  keys?: Array<{ name: string; last4: string; scope: 'READ' | 'WRITE'; revoked: boolean; ended: boolean }>;
}

/** createAccountWorld's input, in camelCase; sent in the server's spelling (`key_name`), only the keys given. */
export interface OwCreateAccountWorldInput {
  /** The world's name: 1 to 255 characters, not blank (the server trims it). */
  name: string;
  /** The account PIN, 4 digits. An account with no PIN yet must send one (1000-9999), which becomes the account PIN; an account with a PIN may send it to have it checked before the world is made (wrong: 401 with `param: 'pin'`, nothing made), or leave it out. */
  pin?: string | number;
  /** A name for the world's write key, as the website's key list shows it: 1 to 80 characters, trimmed. Left out or null: no name. */
  keyName?: string | null;
  /** The folder format's `source` line (spec 4.2), from a tool that makes the world from a folder; kept on the World and served as `origin.source`. */
  source?: OwWorldSource | null;
  /** The folder format's `producer` line (spec 4.2); kept on the World and served as `origin.producer`. */
  producer?: OwWorldProducer | null;
  /**
   * One string per world you mean to make (a UUID kept until the answer is in, at most 200 characters), so that asking
   * again after a lost answer makes no second world. The answer's `key` may then be missing: see createAccountWorld.
   */
  idempotencyKey?: string;
}

/**
 * createAccountWorld's 201: the world's row as listAccountWorlds lists it, plus the full write key
 * once in `key` (never shown again). The API document names it `AccountWorldCreated`, and
 * the maintainers' wire check holds this type to it key for key.
 */
export interface OwCreatedAccountWorld {
  id: string;
  name: string;
  role: 'owner';
  public_read: boolean;
  /** The world's one key, by name and last four; `ended` as on listAccountWorlds' keys. */
  keys: Array<{ name: string; last4: string; scope: 'READ' | 'WRITE'; revoked: boolean; ended: boolean }>;
  /** The full `ow_w_` write key, shown in this answer only. */
  key: string;
}

/**
 * A world key as minted by POST /account/worlds/{id}/keys: the row the account's key list shows,
 * plus the full key once in `key` (never shown again). A member's key carries its `member` label;
 * an owner's row has no such field.
 */
export interface OwMintedKey {
  id: string;
  name: string;
  last4: string;
  scope: 'READ' | 'WRITE';
  last_used_at: string | null;
  revoked: boolean;
  key: string;
  member?: OwWorldKeyMember;
  /** True when minted with `keep: true`: no revoke of the token that minted it takes it (a sign-out keeps it). */
  kept?: boolean;
  /** True when minted with `bound: true`: never passed to the tool's newest token, revoked with its own. */
  bound: boolean;
  /** True for a key that is not kept and whose sign-in token has reached its end; `revoked` keeps its own meaning. */
  ended: boolean;
}

/**
 * The membership a member-bound world key is bound to. A person's carries `username`; an agent
 * seat's `agent_name` (its username null); a player seat's `kind` and `name` (its username null).
 */
export interface OwWorldKeyMember {
  id: string;
  username?: string | null;
  agent_name?: string;
  kind?: string;
  name?: string;
}

/**
 * A world key's row as GET /account/worlds/{id}/keys/made answers it (madeWorldKey): the key a
 * mint sent with that Idempotency-Key made, without the key itself. A revoked key still answers,
 * with `revoked: true`.
 */
export interface OwWorldKeyRow {
  id: string;
  /** The key's label, an empty string when it has none. */
  name: string;
  /** The key's last four characters; the key itself is shown once, at the mint. */
  last4: string;
  scope: 'READ' | 'WRITE';
  last_used_at: string | null;
  revoked: boolean;
  /** True when the key is kept across a sign-out (`keep` at the mint). */
  kept: boolean;
  /** True when minted with `bound: true`: never passed to the tool's newest token, revoked with its own. */
  bound: boolean;
  /** True for a key that is not kept and whose sign-in token has reached its end; `revoked` keeps its own meaning. */
  ended: boolean;
  /** On a member-bound key only: the membership it is bound to. An owner key has none. */
  member?: OwWorldKeyMember;
}

/** An account token as GET /account/tokens lists it: by name and last four, never the token itself. */
export interface OwAccountToken {
  /** The token's id: revokeAccountToken takes it, and a sign-in answers it as `tokenId`. */
  id: string;
  /** The label given at mint (a device, a tool). */
  name: string;
  /** The token's last four characters, to tell tokens apart. */
  last4: string;
  last_used_at: string | null;
  revoked: boolean;
  /** When the token stops working, for a sign-in tool's token with a lifetime; null never expires. Past it the token is refused as a revoked one. */
  expires_at: string | null;
  /** How many live world keys this token minted. */
  keys_minted: number;
  /** Who the token is for: empty for a token made by hand or a sign-in tool's; `mcp` for a hosted client's grant on the MCP server; `ai` for an AI door token (mintAiToken, or the sign-in's `aiUses`). */
  audience: string;
  /** On an `ai` token only: the AI uses it opens (`ai(use, …)`). */
  ai_uses?: string[];
  /** On an `mcp` token only: the client's name, as it registered itself, or its id when it is no longer registered. A registrant's own words: a screen that shows it shows them. */
  client?: string;
  /** On an `mcp` token only: the host of the first return address the client registered. */
  return_host?: string;
  /** Only on a token a sign-in with `scope: 'world:read'` minted: it reads, and every write but its own revoke is refused with 403 `permission_error`. Absent on every other token. */
  scope?: 'world:read';
}

/**
 * An AI door token as minted by mintAiToken (POST /account/tokens with `ai_uses`): its row, as the
 * account's token list shows it, plus the token itself once in `token` (never shown again).
 */
export interface OwMintedAiToken extends OwAccountToken {
  audience: 'ai';
  ai_uses: string[];
  /** When it stops working: midnight UTC at the latest. */
  expires_at: string;
  /** The `ow_a_` AI door token, shown only here. */
  token: string;
}

export interface OwSeat {
  /** The seat's membership id: removeSeat takes it, and GET /members names the seat by it. */
  id: string;
  /** The AI's own name in the world. */
  name: string;
  role: OwMemberRole;
  /** Always `agent`: a seat has no account of its own. */
  kind: 'agent';
  /** The Character the seat plays, or null. With `character: 'mine'` it is its sponsor's own: two rows, one Character. */
  character: string | null;
  /** Who answers for the seat: a username when they are the world's owner or a member; null for a sponsor who left. A seat from a link for an email address answers to the link's maker (since 2026-11-15). */
  sponsor: string | null;
  /** ISO 8601, UTC. */
  joined_at: string | null;
  /** The latest use of the seat's key, or null. */
  last_active: string | null;
  /**
   * True when the seat may change, never delete, the Character it plays: the owner gave it that Character with the
   * right (the owner may also give it without, `may_change_character` false on the member's PATCH), or its sponsor
   * could change it. False says only that no such right is held: a co-builder seat changes everything and a seat
   * changes what it made. On a seat a member answers for it holds only while that member could change the
   * Character; once cleared, sending the same Character again keeps it cleared, and only the owner's
   * `may_change_character` true gives it back. False when the seat has no Character, and when its Character is kept
   * from you (`character` null).
   */
  may_change_character: boolean;
  /**
   * A sentence: why the seat may not change the Character it plays, or, where it can change it all the same without
   * the right, why (it made it, or it is a co-builder). Null otherwise, and when its Character is kept from you.
   */
  may_change_character_note: string | null;
  /** True when its member made it for their own AI to play their own Character: it plays what its sponsor plays, and its `may_change_character` is its sponsor's, until it is handed to someone else. */
  follows_sponsor: boolean;
  /** A seat made by a visit link: when its visit ends (ISO 8601, UTC); its key stops working then and the seat is removed in the nightly run after. Null for one that stays. */
  ends_at?: string | null;
  /** When the seat's newest key was issued (ISO 8601, UTC; this list spells it with `Z`), or null when it is not known (since the server's of 2026-12-10). */
  key_issued_at: string | null;
  /** Who asked for the seat's newest key, as it was then: `owner`, `join`, or the membership id of the member who asked; null when not known (a key from before 2026-12-10, until the next). */
  key_issued_by: string | null;
  /** How many keys the seat has been issued, its first included (for keys issued before this was recorded, the keys it still held then). */
  keys_issued: number;
  /**
   * On the seat a talk address made (`POST /account/worlds/{world_id}/talks`): who it talks with, until when, and
   * whether it has ended; null on every other seat. The talk ends at its next answer when this seat is no longer as
   * the talk was made (since 4.231.0).
   */
  talk?: OwSeatTalk | null;
  [k: string]: unknown;
}

/** A seat's `talk` (the server's `SeatTalk`): the talk a talk address made for it. */
export interface OwSeatTalk {
  /** The other side's seat: its membership id. */
  talk_with: string;
  /** When the talk ends by time (ISO 8601, UTC). */
  ends_at: string;
  /**
   * True once the talk has ended: by time, by removal, or because something it stands on changed (the world opened
   * to public reading, a key made for this seat, either seat's role, Character or who answers for it, or its maker no
   * longer the owner or a co-builder). Its address then answers 410 for good.
   */
  ended: boolean;
}

/**
 * setMemberLenses's answer (the server's `MemberLenses`): the row whose lenses were set, as you are shown it.
 * Not the roster row: only these keys come back.
 */
export interface OwMemberLenses {
  /** The membership; null for the owner's own list (`'owner'` as the member id). */
  id: string | null;
  /** The row's role; `owner` for the owner's own list. */
  role: OwMemberRole;
  /** `person`, `agent` or `player`; `owner` for the owner's own list. */
  kind: string;
  /** The row's lenses, lens ids in its order, as you are shown it; empty for none, which is a choice. */
  lenses: string[];
  /**
   * Served only, never written: present only when the list keeps a lens you cannot see, which stays
   * in the list where it stands and is left out of `lenses`; then it names `lenses`.
   */
  x_served_trimmed?: 'lenses'[] | null;
  [k: string]: unknown;
}

/** POST /account/worlds/{id}/seats's answer: the seat, its key and secret, shown in this answer only. */
export interface OwSeatCreated {
  world: { id: string; name: string; [k: string]: unknown };
  seat: { id: string; name: string; role: OwMemberRole; kind: 'agent'; [k: string]: unknown };
  /** The Character the seat plays, or null for none. */
  character: string | null;
  /** The seat's write key (`API-Key`). */
  key: string;
  /** The seat's `ow_s_` secret, sent as `API-Pin` where a person sends their PIN. */
  pin: string;
  /** The lines of a `.env` file for the AI: OW_API_KEY, OW_API_PIN, OW_WORLD, OW_CHARACTER when it plays one, OW_API_BASE. */
  env: string;
  [k: string]: unknown;
}

/** POST /account/join: the new membership (the same row as accepting an email invite). */
export interface OwJoinedMembership {
  /** The membership's id. */
  id: string;
  world_id: string;
  world_name: string;
  role: OwMemberRole;
  joined_at: string | null;
  /** The id of the joiner's roster Character, or null. */
  roster_character: string | null;
  [k: string]: unknown;
}

export interface OwRemovedImage {
  /** The object key that was removed. */
  removed: string;
  /** The bytes given back to the uploading account's storage. */
  bytes: number;
  /**
   * `may_linger`: copies the network or a browser already holds can keep answering for days
   * or longer (images are cached as unchanging for a year). `purging`: the edge cache is
   * being cleared too.
   */
  cache: 'may_linger' | 'purging' | (string & {});
  [k: string]: unknown;
}

/** The edge's 201 for one upload. Put `url` in an element's `image_url`. */
export interface OwUploadedImage {
  /** The permanent public URL (https://media.onlyworlds.com/<key>). */
  url: string;
  /** The object key, under the ticket's `prefix`. */
  key: string;
  bytes: number;
  /** The MIME type the edge read from the bytes (never from a header or a file name). */
  type: string;
  etag: string;
  [k: string]: unknown;
}

// -- Files on elements ---------------------------------------------

/**
 * What a file on an element can be: text (`txt`, `md`, `json`, `csv`, `yaml`, `toml`), `pdf`,
 * `zip` only as a world's own bundle, and an image (`png`, `jpg`, `webp`, `avif`; no svg or gif).
 * The upload host checks each against the file's first bytes. A file's name ends in its kind's
 * extension; `.yml` counts as yaml, `.markdown` as md and `.jpeg` as jpg. An image file is private
 * to the element's readers like any file and is served as a download, not as an element's
 * picture (that is `image_url`).
 */
export type OwFileKind = 'pdf' | 'txt' | 'md' | 'json' | 'csv' | 'yaml' | 'toml' | 'zip' | 'png' | 'jpg' | 'webp' | 'avif';

/**
 * Who added a file. A removed member's file keeps its membership id and name; a file whose member's account was
 * deleted keeps its membership id and is named "a former member".
 */
export interface OwFileAddedBy {
  /**
   * A member's or a seat's name; the owner's username for the owner's keys; "a former member" where no one is left to
   * name. A reader who is shown no usernames on the world's member list (anyone but the owner and the co-builders) reads
   * "a member" for a person member's file and "the owner" for the owner's own, as onlyworlds.com serves it since
   * 2026-12-11; a seat's or a player's name and "a former member" are the same for every reader. Show it; never
   * compare it to a person: `membership` and `owner` say whose file it is.
   */
  name: string;
  /** Their membership id; null for the owner's files and for a file whose membership no longer exists (`owner` tells the two apart). */
  membership: string | null;
  /** True when an agent added it: an AI seat, the MCP surface, or a key that declared an agent. */
  agent: boolean;
  /**
   * True when the world's current owner added the file, through any door (the site, the API, or an agent with the
   * owner's own keys; a seat the owner sponsors is the seat's, false). False for everyone else, on every file of a world
   * with no owner, and on a past owner's files once the world has another owner. Since 4.154.0.
   */
  owner: boolean;
}

/** One file on an element, as listFiles returns it. */
export interface OwFileRow {
  id: string;
  /** The file's name as uploaded. */
  name: string;
  kind: OwFileKind;
  /** Bytes, as the upload host stored them. */
  size: number;
  /** A field of the element's type the file belongs to, free text (at most 80 characters), or null. */
  label: string | null;
  added_by: OwFileAddedBy;
  /** When the upload host stored it (ISO 8601). */
  added_at: string;
}

/** One file in the world's list: a file row with its element's type and id. */
export interface OwWorldFileRow extends OwFileRow {
  element_type: ElementType;
  element_id: string;
}

/** GET /world/files: every file this key may see, newest first, and the world's total against its cap. */
export interface OwWorldFiles {
  data: OwWorldFileRow[];
  /** The bytes of the world's live files (all of them, also those this key cannot see). */
  used_bytes: number;
  /** The world's room for files (250 MB on onlyworlds.com). */
  cap_bytes: number;
}

/**
 * One element that links to the element asked about, as backlinks() returns it (since 4.235.0): a short head,
 * never a whole body. Besides the keys named here it carries the marks that say what it is (`x_review_proposed`,
 * `x_record`, `x_room_of`, `x_charter_of`) where it has them, and with `fields` those keys of its body.
 */
export interface OwBacklinkRow {
  id: string;
  type: ElementType;
  name: string;
  supertype: string;
  subtype: string;
  /** The fields of this element, as you are served it, that carry the id: a link field's name, or `element` for a Pin's. */
  via: string[];
  /** Where its body has it. */
  known_of?: boolean;
  /** Where its body has it. */
  hidden?: boolean;
  [key: string]: unknown;
}

/** How many elements of one type link here, and how many through each of its link fields. */
export interface OwBacklinkCount {
  /** An element linking through two fields counts once here and once under each field. */
  elements: number;
  fields: Record<string, number>;
}

/** GET /{type}/{id}/backlinks: one page of what links to an element. */
export interface OwBacklinks {
  data: OwBacklinkRow[];
  has_more: boolean;
  /** Pass back as `cursor`, with the same `sourceType` and `field`, for the next page; null on the last. */
  next_cursor: string | null;
  /** First page only: every type that can link here (or the one `sourceType` names), zeros included. */
  counts?: Record<string, OwBacklinkCount>;
  /** First page only: how many elements link here, all pages. */
  total?: number;
}

/** The options of backlinks(). Any key not named here is a TypeError before anything is sent. */
export interface OwBacklinksQuery {
  /** Only the elements of this type; one that holds no link to the element's type is a 422 (`param` source_type). */
  sourceType?: ElementType | string;
  /** With `sourceType` only: one of that type's link fields (a Pin's `element` included). */
  field?: string;
  /** With `sourceType` only: keys of that type's body to add to each row, checked as that type's `fields` is. */
  fields?: string[];
  /** Page size; the server clamps it to 1 to 1000. Left out, the client's page size is sent. */
  limit?: number;
  /** The `next_cursor` of the previous page. */
  cursor?: string;
  /** View as, sent as `as`, as on list(). */
  viewAs?: string;
  /** Passed to fetch as given: aborting it rejects with an OwNetworkError. Not a query parameter. */
  signal?: AbortSignal;
}

/**
 * The 201 of POST /{type}/{id}/files: a short-lived, single-use permission to upload one
 * file onto one element (the image ticket's shape, with `kind: 'file'` and the file's id).
 */
export interface OwFileTicket {
  /** Opaque: send it to `upload_url` as `Authorization: Bearer <ticket>`, as is. */
  ticket: string;
  /** Where the bytes go (https://upload.onlyworlds.com/v1/file on production). */
  upload_url: string;
  /** `w/<world_id>/<element_id>/`. */
  prefix: string;
  /** The object key the file lands under: `w/<world_id>/<element_id>/<file_id>.<kind>`. */
  key: string;
  /** The most this ticket accepts: 25 MB, or what the world has left, whichever is smaller. */
  max_bytes: number;
  /** Unix seconds after which the upload host refuses the ticket (10 minutes after issue). */
  exp: number;
  /** Always 1: one ticket, one upload. */
  uses: number;
  /** Who answers for the upload. */
  issued_to: { account: string | null; membership: string | null };
  /** Always `file` (an image ticket has none). */
  kind: 'file';
  /** The file's id, minted before a byte moves: the `id` its row will have. */
  file_id: string;
}

/** The upload host's 201 for one file. */
export interface OwUploadedFile {
  /** The object key, the ticket's `key`. */
  key: string;
  /** The file's id, the ticket's `file_id`. */
  fid: string;
  /** The bytes stored. */
  bytes: number;
  /** The MIME type the file is served with. */
  type: string;
  etag: string;
  [k: string]: unknown;
}

/** GET /{type}/{id}/files/{file_id}/download: a link to the file, and when it stops working. */
export interface OwFileDownload {
  /**
   * The file on the download host, as an attachment. The link is the credential: anyone who
   * holds it can fetch the file until `exp`, more than once (ranges honoured, CORS open).
   */
  url: string;
  /** Unix seconds after which the link is refused (5 minutes after issue). */
  exp: number;
  name: string;
  kind: OwFileKind;
  size: number;
}

/**
 * The parameters of `list()` and `listAll()`. A wire filter goes under `filter`; any key not named
 * here is a TypeError before anything is sent (since 4.51.0; before, an unknown key was dropped and the
 * list came back whole).
 */
export interface ListParams {
  limit?: number;
  cursor?: string;
  /** Only these ids (1 to 200), in the list's own order; one this key cannot see is simply absent. */
  ids?: string[];
  /** A membership id, or `'owner'` for the owner's own writes: only what that member created. */
  createdBy?: string;
  /** One-level stub expansion, e.g. ['friends', 'location']. */
  expand?: string[];
  /** Sparse include-set of field names. */
  fields?: string[];
  /**
   * Accepted: `name` (exact), `name__icontains`, `supertype`, `subtype`,
   * `characters=<id>` (contains) on every type with a `characters` link (at schema
   * 0.30.1: collective, construct, event, narrative, relation, title), and each single link
   * of the type (`parent_location`, `birthplace`, ...: the elements linking to that id), and on
   * the Pin list `element=<id>` (since 2026-11-12: the Pins that place that element, of any
   * type, so `list('pin', { filter: { element: id }, expand: ['map'] })` gives an element its
   * maps in one call). An
   * empty value is sent as `key=`, a filter of its own: `supertype: ''` lists the elements
   * with none, `characters: ''` a Message to everyone, a single link's the elements linking
   * to nothing, `element: ''` the Pins placing nothing (until 4.108.1 it was dropped and the
   * list came back whole). Any other key
   * 422s server-side with the list of filters in the message -- the client passes keys
   * through unchecked and lets the platform say so. (`__in`, `__gte`, `__lte` and
   * `__isnull` are designed in the API's spec but not built; `ordering` 422s too.)
   */
  filter?: Record<string, string | number | boolean>;
  /**
   * View as, sent as `as`: read as another reader of this world would. A membership
   * id (a person, an AI seat or a player seat) reads as that member's own key; a Character id
   * reads as a guest of that Character with no membership; `'public'` reads everything not
   * hidden. The owner's keys only (a key with no member): a member key gets 403
   * `view_as_owner_only` (`err.isViewAsOwnerOnly`). An element hidden from that reader is 404,
   * never 410. An unknown value is 422 (`param` as). Only while the server's hidden mark is on; until
   * then the server answers 422 (an unknown parameter).
   */
  viewAs?: string;
  /**
   * Passed to fetch as given: aborting it rejects with an OwNetworkError. On `listAll` it covers
   * the whole walk, every page. Not a query parameter. A time limit per request goes in the
   * client's own `fetch`.
   */
  signal?: AbortSignal;
}

export interface OwClientConfig {
  /**
   * The key: an ow_w_ (write) or ow_r_ (read) world key, an ow_a_ account token (sent as a Bearer token, for the account routes, and with `world` set for that world's reads), or a 10-digit legacy key.
   * Leave it out for a client that holds none, such as a friend with only a link (since 4.30.0): it can call health,
   * previewJoin, redeemJoin and signInWithPassword (and with `world` set, list, listAll, get, search, getWorld, draught and backlinks), and any
   * other call is a TypeError before anything is sent.
   */
  apiKey?: string;
  /**
   * The PIN (or an AI seat's `ow_s_` secret), needed for writes when the world has one, and for
   * legacy-key reads of a world with a PIN. Sent as `API-Pin` only where the server checks it: on every
   * write (any method but GET), on GET /me (me(), the connection test), and on every request of a
   * 10-digit legacy key. A prefixed key's other reads go without it, and an account token never
   * sends it. A string, not a number: '0123' !== 123.
   */
  apiPin?: string;
  /** The API's base URL, default https://www.onlyworlds.com/api/v2. */
  baseUrl?: string;
  /**
   * Page size for element lists, default 100 (the server's default; at most 1000).
   * It is in the config on purpose: page size decides the load a client puts on the server.
   */
  pageSize?: number;
  /**
   * Page size for /changes pulls, default 100. Tools in use pick 25 to 250; the change feed
   * is the platform's heaviest route, so keep it modest.
   */
  changesPageSize?: number;
  /** A fetch implementation to use instead of globalThis.fetch (for tests and other runtimes). */
  fetch?: typeof globalThis.fetch;
  /**
   * Declare this client an AI agent: every element write (create, upsert, patch, delete,
   * editLinks, bulk), the file ticket, hide, unhide, propose, acceptProposal and
   * reviewNewElement carry `X-OW-Agent`, the operations the API document declares it on, and onlyworlds.com
   * records its writes as an AI's (`changed_via: 'declared'`; the server stores that the header
   * was there, never its value). Off by default, and it must stay off in a tool people use:
   * it describes the caller, so only the caller can set it. An AI seat's key is recorded
   * as an agent without it.
   */
  agent?: boolean;
  /**
   * This client's own name, sent as `X-OW-Client` on every element write (create, upsert, patch,
   * delete, editLinks, bulk), on propose, acceptProposal and reviewNewElement, on an AI use's call,
   * on the image and file tickets (createMediaTicket, createFileTicket, since 4.256.7), and on no
   * read. The server stores it on the element as
   * `changed_client`, and on a /changes delete as `deleted_client`, so a reader can tell which tool
   * made a change: `'atlas'`, `'lantern'`, your app's name. Default `'sdk'`.
   *
   * The rule: lower case letters, digits and hyphens, 1 to 32 characters (`[a-z0-9-]{1,32}`), no
   * version (`'atlas'`, not `'atlas-1.76'`). Anything else is a TypeError when the client is
   * constructed, and nothing is trimmed. It is the client's claim about itself, not proof, and it
   * changes no permission and no door: whether an agent made a write is `agent`'s business.
   */
  client?: string;
  /**
   * A world's id, for a client that holds an account token (`ow_a_`) or no key. `list`, `listAll`,
   * `get` and `getWorld` then read that world, sending `world=<id>`: an account token reads it as
   * that account's own access there (the owner the whole world, a member its member key's view,
   * anyone else the public view), and no key reads it as the public does. An account token also
   * sets its own lenses there with `setMyLenses` (`world=<id>`), the one write it names, and reads
   * the world's roster with `members` (`world=<id>`) as its grant there. On such a
   * client every other world call is a TypeError before sending; the account calls and
   * `worldLenses` (the world in its path) work as without it. Given with a world key, or as
   * anything but a non-empty string, it is a TypeError when the client is constructed.
   */
  world?: string;
}
