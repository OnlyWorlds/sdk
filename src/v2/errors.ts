/**
 * The server's v2 engine absorbed from an earlier v2 client (ow-v2-client v0.9.0),
 * wire-corrected against live staging fixtures 2026-07-18.
 *
 * The server's error envelope handling. The error contract is part of the contract:
 * envelopes carry a machine `code` and a `doc_url` fragment anchored at
 * docs.onlyworlds.com/api/errors -- surface both, always. The live wire
 * envelope also carries `type` and `param` (fixtures P4a/P2c); both are
 * surfaced on the thrown error.
 */

import type { OwAiRefusal, OwFieldsRefusal, OwProposal, OwProposalConflict, OwResyncReason } from './types';
import { refuseUnknownOptions } from '../options';

/**
 * Auth codes are distinguishable by design; client recovery UX differs per code.
 * `world_gone` is RESERVED: the server's spec promises it but the server never emits it (a deleted
 * world's keys go with it, so the key reads as unknown: 401 `invalid_credentials`). Kept so
 * the client is ready if the server ever remembers deleted worlds' key hashes.
 */
export type OwAuthErrorCode = 'invalid_credentials' | 'key_revoked' | 'world_gone';

export class OwApiError extends Error {
  readonly status: number;
  /** Machine error code from the server's envelope, e.g. 'invalid_credentials'. */
  readonly code: string | null;
  /** Error family from the envelope, e.g. 'invalid_request', 'not_found'. */
  readonly type: string | null;
  /** Offending field/param named by the envelope (a 422/400's field; `API-Pin` on a 401 PIN refusal), else null. */
  readonly param: string | null;
  /** Documentation link from the envelope -- show it to users/logs verbatim. */
  readonly docUrl: string | null;
  /** Raw parsed envelope (or body text when the body wasn't JSON). */
  readonly detail: unknown;
  /**
   * Seconds to wait before retrying, from the `Retry-After` header (a delay in
   * seconds or an HTTP date), else null. The server sends it on 503 `server_busy`
   * (admission control) and 429 `rate_limited`. This client never retries
   * on its own; the value is here so callers can back off politely.
   * Readable in browsers too: the server exposes `Retry-After` over CORS and its
   * admission gate's 503 carries CORS headers (server change `4949406`, 2026-09-28).
   */
  readonly retryAfter: number | null;

  constructor(
    status: number,
    code: string | null,
    message: string,
    docUrl: string | null,
    detail: unknown,
    type: string | null = null,
    param: string | null = null,
    retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'OwApiError';
    this.status = status;
    this.code = code;
    this.type = type;
    this.param = param;
    this.docUrl = docUrl;
    this.detail = detail;
    this.retryAfter = retryAfter;
  }

  get isAuthError(): boolean {
    return this.code === 'invalid_credentials' || this.code === 'key_revoked' || this.code === 'world_gone';
  }

  /**
   * The host in front of onlyworlds.com refused the request before the API saw it: a 403 whose body is an HTML
   * page titled "Blocked", not the API's JSON envelope. Nothing was written. The host refuses text that holds a
   * shell command such as `python -m`, `python -c`, `perl -e`, or `curl` or `wget` with an address right after
   * a backtick, a semicolon or a pipe; such a command passes in a fenced code block whose first line names a
   * language, or with none of the three directly before it. `code` is null (it is no API code) and `detail` keeps the page.
   * In a browser on another origin this never fires: the host sends the page without CORS headers, so the browser
   * hides it and `fetch` throws a network error before any status reaches the client (measured 2026-11-17).
   */
  get isHostBlocked(): boolean {
    return isHostBlockedPage(this.status, this.detail);
  }

  /** 422s/400s name the offending param/field -- typos error loudly platform-wide. */
  get isValidationError(): boolean {
    return this.status === 422 || this.status === 400;
  }

  /**
   * Same Idempotency-Key replayed with a different payload (409 `idempotency_error`).
   * Through 4.2.0 this was true for ANY 409, which misread an id conflict as a key
   * conflict: the server also answers 409 `id_conflict` (see isIdConflict).
   */
  get isIdempotencyConflict(): boolean {
    return this.status === 409 && this.code === 'idempotency_error';
  }

  /**
   * A request with this Idempotency-Key is still running (409 `idempotency_in_flight`):
   * two sends of one create or bulk overlapped. Nothing was written by this one.
   * Wait `retryAfter` seconds (the server sends 1) and send again with the SAME key and body: once
   * the first has answered, that retry replays its answer. Not a key conflict (see above).
   */
  get isIdempotencyInFlight(): boolean {
    return this.status === 409 && this.code === 'idempotency_in_flight';
  }

