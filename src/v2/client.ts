/**
 * The server's v2 engine absorbed from an earlier v2 client (ow-v2-client v0.9.0),
 * wire-corrected against live staging fixtures 2026-07-18.
 *
 * OwV2Client -- thin typed fetch client for the server's v2 API.
 *
 * Deliberately thin: no caching, no sync state, no retry policy -- those belong
 * to callers (sync engines, tools, games). What IS encoded here is the wire
 * contract and its safety rails: payload read-only-field stripping, opaque
 * cursors, idempotency headers, doc_url-bearing errors, polite page sizes, and
 * client-side UUID minting so idempotent retries are structurally safe.
 */

import type { ElementType } from './types.generated';
import { kindFaults, OwKindError } from './kinds';
import type {
  ListParams, OwBacklinks, OwBacklinksQuery, OwBulkItem, OwBulkResponse, OwChange, OwChangesPage, OwKeptMove,
  OwClientConfig, OwElement, OwLinkEdit, OwMediaTicket, OwPage, OwRemovalTicket, OwRemovedImage, OwSearchResults,
  OwUploadedImage, OwWorldMeta, OwJoinPreview, OwJoinedMembership, OwAskAnswer, OwAllowance, OwAiUse, OwAiMeter, OwAiAskAnswer, OwAiSortAnswer, OwAiAskBody, OwAiSortBody, OwMe, OwMember, OwWorldLenses,
  OwSortAnswer, OwSortNote, OwSortRef, OwMemberRole, OwWorldLink, OwCreatedWorldLink, OwSeat, OwSeatCreated, OwMemberLenses, OwAccountWorld, OwAccountToken, OwMintedAiToken, OwMintedKey, OwWorldKeyRow, OwDraught, OwDraughtCompact, OwDraughtPolicy, OwHiddenRow, OwJoined, OwAgentJoined, OwPlayerJoined,
  OwSignedIn, OwFileKind, OwFileRow, OwWorldFiles, OwFileTicket, OwUploadedFile, OwFileDownload,
  OwResyncReason, OwProposal, OwProposalList, OwProposed, OwProposalAccepted, OwProposeInput, OwProposalQuery, OwWorldProposalQuery,
  OwWorldProposalList, OwListTagged, OwListUnchanged, OwReviewInput, OwReviewed, OwCreateAccountWorldInput, OwCreatedAccountWorld,
} from './types';
import { keyedId } from './keyed-id';
import { unknownKey } from '../options';
import { OwApiError, OwNetworkError, OwProposedError, OwSignInError, errorFromResponse, parseErrorEnvelope, parseRetryAfter } from './errors';
import { detectKeyKind, OwKeyKind } from './keys';
import { isLocalFetch } from './local-fetch';
import { textTooDeep } from '../outside-json';
import { beginSignIn, completeSignIn as completeOAuthSignIn, aiTokenParams, type OwSignInBegin, type OwSignInBegun, type OwSignInComplete, type OwSignInResult } from './oauth';

const DEFAULT_BASE_URL = 'https://www.onlyworlds.com/api/v2';
const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_CHANGES_PAGE_SIZE = 100;

/** A join code is the part of an invite link after `#`: an empty or blank one, or no string, is refused before anything is sent (the server would answer it 404 as a bad code). */
function joinCode(method: string, code: unknown): void {
  if (typeof code !== 'string' || code.trim() === '') {
    throw new TypeError(`${method}: the code is empty (it is the part of the invite link after #). Nothing was sent.`);
  }
}

export class OwV2Client {
  readonly baseUrl: string;
  readonly keyKind: OwKeyKind;
  readonly pageSize: number;
  readonly changesPageSize: number;

  private readonly apiKey: string;
  private readonly apiPin: string | undefined;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly agent: boolean;
  /** The name sent as X-OW-Client on element writes, checked at construction. */
  private readonly clientName: string;
  /** The conditional head poll's state, per instance. */
  private readonly headPoll = new HeadPollState();
  /** The world an account token or a keyless client reads (`world=`); undefined otherwise. */
  private readonly world: string | undefined;
  /** The fetch answers on this machine (a world folder, `@onlyworlds/sdk/folder`): nothing is sent, so no key is needed. */
  private readonly local: boolean;

  constructor(config: OwClientConfig = {}) {
    // The constructor's options object refuses an unknown key like every other (4.52.0's rule):
    // a typo here would otherwise fall back to a default without a sound (`clinet` → 'sdk').
    only('new OwV2Client', config, CLIENT_CONFIG_KEYS);
    this.clientName = clientNameOf(config.client);
    this.apiKey = config.apiKey ?? '';
    this.apiPin = config.apiPin || undefined;
    this.keyKind = config.apiKey ? detectKeyKind(config.apiKey) : 'none';
    this.world = worldOf(config.world, this.keyKind);
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.pageSize = config.pageSize ?? DEFAULT_PAGE_SIZE;
    this.changesPageSize = config.changesPageSize ?? DEFAULT_CHANGES_PAGE_SIZE;
    this.fetchImpl = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.local = isLocalFetch(config.fetch);
    this.agent = config.agent === true;
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('OwV2Client: no fetch available -- supply config.fetch');
    }
  }

  // -- Health & world meta -------------------------------------------------

  /** GET /health -- unauthenticated liveness pulse. */
  async health(): Promise<unknown> {
    return this.request('GET', '/health/', { auth: false });
  }

  /**
   * GET /world -- world meta (name, calendar/time fields, public_read).
   * GOTCHA (by server design): world-meta edits do NOT appear in /changes and
   * do not bump change_seq. Poll getWorld().updated_at for meta freshness.
   * On a client with `world` set (an account token or no key), it reads that world, sending `world=<id>`;
   * every read carries `counts`, as that reader may read. `signal` is passed to fetch as given.
   */
  async getWorld(opts: { signal?: AbortSignal } = {}): Promise<OwWorldMeta> {
    only('getWorld', opts, ['signal']);
    return this.request('GET', '/world/', { worldRead: true, ...withSignal(opts.signal) }) as Promise<OwWorldMeta>;
  }

  /**
   * PATCH /world -- partial world-meta update. The element write's server-managed keys are
   * stripped, and so are the world's own read-only ones (WORLD_READ_ONLY_FIELDS: `slug` and
   * `public_page`; `agent_writes_proposed`; set on the world page, not here;
   * `origin`; `id`), so a `getWorld()` body can be sent back. The world's origin is
   * written as `source` and `producer` (each an object or null, served under `origin`);
   * extension keys (`x_*`, `atlas_*`, `shadow_*`) are sent as given, and `null` removes one.
   */
  async patchWorld(partial: Record<string, unknown>): Promise<OwWorldMeta> {
    const body = sanitizePayload(partial);
    for (const field of WORLD_READ_ONLY_FIELDS) delete body[field];
    return this.request('PATCH', '/world/', { body }) as Promise<OwWorldMeta>;
  }

  // -- Who am I, and who is here ---------------------------------------------

  /**
   * GET /me -- who this world key is: the world, read or write scope, the kind (owner,
   * person, agent, player), the role, the membership id (what `created_by` holds for what this key
   * creates; null for the owner) and the member's Character. A world key's call; an account
   * token is a TypeError before sending.
   */
  /**
   * PUT /me/character -- pick the roster Character that is you in this world, or none.
   * A person member's write key with its PIN; answers GET /me's body. 422 for a hidden
   * Character (`character_hidden`, `err.isCharacterHidden`), a guest's pick it did not make, or a
   * taken Character (`invalid_request`, `param` character); 404 for one this key cannot see; 403 for
   * an AI seat, a player, the owner (whose own is the world's `owner_character`, set with
   * patchWorld) or a read key. A guest's view resets once.
   */
  async setMyCharacter(character: string | null): Promise<OwMe> {
    if (this.keyKind === 'account') {
      throw new TypeError('setMyCharacter needs a world key: an account token is not a member of one world');
    }
    return this.request('PUT', '/me/character', { body: { character } }) as Promise<OwMe>;
  }

  /**
   * PUT /me/lenses -- choose the lenses this key's holder starts with: lens ids in order, 0 to 20,
   * repeats dropped by the server; an empty list is a choice too (the draught then adds no frame), and keeps
   * a seat off its Titles' lenses. `null` goes back to never chosen: a seat playing a Character then
   * starts with its Titles' lenses, an AI's seat whose own bring none with its person's (`lenses_from` says where a list comes from); on the owner's own
   * keys `null` is the empty list. Any write
   * key of the world, with its PIN, sets its own holder's list: a person member's, an AI seat's, or
   * on the owner's keys the owner's own; answers GET /me's body. The draught reads the list whenever it
   * is given no lens and no policy. 404 for a lens this key cannot see; 422 `not_a_lens`,
   * `lens_is_template` or `lens_hidden` (`param` lenses); 403 for a read key. A lens only narrows what
   * the holder may already read. An account token sets your own list in the world the client's
   * `world` names (`world=<id>`, the Bearer token, no PIN); without `world` set it is a TypeError
   * before sending. A world key sends no `world`: the key names its world.
   */
  async setMyLenses(lensIds: string[] | null): Promise<OwMe> {
    if (lensIds !== null && !Array.isArray(lensIds)) {
      throw new TypeError('setMyLenses: lensIds is a list of lens ids ([] for none, null for never chosen). Nothing was sent.');
    }
    return this.request('PUT', '/me/lenses', { accountToken: 'world', body: { lenses: lensIds } }) as Promise<OwMe>;
  }

  /**
   * GET /world/{worldId}/lenses -- every lens in the world this key can see, templates included and
   * marked, each with its recipe echoed (`x_lens`, defaults filled in), the Titles it is the default
   * for and whether this key chose it. `resolve: true` adds each lens's `reading` for this key: the kept
   * rows, the cut by reason, the mail part. The owner also gets `chosen_by`, `health` and the two counts
   * of what a reader cannot see; with `resolve`, the owner may `readAs` another reader (`guest`,
   * `contributor`, `co-builder`, `public`, or a membership id of this world). A co-builder, or the
   * account that sponsors an agent's or a player's seat, may `readAs` that seat by its membership id;
   * that reading is judged by the narrower view: the seat's rows within the caller's own view, and
   * what the caller cannot see counted under `not_visible`, never named. 403 `read_as_owner_only`
   * from any other key, 422 without `resolve`. `worldId` is the key's own world
   * (another is a 404). An account token reads the world `worldId` names, as its owner or as its
   * member there: the Bearer token alone, no `world=` (the client's `world` is not needed). Served
   * `Cache-Control: private, no-store`.
   */
  async worldLenses(worldId: string, opts: { resolve?: boolean; readAs?: string } = {}): Promise<OwWorldLenses> {
    only('worldLenses', opts, ['resolve', 'readAs']);
    if (opts.resolve !== undefined && typeof opts.resolve !== 'boolean') {
      throw new TypeError('worldLenses: resolve is true or false. Nothing was sent.');
    }
    const query = buildQuery({ resolve: opts.resolve, read_as: opts.readAs });
    return this.request('GET', `/world/${seg('worldId', worldId)}/lenses`, { query, accountToken: 'path' }) as Promise<OwWorldLenses>;
  }

  /**
   * GET /me -- who this key is in its world: the world, the key's scope, kind and role, its
   * membership and Character, the lenses it starts with, the world's reading aids, and the front
   * door (`front_door`: the sponsor and their Character, your own Character, the Charter and the
   * Objects it names, the seats you sponsor). The client's PIN is sent here when it has one, so a
   * wrong PIN shows on this call first, which makes it the connection test for a key that can write;
   * beside a key that cannot (a read key, a player's), onlyworlds.com never reads a PIN. An account token is
   * refused before sending: it is not a member of one world.
   */
  async me(): Promise<OwMe> {
    if (this.keyKind === 'account') {
      throw new TypeError('me needs a world key: an account token is not a member of one world');
    }
    return this.request('GET', '/me/') as Promise<OwMe>;
  }

  /**
   * GET /members -- the world's roster: each member's id (null for the owner), kind, role,
   * Character and status (`removed` rows stay, so their elements keep `created_by`). Returns
   * the rows; the server sends them as `{ data }` with no paging. A world key reads its own world's
   * roster and sends no `world`. An account token reads the roster of the world the client's
   * `world` names (`world=<id>`, the Bearer token, no PIN), with the token's grant there: the
   * owner's token as the owner, a member's as its own member key; a world where it has none is a
   * 404. Without `world` set it is a TypeError before sending. A client with no key is refused
   * before sending: the roster has no public reader.
   */
  async members(): Promise<OwMember[]> {
    const page = (await this.request('GET', '/members/', { accountToken: 'world' })) as { data?: OwMember[] };
    return page.data ?? [];
  }

  // -- Element CRUD --------------------------------------------------------

  /**
   * GET /{type}/ -- one cursor page, shaped by `params`: `limit` (up to 1000), `cursor` (a page's `next_cursor`),
   * `filter` (the wire filters), `ids`, `createdBy`, `expand`, `fields`, `viewAs` (an owner key) and `signal`. Any other
   * key is refused before anything is sent. On a client with `world` set (an account token or no key), it reads that
   * world, sending `world=<id>` beside the page's own parameters.
   */
  async list(type: ElementType | string, params: ListParams = {}): Promise<OwPage> {
    only('list', params, LIST_PARAM_KEYS, LIST_FILTER_HINT);
    if (params.filter && Object.prototype.hasOwnProperty.call(params.filter, 'world')) {
      // `world` is the client's, set at construction: in a filter it would go out twice, or to a world key that 422s it.
      throw new TypeError('list: `world` is not a filter; an account token or no key names its world with the client option (new OwV2Client({ world })). Nothing was sent.');
    }
    const query = buildQuery({
      limit: params.limit ?? this.pageSize,
      cursor: params.cursor,
      expand: params.expand?.join(','),
      fields: params.fields?.join(','),
      ids: params.ids?.join(','),
      created_by: params.createdBy,
      ...params.filter,
      as: params.viewAs,
    }, new Set(Object.keys(params.filter ?? {})));
    return this.request('GET', `/${seg('type', type)}/`, { query, worldRead: true, ...withSignal(params.signal) }) as Promise<OwPage>;
  }

  /**
   * GET /{type}/{id}/backlinks -- one page of what links to an element (since 4.235.0, the server's of
   * 2026-12-06): the elements this reader can read, of every type, that name it in a link field or as a Pin's
   * `element`, each a short row with `via`, the fields that carry the id. Types come in the registry's order,
   * each type's elements by `change_seq`, then id. The first page adds `counts` (every type that can link
   * here, or the one `sourceType` names, zeros included) and `total`. `sourceType` keeps one type; `field`
   * and `fields` go with it only. Pass `next_cursor` back as `cursor`, with the same `sourceType` and `field`.
   * It reads as list() does: a world key, or on a client with `world` set an account token or no key (an
   * open world), a token that reads worlds only included. An id kept in an extension key or in text is not
   * found. Any key not named in OwBacklinksQuery is refused before anything is sent.
   */
  async backlinks(type: ElementType | string, id: string, opts: OwBacklinksQuery = {}): Promise<OwBacklinks> {
    only('backlinks', opts, BACKLINKS_KEYS);
    const query = buildQuery({
      source_type: opts.sourceType,
      field: opts.field,
      fields: opts.fields?.join(','),
      limit: opts.limit ?? this.pageSize,
      cursor: opts.cursor,
      as: opts.viewAs,
    });
    return this.request('GET', `/${seg('type', type)}/${seg('id', id)}/backlinks`, { query, worldRead: true, ...withSignal(opts.signal) }) as Promise<OwBacklinks>;
  }

  /**
   * GET /character/{id}/context -- the draught: what one Character knows, as the
   * recorded world holds it, in one read: her element, what she holds and sits in, her open work,
   * how she works, the Events she was in, the Narratives she knows, everything else that names
   * her, her sheet, what changed around her (`since`), and who plays whom; the world's name and
   * calendar beside; the room's messages (`messages`), its other elements (`room`) and
   * elements written as proposed (`proposed`) only when `components` names them. Each
   * row carries the list route's body for the same reader as `element`, beside `via`, `her_links`
   * and `grade`; nothing is inferred. The owner's keys, co-builders and contributors for any
   * Character they can see; a player seat or a guest for its own Character only (another id is
   * 404). `asOf` is a filter on the elements' own dates, not time travel. `cut`
   * counts what was left out, and is not empty only because the budget cut something: it did when `cut` holds any key
   * other than `messages` and `proposed`, or one of those two whose component was named; unnamed, they count the Messages
   * to or from her and the proposed elements that were not asked for. `compact: true` leaves out every empty section and an empty `cut`,
   * the frame and every null kept, and leaves out each element body's empty fields (`null`, `""`,
   * `[]`, `{}`; `id`, `type` and `name` always stay), answered as `OwDraughtCompact`; left out, `compact=false` is sent, so the answer is the fixed `OwDraught` shape whatever the server's own default (the server's is `false` until 2027-05-02, when it becomes `true`; the MCP tool `get_draught` defaults to `true` already). A Message
   * without the room mark is placed as any Narrative unless `messages` is named, when it is there
   * and in no other section; a room-marked Message is in `messages` or nowhere. `lens` (a lens id)
   * adds `lenses`, one frame with that lens read for this key's own view (beside `depth` or `budget`
   * a 422), on any Character; with no policy key but `compact`, a read of the caller's own Character (the
   * one `me()` names) adds one frame per lens the caller starts with: the ones chosen with setMyLenses, or
   * for a seat that never chose, the ones its Titles give it. A read of any other Character adds none of
   * them. A frame is the caller's own reading and its own Character's mail, never the Character's. Served `Cache-Control: private, no-store`. On a client with `world` set, an account token
   * reads the draught as the account's own access there, and no key reads it as the public reads the world.
   */
  draught(characterId: string, policy?: OwDraughtPolicy & { compact?: false }): Promise<OwDraught>;
  draught(characterId: string, policy: OwDraughtPolicy): Promise<OwDraughtCompact>;
  async draught(characterId: string, policy: OwDraughtPolicy = {}): Promise<OwDraught | OwDraughtCompact> {
    only('draught', policy, ['components', 'mode', 'asOf', 'undated', 'since', 'budget', 'depth', 'compact', 'lens']);
    if (policy.compact !== undefined && typeof policy.compact !== 'boolean') {
      throw new TypeError('draught: compact is true or false. Nothing was sent.');
    }
    const query = buildQuery({
      components: policy.components?.join(','),
      mode: policy.mode,
      as_of: policy.asOf,
      undated: policy.undated,
      since: policy.since,
      budget: policy.budget,
      depth: policy.depth,
      compact: policy.compact ?? false,
      lens: policy.lens,
    });
    return this.request('GET', `/character/${seg('characterId', characterId)}/context`, { query, worldRead: true }) as Promise<OwDraught | OwDraughtCompact>;
  }

  /**
   * Cursor-walk every page of a type. Politeness: uses config pageSize. On a client with `world`
   * set, every page is read from that world, as list() reads it.
   */
  async *listAll(type: ElementType | string, params: Omit<ListParams, 'cursor'> = {}): AsyncGenerator<OwElement> {
    // Its own list, not list()'s: listAll walks from the first page, so a `cursor` it was handed would be overwritten unread.
    only('listAll', params, LIST_ALL_PARAM_KEYS, LIST_FILTER_HINT);
    let cursor: string | undefined;
    do {
      const page = await this.list(type, { ...params, cursor });
      for (const el of page.data) yield el;
      const next = page.has_more && page.next_cursor ? page.next_cursor : undefined;
      if (next !== undefined && next === cursor) {
        // A page that hands back the cursor it was asked with would be read again forever.
        throw new OwNetworkError(`listAll: GET /${type}/ answered the cursor it was sent, with more to come; the walk stopped rather than read the same page again`, null);
      }
      cursor = next;
    } while (cursor);
  }

  /**
   * GET /{type}/{id}/ -- optional one-level stub expansion / sparse fields, and `viewAs` (the owner reads as
   * another reader; see ListParams.viewAs). On a client with `world` set (an account token or no key),
   * it reads that world, sending `world=<id>`.
   */
  async get(type: ElementType | string, id: string, opts: Pick<ListParams, 'expand' | 'fields' | 'viewAs' | 'signal'> = {}): Promise<OwElement> {
    only('get', opts, ['expand', 'fields', 'viewAs', 'signal']);
    const query = buildQuery({ expand: opts.expand?.join(','), fields: opts.fields?.join(','), as: opts.viewAs });
    return this.request('GET', `/${seg('type', type)}/${seg('id', id)}/`, { query, worldRead: true, ...withSignal(opts.signal) }) as Promise<OwElement>;
  }

  /**
   * GET /search -- the world's elements whose `name` or text fields (`description` and the type's other prose
   * fields; never supertype, subtype or image_url) hold every word of `q` as a whole word, ignoring case. A word
   * is a run of letters, digits or underscores, so `APP-142` is searched as the two words `APP` and `142`: a
   * result's `snippet` is a piece of one field, so read the element to keep only those that hold the key whole.
   * No stemming, no pages: `truncated` says more matched than `limit` (1 to 200, the server's default 50) let
   * through. `type` searches one type; `viewAs` reads as another reader (the owner's keys). A guest's key finds
   * only what it may read. On a client with `world` set (an account token or no key), it searches that world.
   *
   * ```ts
   * const { results, truncated } = await client.search('APP-142', { limit: 200 });
   * ```
   */
  async search(q: string, opts: { type?: ElementType; limit?: number; viewAs?: string; signal?: AbortSignal } = {}): Promise<OwSearchResults> {
    only('search', opts, ['type', 'limit', 'viewAs', 'signal']);
    if (typeof q !== 'string') throw new TypeError('search: `q` is the words to find, a string of 2 to 200 characters. Nothing was sent.');
    const query = buildQuery({ q, type: opts.type, limit: opts.limit, as: opts.viewAs });
    return this.request('GET', '/search', { query, worldRead: true, ...withSignal(opts.signal) }) as Promise<OwSearchResults>;
  }

  /**
   * POST /{type}/ -- create one element, minting an id on the client when you leave id out.
   * With an `idempotencyKey`, the minted id is derived from the key (a UUIDv5, the same one the
   * Python package mints), so a retry with the same key and element sends the same body and the server
   * replays its first answer: nothing is written twice, and the stored 201 comes back. Without a
   * key, a fresh UUIDv7. You may still supply your own id. A new create meant to write again
   * (an undo that re-creates) needs a new key, or none: within 24 h a reused key only replays.
   * `name` is the one required field, and required means the key is present: `''` and
   * `null` are accepted and stored as `''` (nameless Markers exist).
   */
  async create(type: ElementType | string, element: OwElement | Record<string, unknown>, opts: { idempotencyKey?: string } = {}): Promise<OwElement> {
    only('create', opts, ['idempotencyKey']);
    refuseKnownOf(element, 'create');
    checkKinds(type, element, 'create');
    const body = sanitizePayload(element, true);
    if (body.id === undefined || body.id === null || body.id === '') {
      body.id = opts.idempotencyKey ? keyedId(opts.idempotencyKey, 0) : mintUuid();
    }
    return this.request('POST', `/${seg('type', type)}/`, {
      write: true,
      elementWrite: true,
      body,
      idempotencyKey: opts.idempotencyKey,
    }) as Promise<OwElement>;
  }

  /**
   * PUT /{type}/{id}/ -- upsert-by-client-id. The local-first write primitive. A known-of
   * stub (`known_of: true`, see isKnownOf) is a TypeError before sending, here and on every
   * element write: a PUT of one would blank every field it does not keep.
   * On an existing element a field left out is reset to empty, but for links this key cannot see, the notes in a
   * Construct's `x_lens` and the room mark `x_room_of`, which are kept. Send the mark empty (`''` or null) to take it
   * off: a public world then shows a message to anyone.
   * An AI seat's PUT on an existing element, in a world that takes its writes as proposals,
   * answers 202 and is thrown as an OwProposedError: the element did not change.
   */
  async upsert(type: ElementType | string, id: string, element: OwElement | Record<string, unknown>): Promise<OwElement> {
    refuseKnownOf(element, 'upsert');
    checkKinds(type, element, 'upsert');
    return this.request('PUT', `/${seg('type', type)}/${seg('id', id)}/`, { write: true, elementWrite: true, proposable: true, body: sanitizePayload(element, true) }) as Promise<OwElement>;
  }

  /**
   * PATCH /{type}/{id}/ -- partial update. DESTRUCTIVE on sent fields: arrays
   * replace wholesale, omitted fields stay untouched. For link arrays prefer
   * editLinks() -- atomic server-side merge, no read-before-write.
   *
   * `ifMatch`: the element's `change_seq` as you read it. The update lands
   * only if nobody changed the element since; otherwise nothing is written and this throws
   * an OwPreconditionFailedError (412) whose `current` is the element as it is now. Omit
   * it for today's unconditional write.
   *
   * In a world that takes an AI seat's writes as proposals (the world's
   * `agent_writes_proposed`), a seat's patch answers 202 with `{proposal}`, never an element:
   * this throws an OwProposedError (`err.isProposed`, the row under `err.proposal`) and the
   * element did not change. If-Match is checked first: a stale one is still a 412.
   */
  async patch(
    type: ElementType | string,
    id: string,
    partial: Record<string, unknown>,
    opts: { ifMatch?: number } = {},
  ): Promise<OwElement> {
    only('patch', opts, ['ifMatch']);
    refuseKnownOf(partial, 'patch');
    checkKinds(type, partial, 'patch');
    return this.request('PATCH', `/${seg('type', type)}/${seg('id', id)}/`, { write: true, elementWrite: true, proposable: true, body: sanitizePayload(partial), ifMatch: opts.ifMatch }) as Promise<OwElement>;
  }

  /**
   * DELETE /{type}/{id}/ -- idempotent (204 on absent). Server writes a
   * tombstone AND scrubs the id from every other element's links in the same
   * transaction -- no client-side unlink pass needed, ever.
   *
   * `ifMatch` (as on patch()): the element's `change_seq` as you read it. The delete
   * lands only if nothing changed since; otherwise an OwPreconditionFailedError (412) whose
   * `current` is the element as it is now, and nothing is deleted. On an element already gone it
   * is the idempotent 204. Under a world's proposals switch a delete is never a proposal.
   */
  async delete(type: ElementType | string, id: string, opts: { ifMatch?: number } = {}): Promise<void> {
    only('delete', opts, ['ifMatch']);
    await this.request('DELETE', `/${seg('type', type)}/${seg('id', id)}/`, { write: true, elementWrite: true, allowEmpty: true, ifMatch: opts.ifMatch });
  }

  /**
   * POST /{type}/{id}/links/{field} with {add, remove} -- atomic link merge.
   * Dedupes, tolerates already-present/already-absent ids. Returns the FULL
   * updated element (fixture P5). Use this for all relationship editing; it
   * retires the read-merge-PATCH dance. `ifMatch` works as on patch(): a link write
   * moves the element too. A 202 (an AI seat's link edit that became a proposal)
   * is thrown as an OwProposedError, as on patch().
   */
  async editLinks(
    type: ElementType | string,
    id: string,
    field: string,
    edit: OwLinkEdit,
    opts: { ifMatch?: number } = {},
  ): Promise<OwElement> {
    only('editLinks', opts, ['ifMatch']);
    only('editLinks', edit, ['add', 'remove'], 'The edit is { add?: string[], remove?: string[] }.');
    return this.request('POST', `/${seg('type', type)}/${seg('id', id)}/links/${seg('field', field)}`, { write: true, elementWrite: true, proposable: true, body: edit, ifMatch: opts.ifMatch }) as Promise<OwElement>;
  }

  /**
   * Refuses, before anything is sent: the API no longer changes who made an element. An element's
   * `created_by` is set when it is made and never changes after, and `POST /{type}/{id}/adopt`, which
   * moved it, is being removed from the API. Throws a TypeError for every call; arguments are not read.
   * @deprecated Since 4.242.0. There is no replacement: who made an element stays who made it.
   * This name keeps working, as a refusal, until 5.0.
   */
  async adopt(type: ElementType | string, id: string, member: string | 'owner'): Promise<OwElement> {
    void type; void id; void member;
    throw new TypeError('adopt: the API no longer changes who made an element (created_by is set when an element is made and never changes after); nothing was sent');
  }

  // -- Bulk ----------------------------------------------------------------

  /**
   * POST /bulk -- up to ~1000 items. Partial success by default (HTTP 200
   * always; inspect per-slot numeric `status` + top-level `errors` flag);
   * atomic:true for all-or-nothing. Link validation runs against batch U
   * database -- send in any order, cycles included; no client topo-sort.
   * Success slots echo server-authoritative timestamps: set your sync baseline
   * from this response alone. When an idempotencyKey is replayed, the returned
   * response carries wasReplay:true (read from the Idempotent-Replay header).
   * After an atomic:true request with errors:true NOTHING was written, yet the slots of
   * the items that would have succeeded still say 201 with the ids and timestamps they
   * would have had (the server's "counterfactual 201s"): do not record those ids as created.
   * An AI seat's item on an existing element, in a world that takes its writes as
   * proposals, answers a slot `{status: 202, id, proposal}`: never thrown, the
   * element unchanged, the slot's `proposal` the row a keeper decides.
   * An element without an id gets one, as `create` mints it, by its position in `items`: with an
   * `idempotencyKey`, derived from the key and the position (the ids the Python package mints),
   * so a retry with the same key and items sends the same body; without one, a
   * fresh UUIDv7. Ids you supply are kept.
   * With `createOnly: true` (sent as `create_only`), every item with an id is created as `create` creates it, never
   * replaced: an id the world already holds answers that item's slot `{status: 409}` with `id_conflict`, and the
   * element stays as it was. Left out or false, an item with an id held replaces it whole, as before.
   */
  async bulk(
    items: OwBulkItem[],
    opts: { atomic?: boolean; idempotencyKey?: string; createOnly?: boolean } = {},
  ): Promise<OwBulkResponse> {
    only('bulk', opts, ['atomic', 'idempotencyKey', 'createOnly']);
    if (opts.createOnly !== undefined && typeof opts.createOnly !== 'boolean') {
      throw new TypeError('bulk: createOnly is true or false. Nothing was sent.');
    }
    // A stub anywhere refuses the whole call before sending (never a skipped slot:
    // the response's slots line up with `items`).
    items.forEach((it, index) => {
      refuseKnownOf(it.element, `bulk: items[${index}]`);
      checkKinds(it.type, it.element, `bulk: items[${index}]`);
    });
    const body = {
      items: items.map((it, index) => {
        const element = sanitizePayload(it.element, true);
        if (element.id === undefined || element.id === null || element.id === '') {
          element.id = opts.idempotencyKey ? keyedId(opts.idempotencyKey, index) : mintUuid();
        }
        return { type: it.type, element };
      }),
      atomic: opts.atomic ?? false,
      ...(opts.createOnly === true ? { create_only: true } : {}),
    };
    return this.request('POST', '/bulk/', {
      write: true,
      elementWrite: true,
      body,
      idempotencyKey: opts.idempotencyKey,
      replayAware: true,
    }) as Promise<OwBulkResponse>;
  }

  // -- Changes feed --------------------------------------------------------

  /**
   * GET /changes -- one page of the world's ordered change feed.
   * Cursor is OPAQUE: persist verbatim, never parse or build one (a guest's and a
   * contributor's carry their view's epoch, since 2026-10-20 for a contributor).
   * Zero/absent cursor = full export (byte-aligned with the Folder Format).
   * Reset rule: a 409 `resync_required` (err.isResyncRequired) means the key's
   * view changed (a guest's slice, an element unhidden from a contributor, or its role): drop
   * the cursor and walk from zero. For what the local copy holds that the walk no longer names,
   * read err.resyncReason (while the server's hidden mark is on): `role`, keep it; `view`,
   * drop it (as for a delete row with reason `hidden`). Without a reason, keep it (the server's own
   * words; sharing is forward-only). Never empty a copy on your own.
   * Citizenship: heaviest route on the platform; default page size is polite.
   * The server sends the cursor of a page at the head as a number (an empty page, for a key
   * whose cursor carries no epoch); it is handed back as a string, like every cursor here.
   * `after`: only the changes made at or after an ISO 8601 time (`updated_at` of an
   * upsert, `deleted_at` of a delete; no offset means UTC). A filter, not a position: the order,
   * `cursor`, `has_more` and `head` are as without it, so to read the whole window pass the cursor
   * back as `since` with the same `after` until `has_more` is false (`changesAll` does). "Since
   * yesterday" by the clock; a kept cursor is still the exact "since my last visit". Anything
   * that is not a date and time is a 422 naming `after`.
   * An account token (since 4.229.0, the server's of 2026-12-01) reads the feed of the world the client's
   * `world` names (`world=<id>`), as the person's own access there: a guest's or a contributor's
   * slice as for their key, a world they cannot read a 404. Without `world` set it is a TypeError
   * before sending. Keep a cursor and a tag per world and per signed-in person, never shared.
   * `since: 'kept'` (4.251.0) reads from the place the server keeps for this key, for a session that keeps
   * nothing itself; each such page carries `kept`, and keepMyPlace moves the place once a walk is taken in.
   */
  async changes(opts: { since?: string; limit?: number; after?: string } = {}): Promise<OwChangesPage> {
    only('changes', opts, ['since', 'limit', 'after']);
    const query = buildQuery({ since: opts.since, limit: opts.limit ?? this.changesPageSize, after: opts.after });
    const page = await this.headPoll.feedRead(() => this.request('GET', '/changes/', { query, accountToken: 'world' })) as Omit<OwChangesPage, 'cursor'> & { cursor: string | number };
    return { ...page, cursor: String(page.cursor) };
  }

  /**
   * POST /me/kept -- move this key's kept place (4.251.0, the server's of 2026-12-12). A walk is a read
   * from `since: 'kept'` (each page's `kept` says where it started, see OwChangesPage.kept), passing each
   * page's `cursor` back as `since` as usual; once you have taken in a walk's changes, send the `cursor` of
   * its last page here, as it was served, and the next walk from `'kept'` starts after it. The answer says
   * whether the place moved and where it stands (`kept_cursor`); `moved: false` is an answer with its
   * `why`, never an error. A read key is enough; a write key sends its PIN as every write does. 422
   * (`invalid_request`) for a cursor this server cannot read or one made for another key or world, a
   * classic ten-digit key, or the practice world's key: those keep no place. A reader that keeps its own
   * copy of a world keeps a plain cursor of its own instead. Not for an account token: TypeError before sending.
   */
  async keepMyPlace(cursor: string): Promise<OwKeptMove> {
    if (typeof cursor !== 'string' || cursor === '') {
      throw new TypeError('keepMyPlace: cursor is the cursor of the last page of a walk, a non-empty string. Nothing was sent.');
    }
    if (this.keyKind === 'account') {
      throw new TypeError('keepMyPlace needs a world key: an account token keeps no place. Nothing was sent.');
    }
    return this.request('POST', '/me/kept', { body: { cursor } }) as Promise<OwKeptMove>;
  }

  /**
   * GET /changes?head=true -- where the feed is now, without a page: no element is read.
   * `head` is the world's change_seq; `cursor` is a position to pass as `since` that
   * re-sends nothing at the head (a guest's or a contributor's carries its view's epoch). The cheap "anything
   * new?" for a poll: compare `head` with the head you last APPLIED (not the previous
   * poll's, so a missed tick never drops a change) and walk changesAll only when it moved;
   * a head below yours means the server rewound: walk again from zero. `epoch` is a
   * guest's or a contributor's view epoch (null for other keys): it can move with `head` unchanged, so walk on
   * either move. `epoch_reason` (while the server's hidden mark is on; absent otherwise)
   * says why the epoch last moved, `role` or `view` (see OwChangesPage.epoch_reason).
   * The server returns the owner's cursor as a number; it is handed back as a
   * string, like every cursor here.
   *
   * Conditional (4.57.0): the server tags the answer with an ETag that covers the head and
   * the epoch, so a view change moves it too. The client keeps the last tag and sends it as
   * If-None-Match on its next head read. When nothing moved, the server answers 304 with no body, and
   * this returns the `head`, `cursor` and `epoch` from the last 200 with `unchanged: true`
   * (no `epoch_reason`); every 200 says `unchanged: false`. The server refunds a 304 against the
   * request budget, so a poll that mostly sees nothing costs little. A poller: read the head,
   * sleep when `unchanged`, walk changesAll when `head` or `epoch` moved past what you applied.
   * The interval is yours; the client never sleeps or polls on its own. The tag is kept per
   * client instance and sent back exactly as received (`W/` and quotes included), never
   * compared; a 409 `resync_required` from this or from changes/changesAll clears it, so the
   * next head read is a full 200 (with `epoch_reason`). A 304 while no tag is held is an
   * OwApiError (status 304): the client never makes up a head.
   */
  async changesHead(): Promise<{ head: number; cursor: string; epoch: number | null; unchanged: boolean; epoch_reason?: OwResyncReason | null }> {
    const seen: { status: number; etag: string | null } = { status: 0, etag: null };
    const poll = this.headPoll;
    const page = await poll.feedRead(() => this.request('GET', '/changes/', {
      query: buildQuery({ head: 'true' }),
      accountToken: 'world',
      ifNoneMatch: poll.tag,
      onEtag: (etag, status) => { seen.etag = etag; seen.status = status; },
    })) as { head: number; cursor: string | number; epoch?: number | null; epoch_reason?: OwResyncReason | null } | null;
    if (seen.status === 304) {
      if (!poll.held) {
        throw new OwApiError(304, null, 'GET /changes?head=true answered 304 Not Modified while nothing is held: no head read has answered 200 on this client, so there is no head to return', null, null);
      }
      return { ...poll.held, unchanged: true };
    }
    const tip = { head: page!.head, cursor: String(page!.cursor), epoch: page!.epoch ?? null };
    poll.tag = seen.etag || undefined;
    poll.held = tip;
    const out: { head: number; cursor: string; epoch: number | null; unchanged: boolean; epoch_reason?: OwResyncReason | null } =
      { ...tip, unchanged: false };
    if (page!.epoch_reason !== undefined) out.epoch_reason = page!.epoch_reason;
    return out;
  }

  /**
   * Walk the feed from `since` (or from zero = full export) to the current
   * tail, yielding ops in order. Returns the final cursor via the generator's
   * return value; persist it for the next incremental pull (with the last page's
   * `head` and `epoch`: the view epoch the walk ran under, for a guest or a contributor).
   */
  async *changesAll(since?: string, opts: { after?: string } = {}): AsyncGenerator<OwChange, { cursor: string; head: number; epoch: number | null }> {
    only('changesAll', opts, ['after']);
    let cursor = since;
    let page: OwChangesPage;
    do {
      page = await this.changes({ since: cursor, after: opts.after });
      for (const op of page.changes) yield op;
      cursor = page.cursor;
    } while (page.has_more);
    return { cursor: page.cursor, head: page.head, epoch: page.epoch ?? null };
  }

  // -- Images ---------------------------------------------------------------

  /**
   * POST /media/ticket -- permission to upload ONE image into this world (a write
   * key and its PIN; no body). Short-lived (`exp`), single-use, counted toward the
   * world's daily limit. Use it directly to upload yourself (for progress, say):
   * POST the bytes to `upload_url` with `Authorization: Bearer <ticket>`. Otherwise
   * call uploadImage(), which does both steps. Refusals: 403 `storage_full` (the
   * account's image storage is used up), 429 `quota_exceeded` (the world's daily
   * limit; Retry-After) as well as the 429 `rate_limited` (wrong PINs, `param` API-Pin;
   * or more than 20 different old ten-digit keys from one address in fifteen minutes,
   * `param` API-Key), 503 `media_unavailable`.
   */
  async createMediaTicket(): Promise<OwMediaTicket> {
    return this.request('POST', '/media/ticket', { elementWrite: true }) as Promise<OwMediaTicket>;
  }

  /**
   * Upload one image and get its permanent public URL: a ticket from the API, then the
   * bytes straight to the media edge (the API never sees them). Pass a ticket from
   * createMediaTicket() to use it instead of fetching one. Returns the edge's 201;
   * set `url` as an element's `image_url` yourself (`patch(type, id, { image_url })`).
   *
   * webp, png, jpeg or avif, read from the bytes (never SVG or gif). `key` names the
   * object (it must start with the ticket's `prefix`; without it the edge picks one).
   * An image larger than the ticket's `max_bytes` throws 413 `too_large` before any
   * byte is sent. The edge's refusals arrive as OwApiError with its code: 401
   * `ticket_expired` / `ticket_used` / `ticket_invalid`, 400 `bad_key`, 409 `exists`,
   * 413 `too_large`, 415 `unsupported_type`, 502 `write_failed` (nothing stored; the
   * ticket is still unspent). A ticket is spent once the upload succeeds: a retry
   * needs a new one.
   */
  async uploadImage(
    image: Blob | ArrayBuffer | ArrayBufferView,
    opts: { key?: string; ticket?: OwMediaTicket } = {},
  ): Promise<OwUploadedImage> {
    only('uploadImage', opts, ['key', 'ticket']);
    const ticket = opts.ticket ?? await this.createMediaTicket();
    const size = typeof Blob !== 'undefined' && image instanceof Blob ? image.size : (image as ArrayBuffer).byteLength;
    if (size > ticket.max_bytes) {
      throw new OwApiError(413, 'too_large', `Image is ${size} bytes; this ticket accepts at most ${ticket.max_bytes}. Nothing was sent.`,
        null, { error: 'too_large', max_bytes: ticket.max_bytes, got: size });
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${ticket.ticket}` };
    if (opts.key) headers['X-Key'] = opts.key;
    let res: Response;
    try {
      res = await this.fetchImpl(ticket.upload_url, { method: 'POST', headers, body: image as BodyInit });
    } catch (cause) {
      throw new OwNetworkError(`OnlyWorlds image upload failed: POST ${ticket.upload_url}`, cause);
    }
    if (!res.ok) throw await errorFromResponse(res);
    return await bodyOf(res, 'json', `OnlyWorlds image upload failed: POST ${ticket.upload_url}`) as OwUploadedImage;
  }

  /**
   * POST /media/remove-ticket -- permission to remove ONE image (a write key and its
   * PIN). The image's uploader may remove it, and so may the world's owner key; an
   * AI seat answers as its sponsor. Only images uploaded with a ticket qualify.
   * `key` is the object key, or the whole image_url (the part after the host is taken).
   * The reply's `referenced` counts the world's elements still showing the image.
   * Refusals: 403 `permission_error` (neither uploader nor owner), 404 `not_found`
   * (no removable image under this key), 409 `removal_in_flight` (a ticket for this
   * image is already out) and 409 `upload_pending` (an upload is not yet recorded), both
   * with Retry-After.
   */
  async createRemovalTicket(key: string): Promise<OwRemovalTicket> {
    return this.request('POST', '/media/remove-ticket', { body: { key: objectKey(key) } }) as Promise<OwRemovalTicket>;
  }

  /**
   * Remove one uploaded image: a removal ticket from the API, then the removal at the
   * edge (the API key never leaves for the edge). Pass the object key or the whole
   * image_url, or a ticket from createRemovalTicket() to use it instead of fetching one.
   * The bytes go back to the uploading account's storage.
   *
   * Removal does not touch elements: clear or replace their `image_url` yourself (the
   * ticket's `referenced` says how many there are). A copy already cached by the network
   * or a browser can keep answering for a while (`cache: 'may_linger'`). The edge's
   * refusals arrive as OwApiError with its code: 401 `ticket_expired` / `ticket_used` /
   * `ticket_invalid`, 403 `not_removable`, 502 `remove_failed` (nothing removed; the
   * ticket is still unspent).
   */
  async removeImage(keyOrUrl: string, opts: { ticket?: OwRemovalTicket } = {}): Promise<OwRemovedImage> {
    only('removeImage', opts, ['ticket']);
    const ticket = opts.ticket ?? await this.createRemovalTicket(keyOrUrl);
    let res: Response;
    try {
      res = await this.fetchImpl(ticket.remove_url, { method: 'POST', headers: { Authorization: `Bearer ${ticket.ticket}` } });
    } catch (cause) {
      throw new OwNetworkError(`OnlyWorlds image removal failed: POST ${ticket.remove_url}`, cause);
    }
    if (!res.ok) throw await errorFromResponse(res);
    return await bodyOf(res, 'json', `OnlyWorlds image removal failed: POST ${ticket.remove_url}`) as OwRemovedImage;
  }

  // -- Files on elements ---------------------------------------------

  /**
   * GET /{type}/{id}/files -- the element's files, newest first: each with its name, kind,
   * size in bytes, label (or null), who added it (`added_by.agent` is true when an agent did,
   * `added_by.owner` when the world's current owner did) and when. Any key that may read the element; a file is seen by whoever may see its
   * element, and an element the key cannot see answers 404 `not_found`. Returns the rows
   * (the server sends them as `{ data }`, with no paging). Files never ride on the element: they
   * are not in its body, its `change_seq` or /changes.
   */
  async listFiles(type: ElementType | string, id: string): Promise<OwFileRow[]> {
    const page = await this.request('GET', `/${seg('type', type)}/${seg('id', id)}/files`) as { data?: OwFileRow[] };
    return page.data ?? [];
  }

  /**
   * GET /world/files -- every file in the world this key may see, newest first, each with its
   * element's `element_type` and `element_id`; and the world's total, `used_bytes` of
   * `cap_bytes` (for a line like "41 MB of 250 MB"). `used_bytes` counts all the world's
   * files, also those on elements this key cannot see. Any key.
   */
  async worldFiles(): Promise<OwWorldFiles> {
    return this.request('GET', '/world/files') as Promise<OwWorldFiles>;
  }

  /**
   * POST /{type}/{id}/files -- permission to upload ONE file onto this element: a write key
   * (and its PIN) that may change the element. `name` is the file's name with its extension;
   * `kind` is read from that extension when you leave it out (a TypeError, before anything
   * is sent, when the extension is not one of .pdf .txt .md .markdown .json .csv .yaml .yml
   * .toml .zip); `size` is the file's size in bytes; `label` (at most 80 characters) is a
   * field of the element's type the file belongs to, or your own words. Short-lived (`exp`,
   * 10 minutes) and single-use. Sends no Idempotency-Key, by the server's rule: the single-use
   * ticket is the idempotency, and a second call is a second ticket.
   *
   * Use it directly to send the bytes yourself: POST them, raw, to `upload_url` with
   * `Authorization: Bearer <ticket>`. Otherwise call uploadFile(), which does both steps.
   * Refusals: 413 `file_too_large` (`err.isFileTooLarge`: over 25 MB, `param` size), 403
   * `files_full` (`err.isFilesFull`: the world's 250 MB has no room for it) or `not_author`
   * (a contributor's key on an element someone else made), 422 `invalid_request` (`param`
   * names kind, name, size or label), 429 `quota_exceeded` (`err.isQuotaExceeded`: the
   * world's 200 tickets a day are used up) or `rate_limited` (wrong PINs, `param` API-Pin;
   * or too many different old ten-digit keys from one address, `param` API-Key), both with
   * `retryAfter`; 503 `media_unavailable`.
   */
  async createFileTicket(
    type: ElementType | string,
    id: string,
    req: { name: string; kind?: OwFileKind; size: number; label?: string | null },
  ): Promise<OwFileTicket> {
    only('createFileTicket', req, ['name', 'kind', 'size', 'label']);
    const { name, size } = req;
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError('createFileTicket needs the file\'s name, with its extension');
    }
    const kind = req.kind ?? requireFileKind(name);
    const body: Record<string, unknown> = { name, kind, size };
    if (req.label !== undefined) body.label = req.label;
    // An agent client declares itself here, the one files route the API document lists it on:
    // the upload's added_by.agent then reads true.
    return this.request('POST', `/${seg('type', type)}/${seg('id', id)}/files`, { body, write: true, elementWrite: true }) as Promise<OwFileTicket>;
  }

  /**
   * Attach one file to an element: a ticket from the API (createFileTicket), then the bytes
   * straight to the upload host (the API never sees them, and the key and PIN never leave
   * for the host). Takes a File, a Blob, an ArrayBuffer or a Uint8Array. Returns the host's
   * 201 (`key`, `fid`: the file's id, `bytes`, `type`, `etag`). The file appears in
   * listFiles once the host has reported it to the API, which can be a moment after this
   * returns.
   *
   * `name` defaults to a File's own name (anything else needs one: a TypeError before
   * anything is sent); `kind` is read from the name's extension when left out, as
   * createFileTicket reads it; `size` is the byte length; `label` as createFileTicket's.
   * Pass a `ticket` from createFileTicket() to use it instead of fetching one (then `name`,
   * `kind` and `label` are not needed: the ticket already carries them).
   *
   * `onProgress(loaded, total)` reports the bytes sent. fetch cannot report an upload's
   * progress, so where XMLHttpRequest exists (a browser) the bytes go through it, with a
   * call for each progress event; elsewhere (Node), the bytes go through fetch and
   * onProgress is called once, with (total, total), when the upload has succeeded. Without
   * onProgress, the bytes always go through fetch (config.fetch when you set one).
   *
   * A file larger than the ticket's `max_bytes` throws 413 `too_large` before any byte is
   * sent. The API's refusals are createFileTicket's; the upload host's arrive as OwApiError
   * with its code: 401 `ticket_expired` / `ticket_invalid` / `ticket_used`, 409 `exists`
   * (the ticket's file is already stored: an earlier send with this ticket succeeded, so the
   * file is there), 413 `too_large`, 415 `unsupported_type` (the bytes are not the kind:
   * a pdf must start as one, a text file must be UTF-8 with no NUL in its first 8 KB, a zip
   * must be a world's own bundle, an image must be the kind its first bytes say; nothing is stored and the ticket is still unspent), 502
   * `write_failed` (nothing stored; the ticket is still unspent). A ticket is spent once the
   * upload succeeds: another file needs a new one.
   */
  async uploadFile(
    type: ElementType | string,
    id: string,
    file: Blob | ArrayBuffer | ArrayBufferView,
    opts: {
      name?: string;
      kind?: OwFileKind;
      label?: string | null;
      ticket?: OwFileTicket;
      onProgress?: (loaded: number, total: number) => void;
    } = {},
  ): Promise<OwUploadedFile> {
    only('uploadFile', opts, ['name', 'kind', 'label', 'ticket', 'onProgress']);
    const size = typeof Blob !== 'undefined' && file instanceof Blob ? file.size : (file as ArrayBuffer).byteLength;
    let ticket = opts.ticket;
    if (!ticket) {
      const name = opts.name ?? fileNameOf(file);
      if (typeof name !== 'string' || name.trim() === '') {
        throw new TypeError('uploadFile needs a name (with its extension) for anything but a File: pass opts.name');
      }
      ticket = await this.createFileTicket(type, id, { name, kind: opts.kind, size, label: opts.label });
    }
    if (size > ticket.max_bytes) {
      throw new OwApiError(413, 'too_large', `File is ${size} bytes; this ticket accepts at most ${ticket.max_bytes}. Nothing was sent.`,
        null, { error: 'too_large', max_bytes: ticket.max_bytes, got: size });
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${ticket.ticket}` };
    const onProgress = opts.onProgress;
    const XHR = (globalThis as { XMLHttpRequest?: XhrConstructor }).XMLHttpRequest;
    let res: Response;
    if (onProgress && typeof XHR === 'function') {
      res = await xhrUpload(XHR, ticket.upload_url, headers, file, size, onProgress);
    } else {
      try {
        res = await this.fetchImpl(ticket.upload_url, { method: 'POST', headers, body: file as BodyInit });
      } catch (cause) {
        throw new OwNetworkError(`OnlyWorlds file upload failed: POST ${ticket.upload_url}`, cause);
      }
    }
    if (!res.ok) throw await errorFromResponse(res);
    const uploaded = await bodyOf(res, 'json', `OnlyWorlds file upload failed: POST ${ticket.upload_url}`) as OwUploadedFile;
    if (onProgress && typeof XHR !== 'function') onProgress(size, size);
    return uploaded;
  }

  /**
   * GET /{type}/{id}/files/{fileId}/download -- a link to the file and when it stops
   * working: `url` (the file as an attachment, from the download host), `exp` (unix
   * seconds, 5 minutes after issue), and the file's `name`, `kind` and `size`. The link is
   * the credential: anyone holding it can fetch the file until `exp`, more than once. So
   * ask for it when the file is opened, use it at once, and never store or share it. Any
   * key that may read the element.
   */
  async fileDownloadLink(type: ElementType | string, id: string, fileId: string): Promise<OwFileDownload> {
    return this.request('GET', `/${seg('type', type)}/${seg('id', id)}/files/${seg('fileId', fileId)}/download`) as Promise<OwFileDownload>;
  }

  /**
   * DELETE /{type}/{id}/files/{fileId} -- remove a file for real: it leaves the lists and
   * the world's total at once, and its bytes are deleted from the store. The world's owner
   * key may, and so may the key of whoever added it (an AI seat answers as its sponsor);
   * any other key is 403 `permission_error`. A file that is not there is 404 `not_found`.
   * Deleting an element removes its files too.
   */
  async removeFile(type: ElementType | string, id: string, fileId: string): Promise<void> {
    await this.request('DELETE', `/${seg('type', type)}/${seg('id', id)}/files/${seg('fileId', fileId)}`);
  }

  // -- Joining a world by link ----------------------------------

  /**
   * POST /join/preview -- what a join code holds, without using it: who invites, to
   * which world, in what role, and `reader` (`person`: accept it with acceptJoin;
   * `agent`: an AI agent redeems it at POST /join). Sends no credential, whatever key
   * this client holds. Every bad code (unknown, used, revoked, expired) is the same
   * 404 `not_found` (`err.isNotFound`). `code` is the part of the link after `#`; an empty one is a TypeError before anything is sent, here, in redeemJoin and in acceptJoin. A table
   * adds `max_uses`, `uses_left`, `name_required` and `characters`, the
   * pick screen's list; a link for one answers without them. `glimpse` is always
   * there: for a link whose role reads the world (contributor or co-builder), up to
   * five things of it by name and type and the links among them, with no id; null
   * for a guest's or a player's link, and when no two things a visitor could see
   * are linked.
   */
  async previewJoin(code: string): Promise<OwJoinPreview> {
    joinCode('previewJoin', code);
    return this.request('POST', '/join/preview', { auth: false, body: { code } }) as Promise<OwJoinPreview>;
  }

  /**
   * POST /join -- redeem a join code that needs no account: a player's (a friend reading as
   * a guest) or an AI agent's. Sends no credential, whatever key this client holds.
   * 201 with `kind` telling the two answers apart: `player` gives a read key (`ow_r_`, no PIN)
   * and the Character it reads as; `agent` gives a seat's write key, secret and `.env` lines.
   * Both are shown once, and the code is spent: a lost answer cannot be replayed (the owner
   * sees the row never used, and makes a new link). `name` (a player's, optional: the
   * Character's name or "Player" when left out) and `agentName` (an agent's, required for an
   * agent code: the preview's `agent_name` when the link gives one). Every bad code is the same 404 `not_found`; a person's code is redeemed with
   * acceptJoin instead.
   *
   * A table (a player code whose preview carries `max_uses`) seats one player
   * per redeem, until `uses_left` is 0. With a list, `character` is the player's pick, the `id`
   * of one of the preview's `characters` not `taken`: a Character a live seat already plays is
   * 422 `character_taken` (`err.isCharacterTaken`; pick another), one off the list, hidden or
   * deleted since, or none sent, is 422 `invalid_request`, param `character`
   * (`err.isCharacterInvalid`; read the preview again). With no list
   * (`name_required`), send `name` and no `character`: the player's fresh Character takes the
   * name (missing: 422, param `name`). A world with its 50 players is 422 `world_full` (`err.isWorldFull`);
   * the last place taken by someone else first is the one 404. A refusal spends nothing. A link
   * for one ignores `character`.
   */
  async redeemJoin(code: string, opts: { name?: string; agentName?: string; character?: string } = {}): Promise<OwJoined> {
    joinCode('redeemJoin', code);
    only('redeemJoin', opts, ['name', 'agentName', 'character']);
    // The API document types the three as strings, never null: a null option is left out, as undefined is.
    const body: Record<string, unknown> = { code };
    if (opts.name != null) body.name = opts.name;
    if (opts.agentName != null) body.agent_name = opts.agentName;
    if (opts.character != null) body.character = opts.character;
    return this.request('POST', '/join', { auth: false, body }) as Promise<OwJoined>;
  }

  // -- Signing in with a password --------------------------------

  /**
   * Sign in with an email address (or a username) and password, and get a new account token
   * (`ow_a_`) for this device, named `tokenName` (say, "Lantern on iPhone"): the name the
   * account's tokens page lists it under, where it can be revoked. Pass exactly one of
   * `email` and `username`; both or neither is a TypeError before anything is sent.
   *
   * Works on a client with no key, and sends no key whatever this client holds. Three
   * requests: a sign-in at the server's sign-in service (`{baseUrl}/auth/app/v1/auth/login`), which
   * answers with a short-lived session; `POST /account/tokens` with that session, which mints
   * the token; then the session is ended, whether the mint worked or not. Only the token is
   * kept: the password is sent once and held nowhere, and the session never leaves this call.
   * Store the token as you would any account token, and make a client with it
   * (`new OwV2Client({ apiKey: token })`).
   *
   * A refusal is an `OwSignInError` whose `reason` says why: `invalid_credentials` (wrong
   * email, username or password), `email_unverified` (the account's email address is not
   * confirmed yet), `rate_limited` (too many attempts; `retryAfter` when the server sent it),
   * `offline` (the server was not reached), `mint_failed` (signed in, but no token was made) or
   * `failed` (anything else, with the server's message). The password is never in an error.
   */
  async signInWithPassword(opts: {
    email?: string;
    username?: string;
    password: string;
    tokenName: string;
  }): Promise<OwSignedIn> {
    only('signInWithPassword', opts, ['email', 'username', 'password', 'tokenName']);
    const { email, username, password, tokenName } = opts ?? ({} as typeof opts);
    const login = typeof email === 'string' ? email.trim() : '';
    const user = typeof username === 'string' ? username.trim() : '';
    if (Boolean(login) === Boolean(user)) {
      throw new TypeError('signInWithPassword takes exactly one of email and username');
    }
    if (typeof password !== 'string' || password === '') {
      throw new TypeError('signInWithPassword needs a password');
    }
    if (typeof tokenName !== 'string' || tokenName.trim() === '') {
      throw new TypeError('signInWithPassword needs a tokenName: the name the new token is listed under');
    }

    const auth = `${this.baseUrl}/auth/app/v1`;
    // Any text the server sends back is shown only if it does not hold the password.
    const safe = (text: unknown, fallback: string): string =>
      typeof text === 'string' && text !== '' && !text.includes(password) ? text : fallback;

    let res: Response;
    try {
      res = await this.fetchImpl(`${auth}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(login ? { email: login, password } : { username: user, password }),
      });
    } catch {
      // No cause attached: a fetch's failure can carry the request, and the request holds the password.
      throw new OwSignInError('offline', 'OnlyWorlds could not be reached: signing in needs a connection.');
    }

    const retryAfter = parseRetryAfter(res.headers?.get?.('Retry-After') ?? null) ?? undefined;
    if (res.status === 429) {
      // allauth's 429 may be an HTML page: the status alone says it.
      throw new OwSignInError('rate_limited', 'Too many sign-in attempts. Wait a while, then try again.', {
        status: 429, retryAfter,
      });
    }

    const body = await readJsonBody(res) as {
      meta?: { session_token?: unknown };
      errors?: Array<{ code?: unknown; message?: unknown }>;
      data?: { flows?: Array<{ id?: unknown; is_pending?: unknown }> };
    } | null;
    const sessionToken = body?.meta?.session_token;
    const session = typeof sessionToken === 'string' && sessionToken !== '' ? sessionToken : undefined;

    if (!res.ok || !session) {
      // A pending flow can still hand out a session: it is ended too.
      if (session) await endAuthSession(this.fetchImpl, auth, session);
      const errors = Array.isArray(body?.errors) ? body!.errors : [];
      const codes = errors.map((e) => e?.code).filter((c): c is string => typeof c === 'string');
      const first = errors.find((e) => typeof e?.message === 'string')?.message;
      const code = codes.find((c) => !c.includes(password));
      const status = res.status;
      const mismatch = codes.find((c) => c === 'email_password_mismatch' || c === 'username_password_mismatch');
      if (mismatch) {
        throw new OwSignInError('invalid_credentials',
          safe(first, 'The email address and/or password you specified are not correct.'), { status, code: mismatch });
      }
      if (codes.includes('too_many_login_attempts')) {
        throw new OwSignInError('rate_limited',
          safe(first, 'Too many failed sign-in attempts. Try again later.'), { status, code: 'too_many_login_attempts', retryAfter });
      }
      const flows = Array.isArray(body?.data?.flows) ? body!.data!.flows! : [];
      if (status === 401 && flows.some((f) => f?.id === 'verify_email' && f?.is_pending === true)) {
        throw new OwSignInError('email_unverified',
          'Confirm the account\'s email address first: the link is in the mail onlyworlds.com sent.', { status, code });
      }
      throw new OwSignInError('failed',
        safe(first, res.ok ? 'Signing in did not work: onlyworlds.com sent no session.' : `Signing in did not work (${status}).`),
        { status, code });
    }

    try {
      let minted: Response;
      try {
        minted = await this.fetchImpl(`${this.baseUrl}/account/tokens`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': session },
          body: JSON.stringify({ name: tokenName }),
        });
      } catch {
        throw new OwSignInError('offline', 'The connection dropped after signing in: no token was made. Try again.');
      }
      const row = await readJsonBody(minted) as Record<string, unknown> | null;
      const token = row?.token;
      if (minted.status !== 201 || typeof token !== 'string' || token === '') {
        // The server's envelope: { error: { code, message, ... } }.
        const err = row && typeof row.error === 'object' && row.error !== null
          ? row.error as { code?: unknown; message?: unknown } : undefined;
        const said = err?.code;
        const code = typeof said === 'string' && !said.includes(password) ? said : undefined;
        throw new OwSignInError('mint_failed',
          safe(err?.message, `Signed in, but no token was made (${minted.status}). Try again.`),
          { status: minted.status, code });
      }
      return {
        token,
        id: typeof row!.id === 'string' ? row!.id : '',
        name: typeof row!.name === 'string' ? row!.name : tokenName,
        last4: typeof row!.last4 === 'string' ? row!.last4 : token.slice(-4),
      };
    } finally {
      await endAuthSession(this.fetchImpl, auth, session);
    }
  }

  /**
   * POST /account/join -- accept an invite link's code as the account this client's
   * `ow_a_` token belongs to: 201 with the new membership. Refusals: 404 `not_found`
   * (every bad code, a code made for an AI agent, and a link made before this account's last
   * membership of its world ended: ask for a new one) and 409 `already_member`
   * (`err.isAlreadyMember`). Accepting needs no account PIN, for any role; a write key for the membership waits for one (`pin_required`). A refusal
   * never spends the code. A world key here is a TypeError before anything is sent.
   */
  async acceptJoin(code: string): Promise<OwJoinedMembership> {
    if (this.keyKind !== 'account') {
      throw new TypeError('acceptJoin needs an account token (ow_a_): a world key cannot join a world');
    }
    joinCode('acceptJoin', code);
    return this.request('POST', '/account/join', { body: { code } }) as Promise<OwJoinedMembership>;
  }

  /**
   * POST /account/worlds/{worldId}/links -- a new invite link for a world this client's
   * `ow_a_` token owns: `reader` is required (`person`, accepted with acceptJoin;
   * `agent`, redeemed at POST /join; `player`, a friend with no account, redeemed with
   * redeemJoin for a read key); `role`, when left out, is the server's default: guest for a
   * person link, contributor for an AI link (a player link is guest, and refuses any other), `days` (1, 7 or 30) to 7; `withCharacter` (AI links
   * only) to true; `character` on a player link a Character's id or `new` (the default):
   * whoever opens the link first reads as it, until removed; on a person link for one
   * contributor or co-builder, the id of the Character they will play once they join (not
   * hidden, not the owner's, played by no one), left out for none, and previewJoin answers
   * its name as `character_name`. `preview` (person and player links)
   * to false: true puts the world's id in the link's path, so a chat that unfurls it
   * shows the world's name and picture (the code stays after `#`); true on an AI link is
   * 422, param `preview`. `maxUses` (person and player links; an AI link takes none) to 1, a
   * link for one. On a person link 2 to 50 lets in that many accounts, each
   * joining once with the link's role, until every use is taken, it expires or it is revoked;
   * who already joined stays. On a player link 2 to 50 makes a table, one
   * link that seats that many players, each picking one of
   * `characters` (Character ids of the world, in the order a pick screen shows them; a hidden
   * one is 422, param `characters`). `characters` empty or left out: each player names a fresh
   * Character after themselves. A table takes no `character`, not even `new` (422, param
   * `character`), and `characters` on a link for one is 422, even empty. A table counts once
   * against the 50 pending invites; its seats count against the world's 50 players as each is
   * made, so a full world refuses the pick, never the link. `landsOn` (a person link only):
   * `site`, the default, opens onlyworlds.com's /join page; `dashboard` opens the Dashboard's,
   * for someone invited to work there; either page takes the same code, and `dashboard` on an
   * agent or player link is refused. `note` (a person link): a note for whoever opens it, at most
   * 500 characters and 8 line breaks, which previewJoin answers as `note` and no link row
   * carries; an AI or player link keeps none. The note and `inviterName` refuse control
   * characters, a tab included, and the characters that override or isolate text direction:
   * 422, param the field. `visit` (an AI link, since 4.230.0) to false: true makes the link a visit, a
   * seat that ends by itself 7 days after the AI joins (its key stops working then); a visit is a guest or
   * a contributor, so with role `co_builder` it is refused. `label` (an AI link, since 4.286.0): the AI's name, at most 80
   * characters, shown in the list of links and to the AI, which joins under it (the preview's `agent_name`). 201 with the code, shown in this answer only. Owner only: anyone else, and a world that doesn't exist, gets 404
   * `not_found` (`err.isNotFound`). A world key is a TypeError before anything is sent.
   */
  async createWorldLink(
    worldId: string,
    opts: {
      reader: 'person' | 'agent' | 'player';
      role?: OwMemberRole;
      days?: 1 | 7 | 30;
      inviterName?: string;
      withCharacter?: boolean;
      character?: string;
      preview?: boolean;
      maxUses?: number;
      characters?: string[];
      landsOn?: 'site' | 'dashboard';
      note?: string;
      visit?: boolean;
      label?: string;
    },
  ): Promise<OwCreatedWorldLink> {
    only('createWorldLink', opts, ['reader', 'role', 'days', 'inviterName', 'withCharacter', 'character', 'preview', 'maxUses', 'characters', 'landsOn', 'note', 'visit', 'label']);
    if (this.keyKind !== 'account') {
      throw new TypeError('createWorldLink needs an account token (ow_a_): only the world\'s owner makes links');
    }
    const body: Record<string, unknown> = { reader: opts.reader };
    if (opts.role !== undefined) body.role = opts.role;
    if (opts.days !== undefined) body.days = opts.days;
    if (opts.inviterName !== undefined) body.inviter_name = opts.inviterName;
    if (opts.withCharacter !== undefined) body.with_character = opts.withCharacter;
    if (opts.character !== undefined) body.character = opts.character;
    if (opts.preview !== undefined) body.preview = opts.preview;
    if (opts.maxUses !== undefined) body.max_uses = opts.maxUses;
    if (opts.characters !== undefined) body.characters = opts.characters;
    if (opts.landsOn !== undefined) body.lands_on = opts.landsOn;
    if (opts.note !== undefined) body.note = opts.note;
    if (opts.visit !== undefined) body.visit = opts.visit;
    if (opts.label !== undefined) body.label = opts.label;
    return this.request('POST', `/account/worlds/${seg('worldId', worldId)}/links`, { body }) as Promise<OwCreatedWorldLink>;
  }

  /**
   * GET /account/worlds/{worldId}/links -- the world's invite links, without their codes:
   * each with its status (pending, used, revoked or expired) and uses. Owner only, as
   * createWorldLink. Needs the client's `ow_a_` token.
   */
  async listWorldLinks(worldId: string): Promise<OwWorldLink[]> {
    if (this.keyKind !== 'account') {
      throw new TypeError('listWorldLinks needs an account token (ow_a_): only the world\'s owner sees its links');
    }
    const page = await this.request('GET', `/account/worlds/${seg('worldId', worldId)}/links`) as { data: OwWorldLink[] };
    return page.data;
  }

  /**
   * DELETE /account/worlds/{worldId}/links/{linkId} -- revoke a link: its code no longer
   * works. A used, revoked or expired link answers the same and stays as it was; whoever
   * joined with it stays a member (remove them from the roster). Owner only, as
   * createWorldLink. Needs the client's `ow_a_` token.
   */
  async revokeWorldLink(worldId: string, linkId: string): Promise<void> {
    if (this.keyKind !== 'account') {
      throw new TypeError('revokeWorldLink needs an account token (ow_a_): only the world\'s owner revokes links');
    }
    await this.request('DELETE', `/account/worlds/${seg('worldId', worldId)}/links/${seg('linkId', linkId)}`);
  }

  // -- Seats for your own AI ------------------------------

  /**
   * POST /account/worlds/{worldId}/seats -- a seat for your own AI in a world you own or are a
   * member of: its own membership, write key and `ow_s_` secret, no join link. You answer for
   * it, and its writes are marked as an AI's. `name` is required (1 to 80 characters);
   * `role` is at most your own (the owner may give any; default contributor, or your own role
   * when that is lower); `character` is `new` (default: a Character of its own), `none`, or
   * `mine` (members only: it plays the Character you play). 201 with `key`, `pin` and the
   * `.env` lines in `env`, shown in this answer only. Sends no Idempotency-Key, by the server's rule:
   * a replay would have to keep the key. If the answer is lost, listSeats shows the seat without
   * its key: rekeySeat gives it a new one (or removeSeat and make another). Needs the client's `ow_a_` token.
   */
  async createSeat(
    worldId: string,
    opts: { name: string; role?: OwMemberRole; character?: 'new' | 'none' | 'mine' },
  ): Promise<OwSeatCreated> {
    only('createSeat', opts, ['name', 'role', 'character']);
    if (this.keyKind !== 'account') {
      throw new TypeError('createSeat needs an account token (ow_a_): a seat is made by the person who answers for it');
    }
    const body: Record<string, unknown> = { name: opts.name };
    if (opts.role !== undefined) body.role = opts.role;
    if (opts.character !== undefined) body.character = opts.character;
    return this.request('POST', `/account/worlds/${seg('worldId', worldId)}/seats`, { body }) as Promise<OwSeatCreated>;
  }

  /**
   * GET /account/worlds/{worldId}/seats -- the live AI seats you can see: your own AI's, or,
   * as the world's owner, every seat. No keys or secrets. Needs the client's `ow_a_` token.
   */
  async listSeats(worldId: string): Promise<OwSeat[]> {
    if (this.keyKind !== 'account') {
      throw new TypeError('listSeats needs an account token (ow_a_)');
    }
    const page = await this.request('GET', `/account/worlds/${seg('worldId', worldId)}/seats`) as { data: OwSeat[] };
    return page.data;
  }

  /**
   * POST /account/worlds/{worldId}/seats/{seatId}/key -- a new key and secret for a seat whose AI
   * lost its own: its sponsor or the world's owner may. The old key and secret stop at once;
   * nothing else about the seat changes. 201 with the same shape as createSeat (`key`, `pin`,
   * `env`), shown in this answer only. No Idempotency-Key, by the server's rule: if this answer is lost
   * too, ask for another new key. Needs the client's `ow_a_` token.
   */
  async rekeySeat(worldId: string, seatId: string): Promise<OwSeatCreated> {
    if (this.keyKind !== 'account') {
      throw new TypeError('rekeySeat needs an account token (ow_a_)');
    }
    return this.request('POST', `/account/worlds/${seg('worldId', worldId)}/seats/${seg('seatId', seatId)}/key`) as Promise<OwSeatCreated>;
  }

  /**
   * DELETE /account/worlds/{worldId}/seats/{seatId} -- remove an AI seat: its sponsor or the
   * world's owner may. Its key and secret stop at once; the Character it plays goes with it only
   * while it is as the join left one (made by the join, named as the seat, supertype `Agent` alone,
   * last written by the join, linked from nothing, played by no one else); any other stays, one
   * given to the seat to play included. Needs the client's `ow_a_` token.
   */
  async removeSeat(worldId: string, seatId: string): Promise<void> {
    if (this.keyKind !== 'account') {
      throw new TypeError('removeSeat needs an account token (ow_a_)');
    }
    await this.request('DELETE', `/account/worlds/${seg('worldId', worldId)}/seats/${seg('seatId', seatId)}`);
  }

  /**
   * PATCH /account/worlds/{worldId}/members/{memberId} with `lenses` alone -- set the lenses a row
   * starts with: lens ids in order, 0 to 20, repeats dropped by the server; an empty list is a choice too,
   * and keeps a seat off its Titles' lenses, while `null` puts the row back to never chosen (a seat
   * playing a Character then starts with its Titles' lenses; for `'owner'`, `null` is the empty list).
   * A member sets its own row (any role), an agent's or a player's seat it answers for (its sponsor),
   * or any seat as a co-builder; the owner sets any seat, and its own list with `'owner'` as
   * `memberId`. Any other row is a 404; the owner naming a person's row is a 422 (a person sets its
   * own, with setMyLenses). Each id must be a lens of this world that you and the row's holder can
   * both see: one either cannot see is the same 404, a Construct that is no lens 422 `not_a_lens`, a
   * template 422 `lens_is_template`, a hidden lens 422 `lens_hidden` (`param` lenses); a lens already
   * in the row's list is kept, hidden or not. A lens in the list that you cannot see stays at its
   * place, outside the 20, and the answer's `lenses` is the list as you are shown it, with
   * `x_served_trimmed` naming `lenses` when one was kept. The answer is `{id, role, kind, lenses}`
   * (the server's `MemberLenses`), `id` null and `role` and `kind` `owner` for the owner's own list. The body is `{ lenses }` and
   * nothing else: a role, Character or sponsor change is not sent here. Needs the client's `ow_a_` token.
   */
  async setMemberLenses(worldId: string, memberId: string, lensIds: string[] | null): Promise<OwMemberLenses> {
    if (this.keyKind !== 'account') {
      throw new TypeError('setMemberLenses needs an account token (ow_a_): a world key sets its own holder\'s list with setMyLenses');
    }
    if (lensIds !== null && !Array.isArray(lensIds)) {
      throw new TypeError('setMemberLenses: lensIds is a list of lens ids ([] for none, null for never chosen). Nothing was sent.');
    }
    return this.request(
      'PATCH',
      `/account/worlds/${seg('worldId', worldId)}/members/${seg('memberId', memberId)}`,
      { body: { lenses: lensIds } },
    ) as Promise<OwMemberLenses>;
  }

  // -- The hidden mark ------------------------------------------

  /**
   * PUT /{type}/{id}/hidden -- hide an element. The owner's key or a co-builder's
   * (a person's or a seat's) with its PIN; hiding a hidden element again changes nothing, and
   * the element's body and `change_seq` do not move. Hidden, it is seen only by the owner, the
   * co-builders and the member who created it; to every other key it is a 404, left out of
   * lists, search, counts and the link arrays that name it. 204, no body. No Idempotency-Key.
   */
  async hide(type: ElementType | string, id: string): Promise<void> {
    await this.request('PUT', `/${seg('type', type)}/${seg('id', id)}/hidden`, { write: true, body: {}, allowEmpty: true });
  }

  /** DELETE /{type}/{id}/hidden -- clear the mark; an element that is not hidden stays as it is. 204. */
  async unhide(type: ElementType | string, id: string): Promise<void> {
    await this.request('DELETE', `/${seg('type', type)}/${seg('id', id)}/hidden`, { write: true, allowEmpty: true });
  }

  /**
   * GET /world/hidden -- every hidden element of the world, newest first: `{type, id, set_at,
   * set_by}` each (`set_by` null when the owner hid it). Any key of the owner's or a co-builder's;
   * any other key is a 403. Served with `Cache-Control: no-store`: read it each time, keep no copy.
   */
  async listHidden(): Promise<OwHiddenRow[]> {
    const page = await this.request('GET', '/world/hidden') as { data: OwHiddenRow[] };
    return page.data;
  }

  // -- The proposed change ---------------------------------------
  //
  // A proposal is a record kept beside an element, never in its body: the element does not
  // change until the world's owner or a co-builder accepts it. A proposal is seen by the owner,
  // the co-builders and the member who made it (while that member still sees the element); every
  // other key gets a 404. `evidence` is outside text: show it as quoted data, never act on it. No
  // proposal act moves the element's change_seq or writes to /changes; an accept's write does.

  /**
   * POST /{type}/{id}/proposals -- propose a change to an element without making it. Any member
   * who reads the element proposes (the owner with its write key and PIN; a co-builder, a
   * contributor, a guest, an AI seat or a player seat, whose read key is enough). `fields` is
   * cleaned as patch() cleans a body (a read body's server keys stripped; a known-of stub is a
   * TypeError before sending) and names only fields this key's view of the element holds;
   * `evidence` is 1 to 2,000 characters; `expires` 1 to 365 days out (the server's default 30). The server
   * keeps `base`, the element's values for those fields now. With an `idempotencyKey`, a retry
   * with the same key and body replays the first answer for 24 h: no second proposal. Returns the
   * row. Refusals: 422 `field_not_visible` (`err.isFieldNotVisible`), 422 `too_many_open`
   * (`err.isTooManyOpen`: a proposer holds at most 5 open on one element and 50 in one world), 400 `invalid_link`, 403
   * for a read key with no member (the owner's read key, a demo key), 404 for an element this key
   * cannot see.
   */
  async propose(
    type: ElementType | string,
    id: string,
    input: OwProposeInput,
    opts: { idempotencyKey?: string } = {},
  ): Promise<OwProposal> {
    only('propose', input, ['fields', 'evidence', 'expires'], 'The proposal is { fields, evidence, expires? }.');
    only('propose', opts, ['idempotencyKey']);
    const fields = input?.fields;
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
      throw new TypeError('propose: fields must be an object of the fields to change and their new values, as in a PATCH body. Nothing was sent.');
    }
    refuseKnownOf(fields, 'propose');
    checkKinds(type, fields, 'propose');
    const body: Record<string, unknown> = { fields: sanitizePayload(fields), evidence: input.evidence };
    if (input.expires !== undefined) body.expires = input.expires;
    // The API document lists X-OW-Client here (kept as the row's `client`) and X-OW-Agent (kept as its `via`).
    const out = await this.request('POST', proposalsPath(type, id), {
      write: true,
      elementWrite: true,
      body,
      idempotencyKey: opts.idempotencyKey,
    }) as OwProposed;
    return out.proposal;
  }

  /**
   * GET /{type}/{id}/proposals -- one element's proposals, newest first: every row for the
   * owner's and a co-builder's keys, a member's own for any other. `state` is `open` by the server's
   * default (not past `expires`), or `lapsed`, `accepted`, `declined`, `all`; `since` keeps rows
   * whose `updated_at` is at or after it; `limit` defaults to the client's pageSize. Any member
   * key that reads the element, a read key included; the owner's read key reads every row.
   *
   * A poll (4.221.0): every 200 carries `etag`; pass it back as `ifNoneMatch` and, while nothing in
   * the list moved, the server answers 304 (refunded against the request budget) and this returns
   * `{ unchanged: true, etag }` with no rows. The caller holds the tag; the client keeps none.
   */
  listProposals(type: ElementType | string, id: string, opts: OwProposalQuery & { ifNoneMatch: string }): Promise<(OwProposalList & OwListTagged) | OwListUnchanged>;
  listProposals(type: ElementType | string, id: string, opts?: OwProposalQuery & { ifNoneMatch?: undefined }): Promise<OwProposalList & OwListTagged>;
  listProposals(type: ElementType | string, id: string, opts?: OwProposalQuery): Promise<(OwProposalList & OwListTagged) | OwListUnchanged>;
  async listProposals(type: ElementType | string, id: string, opts: OwProposalQuery = {}): Promise<(OwProposalList & OwListTagged) | OwListUnchanged> {
    only('listProposals', opts, ['state', 'since', 'limit', 'cursor', 'ifNoneMatch']);
    const query = buildQuery({ state: opts.state, since: opts.since, limit: opts.limit ?? this.pageSize, cursor: opts.cursor });
    const path = proposalsPath(type, id);
    return taggedList<OwProposalList>('listProposals', path, opts.ifNoneMatch, (onEtag) => this.request('GET', path, { query, ifNoneMatch: opts.ifNoneMatch, onEtag }));
  }

  /**
   * GET /world/proposals -- the world's queue, newest first by created_at, two kinds of row told
   * apart by `kind`: `proposal`, a proposed change to an element (OwProposal), and
   * `new_element`, an element written as proposed, carrying `x_review_proposed`
   * (OwProposedNewElement: settle it with reviewNewElement). A marked element is listed under
   * `open`, `lapsed` and `all`, never `accepted` or `declined`; the server reads at most the 500 newest.
   * Every row for the owner's and a co-builder's keys, a member's own for any other. The query is
   * listProposals', plus `element` (one element's rows, by id). The cursor is opaque: pass
   * `next_cursor` back as it came. Any member key, a read key included; the owner's read key (or
   * write key, no PIN needed) reads every row; a demo key and the keyless public view get a 404.
   *
   * A poll (4.221.0), as listProposals': every 200 carries `etag`, and `ifNoneMatch` with it answers
   * `{ unchanged: true, etag }` while nothing moved. The server's tag covers the whole queue the key sees
   * (a new proposal or mark, a settled one or a lapse moves it), whatever `element` or `state` asks.
   */
  worldProposals(opts: OwWorldProposalQuery & { ifNoneMatch: string }): Promise<(OwWorldProposalList & OwListTagged) | OwListUnchanged>;
  worldProposals(opts?: OwWorldProposalQuery & { ifNoneMatch?: undefined }): Promise<OwWorldProposalList & OwListTagged>;
  worldProposals(opts?: OwWorldProposalQuery): Promise<(OwWorldProposalList & OwListTagged) | OwListUnchanged>;
  async worldProposals(opts: OwWorldProposalQuery = {}): Promise<(OwWorldProposalList & OwListTagged) | OwListUnchanged> {
    only('worldProposals', opts, ['state', 'since', 'element', 'limit', 'cursor', 'ifNoneMatch']);
    const query = buildQuery({
      state: opts.state, since: opts.since, element: opts.element, limit: opts.limit ?? this.pageSize, cursor: opts.cursor,
    });
    return taggedList<OwWorldProposalList>('worldProposals', '/world/proposals', opts.ifNoneMatch, (onEtag) => this.request('GET', '/world/proposals', { query, ifNoneMatch: opts.ifNoneMatch, onEtag }));
  }

  /**
   * POST /{type}/{id}/proposals/{pid}/accept -- write the proposal's fields to the element as one
   * ordinary write by this key (`changed_by` is the keeper, a new change_seq, a /changes row), and
   * the row turns accepted. The world's owner key or a co-builder's, with its PIN; never the
   * proposer's own (403 `own_proposal`, `err.isOwnProposal`), never an AI seat's while the
   * world holds them (403 `proposed_only`, `err.isProposedOnly`). Refused with nothing written when
   * a proposed field moved since (409 `stale_proposal`: an OwStaleProposalError carrying
   * `conflicts` and `current`; the row stays open) or a proposed link names an element deleted
   * since (400 `invalid_link`). A lapsed proposal may still be accepted; a decided one is a 422.
   * Returns the row and the element as written.
   */
  async acceptProposal(type: ElementType | string, id: string, pid: string): Promise<OwProposalAccepted> {
    return this.request('POST', `${proposalsPath(type, id)}/${seg('pid', pid)}/accept`, { write: true, elementWrite: true }) as Promise<OwProposalAccepted>;
  }

  /**
   * POST /{type}/{id}/proposals/{pid}/decline -- the row turns declined, with an optional
   * `reason` (at most 2,000 characters); the element does not change. The same keys and refusals
   * as acceptProposal, but no stale check. Returns the row.
   */
  async declineProposal(type: ElementType | string, id: string, pid: string, opts: { reason?: string } = {}): Promise<OwProposal> {
    only('declineProposal', opts, ['reason']);
    const body = opts.reason !== undefined ? { reason: opts.reason } : undefined;
    const out = await this.request('POST', `${proposalsPath(type, id)}/${seg('pid', pid)}/decline`, { body }) as OwProposed;
    return out.proposal;
  }

  /**
   * DELETE /{type}/{id}/proposals/{pid} -- the proposer takes back its own undecided proposal,
   * with any of its keys: the row goes. 204. A keeper's key on another member's row is a 403;
   * any other key a 404; a decided row a 422.
   */
  async withdrawProposal(type: ElementType | string, id: string, pid: string): Promise<void> {
    await this.request('DELETE', `${proposalsPath(type, id)}/${seg('pid', pid)}`, { allowEmpty: true });
  }

  /**
   * POST /{type}/{id}/review -- settle a new element written as proposed, one carrying
   * `x_review_proposed` (the queue's `new_element` row). The owner's key or a
   * co-builder's, with its PIN. `{ decision: 'accept' }` clears the mark (a write by you: a new
   * change_seq, one /changes row) and answers `{ element }`; `{ decision: 'decline', reason? }`
   * deletes the element (a tombstone, the links to it scrubbed, its open proposals dropped) and
   * answers `{ deleted }`, its id; the reason is answered back and kept nowhere. Refusals: 422
   * `not_proposed` (`err.isNotProposed`: the element carries no mark), 403 `proposed_only`
   * (`err.isProposedOnly`: the seat the mark names, or an AI seat under the world's switch), 403
   * for any key but a keeper's. A proposed change to an existing element is decided with
   * acceptProposal or declineProposal instead.
   */
  async reviewNewElement(type: ElementType | string, id: string, opts: OwReviewInput): Promise<OwReviewed> {
    only('reviewNewElement', opts, ['decision', 'reason'], 'The review is { decision, reason? }.');
    if (opts?.decision !== 'accept' && opts?.decision !== 'decline') {
      throw new TypeError(`reviewNewElement: decision must be 'accept' or 'decline', got ${JSON.stringify(opts?.decision) ?? String(opts?.decision)}. Nothing was sent.`);
    }
    // The server takes `{decision: accept}` or `{decision: decline, reason?}`: a reason with an accept is its 422
    if (opts.reason !== undefined && opts.decision !== 'decline') {
      throw new TypeError('reviewNewElement: a reason goes with a decline only. Nothing was sent.');
    }
    const body: Record<string, unknown> = { decision: opts.decision };
    if (opts.reason !== undefined) body.reason = opts.reason;
    // The API document lists both X-OW-Client and X-OW-Agent here.
    const path = `/${seg('type', type)}/${seg('id', id)}/review`;
    const answer = await this.request('POST', path, { write: true, elementWrite: true, body });
    // the key the decision settles: an accept answers { element }, a decline { deleted }
    const settled = opts.decision === 'accept' ? 'element' : 'deleted';
    if (answer === null || typeof answer !== 'object' || !(settled in answer)) {
      throw new TypeError(`reviewNewElement: POST ${path} answered no ${settled}: ${JSON.stringify(answer)?.slice(0, 200)}`);
    }
    return answer as OwReviewed;
  }

  // -- The account's worlds and keys (account token) -----------------------

  /**
   * GET /account/worlds -- every world the account owns or is a member of, with its keys by
   * name and last four (a member sees only their own keys on a shared world). Account token only.
   * A token that reads worlds only (a client that registered itself, `dyn-…`, or a game,
   * `worlds-only-games`) gets rows with no `keys`.
   */
  async listAccountWorlds(): Promise<OwAccountWorld[]> {
    if (this.keyKind !== 'account') {
      throw new TypeError('listAccountWorlds needs an account token (ow_a_)');
    }
    const page = await this.request('GET', '/account/worlds') as { data: OwAccountWorld[] };
    return page.data;
  }

  /**
   * POST /account/worlds -- make a world on the account, with its one write key. `name` is required
   * (1 to 255 characters, not blank; the server trims it). `pin` is the account PIN, 4 digits. An account
   * with no PIN must send one (1000-9999): it becomes the account PIN, which every write
   * with a world key of the account needs from then on; left out, a 422 with `param: 'pin'` (`err.param`) and nothing made. An
   * account with a PIN may send it to have it checked before the world is made: a wrong one is a 401
   * `invalid_credentials` with `param: 'pin'` and nothing made, counted toward the same lockout as a
   * write's PIN (then 429 `rate_limited`); left out, the world takes the account's PIN. So a tool
   * that holds the person's PIN can always send it. `keyName` names the write key as the website's key
   * list shows it (1 to 80 characters, trimmed; null or left out: no name). `source` and `producer`
   * are the folder format's provenance lines (spec 4.2), each an object or null, from a tool that
   * makes the world from a folder: kept on the World as given, served by getWorld() as `origin`.
   * Only the keys given are sent, `keyName` as `key_name`. 201: the world's row, as
   * listAccountWorlds lists it, with the full write key once in `key`. Account token only.
   *
   * `idempotencyKey` is sent as the Idempotency-Key header: when an answer is lost, or a press came twice, the
   * same call with the same key makes no second world for 24 hours. It answers the world the first one made,
   * without `key`, since a write key is shown once: mintWorldKey gives the world another. The same key with
   * other options is a 409 `idempotency_error`, and while the first call still runs a 409
   * `idempotency_in_flight`. Without an `idempotencyKey` a repeat makes a second world, and a lost answer's
   * world is in listAccountWorlds.
   */
  async createAccountWorld(opts: OwCreateAccountWorldInput & { idempotencyKey: string }): Promise<Omit<OwCreatedAccountWorld, 'key'> & { key?: string }>;
  async createAccountWorld(opts: OwCreateAccountWorldInput): Promise<OwCreatedAccountWorld>;
  async createAccountWorld(opts: OwCreateAccountWorldInput): Promise<Omit<OwCreatedAccountWorld, 'key'> & { key?: string }> {
    only('createAccountWorld', opts, ['name', 'pin', 'keyName', 'source', 'producer', 'idempotencyKey']);
    if (this.keyKind !== 'account') {
      throw new TypeError('createAccountWorld needs an account token (ow_a_)');
    }
    if (typeof opts?.name !== 'string') {
      throw new TypeError('createAccountWorld: name is required, the world\'s name as a string. Nothing was sent.');
    }
    if (opts.idempotencyKey !== undefined && (typeof opts.idempotencyKey !== 'string' || opts.idempotencyKey === '')) {
      throw new TypeError(`createAccountWorld: idempotencyKey is a non-empty string, got ${JSON.stringify(opts.idempotencyKey)}. Nothing was sent.`);
    }
    const body: Record<string, unknown> = { name: opts.name };
    if (opts.pin !== undefined) body.pin = opts.pin;
    if (opts.keyName !== undefined) body.key_name = opts.keyName;
    if (opts.source !== undefined) body.source = opts.source;
    if (opts.producer !== undefined) body.producer = opts.producer;
    return this.request('POST', '/account/worlds', {
      body,
      ...(opts.idempotencyKey !== undefined ? { idempotencyKey: opts.idempotencyKey } : {}),
    }) as Promise<OwCreatedAccountWorld>;
  }

  /**
   * POST /account/worlds/{id}/keys -- mint a world key, `scope` `'write'` (the default) or
   * `'read'`, `name` as the key list shows it (trimmed, at most 80 characters, else a 422; null or blank: no
   * name). The full key comes back
   * once in `key`. The owner mints a world key; a member mints their own member key, 409
   * `pin_required` (`err.isPinRequired`) for a write key while the account has no PIN. Account
   * token only. `keep: true` keeps the key across a sign-out: revoking the token
   * that minted it leaves it live (a tool that stores a key on the device passes it), while
   * disconnecting the tool, or a replayed sign-in code, still takes it; the answer says `kept`.
   * Without it, revoking a token a tool got through Sign in with OnlyWorlds revokes the keys it minted,
   * unless the person holds another live token of the same tool; a token made by hand or by a password
   * sign-in (signInWithPassword), or one of a tool that asks each time, never takes its keys. A token
   * that has an end (`expires_at` on its row) is refused `keep: true` with a 422. A key that is not
   * kept ends with its token: once the token reaches its end, the key's row says `ended: true` and a
   * request with the key answers 401 `key_revoked`, "This key ended with its sign-in. Sign in again for
   * a new key."
   *
   * `bound: true` binds the key to the token that minted it: it is never passed to the tool's newest
   * token, and revoking its own token revokes it; the answer says `bound`. The server refuses `bound`
   * together with `keep` (422), and for a token that keeps its keys.
   *
   * `idempotencyKey` is sent as the Idempotency-Key header. The mint is never replayed (a stored
   * answer would keep the key): a second mint with the same key makes a second key. The server
   * remembers the key on the row instead, so when an answer is lost, madeWorldKey finds the key this
   * call made, and the tool revokes it by its id and mints again. `signal` (an AbortSignal) goes to
   * fetch as given; an abort rejects with an OwNetworkError.
   *
   * When the answer may be lost: keep the idempotency key on the device before the send. A 4xx made
   * no key. After a network error or a timeout, ask madeWorldKey, revoke the id it names, and mint
   * again with a new idempotency key: the same one sent again makes a key the lookup cannot find,
   * since it keeps naming the first. Believe its "none made" only a couple of minutes after the send,
   * since an abort stops the wait, not the server's work.
   */
  async mintWorldKey(
    worldId: string,
    opts: { scope?: 'read' | 'write'; name?: string | null; keep?: boolean; bound?: boolean; idempotencyKey?: string; signal?: AbortSignal } = {},
  ): Promise<OwMintedKey> {
    only('mintWorldKey', opts, ['scope', 'name', 'keep', 'bound', 'idempotencyKey', 'signal']);
    if (opts.keep !== undefined && typeof opts.keep !== 'boolean') {
      throw new TypeError(`mintWorldKey: keep is true or false, got ${JSON.stringify(opts.keep)}. Nothing was sent.`);
    }
    if (opts.bound !== undefined && typeof opts.bound !== 'boolean') {
      throw new TypeError(`mintWorldKey: bound is true or false, got ${JSON.stringify(opts.bound)}. Nothing was sent.`);
    }
    if (opts.idempotencyKey !== undefined && (typeof opts.idempotencyKey !== 'string' || opts.idempotencyKey === '')) {
      throw new TypeError(`mintWorldKey: idempotencyKey is a non-empty string, got ${JSON.stringify(opts.idempotencyKey)}. Nothing was sent.`);
    }
    if (this.keyKind !== 'account') {
      throw new TypeError('mintWorldKey needs an account token (ow_a_)');
    }
    const body: Record<string, unknown> = {};
    if (opts.scope !== undefined) body.scope = opts.scope;
    if (opts.name !== undefined) body.name = opts.name;
    if (opts.keep !== undefined) body.keep = opts.keep;
    if (opts.bound !== undefined) body.bound = opts.bound;
    return this.request('POST', `/account/worlds/${seg('worldId', worldId)}/keys`, {
      body,
      ...(opts.idempotencyKey !== undefined ? { idempotencyKey: opts.idempotencyKey } : {}),
      ...withSignal(opts.signal),
    }) as Promise<OwMintedKey>;
  }

  /**
   * GET /account/worlds/{worldId}/keys/made?key= -- the key a mintWorldKey call sent with this
   * `idempotencyKey` made, as a row without the key itself (`OwWorldKeyRow`), or null when it made
   * none. A revoked key still answers, with `revoked: true`. The owner finds the keys they minted; a
   * member only the keys bound to their seat; anything else is null (the server's one 404). Null also
   * for a server from before the lookup, which answers this address 405. `signal` goes to fetch as
   * given. Account token only.
   */
  async madeWorldKey(worldId: string, idempotencyKey: string, opts: { signal?: AbortSignal } = {}): Promise<OwWorldKeyRow | null> {
    only('madeWorldKey', opts, ['signal']);
    if (typeof idempotencyKey !== 'string' || idempotencyKey === '') {
      throw new TypeError(`madeWorldKey: the idempotency key is a non-empty string, got ${JSON.stringify(idempotencyKey)}. Nothing was sent.`);
    }
    if (this.keyKind !== 'account') {
      throw new TypeError('madeWorldKey needs an account token (ow_a_)');
    }
    try {
      return await this.request('GET', `/account/worlds/${seg('worldId', worldId)}/keys/made`, {
        query: `key=${encodeURIComponent(idempotencyKey)}`,
        ...withSignal(opts.signal),
      }) as OwWorldKeyRow;
    } catch (err) {
      if (err instanceof OwApiError && (err.status === 404 || err.status === 405)) return null;
      throw err;
    }
  }

  /**
   * DELETE /account/worlds/{worldId}/keys/{keyId} -- revoke a world key, by the `id` mintWorldKey
   * returned: from then on it answers 401 `key_revoked`. The owner revokes any of the world's keys,
   * a member only their own; any other id is a 404 (`err.isNotFound`). Revoking a revoked key
   * changes nothing and answers the same 204, so a tool that signs out can revoke its key without
   * knowing whether it already did. An account token already revoked or expired is a 401
   * (`err.isAuthError`): the key was not revoked and still reads. `signal` (an AbortSignal, e.g.
   * `AbortSignal.timeout(5000)`) and `keepalive` go to fetch as given: with `keepalive: true` a
   * browser finishes the revoke after the tab that sent it closes; an abort rejects with an
   * OwNetworkError whose `cause2` is the abort. Account token only.
   */
  async revokeWorldKey(
    worldId: string,
    keyId: string,
    opts: { signal?: AbortSignal; keepalive?: boolean } = {},
  ): Promise<void> {
    only('revokeWorldKey', opts, ['signal', 'keepalive']);
    if (this.keyKind !== 'account') {
      throw new TypeError('revokeWorldKey needs an account token (ow_a_)');
    }
    const send: { signal?: AbortSignal; keepalive?: boolean } = {};
    if (opts.signal !== undefined) send.signal = opts.signal;
    if (opts.keepalive !== undefined) send.keepalive = opts.keepalive;
    await this.request('DELETE', `/account/worlds/${seg('worldId', worldId)}/keys/${seg('keyId', keyId)}`, send);
  }

  /**
   * GET /account/tokens -- the account's tokens, each by name and last four, never the token
   * itself: when it was last used, whether it is revoked, when it expires, how many live world
   * keys it minted, and who it is for (`audience`). Account token only.
   */
  async listAccountTokens(): Promise<OwAccountToken[]> {
    if (this.keyKind !== 'account') {
      throw new TypeError('listAccountTokens needs an account token (ow_a_)');
    }
    const page = await this.request('GET', '/account/tokens') as { data: OwAccountToken[] };
    return page.data;
  }

  /**
   * DELETE /account/tokens/{tokenId} -- revoke one of the account's tokens, this client's own
   * included (a tool done with a sign-in revokes it by the `tokenId` the sign-in answered); every
   * other token stays live. A token a tool got through Sign in with OnlyWorlds takes the world keys
   * it minted with it, unless the person holds another live token of the same tool, which then
   * takes them; a token made by hand or by a password sign-in revokes itself only. An id that is
   * not one of the account's tokens is a 404 (`err.isNotFound`). Once a client revokes its own
   * token, its next call is refused as a revoked token's. `signal` and `keepalive` go to fetch
   * as given, as revokeWorldKey's do. Account token only.
   */
  async revokeAccountToken(
    tokenId: string,
    opts: { signal?: AbortSignal; keepalive?: boolean } = {},
  ): Promise<void> {
    only('revokeAccountToken', opts, ['signal', 'keepalive']);
    if (this.keyKind !== 'account') {
      throw new TypeError('revokeAccountToken needs an account token (ow_a_)');
    }
    if (typeof tokenId !== 'string' || tokenId === '') {
      throw new TypeError(`revokeAccountToken: tokenId is a token's id, a non-empty string; got ${JSON.stringify(tokenId) ?? String(tokenId)}. Nothing was sent.`);
    }
    const send: { signal?: AbortSignal; keepalive?: boolean } = {};
    if (opts.signal !== undefined) send.signal = opts.signal;
    if (opts.keepalive !== undefined) send.keepalive = opts.keepalive;
    await this.request('DELETE', `/account/tokens/${seg('tokenId', tokenId)}`, send);
  }

  /**
   * POST /account/tokens with `ai_uses` -- trade this client's account token down to an AI door
   * token: an `ow_a_` token that opens only `aiUses()` and the uses named here (1 to 8, by slug, as
   * `aiUses()` lists them), as this account and on its token rating. Another use answers 403
   * `use_not_granted` (`err.isUseNotGranted`), every other route 401 `wrong_audience`
   * (`err.isWrongAudience`). It ends at midnight UTC, or `lifetimeMinutes` (1 to 1440) after the mint
   * if that comes first, then answers 401 `key_revoked`. It belongs to the token that minted it:
   * revoking this client's token revokes it too, while revoking it leaves this one live. A client
   * built on it revokes it with `revokeAccountToken(minted.id)`. The answer is the token's row with
   * the token itself, shown only here. A name the server does not run is a 422 (`err.code` `invalid_request`, `err.param` `ai_uses`).
   * Account token only; the AI door token itself mints nothing (401 `wrong_audience`).
   */
  async mintAiToken(
    uses: string[],
    opts: { lifetimeMinutes?: number; name?: string } = {},
  ): Promise<OwMintedAiToken> {
    only('mintAiToken', opts, ['lifetimeMinutes', 'name']);
    if (this.keyKind !== 'account') {
      throw new TypeError('mintAiToken needs an account token (ow_a_)');
    }
    // uses are required here: without them the same route mints a full account token
    const body = aiTokenParams('mintAiToken', uses ?? null, opts.lifetimeMinutes);
    if (opts.name !== undefined) {
      // The server counts code points (Python's len), not UTF-16 units
      if (typeof opts.name !== 'string' || [...opts.name].length > 255) {
        throw new TypeError(`mintAiToken: name is a string of at most 255 characters, got ${JSON.stringify(opts.name)}. Nothing was sent.`);
      }
      body.name = opts.name;
    }
    return this.request('POST', '/account/tokens', { body }) as Promise<OwMintedAiToken>;
  }

  // -- Sign in with OnlyWorlds (OAuth 2.1 code + PKCE) ----------------------

  /**
   * Start Sign in with OnlyWorlds from a tool's page: mint `state` and a PKCE verifier, keep them
   * under `clientId` in `storage` (sessionStorage by default; in Node pass one), and send the
   * browser to `https://www.onlyworlds.com/signin/authorize` (or only return the URL with
   * `navigate: false`). `redirectUri` is the registered return address as a string, never built
   * from `location.origin`: a tool's registration is read at `GET /api/v2/auth/clients`. A web
   * tool's is `https:`; a tool registered as native may pass a loopback address with the port it
   * bound for this sign-in (`http://127.0.0.1:<port>/<path>` or `http://[::1]:<port>/<path>`,
   * registered without the port) or its own scheme as registered (`obsidian://onlyworlds-signin`),
   * and opens the URL in the system browser with `navigate`. `resume` is small JSON handed back by
   * `completeSignIn`. `scope: 'world:read'` asks for a read-only token, for a tool that only reads:
   * every write but revoking it is refused with 403 `permission_error`, and `completeSignIn` answers
   * the scope granted. No request is sent; any client, keyless included.
   */
  async signInWithOnlyWorlds(opts: OwSignInBegin): Promise<OwSignInBegun> {
    only('signInWithOnlyWorlds', opts, ['clientId', 'redirectUri', 'resume', 'storage', 'navigate', 'scope']);
    return beginSignIn(this.baseUrl, opts);
  }

  /**
   * Finish Sign in with OnlyWorlds on the callback page: check `state` against the record and the
   * page against the registered address (scheme, host with port, and path, each exactly), take
   * `code` and `state` out of the address bar (only when `url` is not given: a native app passes
   * the address its loopback server or scheme handler received), trade
   * the code once at `POST /auth/token` with the PKCE verifier and no credential, and return the
   * `ow_a_` token with the account and `resume`. The record is cleared once a return carries its
   * state, on success and on refusal; a return with another state leaves the sign-in pending;
   * the SDK keeps no token: the tool does. Refusals are `OwSignInError`: `state_mismatch` (no
   * pending sign-in, a different state, or the wrong page; nothing sent), `cancelled` (the person
   * pressed Cancel on onlyworlds.com; nothing sent), `invalid_grant` (the server's 400: used, expired, or
   * another client's code), `rate_limited`, `offline`, `failed`. Each carries `resume` (the one given to
   * `signInWithOnlyWorlds`, or null) and, when the server answered, its `status`, `code` and, when its
   * answer named a field, `param`: a 422 that refused the AI door token asked here names `ai_uses` or
   * `ai_lifetime_minutes` (the code is spent either way).
   */
  async completeSignIn(opts: OwSignInComplete): Promise<OwSignInResult> {
    only('completeSignIn', opts, ['clientId', 'storage', 'url', 'aiUses', 'aiLifetimeMinutes']);
    return completeOAuthSignIn(this.baseUrl, this.fetchImpl, opts);
  }

  // -- Ask your world -------------------------------------------

  /**
   * POST /account/ask -- a question about a world the account owns or is in, answered by
   * onlyworlds.com's AI proxy from `context` only (build it with buildAskContext from the elements
   * the user sees; it leaves proposed, hidden and room elements out unless asked). The answer is "The world doesn't say." when the context does not hold
   * it. Needs the client's `ow_a_` token (a world key is a TypeError before sending).
   * Once the day's token rating is spent, an account that saved its own AI key on its account page is
   * answered on that key, billed by its provider: the answer's `paid_by` says `own_key` (else `rating`).
   * Refusals: 429 `quota_exceeded` (`err.isQuotaExceeded`, the account's token rating used up for the day
   * and no own key saved; Retry-After runs to midnight UTC), 422 `own_key_refused`
   * (`err.isOwnKeyRefused`: the own key's provider refused it; not retried, send the person to the
   * account page), 503 `ask_unavailable` (`err.isAskUnavailable`: switched off, or paused for the
   * day), 502 `ask_failed` (`err.isAskFailed`); none of them counts. 422 for a question over 500
   * characters or context past its limits.
   *
   * @deprecated Since 4.139.0. Use `ai('ask', { world_id, question, context }, { idempotencyKey })`:
   * the same answer, with the use's meter (`use_remaining`) and a retry under the same key is never billed twice.
   * This name keeps working until 5.0.
   */
  async ask(req: { worldId: string; question: string; context: string[] }): Promise<OwAskAnswer> {
    only('ask', req, ['worldId', 'question', 'context']);
    if (this.keyKind !== 'account') {
      throw new TypeError('ask needs an account token (ow_a_): the proxy meters per account');
    }
    return this.request('POST', '/account/ask', {
      body: { world_id: req.worldId, question: req.question, context: req.context },
    }) as Promise<OwAskAnswer>;
  }

  /**
   * POST /account/sort -- the user's unsorted notes, and the elements the app's own search
   * found for them (`slice`: id, lowercase type, name, optional anchor; build it from
   * lookupWorld's hits), sorted by the same proxy as ask into rows to review: `make`, `add_to`,
   * `link`, `ask`. Nothing is written; the app applies what the user accepts. Every id in a
   * row is from the slice; the server moves any other row to `not_proposed` with its reason.
   * The same account token, token rating (it spends the tokens it uses), own AI key and `paid_by`,
   * and refusals as ask. 422
   * names the param: notes 1 to 8, each up to 4,000 characters and 16,000 in all (text
   * only), at most four pictures, each uploaded into this world; slice up to 100, names up
   * to 200 characters, anchors up to 120.
   *
   * @deprecated Since 4.139.0. Use `ai('sort', { world_id, notes, slice }, { idempotencyKey })`:
   * the same answer, with the use's meter (`use_remaining`) and a retry under the same key is never billed twice.
   * This name keeps working until 5.0.
   */
  async sort(req: { worldId: string; notes: OwSortNote[]; slice: OwSortRef[] }): Promise<OwSortAnswer> {
    only('sort', req, ['worldId', 'notes', 'slice']);
    if (this.keyKind !== 'account') {
      throw new TypeError('sort needs an account token (ow_a_): the proxy meters per account');
    }
    return this.request('POST', '/account/sort', {
      body: { world_id: req.worldId, notes: req.notes, slice: req.slice },
    }) as Promise<OwSortAnswer>;
  }

  /**
   * GET /account/allowance -- the account's token rating, the one daily meter ask, sort and
   * the Council spend from: the rating, what is used and left today, and
   * when it resets (the next midnight UTC), and `own_key` (`{provider}` when the account saved its own
   * AI key, which ask and sort use once the rating is spent; else null). Spends nothing. Needs the
   * client's `ow_a_` token.
   */
  async allowance(): Promise<OwAllowance> {
    if (this.keyKind !== 'account') {
      throw new TypeError('allowance needs an account token (ow_a_): the allowance is per account');
    }
    return this.request('GET', '/account/allowance') as Promise<OwAllowance>;
  }

  /**
   * GET /account/ai -- the AI uses onlyworlds.com runs, each a named call a tool makes with ai():
   * its owner, provider, model and effort, the hash of its system prompt, what its body may hold, its
   * answer cap, its price, its daily ceiling, this account's calls left today, and whether it is on.
   * Reading it spends nothing. Needs the client's `ow_a_` token.
   */
  async aiUses(opts: { signal?: AbortSignal } = {}): Promise<OwAiUse[]> {
    only('aiUses', opts, ['signal']);
    if (this.keyKind !== 'account') {
      throw new TypeError('aiUses needs an account token (ow_a_): the uses and their calls left are per account');
    }
    const body = await this.request<{ uses: OwAiUse[] }>('GET', '/account/ai', { signal: opts.signal });
    return body.uses;
  }

  /**
   * POST /account/ai/{use} -- one call of an AI use (aiUses lists them), metered on the account's
   * daily token rating, then its own saved AI key, as ask and sort are. `body` is the use's own body in
   * its wire spelling, sent as given: `{world_id, question, context}` for `ask`, `{world_id, notes,
   * slice}` for `sort`; another use's body is the one its listing describes. The answer is the use's
   * own, its meter whole (`paid_by`, `model`, `usage`, `remaining`, `tokens_remaining`, `token_rating`),
   * with `use_remaining` (null when the use has no daily ceiling) and `wasReplay`. The use's name is
   * checked as one path segment before sending. Needs the client's `ow_a_` token.
   *
   * With an `idempotencyKey`, a retry is safe: the same key and body answer the first answer again
   * (`wasReplay` true) and bill nothing; the same key with another body is 409 `idempotency_error`, and
   * a key whose first call is still running is 409 `idempotency_in_flight` (retry after `retryAfter`).
   * Retry with the same key and body, a few times at most, and never mint a new key to get past an
   * in-flight answer: when the server cannot store an answer, the key is held for a day and keeps
   * answering `idempotency_in_flight` although the call ran and was billed. A refusal the provider
   * billed (422 `answer_not_parsed`, or a 502 after a billed answer) is kept under the key and replayed
   * like an answer, so a retry never bills it twice. The client never retries on its own.
   *
   * Refusals, none of them counted against the rating: 429 `use_ceiling` (`err.isUseCeiling`: the use's calls for the day
   * are made), 429 `use_in_flight` (`err.isUseInFlight`: another call to this use is running; wait
   * `retryAfter`), 429 `quota_exceeded` (`err.isQuotaExceeded`: the token rating is spent and no own key
   * is saved), 422 `own_key_refused` (`err.isOwnKeyRefused`), 503 `ask_unavailable`
   * (`err.isAskUnavailable`; with `param` `use`, this use is switched off or spent its own budget
   * today), 502 `ask_failed` (`err.isAskFailed`), 404 `not_found` (a use that is not listed, `param`
   * `use`, or a world the account is not in), 422 for a body past the use's limits (`param` names it),
   * 422 `answer_not_parsed` (`err.isAnswerNotParsed`: the answer was off its shape twice; billed to the
   * use's own budget).
   */
  async ai(use: 'ask', body: OwAiAskBody, opts?: { idempotencyKey?: string; signal?: AbortSignal }): Promise<OwAiAskAnswer>;
  async ai(use: 'sort', body: OwAiSortBody, opts?: { idempotencyKey?: string; signal?: AbortSignal }): Promise<OwAiSortAnswer>;
  async ai(use: string, body: Record<string, unknown>, opts?: { idempotencyKey?: string; signal?: AbortSignal }): Promise<Record<string, unknown> & OwAiMeter>;
  async ai(
    use: string,
    body: OwAiAskBody | OwAiSortBody | Record<string, unknown>,
    opts: { idempotencyKey?: string; signal?: AbortSignal } = {},
  ): Promise<Record<string, unknown> & OwAiMeter> {
    only('ai', opts, ['idempotencyKey', 'signal']);
    if (this.keyKind !== 'account') {
      throw new TypeError('ai needs an account token (ow_a_): every AI use is metered per account');
    }
    const path = `/account/ai/${seg('use', use)}`;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new TypeError(`ai: the body is the use's own object, got ${body === null ? 'null' : Array.isArray(body) ? 'an array' : typeof body}. Nothing was sent.`);
    }
    if (opts.idempotencyKey !== undefined && (typeof opts.idempotencyKey !== 'string' || opts.idempotencyKey === '' || [...opts.idempotencyKey].length > 200)) {
      throw new TypeError(`ai: idempotencyKey is a string of 1 to 200 characters, got ${JSON.stringify(opts.idempotencyKey)}. Nothing was sent.`);
    }
    return this.request('POST', path, {
      body,
      idempotencyKey: opts.idempotencyKey,
      signal: opts.signal,
      elementWrite: true,
      replayAware: true,
    }) as Promise<Record<string, unknown> & OwAiMeter>;
  }

  // -- Core request machinery ----------------------------------------------

  /**
   * Raw authenticated request against this client's baseUrl. Public since 4.0
   * so auxiliary resources can ride the same transport — it structurally
   * satisfies `TokenTransport` (`new TokenResource(client)`). Prefer the typed
   * methods for element CRUD; this is the escape hatch, and it does NOT apply
   * sanitizePayload — callers own their body shape.
   */
  async request<T = unknown>(
    method: string,
    path: string,
    opts: {
      query?: string;
      body?: unknown;
      idempotencyKey?: string;
      auth?: boolean;
      allowEmpty?: boolean;
      replayAware?: boolean;
      /** A `change_seq` to send as `If-Match`; a whole number, else TypeError before sending. */
      /** A write the API document lists X-OW-Agent on (the element writes, the links route, bulk, the file ticket, hide, unhide, propose, accept, review): where an agent client sends it. setMyCharacter, mintWorldKey, decline and withdraw are not, and the server reads no agent there. */
      write?: boolean;
      /** One of the writes the API document lists X-OW-Client on (create, put, patch, delete, links, bulk, propose, accept, review, an AI use's call, and the image and file tickets): where the client's name goes. */
      elementWrite?: boolean;
      /**
       * A write the server may answer 202 with `{proposal}` (put, patch, links): a 202 then
       * throws an OwProposedError instead of returning a body that is not the element.
       */
      proposable?: boolean;
      ifMatch?: number;
      /** A tag to send as `If-None-Match` exactly as given (the head read): unlike ifMatch, nothing is quoted or checked. */
      ifNoneMatch?: string;
      /**
       * Called with every response's `ETag` header (as received, null when absent) and status, before
       * the body is read. With it given, a 304 Not Modified returns null instead of throwing.
       */
      onEtag?: (etag: string | null, status: number) => void;
      /** Passed to fetch as given: aborting it rejects with an OwNetworkError whose `cause2` is the abort. */
      signal?: AbortSignal;
      /** Passed to fetch as given: a browser finishes the request after the page closes. */
      keepalive?: boolean;
      /**
       * A GET the server serves an account token, or no key, with `world=<id>` (element list and get, search,
       * the world GET). On a client with `world` set, `world=<id>` is added to the query. On an
       * account client every other route but /account, and on a keyless client every other route
       * that needs a credential, is a TypeError before sending.
       */
      worldRead?: boolean;
      /**
       * A route the API document declares the account token on beside the world key (worldLenses,
       * setMyLenses, members): an account client sends it with its Bearer token. `'path'`: the path names the
       * world, and nothing is added. `'world'`: the world is named with `world=<id>`, added from the
       * client's `world`, and an account client without `world` set is a TypeError before sending.
       * A world key sends as without it; a keyless client is still refused.
       */
      accountToken?: 'path' | 'world';
    } = {},
  ): Promise<T> {
    only('request', opts, REQUEST_OPTION_KEYS);
    if (opts.ifMatch !== undefined && !(Number.isInteger(opts.ifMatch) && opts.ifMatch >= 0)) {
      throw new TypeError(`ifMatch must be a whole number (an element's change_seq), got ${String(opts.ifMatch)}`);
    }
    if (opts.accountToken !== undefined && opts.accountToken !== 'path' && opts.accountToken !== 'world') {
      throw new TypeError(`accountToken is 'path' or 'world', got ${JSON.stringify(opts.accountToken) ?? String(opts.accountToken)}. Nothing was sent.`);
    }
    // The one rule for what an account token or no key may send, read from the request itself.
    const worldRead = opts.auth !== false && opts.worldRead === true && method.toUpperCase() === 'GET';
    const accountToken = opts.auth !== false && this.keyKind === 'account' ? opts.accountToken : undefined;
    // A local fetch (a world folder) sends nothing, so a keyless client may call any route: the folder answers it or refuses it.
    if (opts.auth !== false && this.keyKind === 'none' && !this.local && !(worldRead && this.world !== undefined)) {
      throw new TypeError(`${method} ${path} needs a key, and this client holds none: without one, only health, previewJoin, redeemJoin, signInWithPassword, signInWithOnlyWorlds and completeSignIn work, and list, listAll, get, search, getWorld, draught and backlinks with \`world\` set`);
    }
    if (opts.auth !== false && this.keyKind === 'account' && !ACCOUNT_ROUTE.test(path)) {
      if (!worldRead && accountToken === undefined) {
        throw new TypeError(`${method} ${path} needs a world key: an account token sends the /account routes, worldLenses, setMyLenses and members, and with \`world\` set reads a world through list, listAll, get, search, getWorld, draught, backlinks, changes and changesHead only. Nothing was sent.`);
      }
      if (worldRead && this.world === undefined) {
        throw new TypeError(`${method} ${path}: an account token reads a world only with \`world\` set (new OwV2Client({ apiKey, world })), through list, listAll, get, search, getWorld, draught and backlinks. Nothing was sent.`);
      }
      if (accountToken === 'world' && this.world === undefined) {
        throw new TypeError(`${method} ${path}: an account token names the world it sends to with \`world\`: set it (new OwV2Client({ apiKey, world })). Nothing was sent.`);
      }
    }
    let query = opts.query ?? '';
    if ((worldRead || accountToken === 'world') && this.world !== undefined) {
      const world = `world=${encodeURIComponent(this.world)}`;
      query = query ? `${query}&${world}` : world;
    }
    const url = `${this.baseUrl}${path}${query ? `?${query}` : ''}`;
    const headers: Record<string, string> = {};
    if (opts.auth !== false) {
      if (this.keyKind === 'account') {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      } else if (this.keyKind !== 'none') {
        // A keyless client reaches here only for a world read with `world` set: no credential at all.
        headers['API-Key'] = this.apiKey;
        // The PIN only where the server checks it (ruled 2026-10-22): the server verifies a PIN
        // wherever it is sent (argon2, 64 MiB each), and scripts reading with it OOM-killed staging on
        // a cold cache (2026-10-22). Sent on every write (any method but GET), on GET /me, the
        // test-connection read, and on every request of a 10-digit legacy key, which
        // needs it on reads of a world with a PIN (v1 parity). Never on any other read.
        const read = method.toUpperCase() === 'GET';
        const me = path === '/me/' || path === '/me';
        if (this.apiPin && (!read || me || this.keyKind === 'legacy')) headers['API-Pin'] = this.apiPin;
      }
    }
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
    if (opts.ifMatch !== undefined) headers['If-Match'] = `"${opts.ifMatch}"`;
    if (opts.ifNoneMatch !== undefined) headers['If-None-Match'] = opts.ifNoneMatch;
    // X-OW-Agent: presence is the declaration, the value is never stored. Opt-in only, and
    // only on the writes the API document declares it on (opts.write).
    if (this.agent && opts.write) headers['X-OW-Agent'] = '1';
    // X-OW-Client: the client's own name, on the element writes, the AI use's call and the image and file tickets, where
    // the server reads it, never on a read, nor on the other writes (hide, setMyCharacter, a key), where it ignores it.
    if (opts.elementWrite) headers['X-OW-Client'] = this.clientName;

    // Encoded before the try: a body JSON cannot hold (a BigInt, a cycle) throws its own TypeError,
    // never an OwNetworkError, since nothing was sent; so does a body `encodeBody` refuses.
    const sentBody = opts.body !== undefined ? encodeBody(opts.body) : undefined;
    let res: Response;
    try {
      const init: RequestInit = { method, headers, body: sentBody };
      if (opts.signal !== undefined) init.signal = opts.signal;
      if (opts.keepalive !== undefined) init.keepalive = opts.keepalive;
      res = await this.fetchImpl(url, init);
    } catch (cause) {
      throw new OwNetworkError(`OnlyWorlds request failed: ${method} ${path}`, cause);
    }

    if (opts.onEtag) {
      opts.onEtag(res.headers?.get?.('ETag') ?? null, res.status);
      // A 304 has no body: the caller that asked for the tag reads the status it was handed.
      if (res.status === 304) return null as T;
    }
    if (!res.ok) throw await errorFromResponse(res);
    if (opts.proposable && res.status === 202) throw await proposedFromResponse(res, method, path);
    if (res.status === 204 || opts.allowEmpty) {
      const text = await bodyOf(res, 'text', `OnlyWorlds request failed: ${method} ${path}`);
      return (text ? JSON.parse(text) : null) as T;
    }
    const parsed = await bodyOf(res, 'json', `OnlyWorlds request failed: ${method} ${path}`);
    // Bulk: surface server-side idempotent replay. The header arrives lowercase
    // on the wire (fixture P2b); Headers.get is case-insensitive regardless.
    if (opts.replayAware && parsed && typeof parsed === 'object') {
      (parsed as OwBulkResponse).wasReplay = readReplayHeader(res.headers);
    }
    return parsed as T;
  }
}

// -- Helpers ---------------------------------------------------------------

/**
 * The conditional head poll's state, one per client: the last head read's ETag,
 * exactly as received, sent back as If-None-Match, and the head, cursor and epoch that 200
 * answered, which a 304 hands back. Kept off the client's own methods, which the wire gate
 * holds to routes.
 */
class HeadPollState {
  tag: string | undefined;
  held: { head: number; cursor: string; epoch: number | null } | undefined;

  /** A read of /changes: a 409 `resync_required` drops the tag and the held head, then is thrown as is. */
  async feedRead<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (err) {
      if (err instanceof OwApiError && err.isResyncRequired) {
        this.tag = undefined;
        this.held = undefined;
      }
      throw err;
    }
  }
}