  /**
   * The id is already taken (409 `id_conflict`): a create with an id that exists
   * or a PUT whose id belongs to another world. Retrying will not
   * help; the id is the problem. `/bulk` never throws for this: it answers 200 with a
   * per-item slot `{status: 409, error: {code: 'id_conflict'}}` — check the slot.
   */
  get isIdConflict(): boolean {
    return this.status === 409 && this.code === 'id_conflict';
  }

  /**
   * This world deleted the element with this id (409 `id_deleted`), and only the world's owner, a co-builder or
   * whoever deleted it can put it back: a create under its id wrote nothing. Leave the element out, or ask one of
   * them. Never send it again under a new id: that makes a copy of what was deleted. `/bulk` answers it in the
   * item's slot, and an item that links to a refused one is refused with it. A guest, and a member the element was
   * hidden from, reads a 404 instead.
   */
  get isIdDeleted(): boolean {
    return this.status === 409 && this.code === 'id_deleted';
  }

  /**
   * `/changes` refused the cursor (409 `resync_required`): what this key may see changed
   * (a guest's slice moved; an element hidden from a contributor was unhidden; the key's role
   * moved to or from guest or contributor, whose cursors have other shapes). Drop
   * the stored cursor and walk again from the start. What to do with what the local copy holds
   * that the new walk does not name is `resyncReason`'s: `role`, keep it; `view`, drop it.
   * Without a reason (the server's hidden mark off), keep it: a reset never empties a copy (server PR
   * 104, ruled by Titus: sharing is forward-only). Never empty the copy on your own.
   */
  get isResyncRequired(): boolean {
    return this.status === 409 && this.code === 'resync_required';
  }

  /**
   * Why `/changes` refused the cursor, from the 409 `resync_required` envelope's `reason`
   * (only while the server's hidden mark is on): `role` (this key's own role or
   * membership moved: keep what the local copy holds that the new walk does not name; it is
   * out of view now, not gone) or `view` (something left this key's view: a delete, a hide, an
   * unhide, a Character change; drop what the new walk does not name). When both happened
   * since the cursor, the server says `role`. Undefined for any other error, or when the server sends no
   * reason.
   */
  get resyncReason(): OwResyncReason | undefined {
    if (!this.isResyncRequired) return undefined;
    const env = this.detail && typeof this.detail === 'object' ? (this.detail as { error?: unknown }) : undefined;
    const nested = env?.error && typeof env.error === 'object' ? (env.error as { reason?: unknown }) : undefined;
    const reason = nested?.reason;
    return reason === 'role' || reason === 'view' ? reason : undefined;
  }

  /** The server's admission control turned the request away (503 `server_busy`); see retryAfter. */
  get isBusy(): boolean {
    return this.status === 503 && this.code === 'server_busy';
  }

  /**
   * A contributor tried to change, replace, relink or delete an element someone else
   * created (403 `not_author`). Retrying will not help: the element is not theirs, unless it is the
   * Character they play and the owner gave them the right to change it (`OwMe.may_change_character`);
   * that right never covers its delete, which answers this same 403. `/bulk` never throws for this: it answers 200 with a per-item
   * slot `{status: 403, error: {code: 'not_author'}}`. Owners and co-builders never see it.
   */
  get isNotAuthor(): boolean {
    return this.status === 403 && this.code === 'not_author';
  }

  /**
   * A member key tried what only the owner may do: `patchWorld` from a contributor or a guest, or a
   * setting that is the owner's own (`owner_character`, who may read the world) from a co-builder (403 `owner_only`; sharing's publish, republish and revoke answer
   * contributors and guests with the same code). Retrying will not help. The owner's own
   * key never sees it.
   */
  get isOwnerOnly(): boolean {
    return this.status === 403 && this.code === 'owner_only';
  }

  /**
   * A member key sent `viewAs` (403 `view_as_owner_only`): reading as another
   * reader is the owner's, from a key with no member. Retrying will not help. Only while
   * the server's hidden mark is on; until then `viewAs` is an unknown parameter (422).
   */
  get isViewAsOwnerOnly(): boolean {
    return this.status === 403 && this.code === 'view_as_owner_only';
  }

  /**
   * An element write carried `known_of` (422 `known_of_not_writable`, `param` known_of),
   * true or false: the key marks a stub and is never written. Drop it and send only
   * the fields you mean. This client never sends it (`known_of` is stripped, a stub is a
   * TypeError before sending), so it reaches you only through `request()`. `/bulk` never
   * throws for it: the item's slot carries the code, and its siblings apply.
   */
  get isKnownOfNotWritable(): boolean {
    return this.status === 422 && this.code === 'known_of_not_writable';
  }

  /**
   * A `patch` or `editLinks` sent with `ifMatch` found the element moved past that
   * `change_seq` (412 `precondition_failed`): nothing was written and nothing
   * merged. The error is an OwPreconditionFailedError; its `current` is the element as it
   * is now, so no second read is needed.
   */
  get isPreconditionFailed(): boolean {
    return this.status === 412 && this.code === 'precondition_failed';
  }

  /** 404 `not_found`: no such element or route, or a join code that is unknown, used, revoked or expired. */
  get isNotFound(): boolean {
    return this.status === 404 && this.code === 'not_found';
  }

  /**
   * redeemJoin on a table: the picked Character is one a live seat in the
   * world already plays (422 `character_taken`, `param` character). Pick another from a fresh
   * previewJoin, whose `characters` mark each `taken`. The code is not spent.
   */
  get isCharacterTaken(): boolean {
    return this.status === 422 && this.code === 'character_taken';
  }

  /**
   * setMyCharacter, or the member PATCH's `character`: the picked Character is
   * hidden (422 `character_hidden`, `param` character). Unhide it first, or pick another.
   */
  get isCharacterHidden(): boolean {
    return this.status === 422 && this.code === 'character_hidden';
  }

  /**
   * The `character` sent was refused (422 `invalid_request`, `param` character). On redeemJoin
   * at a table: the pick is off the link's list, hidden or deleted since the
   * link was made, or missing, or sent to a table with no list (send `name` instead); one
   * answer for all, so read previewJoin again and pick from its `characters`. The code is not
   * spent. On createWorldLink: a `character` the server refused (not a Character of the world, a
   * hidden one, or any `character` on a table). Never true for another param's 422, nor for
   * `character_taken` (see isCharacterTaken).
   */
  get isCharacterInvalid(): boolean {
    return this.status === 422 && this.code === 'invalid_request' && this.param === 'character';
  }

  /**
   * delete, or reviewNewElement's decline: the Character is one someone plays on the roster, the
   * world's `owner_character` or a live member's, an AI seat's or a player's Character (422
   * `character_played`, `param` id). Nothing was deleted; the message says who plays it, never by
   * email or username. Re-point that member to another Character (the owner's own through
   * patchWorld's `owner_character`, a seat's by the owner on the member PATCH, a person's own
   * through setMyCharacter), or remove the member, then delete. Never true for a malformed id's
   * 422, which carries the same `param`.
   */
  get isCharacterPlayed(): boolean {
    return this.status === 422 && this.code === 'character_played';
  }

  /**
   * redeemJoin: the world already has its 50 live players (422 `world_full`),
   * at any player link, a table's or a link for one's. Nothing is spent; a place frees when the
   * owner removes a player.
   */
  get isWorldFull(): boolean {
    return this.status === 422 && this.code === 'world_full';
  }

  /**
   * Which size limit a write passed, from the envelope's `limit`: a key of the API document's
   * `info.x-ow-limits`, where its number and unit are. Set on a 422 `invalid_request` only, and only for
   * the limits the server names this way: an element's size, its links, its extension fields, and since
   * 2026-12-15 a world's totals (its elements, their text, their links: `world_elements`, `world_bytes`,
   * `world_links`; a world past one can still be read, changed and made smaller). A world full of players
   * (`world_full`), a file too large or a request body too large keep their own codes. An open string:
   * more values may come. Undefined for any other error, or when the server sends none.
   */
  get limit(): string | undefined {
    if (this.status !== 422) return undefined;
    const env = this.detail && typeof this.detail === 'object' ? (this.detail as { error?: unknown }) : undefined;
    const nested = env?.error && typeof env.error === 'object' ? (env.error as { limit?: unknown }) : undefined;
    return typeof nested?.limit === 'string' ? nested.limit : undefined;
  }