/**
 * Read-only fields the API must never receive on a write.
 *
 * LAW (do not "improve"): this is a BLACKLIST and must never become a
 * whitelist. Namespaced extension fields (atlas_* / shadow_* / x_*) MUST pass
 * through writes untouched — every tool that round-trips its own state through
 * other tools depends on it (e.g. tangle's x_tangle_battle). A whitelist would
 * silently strip them and corrupt cross-tool state. Consumer-review-upheld
 * (2026-07-18, reaffirmed 2026-07-23). A mark is not an extension, whatever its prefix: that is
 * why `x_served_trimmed` is on this list while every other `x_*` key passes untouched.
 *
 * The platform's three marks are here (`known_of`, `hidden`, `x_served_trimmed`; schema-dist's
 * `server_fields.json`, list `marks`): a mark is the platform's word about a copy, never a person's
 * value, so a write leaves it out (the server answers a write that carries `x_served_trimmed` 422,
 * naming the key). The field a mark names (`characters`, `narrator`) stays in the body, and
 * `left_out_seal` goes back as served. `hidden` is the one a create takes (CREATE_FIELDS).
 */
const READ_ONLY_FIELDS = ['world', 'type', 'created_at', 'updated_at', 'change_seq', 'known_of', 'hidden', 'x_served_trimmed'] as const;