  /**
   * The element a refused link names, from the envelope's `target_type` (its type slug) and `target_id`:
   * set on a 400 `invalid_link` only, and only when the server sends both. The server answers alike for an
   * element the world does not hold and one the caller may not link to (hidden from it, or a Collective a
   * guest is not in), so this names the element and never says which. Undefined for any other error.
   */
  get linkTarget(): { type: string; id: string } | undefined {
    if (this.status !== 400 || this.code !== 'invalid_link') return undefined;
    const env = this.detail && typeof this.detail === 'object' ? (this.detail as { error?: unknown }) : undefined;
    const nested = env?.error && typeof env.error === 'object' ? (env.error as { target_type?: unknown; target_id?: unknown }) : undefined;
    return typeof nested?.target_type === 'string' && typeof nested.target_id === 'string'
      ? { type: nested.target_type, id: nested.target_id }
      : undefined;
  }

  /** A write would make the element larger than an element may be (422, `limit` `element_bytes`). Nothing is saved. */
  get isElementTooLarge(): boolean {
    return this.limit === 'element_bytes';
  }

  /** A write would give the element more link ids, across all its link fields, than it may hold (422, `limit` `element_link_ids`). Nothing is saved. */
  get isElementTooManyLinks(): boolean {
    return this.limit === 'element_link_ids';
  }

  /** A write would put an element's or the World's extension fields past their cap (422, `limit` `extensions_bytes`). Nothing is saved. */
  get isExtensionsTooLarge(): boolean {
    return this.limit === 'extensions_bytes';
  }

  /** acceptJoin: the account is already a member of that world (409 `already_member`). The code is not spent. */
  get isAlreadyMember(): boolean {
    return this.status === 409 && this.code === 'already_member';
  }

  /** acceptJoin: the account has no PIN yet, and a member writes with their own (409 `pin_required`). The code is not spent. */
  get isPinRequired(): boolean {
    return this.status === 409 && this.code === 'pin_required';
  }

  /**
   * A daily allowance is used up (429 `quota_exceeded`): the world's image tickets, its file
   * tickets (200 a day), or the account's asks. See retryAfter.
   */
  get isQuotaExceeded(): boolean {
    return this.status === 429 && this.code === 'quota_exceeded';
  }

  /**
   * Over the request budget (429 `too_many_requests`): 300 a minute per key or account token, 60 per
   * address with neither. Wait `retryAfter` seconds. Not a daily allowance (isQuotaExceeded).
   */
  get isRateLimited(): boolean {
    return this.status === 429 && this.code === 'too_many_requests';
  }

  /**
   * A write carried `x_served_trimmed`, the mark the server serves on a body it trimmed for this reader
   * (422 `served_trimmed_not_writable`): the body was read with ids left out. Nothing was written.
   * Drop the mark and send the write again; the server keeps the ids this key cannot see. Keep the
   * same read's `left_out_seal` in it: that keeps a link the copy left out and that was shown since.
   * The typed element writes leave the mark out themselves; this is met on a raw `request`.
   */
  get isServedTrimmedNotWritable(): boolean {
    return this.status === 422 && this.code === 'served_trimmed_not_writable';
  }

  /**
   * createFileTicket / uploadFile: the file is over the 25 MB a file may be (413
   * `file_too_large`, `param` size); the message gives both sizes. Nothing was
   * issued. Not the upload host's 413 `too_large` (bytes past a ticket's `max_bytes`).
   */
  get isFileTooLarge(): boolean {
    return this.status === 413 && this.code === 'file_too_large';
  }

  /**
   * createFileTicket / uploadFile: the world's files have no room for this one (403
   * `files_full`: 250 MB a world); the message gives the world's use, its cap and
   * the file's size. Remove a file, or ask the owner. Nothing was issued.
   */
  get isFilesFull(): boolean {
    return this.status === 403 && this.code === 'files_full';
  }

  /**
   * ask and sort: today's token rating is spent and the call ran on the account's own AI key, which its
   * provider refused (422 `own_key_refused`: a key revoked, wrong or out of credit). Nothing was counted
   * and nothing retried on the platform's key: send the person to the account page to check or replace
   * the key, and do not retry.
   */
  get isOwnKeyRefused(): boolean {
    return this.status === 422 && this.code === 'own_key_refused';
  }

  /** ask: the proxy is switched off, or paused for the day by the server-wide cap (503 `ask_unavailable`). Not counted. */
  get isAskUnavailable(): boolean {
    return this.status === 503 && this.code === 'ask_unavailable';
  }

  /**
   * ai: this use's calls for the day are made (429 `use_ceiling`, param `use`): the use's own daily
   * ceiling per account, not the token rating (isQuotaExceeded). Retry-After runs to midnight UTC.
   */
  get isUseCeiling(): boolean {
    return this.status === 429 && this.code === 'use_ceiling';
  }

  /**
   * ai: another call to this use is running for this account (429 `use_in_flight`, param `use`): a use
   * with a ceiling runs one call at a time. Wait `retryAfter` seconds (a short wait) and send again.
   */
  get isUseInFlight(): boolean {
    return this.status === 429 && this.code === 'use_in_flight';
  }

  /**
   * ai: an AI door token called a use it was not minted for (403 `use_not_granted`, param `use`).
   * Nothing was counted. Mint one that names this use (mintAiToken), or call with an account token.
   */
  get isUseNotGranted(): boolean {
    return this.status === 403 && this.code === 'use_not_granted';
  }

  /**
   * The account token works on some routes only (401 `wrong_audience`): an AI door token on any route
   * but `aiUses()`, its uses and its own revoke, or a hosted MCP client's token anywhere but /mcp.
   */
  get isWrongAudience(): boolean {
    return this.status === 401 && this.code === 'wrong_audience';
  }

  /**
   * ai: the use's model answered, but not in the shape the use promises, and asked again gave no usable
   * answer either (422 `answer_not_parsed`, param `answer`). The provider billed it to the use's own budget,
   * not the token rating; under an idempotency key the same refusal is replayed. Fall back to the tool's
   * own answer, and do not retry.
   */
  get isAnswerNotParsed(): boolean {
    return this.status === 422 && this.code === 'answer_not_parsed';
  }

  /**
   * On a 422 `answer_not_parsed` from a use the server reads itself (`subs-captain`, `lens`): each answer it
   * refused, in order, with its `word`, the provider's `stop_reason` and its `output_tokens`, so an answer
   * cut off at `max_tokens` reads apart from one that finished in the wrong shape. Never the answer's text;
   * a replay under the same idempotency key carries the same list. Undefined for any other error, or when the
   * server sends none; a row not in that shape is left out.
   */
  get refusals(): OwAiRefusal[] | undefined {
    if (!this.isAnswerNotParsed) return undefined;
    const env = this.detail && typeof this.detail === 'object' ? (this.detail as { error?: unknown }) : undefined;
    const nested = env?.error && typeof env.error === 'object' ? (env.error as { refusals?: unknown }) : undefined;
    const list = nested?.refusals;
    if (!Array.isArray(list)) return undefined;
    const rows: OwAiRefusal[] = [];
    for (const r of list) {
      if (!r || typeof r !== 'object') continue;
      const { word, stop_reason, output_tokens } = r as Record<string, unknown>;
      if (typeof word === 'string' && typeof stop_reason === 'string' && Number.isSafeInteger(output_tokens)) {
        rows.push({ word, stop_reason, output_tokens: output_tokens as number });
      }
    }
    return rows;
  }

  /**
   * On a 422 whose `param` is `fields`, when a read's `fields` list named fields its type does not have:
   * every unknown name in the order sent (`unknown_fields`), for each one another element type has, those
   * types (`types_with_field`), and the names this type takes (`allowed_fields`). The server refuses the
   * whole list once, so the list is corrected in one try. Undefined for any other error, or when the server
   * sends no `unknown_fields`; an entry that is not a string is left out.
   */
  get fieldsRefusal(): OwFieldsRefusal | undefined {
    if (this.status !== 422 || this.param !== 'fields') return undefined;
    const env = this.detail && typeof this.detail === 'object' ? (this.detail as { error?: unknown }) : undefined;
    const nested = env?.error && typeof env.error === 'object' ? (env.error as Record<string, unknown>) : undefined;
    if (!nested || !Array.isArray(nested.unknown_fields)) return undefined;
    const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
    const types_with_field: Record<string, string[]> = {};
    const held = nested.types_with_field;
    if (held && typeof held === 'object' && !Array.isArray(held)) {
      for (const [name, types] of Object.entries(held as Record<string, unknown>)) {
        if (Array.isArray(types)) types_with_field[name] = strings(types);
      }
    }
    return {
      unknown_fields: strings(nested.unknown_fields),
      types_with_field,
      allowed_fields: strings(nested.allowed_fields),
    };
  }

  /** ask: the model gave no answer (502 `ask_failed`). Not counted; try again in a moment. */
  get isAskFailed(): boolean {
    return this.status === 502 && this.code === 'ask_failed';
  }

  /**
   * patch, upsert or editLinks became a proposal (202): the world takes an AI seat's
   * writes as proposals (`agent_writes_proposed`), so the element did not change. The error is an
   * OwProposedError; its `proposal` is the row a keeper accepts or declines. Not a failure to retry:
   * the write is waiting for a person.
   */
  get isProposed(): boolean {
    return this.status === 202 && this instanceof OwProposedError;
  }