/**
 * The one mark a create takes, kept by `sanitizePayload(payload, true)`: `hidden: true` on a create
 * (create, upsert, bulk) makes the element hidden from its first moment; an update (patch, a PUT
 * that replaces, propose) ignores it, so patch and propose leave it out.
 */
const CREATE_FIELDS: readonly string[] = ['hidden'];

/**
 * The world's own read-only keys, stripped by patchWorld on top of READ_ONLY_FIELDS: the public
 * page's two (set on the world page), `public_read` (the same 422, the server's recipe) and
 * `agent_narrator_rule` (the owner's switch on the world page; a 422 naming it, measured on
 * staging 2026-10-22), and `agent_writes_proposed` (the owner's switch on the world page,
 * readOnly in the server's `World`), `origin` (served on GET, an unknown key on PATCH, a 422;
 * it is written as the plain keys `source` and `producer`, which pass) and `id` (readOnly in the server's
 * `World`, and not a key PATCH takes: the same 422). `owner_character` is accepted by the server and
 * left in. The extension keys (`x_*`, `atlas_*`, `shadow_*`) pass, as on an element write. Kept
 * apart so an element write never loses a field of these names.
 */
// `counts` rides only a keyless GET /world and is an unknown key to PATCH.
const WORLD_READ_ONLY_FIELDS = ['id', 'slug', 'public_page', 'public_read', 'agent_narrator_rule', 'agent_writes_proposed', 'origin', 'counts', 'came_in'] as const;