  /**
   * propose named a field the proposer's own view of the element does not hold (422
   * `field_not_visible`, `param` names it): the element reaches this key only as a
   * stub (known_of), and a proposal changes only what its proposer can read.
   */
  get isFieldNotVisible(): boolean {
    return this.status === 422 && this.code === 'field_not_visible';
  }

  /**
   * propose: this proposer already has 5 open proposals on the element, or 50 in the world (422
   * `too_many_open`). Wait for a keeper to decide, or withdraw one; a lapsed proposal
   * no longer counts.
   */
  get isTooManyOpen(): boolean {
    return this.status === 422 && this.code === 'too_many_open';
  }

  /**
   * acceptProposal found a proposed field moved since the proposal was made (409
   * `stale_proposal`). Nothing was written and the proposal stays open. The error is an
   * OwStaleProposalError: `conflicts` lists each moved field with its `base` and `current` values,
   * and `current` is the element as it is now. A change to a field the proposal does not name
   * does not count. The proposer proposes again on the current text.
   */
  get isStaleProposal(): boolean {
    return this.status === 409 && this.code === 'stale_proposal';
  }

  /**
   * While the world takes AI seats' writes as proposals, an AI seat's key tried
   * what it may not: delete an element it did not create, or accept or decline a proposal (403
   * `proposed_only`). On any world, reviewNewElement by the member the mark names is the same 403.
   * Retrying will not help; a person decides.
   */
  get isProposedOnly(): boolean {
    return this.status === 403 && this.code === 'proposed_only';
  }

  /**
   * acceptProposal or declineProposal on the key's own proposal (403 `own_proposal`):
   * another keeper (the owner or a co-builder) decides it. Retrying will not help.
   */
  get isOwnProposal(): boolean {
    return this.status === 403 && this.code === 'own_proposal';
  }

  /**
   * reviewNewElement on an element that carries no `x_review_proposed` mark (422 `not_proposed`):
   * nothing to settle. Someone settled it already, or it was never written as proposed.
   */
  get isNotProposed(): boolean {
    return this.status === 422 && this.code === 'not_proposed';
  }

  /**
   * A write from a key below co-builder (a contributor's or a guest's, a person's or an AI seat's) set an
   * `x_review_proposed` or `x_review_checked` mark whose `by` is not the writer's own membership id
   * (403 `review_by_another`, `param` the mark; nothing written). Send your own membership id as `by`, or
   * the mark exactly as the element holds it. A Character's id is refused too. Retrying will not help.
   */
  get isReviewByAnother(): boolean {
    return this.status === 403 && this.code === 'review_by_another';
  }
}

/**
 * 412 `precondition_failed`: the element changed since the `change_seq` sent as
 * `ifMatch`. `current` is the element as it is now, as this key sees it (the server sends it beside
 * the error envelope; null if a response ever lacks it). The check is per element and the
 * server never merges: compare the copy you edited from with `current`; when the fields you
 * changed are not the ones that moved, re-send with `ifMatch: current.change_seq`; when the
 * same field moved on both sides, ask the user which to keep.
 */
export class OwPreconditionFailedError extends OwApiError {
  readonly current: Record<string, unknown> | null;

  constructor(
    status: number,
    code: string | null,
    message: string,
    docUrl: string | null,
    detail: unknown,
    type: string | null = null,
    param: string | null = null,
    retryAfter: number | null = null,
  ) {
    super(status, code, message, docUrl, detail, type, param, retryAfter);
    this.name = 'OwPreconditionFailedError';
    const cur = detail && typeof detail === 'object' ? (detail as { current?: unknown }).current : undefined;
    this.current = cur && typeof cur === 'object' ? (cur as Record<string, unknown>) : null;
  }
}

/**
 * 409 `stale_proposal`: acceptProposal found a proposed field moved since the
 * proposal was made. The server sends `conflicts` (one `{field, base, current}` per moved field) and
 * `current` (the element as it is now) beside the error envelope; `conflicts` is empty and
 * `current` null if a response ever lacks them. Nothing was written and the proposal stays open.
 */
export class OwStaleProposalError extends OwApiError {
  readonly conflicts: OwProposalConflict[];
  readonly current: Record<string, unknown> | null;