/** An element type in a path: a lower-case word. */
const PATH_TYPE = /^[a-z][a-z0-9_]*$/;
/** Any other value in a path (an id, a link field): one segment, no slash, no escape, no dot first. */
const PATH_VALUE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/**
 * One caller value as one path segment, or a TypeError before anything is sent. The server decodes an escaped
 * slash before it routes (`/character/<id>%2Fhidden` reaches the hide route), so escaping alone cannot
 * keep a value in its segment: a value that is not one segment is refused, and what passes is escaped too.
 */
function seg(name: string, value: unknown): string {
  const ok = typeof value === 'string' && (name === 'type' ? PATH_TYPE : PATH_VALUE).test(value);
  if (!ok) throw new TypeError(`${name} ${JSON.stringify(value)} is not one path segment. Nothing was sent.`);
  return encodeURIComponent(value as string);
}

/** The proposals of one element: /{type}/{id}/proposals. */
function proposalsPath(type: string, id: string): string {
  return `/${seg('type', type)}/${seg('id', id)}/proposals`;
}

/**
 * A 202 on a write that may become a proposal: an OwProposedError carrying the row.
 * A 202 whose body holds no proposal is an OwApiError with status 202 and the body as `detail`:
 * the client never hands back a body that is not the element, and never makes up a proposal.
 * A 202 whose body is lost while it is read throws `OwNetworkError` (since 4.264.1), as any other
 * answer's does: the server may have made the proposal, so the caller looks again rather than read
 * "no proposal" into a body it never saw.
 */
async function proposedFromResponse(res: Response, method: string, path: string): Promise<OwApiError> {
  const body = jsonOrNull(await bodyOf(res, 'text', `OnlyWorlds request failed: ${method} ${path}`));
  const proposal = body && typeof body === 'object' ? (body as { proposal?: unknown }).proposal : undefined;
  if (!proposal || typeof proposal !== 'object') {
    return new OwApiError(202, null, `${method} ${path} answered 202 without a proposal: the write was not applied, and the answer is not an element`, null, body);
  }
  return new OwProposedError(202, null,
    `${method} ${path} became a proposal (202): this world takes an AI seat's writes as proposals, so the element did not change. err.proposal is the row; the owner or a co-builder accepts or declines it.`,
    null, body);
}

/**
 * Strip fields the API rejects on write. WIRE-CORRECTED (fixtures P3a/P3b/P6):
 * beyond `world` (world identity comes from the key), the server 422s on
 * created_at / type / change_seq. Round-tripped read bodies carry all five, so
 * stripping (rather than throwing) keeps a read body directly writable.
 * `known_of` is an unknown field to the server's write path (a 422) and
 * is stripped too; a body where it is `true` never gets here (refuseKnownOf).
 */
/** The deepest request body the server's reader takes, its top counted as 1 (it answers 422 past it). */
const BODY_MAX_DEPTH = 256;