  constructor(
    status: number,
    code: string | null,
    message: string,
    docUrl: string | null,
    detail: unknown,
    type: string | null = null,
    param: string | null = null,
    retryAfter: number | null = null,
  ) {
    super(status, code, message, docUrl, detail, type, param, retryAfter);
    this.name = 'OwStaleProposalError';
    const body = detail && typeof detail === 'object' ? (detail as { conflicts?: unknown; current?: unknown }) : {};
    this.conflicts = Array.isArray(body.conflicts)
      ? body.conflicts.filter((c): c is OwProposalConflict => !!c && typeof c === 'object' && typeof (c as { field?: unknown }).field === 'string')
      : [];
    this.current = body.current && typeof body.current === 'object' ? (body.current as Record<string, unknown>) : null;
  }
}

/**
 * 202 on patch, upsert or editLinks: the world takes an AI seat's writes as
 * proposals (`agent_writes_proposed`, set by its owner), so the write became a proposal and the
 * element did not change. The answer is `{proposal}`, never an element, so this client throws
 * rather than hand it back as one. `proposal` is the row; a keeper (the owner or a co-builder)
 * accepts or declines it, and the proposer may withdraw it. `status` is 202 and `code` null: it
 * is not the server's error envelope. A /bulk item never throws for it: its slot says `status: 202`
 * and carries `proposal`. The arguments are OwPreconditionFailedError's; `proposal` is read from
 * `detail` (the 202's body), and the client builds one only from a body that holds a proposal.
 */
export class OwProposedError extends OwApiError {
  readonly proposal: OwProposal;

  constructor(
    status: number,
    code: string | null,
    message: string,
    docUrl: string | null,
    detail: unknown,
    type: string | null = null,
    param: string | null = null,
    retryAfter: number | null = null,
  ) {
    super(status, code, message, docUrl, detail, type, param, retryAfter);
    this.name = 'OwProposedError';
    const p = detail && typeof detail === 'object' ? (detail as { proposal?: unknown }).proposal : undefined;
    this.proposal = p as OwProposal;
  }
}

/** Network-level failure (fetch rejected) -- no envelope to parse. */
export class OwNetworkError extends Error {
  readonly cause2: unknown;
  constructor(message: string, cause: unknown) {
    super(message);
    this.name = 'OwNetworkError';
    this.cause2 = cause;
  }
}

/**
 * Why `signInWithPassword` refused:
 * - `invalid_credentials`: the server does not know that email (or username) with that password.
 * - `email_unverified`: the account's email address is not confirmed yet; the link is in the
 *   mail onlyworlds.com sent when the account was made.
 * - `rate_limited`: too many sign-ins (a 429), or too many failed ones for this account
 *   (`too_many_login_attempts`); wait `retryAfter` seconds when it is set.
 * - `offline`: the request never reached the server.
 * - `mint_failed`: the password was right, but the server made no token; the session was still ended.
 * - `failed`: any other refusal; the message is the server's when it gave one.
 *
 * And why `completeSignIn` refused: `state_mismatch` (the return is not the sign-in started here),
 * `cancelled` (the person pressed Cancel on onlyworlds.com; since 4.213.0, with `resume` set),
 * `invalid_grant`, `rate_limited`, `offline`, `failed`.
 */
export type OwSignInReason =
  | 'invalid_credentials'
  | 'invalid_grant'
  | 'state_mismatch'
  | 'cancelled'
  | 'email_unverified'
  | 'rate_limited'
  | 'offline'
  | 'mint_failed'
  | 'failed';

/**
 * A refused `signInWithPassword` or `completeSignIn`. `reason` is what to tell the user; `status` and `code` are
 * the server's answer when there was one (`code`: the server's error code, e.g. `email_password_mismatch`).
 * The password is never in the message or in any property.
 */
export class OwSignInError extends Error {
  readonly reason: OwSignInReason;
  /** The HTTP status of the refusing answer; absent when nothing came back (`offline`). */
  readonly status?: number;
  /** The server's error code, when its answer carried one. */
  readonly code?: string;
  /** The field the server's answer named, when it named one: `ai_uses` or `ai_lifetime_minutes` on a 422 that
   *  refused the AI door token asked in the exchange (the code is spent either way). */
  readonly param?: string;
  /** Seconds to wait before trying again, from `Retry-After` (on a 429). */
  readonly retryAfter?: number;
  /** On every refusal from `completeSignIn`: the `resume` given to `signInWithOnlyWorlds` (read from the pending
   *  record, which a refused return with another state leaves in place), or null when none is pending or none
   *  was given, so the tool can put the person back where they were. Since 4.213.0 for `cancelled` and a
   *  return's own `error`; since 4.214.0 for every refusal. Absent on `signInWithPassword`'s. */
  readonly resume?: unknown;