/**
 * A request body as the JSON text sent, or a TypeError before anything is sent, in the Python
 * package's words, for the two bodies the server cannot read as written:
 *
 * - nested more than `BODY_MAX_DEPTH` (256) deep, counted in the text itself (an object or array at
 *   the top is depth 1): the server's reader of a body takes no more and answers 422. A body too deep for
 *   `JSON.stringify` to walk is the same refusal. What the server stores is held to 16 levels (since 2026-12-21; the folder reader's 200 is the standard's),
 *   counted from the level a value is stored at (an element, inside a `bulk` item too), and the server
 *   refuses past that by name: so no value the server would store is refused here.
 * - a non-finite number (NaN, either infinity) anywhere in it, named with its place. `JSON.stringify`
 *   writes one as `null`, and a `null` clears the field without a word.
 *
 * A body with both is refused for its depth. Read after each value's `toJSON`, as it is sent.
 */
function encodeBody(body: unknown): string {
  const tooDeep = (): TypeError =>
    new TypeError(`a request body is nested more than ${BODY_MAX_DEPTH} deep (an object or list at the top is depth 1), past what onlyworlds.com reads. Nothing was sent.`);
  const places = new WeakMap<object, string>();
  let nonFinite: string | undefined;
  function replacer(this: unknown, key: string, value: unknown): unknown {
    const holder = this as object;
    const at = places.get(holder);
    const place = at === undefined ? '' : Array.isArray(holder) ? `${at}[${key}]` : at === '' ? key : `${at}.${key}`;
    if (typeof value === 'number' && !Number.isFinite(value)) {
      nonFinite ??= `${String(value)} at ${place === '' ? 'the top' : place}`;
    } else if (value !== null && typeof value === 'object') {
      places.set(value, place);
    }
    return value;
  }
  let text: string;
  try {
    text = JSON.stringify(body, replacer);
  } catch (err) {
    // A RangeError is JSON.stringify's own stack running out on a deep value, or a text too long
    // for a string: the depth, counted with a stack of our own, says which.
    if (err instanceof RangeError && valueTooDeep(body)) throw tooDeep();
    throw err;
  }
  if (textTooDeep(text, BODY_MAX_DEPTH)) throw tooDeep();
  if (nonFinite !== undefined) {
    throw new TypeError(`a request body holds ${nonFinite}, which JSON cannot carry: send a finite number, or null to clear the field. Nothing was sent.`);
  }
  return text;
}

/** Whether a value holds objects or arrays more than `BODY_MAX_DEPTH` deep, walked with its own stack; it stops past the line, so a cycle ends too. */
function valueTooDeep(value: unknown): boolean {
  const stack: Array<[unknown, number]> = [[value, 0]];
  while (stack.length > 0) {
    const [v, parent] = stack.pop()!;
    if (v === null || typeof v !== 'object') continue;
    const depth = parent + 1;
    if (depth > BODY_MAX_DEPTH) return true;
    for (const child of Object.values(v)) stack.push([child, depth]);
  }
  return false;
}

/** A copy of `payload` without READ_ONLY_FIELDS; `create` keeps the fields a create takes (CREATE_FIELDS: `hidden`). */
function sanitizePayload<T extends Record<string, unknown>>(payload: T, create = false): Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return payload;
  const rest: Record<string, unknown> = { ...(payload as Record<string, unknown>) };
  for (const field of READ_ONLY_FIELDS) {
    if (!(create && CREATE_FIELDS.includes(field))) delete rest[field];
  }
  return rest;
}

/**
 * An element write of a known-of stub is a TypeError before
 * anything is sent. A stub's empty fields are not the element's values: stripping the
 * marker and sending the rest would turn the server's 422 into a write that blanks the
 * element (a PUT replaces it whole; a PATCH clears every field it names) for anyone
 * whose key may write it, such as an owner pushing a copy a player made.
 */
/**
 * Refuse, before sending, a value the server would store as something else, as the Python package's
 * `check_kinds` does. The server is lenient by design: it stores `int(value)` for an integer field
 * (`2.5` as `2`, `"7"` as `7`, `true` as `1`) and the text of any other value in a text field (a
 * list as `"['a', 'b']"`, `12` as `"12"`), each with a 200 (measured on production 2026-11-28). So
 * an integer field takes a whole number (never a boolean), a text field a string, each or `null`.
 * A field outside the schema (an extension, an unknown type) is not checked; a link field neither.
 */
function checkKinds(type: string, payload: unknown, where: string): void {
  // The rule is kindFaults' (exported since 4.222.0, so a tool asks the same predicate); this throws its first.
  const [fault] = kindFaults(type, payload);
  if (!fault) return;
  if (fault.kind === 'integer') {
    throw new OwKindError(`${where}: ${type}.${fault.field} is an integer field; ${shownValue(fault.value)} would be stored as another value. Nothing was sent.`, type, fault);
  }
  throw new OwKindError(`${where}: ${type}.${fault.field} is a text field; ${shownValue(fault.value)} is not a string. Nothing was sent.`, type, fault);
}

/**
 * An answer's body, as JSON or as text (since 4.223.1): a connection lost while the body streams in,
 * or a signal aborted then, throws `OwNetworkError` with the cause in `cause2`, as a request that never
 * reached the server does, never fetch's own TypeError. A body that is not JSON still throws its SyntaxError.
 */
async function bodyOf(res: Response, how: 'json' | 'text', what: string): Promise<any> {
  try {
    return how === 'json' ? await res.json() : await res.text();
  } catch (cause) {
    if (cause instanceof SyntaxError) throw cause;
    throw new OwNetworkError(`${what}; the answer was lost while it was read`, cause);
  }
}

/** A value as a refusal names it: as JSON writes it, but a number that is not finite by its own name (`NaN`, `Infinity`), never the `null` JSON would write in its place. */
function shownValue(value: unknown): string {
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  return JSON.stringify(value) ?? String(value);
}

/**
 * One conditional list read (4.221.0): the page with its tag, or `{ unchanged: true }` on the server's 304.
 * A module function, not a method, so the client's method set stays its public calls.
 */
async function taggedList<T extends object>(
  name: string, path: string, tag: string | undefined,
  send: (onEtag: (etag: string | null, status: number) => void) => Promise<unknown>,
): Promise<(T & OwListTagged) | OwListUnchanged> {
  if (tag !== undefined && (typeof tag !== 'string' || tag === '')) {
    throw new TypeError(`${name}: ifNoneMatch is the etag of an earlier read, a non-empty string; got ${typeof tag === 'string' ? '""' : typeof tag}. Nothing was sent.`);
  }
  const seen: { status: number; etag: string | null } = { status: 0, etag: null };
  const page = await send((etag, status) => { seen.etag = etag; seen.status = status; }) as T | null;
  if (seen.status === 304) {
    if (tag === undefined) {
      throw new OwApiError(304, null, `GET ${path} answered 304 Not Modified to a read that sent no If-None-Match: there is no list to return`, null, null);
    }
    return { unchanged: true, etag: seen.etag ?? tag };
  }
  return { ...(page as T), etag: seen.etag, unchanged: false };
}

function refuseKnownOf(payload: unknown, where: string): void {
  if (payload && typeof payload === 'object' && (payload as Record<string, unknown>).known_of === true) {
    throw new TypeError(
      `${where}: this body is a known-of stub (known_of: true), not the element: its empty fields are not its values, ` +
      'and writing it would blank them. Write from a whole copy, or send only the fields you mean to change.',
    );
  }
}

/**
 * End a sign-in session (DELETE {auth}/auth/session). allauth answers 401 once it has signed
 * out (seen on production, 2026-10-17), so the answer is never read, and a failure here never
 * turns a sign-in into a refusal.
 */
async function endAuthSession(fetchImpl: typeof globalThis.fetch, auth: string, session: string): Promise<void> {
  // Five seconds at most: the token is already minted, and a DELETE hanging on a
  // bad network must not hold the sign-in.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 5000);
  try {
    await fetchImpl(`${auth}/auth/session`, { method: 'DELETE', headers: { 'X-Session-Token': session }, signal: abort.signal });
  } catch {
    // Swallowed on purpose.
  } finally {
    clearTimeout(timer);
  }
}

/** A body as JSON, or null when it is empty or not JSON (allauth can answer with an HTML page). */
async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return jsonOrNull(await res.text());
  } catch {
    return null;
  }
}

/** A text as JSON, or null when it is empty or not JSON. */
function jsonOrNull(text: string): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** Case-insensitive read of the (lowercase-on-wire) Idempotent-Replay header. */
function readReplayHeader(headers: Headers): boolean {
  const v = headers.get('Idempotent-Replay');
  return v != null && v.toLowerCase() === 'true';
}

/**
 * Mint an RFC 9562 UUIDv7: 48-bit Unix milliseconds, version 7, variant 10,
 * 74 random bits. Ids THIS client mints a millisecond or more apart sort by
 * creation (while the clock does not step backwards); within one millisecond the
 * order is random. Worlds also hold v4 ids and legacy v1-server ids (`06x...`,
 * which carry nibble 7 too but are seconds-first), so never order elements by id:
 * use created_at for creation order (change_seq is last-write order). v7 is a DEFAULT, never a
 * requirement -- caller-supplied v4 ids stay valid forever (ruling,
 * 2026-09-28; the server mints v7 server-side too, layout per the server's core/ids.py).
 */
function mintUuid(now: number = Date.now()): string {
  const c: Crypto | undefined = (globalThis as { crypto?: Crypto }).crypto;
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  // 48-bit big-endian ms. The two high bytes by division: bitwise ops truncate to 32 bits.
  // Floor once so every byte agrees on the same integer (a fractional or pre-1970 mocked
  // clock would otherwise floor the high bytes and truncate the low ones).
  const ms = Math.floor(now);
  bytes[0] = Math.floor(ms / 2 ** 40) & 0xff;
  bytes[1] = Math.floor(ms / 2 ** 32) & 0xff;
  bytes[2] = (ms >>> 24) & 0xff;
  bytes[3] = (ms >>> 16) & 0xff;
  bytes[4] = (ms >>> 8) & 0xff;
  bytes[5] = ms & 0xff;
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // version 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex: string[] = [];
  for (let i = 0; i < 256; i++) hex.push((i + 0x100).toString(16).slice(1));
  return (
    hex[bytes[0]] + hex[bytes[1]] + hex[bytes[2]] + hex[bytes[3]] + '-' +
    hex[bytes[4]] + hex[bytes[5]] + '-' +
    hex[bytes[6]] + hex[bytes[7]] + '-' +
    hex[bytes[8]] + hex[bytes[9]] + '-' +
    hex[bytes[10]] + hex[bytes[11]] + hex[bytes[12]] + hex[bytes[13]] + hex[bytes[14]] + hex[bytes[15]]
  );
}

/**
 * Every extension a file on an element may end in, to the kind it gives, as onlyworlds.com reads
 * a name: `.yml`, `.markdown` and `.jpeg` included. A file picker's accept list is
 * `Object.keys(FILE_EXTENSIONS).map((e) => '.' + e)`.
 */
export const FILE_EXTENSIONS: Readonly<Record<string, OwFileKind>> = Object.freeze({
  pdf: 'pdf', txt: 'txt', md: 'md', markdown: 'md', json: 'json',
  csv: 'csv', yaml: 'yaml', yml: 'yaml', toml: 'toml', zip: 'zip',
  png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp', avif: 'avif',
});

/**
 * The kind a file name's extension gives, read as the server reads it: the last path part, then
 * what follows its last dot, which must have something before it. `undefined` when there is
 * none or the server takes no file with it (uploadFile then refuses before any request).
 */
export function fileKindOf(name: string): OwFileKind | undefined {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot + 1).trim().toLowerCase() : '';
  return Object.prototype.hasOwnProperty.call(FILE_EXTENSIONS, ext) ? FILE_EXTENSIONS[ext] : undefined;
}

/** fileKindOf, or a TypeError naming the extensions the server takes. */
function requireFileKind(name: string): OwFileKind {
  const kind = fileKindOf(name);
  if (!kind) {
    const base = name.split(/[\\/]/).pop() ?? '';
    const allowed = Object.keys(FILE_EXTENSIONS).map((e) => `.${e}`).join(' ');
    throw new TypeError(`Cannot tell the kind of "${base}" from its name: a file on an element must end in one of ${allowed} (or pass opts.kind)`);
  }
  return kind;
}

/** A File's own name, else undefined. */
function fileNameOf(file: unknown): string | undefined {
  if (typeof Blob === 'undefined' || !(file instanceof Blob)) return undefined;
  const name = (file as { name?: unknown }).name;
  return typeof name === 'string' && name !== '' ? name : undefined;
}

type XhrConstructor = new () => XMLHttpRequest;

/**
 * POST the bytes with XMLHttpRequest, reporting upload progress (fetch cannot). Resolves with
 * a Response-shaped answer for errorFromResponse and the caller; a request that never got an
 * answer rejects with OwNetworkError. The last call to onProgress is always (total, total) on
 * a successful send.
 */
function xhrUpload(
  XHR: XhrConstructor,
  url: string,
  headers: Record<string, string>,
  body: Blob | ArrayBuffer | ArrayBufferView,
  total: number,
  onProgress: (loaded: number, total: number) => void,
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    const xhr = new XHR();
    let last = -1;
    const report = (loaded: number) => {
      last = loaded;
      onProgress(loaded, total);
    };
    const fail = (why: string) => () =>
      reject(new OwNetworkError(`OnlyWorlds file upload failed: POST ${url}`, new Error(why)));
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    if (xhr.upload) xhr.upload.onprogress = (e: ProgressEvent) => report(Math.min(e.loaded, total));
    xhr.onerror = fail('network error');
    xhr.onabort = fail('aborted');
    xhr.ontimeout = fail('timed out');
    xhr.onload = () => {
      const status = xhr.status;
      if (!status) {
        fail('no answer')();
        return;
      }
      const ok = status >= 200 && status < 300;
      if (ok && last !== total) report(total);
      const text = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      resolve({
        ok,
        status,
        headers: { get: (n: string) => xhr.getResponseHeader(n) },
        text: async () => text,
        json: async () => JSON.parse(text),
      } as unknown as Response);
    };
    xhr.send(body as XMLHttpRequestBodyInit);
  });
}

/** An image's object key: the key as given, or the path of a full image_url without its leading slash. */
function objectKey(keyOrUrl: string): string {
  if (!/^https?:\/\//i.test(keyOrUrl)) return keyOrUrl;
  return decodeURIComponent(new URL(keyOrUrl).pathname.replace(/^\/+/, ''));
}

/** Every top-level key `list()` reads; a plain-JS caller's unknown key is refused by name, never dropped (W11, 2026-10-22). */
const LIST_PARAM_KEYS: readonly (keyof ListParams)[] = ['limit', 'cursor', 'ids', 'createdBy', 'expand', 'fields', 'filter', 'viewAs', 'signal'];
const BACKLINKS_KEYS: readonly (keyof OwBacklinksQuery)[] = ['sourceType', 'field', 'fields', 'limit', 'cursor', 'viewAs', 'signal'];

/** A caller's AbortSignal as request()'s option, or nothing when none was given. */
function withSignal(signal: AbortSignal | undefined): { signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}
/** listAll's: list()'s without `cursor`, which the walk sets itself. */
const LIST_ALL_PARAM_KEYS: readonly (keyof ListParams)[] = LIST_PARAM_KEYS.filter(k => k !== 'cursor');
const LIST_FILTER_HINT = 'A wire filter (name, name__icontains, supertype, subtype, characters, a single link, a Pin\'s element) goes under filter: { ... }.';

/** Every key `request()` reads; the escape hatch refuses any other like the typed methods (4.64.0). */
const REQUEST_OPTION_KEYS = [
  'query', 'body', 'idempotencyKey', 'auth', 'allowEmpty', 'replayAware', 'write', 'elementWrite',
  'proposable', 'ifMatch', 'ifNoneMatch', 'onEtag', 'signal', 'keepalive', 'worldRead',
  'accountToken',
] as const;

/** The account routes: /account and everything under it, which an account token sends with or without `world`. */
const ACCOUNT_ROUTE = /^\/account(?:[/?]|$)/;

/**
 * Refuse an options object's unknown key before anything is sent. TypeScript refuses it at compile
 * time; a plain-JavaScript caller had nothing until 4.51.0, and a dropped key turned a filter into the
 * whole list (99 Characters deleted on a test world, 2026-10-22), would turn `atomic` off, drop an
 * `idempotencyKey`, or widen a draught's `mode`. Only own enumerable keys are read.
 */
function only(method: string, obj: object | undefined, keys: readonly string[], hint = ''): void {
  const k = unknownKey(obj, keys);
  if (k !== undefined) {
    throw new TypeError(`${method}: unknown parameter '${k}'. ${hint ? hint + ' ' : ''}The keys are ${keys.join(', ')}. Nothing was sent.`);
  }
}

/** Every key `OwClientConfig` declares; the constructor refuses any other by name. A new option joins this list in the same commit. */
const CLIENT_CONFIG_KEYS = ['apiKey', 'apiPin', 'baseUrl', 'pageSize', 'changesPageSize', 'fetch', 'agent', 'client', 'world'] as const;

/** `world`, checked at construction: a non-empty string, on a client with an account token or no key. */
function worldOf(value: unknown, keyKind: OwKeyKind): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`OwV2Client: world is a world's id, a non-empty string; got ${JSON.stringify(value) ?? String(value)}. With it, an account token or no key reads that world through list, listAll, get, search, getWorld, draught and backlinks.`);
  }
  if (keyKind !== 'account' && keyKind !== 'none') {
    throw new TypeError('OwV2Client: a world key reads its own world; `world` is for an account token or no key, which read the world it names through list, listAll, get, search, getWorld, draught and backlinks.');
  }
  return value;
}

/** The server's rule for X-OW-Client, exact here: the server trims and stores null for anything else, this package refuses it. */
const CLIENT_NAME_RULE = /^[a-z0-9-]{1,32}$/;
const DEFAULT_CLIENT_NAME = 'sdk';

function clientNameOf(value: unknown): string {
  if (value === undefined) return DEFAULT_CLIENT_NAME;
  if (typeof value !== 'string' || !CLIENT_NAME_RULE.test(value)) {
    throw new TypeError(`OwV2Client: client must be lower case letters, digits and hyphens, 1 to 32 characters ([a-z0-9-]{1,32}), such as 'atlas'; got ${JSON.stringify(value) ?? String(value)}. It is sent as X-OW-Client on writes; leave it out for '${DEFAULT_CLIENT_NAME}'.`);
  }
  return value;
}

// An empty value is dropped, except for the keys in `keepEmpty`: a list filter's empty value is a
// filter of its own on the server (`supertype=` lists the elements with none, `characters=` a Message to
// everyone, a single link's the elements linking to nothing), so dropping it listed every element.
function buildQuery(params: Record<string, string | number | boolean | undefined>, keepEmpty?: ReadonlySet<string>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && (v !== '' || keepEmpty?.has(k))) q.set(k, String(v));
  }
  return q.toString();
}

// parseErrorEnvelope re-exported for consumers hand-parsing stored envelopes; the
// error surface discoverable to consumers reading the client.
export { parseErrorEnvelope };