  constructor(
    reason: OwSignInReason,
    message: string,
    opts: { status?: number; code?: string; param?: string; retryAfter?: number; resume?: unknown } = {},
  ) {
    refuseUnknownOptions('OwSignInError', opts, ['status', 'code', 'param', 'retryAfter', 'resume']);
    super(message);
    this.name = 'OwSignInError';
    this.reason = reason;
    if (opts.status !== undefined) this.status = opts.status;
    if (opts.code !== undefined) this.code = opts.code;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.retryAfter !== undefined) this.retryAfter = opts.retryAfter;
    if ('resume' in opts) this.resume = opts.resume;
  }
}

/** The live wire error envelope: error.{type, code, message, param?, doc_url?, reason?}. */
interface OwErrorBody {
  type?: string;
  code?: string;
  message?: string;
  param?: string | null;
  doc_url?: string;
  reason?: string;
}

interface EnvelopeShape {
  code?: string;
  type?: string;
  param?: string | null;
  error?: string | OwErrorBody;
  message?: string;
  detail?: unknown;
  doc_url?: string;
}

/** Parse a wire envelope into OwApiError parts (exported for the error type-tests). */
/** Parse the platform ERROR envelope into an OwApiError. (Renamed from parseEnvelope in 4.0 —
 *  distinct from the world-export envelope, which is a different artifact entirely.) */
/** A 403 whose body is not JSON and is an HTML page titled "Blocked": the host's refusal, not the API's. */
function isHostBlockedPage(status: number, body: unknown): boolean {
  return status === 403 && typeof body === 'string' && /<title[^>]*>\s*Blocked\s*<\/title>/i.test(body);
}

/** The message a person reads when the host refuses a write (see `OwApiError.isHostBlocked`). */
const HOST_BLOCKED_MESSAGE =
  'The host in front of onlyworlds.com refused this request before the API saw it (a 403 page titled "Blocked"), ' +
  'and nothing was written. It refuses text that holds a shell command such as python -m, python -c, perl -e, ' +
  'or curl or wget with an address, right after a backtick, a semicolon or a pipe. Put such a command in a fenced ' +
  'code block whose first line names a language, or write it with none of the three directly before it.';

export function parseErrorEnvelope(status: number, body: unknown, retryAfter: number | null = null): OwApiError {
  if (isHostBlockedPage(status, body)) return new OwApiError(status, null, HOST_BLOCKED_MESSAGE, null, body, null, null, retryAfter);
  const env = (body && typeof body === 'object' ? body : {}) as EnvelopeShape;
  const nested = typeof env.error === 'object' && env.error !== null ? env.error : undefined;
  const code = env.code ?? nested?.code ?? (typeof env.error === 'string' ? env.error : null) ?? null;
  const type = env.type ?? nested?.type ?? null;
  const param = env.param ?? nested?.param ?? null;
  const docUrl = env.doc_url ?? nested?.doc_url ?? null;
  const message =
    env.message ?? nested?.message ??
    (typeof env.detail === 'string' ? env.detail : undefined) ??
    `OnlyWorlds API error ${status}${code ? ` (${code})` : ''}`;
  const Cls = status === 412 && code === 'precondition_failed' ? OwPreconditionFailedError
    : status === 409 && code === 'stale_proposal' ? OwStaleProposalError
    : OwApiError;
  return new Cls(status, code, message, docUrl, body, type, param, retryAfter);
}

/** `Retry-After` as seconds: a non-negative delay, or an HTTP date turned into one. Else null. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (value == null) return null;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Number(v);
  // Only an IMF-fixdate ("Wed, 21 Oct 2015 07:28:00 GMT") goes to Date.parse: V8 parses
  // "1.5", "-1" or "+5" leniently into a date, which would read as "retry now".
  if (!/[A-Za-z]/.test(v)) return null;
  const when = Date.parse(v);
  if (Number.isNaN(when)) return null;
  return Math.max(0, Math.ceil((when - now) / 1000));
}

/** Build an OwApiError from a non-2xx response, tolerating non-JSON bodies. */
export async function errorFromResponse(res: Response): Promise<OwApiError> {
  let body: unknown = null;
  let text = '';
  try {
    text = await res.text();
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text || null;
  }
  return parseErrorEnvelope(res.status, body, parseRetryAfter(res.headers?.get?.('Retry-After') ?? null));
}
