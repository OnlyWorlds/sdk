/**
 * OnlyWorlds TypeScript SDK — v2-native (4.0).
 *
 * One dialect, one source: the client speaks the server's v2 API, every type and
 * constant is generated or test-gated from the canonical schema YAML, and
 * `ElementType` is THE slug union (the v1 enum is gone — 3.x remains on npm
 * for legacy consumers, see the migration guide in docs/).
 */

// Client + wire machinery
export { OwV2Client, parseErrorEnvelope, FILE_EXTENSIONS, fileKindOf, kindFaults, OwKindError } from './v2';
export { SERVER_FIELDS, EXTENSION_PREFIXES } from './server-fields.generated';
export { isOwnField } from './own-fields';
export type { OwKindFault } from './v2';
export { pkceChallenge, base64url, pendingSignInResume } from './v2';
export type { OwSignInStorage, OwSignInBegin, OwSignInBegun, OwSignInComplete, OwSignInResult, OwAiToken } from './v2';
export { OwApiError, OwPreconditionFailedError, OwProposedError, OwStaleProposalError, OwNetworkError, OwSignInError, errorFromResponse } from './v2';
export { detectKeyKind, isDemoKey, kindCanWrite, pinExpectation } from './v2';
export type { OwKeyKind, OwAuthErrorCode, OwSignInReason } from './v2';

// Schema-generated types (the single ElementType) + wire shapes
export { ELEMENT_TYPES, SPATIAL_TYPES, AGENT_DOORS, isAgentDoor, isKnownOf } from './v2';
export type {
  ElementType, OwElement, OwElementBase, ListParams, OwBulkItem, OwBulkResponse,
  OwBulkItemResult, OwErrorBody, OwChange, OwChangesPage, OwKept, OwKeptMove, OwClientConfig,
  OwLinkEdit, OwMediaTicket, OwPage, OwRemovalTicket, OwRemovedImage, OwSearchResult, OwSearchResults, OwUploadedImage, OwWorldMeta, OwWorldPublicPage,
  OwWorldOrigin, OwWorldSource, OwWorldProducer,
  OwBacklinkRow, OwBacklinkCount, OwBacklinks, OwBacklinksQuery,
  OwFileKind, OwFileAddedBy, OwFileRow, OwWorldFileRow, OwWorldFiles, OwFileTicket, OwUploadedFile, OwFileDownload,
  OwJoinPreview, OwJoinGlimpse, OwJoinGlimpseThing, OwJoinGlimpseLink, OwJoinedMembership, OwAskAnswer, OwPaidBy, OwAllowance, OwAiUse, OwAiMeter, OwAiRefusal, OwFieldsRefusal,OwAiAskAnswer, OwAiSortAnswer, OwAiAskBody, OwAiSortBody, OwMe, OwFrontDoor, OwFrontDoorCharter, OwFrontDoorSkill, OwMySeat, OwReadingAids, OwServedReadingAids, OwReadingAidsCharter, OwReadingAidsGuide, OwReadingAidsDomain, OwReadingAidsHub, OwMember, OwMemberRole, OwWorldLink, OwCreatedWorldLink, OwSeat, OwSeatTalk, OwSeatCreated, OwMemberLenses, OwAccountWorld, OwAccountToken, OwMintedAiToken, OwMintedKey, OwWorldKeyRow, OwWorldKeyMember, OwDraught, OwDraughtCompact, OwDraughtPolicy, OwDraughtComponent, OwDraughtItem, OwDraughtLens, OwWorldLenses, OwWorldLens, OwWorldLensReading, OwJoined, OwAgentJoined, OwPlayerJoined, OwSignedIn,
  OwSortRef, OwSortNote, OwSortRow, OwSortMakeRow, OwSortAddToRow, OwSortLinkRow, OwSortAskRow, OwSortAnswer,
  OwWriteDoor, OwChangeUpsert, OwChangeDelete, OwDeleteReason, OwHiddenRow, OwResyncReason,
  OwProposal, OwProposalState, OwProposalHouse, OwProposalList, OwProposed, OwProposalAccepted, OwProposalConflict, OwProposeInput, OwProposalQuery, OwWorldProposalQuery, OwListTagged, OwListUnchanged,
  OwProposedNewElement, OwWorldProposalRow, OwWorldProposalList, OwReviewInput, OwReviewed,
  OwCreateAccountWorldInput, OwCreatedAccountWorld,
} from './v2';

// The room profile (schema-dist profiles/room.md): the pairs a parlor puts in a world, and the
// matcher a lore view uses to leave them out (ROOM_PAIRS generated from the vendored dist); and the reading
// aids' matcher (the charter, its guide, its domains: the pair and the mark x_charter_of), and which aid a
// pair alone makes an element (readingAidOf, the mark ignored); the talks on an element a line is in (talksOf, serial 135)
export { ROOM_PAIRS, isRoomElement, isCharterElement, readingAidOf, talksOf } from './room';
export type { OwTalk } from './room';
// The charter profile (schema-dist profiles/charter.md): a world's reading aids, the Charter, the Guide and the
// Domains, as one reader sees them (CHARTER_PAIRS generated from the vendored dist); the design parts one reader reads (serial 135)
export { CHARTER_PAIRS, charterOf, domainsOf, designPartsOf } from './charter';
export type { OwCharterWorld, OwDesignPart } from './charter';
// The strand profile (schema-dist profiles/strand.md): a world in miniature, its story, one happening, the place
// then, the hero and the place now, as one reader sees them
export { STRAND_FIELD, strandOf } from './strand';
export type { OwStrand, OwStrandSlot, OwStrandTie, OwStrandWorld } from './strand';
// The record profile (schema-dist profiles/record.md): a game's run kept in its Characters' world, an Event with
// the x_record mark; recordsOf reads one Character's records and their stories.
export { RECORD_FIELD, recordMarkOf, recordsOf } from './record';
export type { OwRecord, OwRecordMark, OwRecordStory } from './record';
// The message profile (schema-dist profiles/message.md): a message between a world's members, to whom
// it is addressed, whether its sender is proved, who edited it, a reader's read mark and unread list, a
// thread, and a Character's Note, which is not a message (MESSAGE_PAIR and NOTE_PAIR generated from the
// vendored dist)
export type { OwAddressingOptions } from './message';
export { MESSAGE_PAIR, NOTE_PAIR, isMessage, isNote, recipientsOf, isAddressedTo, isToEveryone, hasUnseenRecipients, isSentBy, senderStatus, senderLine, senderSentence, editedBy, readMarkOf, unreadFor, threadOf, noteOf } from './message';
export type { OwSender, OwSenderStatus, OwSenderReason, OwSenderHand, OwSenderPiece, OwEdited, OwMessageMember } from './message';
export { instantOf, compareInstants } from './message';
export type { OwInstant } from './message';
// The report profile (schema-dist profiles/report.md, rule 9): reports grouped into threads by the parent they name;
// the talks a report is shown with (serial 135).
export { reportThreadsOf, reportTalksOf, readReportLine, readReportLines } from './report';
export type { OwReportThreads, OwReportGroup, OwReportLint, OwReportParentKind, OwReportLine, OwReportLineOptions } from './report';
// The packet profile (schema-dist profiles/packet.md, serial 136): a work item's state, open work, who asked, and the
// work items one reader is given read together.
export { workStateOf, isOpenWork, askerOf, workOf } from './packet';
export type { OwWorkState, OwWorkElement, OwWorkWorld, OwWorkLint, OwWork } from './packet';
// The review profile (schema-dist profiles/review.md): an element written as proposed, as a reader that
// shows a world shows the mark, and as a reader that hands a world on leaves it out.
export { PROPOSED_MARK, proposedMarkOf, handsOnAsProposed } from './review';
export type { OwProposedMark } from './review';
// The lens profile (schema-dist profiles/lens.md): a saved way of reading a world, a Construct with
// supertype Lens whose links are its anchors and whose x_lens is the recipe, and the one resolution every
// reader agrees on. Its date table, and an element's date as the table reads it.
export { isLens, isTemplate, lensesInUse, resolveLens, DATE_FIELD, dateOf } from './lens';
export type { OwLensReader, OwLensWorld, OwLensOptions, OwLensReading, OwLensMail, OwLensCutReason } from './lens';
// The lens profile's graph section: a reading of a world as nodes and edges, for the same reader.
export { worldGraph, degreeOf, outDegreeOf, DECLARED_LINKS } from './graph';
export type { OwGraphOptions, OwGraphMark, OwGraphCutReason, OwGraphNode, OwGraphEdge, OwWorldGraph } from './graph';
// The landing profile (schema-dist profiles/landing.md): a world's first picture at a door, read from its graph.
export { landingOf, mostLinkedOf } from './landing';
export type { OwLanding, OwLandingCluster, OwLandingGap, OwLandingGapKind, OwLandingMember, OwLandingMode, OwLandingOptions, OwLinked, OwMostLinked, OwMostLinkedOptions } from './landing';
// The map-space profile (schema-dist profiles/map-space.md): a world's Maps, Zone outlines and Pins as geometry in the Map's pixels.
export { mapSpace } from './mapspace';
export type { OwMapSpace, OwMapSpaceMap, OwMapSpaceOutline, OwMapSpaceOutReason, OwMapSpacePin, OwMapSpacePoint } from './mapspace';
// Its layout reading (rules 8 to 10): one Map's layout method, the ground it stands on, and the Pins placed by hand.
export { layoutOf } from './layout-of';
export type { OwLayoutOf } from './layout-of';
export { carryOf, downOf } from './carry-of';
export type { OwCarryOf, OwCarryPoint, OwCarryStop, OwCarryLint } from './carry-of';
// Which of a map's Pins one reader knows, from the elements that reader was served (a rule of this package and the Python package).
export { pinsKnownTo } from './pins-known-to';
export type { OwPinKnown, OwPinKnownHow, OwPinsKnownTo } from './pins-known-to';
// Parents, marriages, children and siblings, read from the family ties convention's Relations one person at a time.
export { familyTree } from './family-tree';
export type { OwFamily, OwFamilyParent, OwFamilyPerson, OwFamilySibling, OwFamilyTree, OwFamilyTreeOptions, OwFamilyUnion, OwFamilyUnreadReason } from './family-tree';
// What a reader partway through a book has met, by the reveal profile, asked one place at a time.
export { reveal } from './reveal';
export type { OwReveal, OwRevealed, OwRevealLeftOut, OwRevealOptions } from './reveal';
// What an element or a whole world says it grew from, by the grew from profile.
export { grewFrom } from './grew-from';
export type { OwGrewFrom, OwGrewFromOptions, OwSeedElsewhere, OwSeedHere } from './grew-from';
// Who lives at a Location, who holds it and who works there, by the location ties profile, at the world's now.
export { locationTies } from './location-ties';
export type { OwLocationTie, OwLocationTiePair, OwLocationTies, OwLocationTiesOptions } from './location-ties';

// A layout method: a world laid out along a route on a ground map, as a Map frame and its Pins (read back by mapSpace).
export { trailByPlace, TRAIL_TIERS, roundHalfEven } from './layout-trail';
export type { OwTrailGround, OwTrailHanger, OwTrailInput, OwTrailLayout, OwTrailPin, OwTrailPlace, OwTrailSettings, OwTrailSpiral, OwTrailTier } from './layout-trail';
// Two layout methods for a world nobody laid out, from its graph: by kind (the whole world) and around one element.
export { layoutByKind, layoutAround, unplacedByKind, unplacedAround } from './layout-by-kind';
export type { OwLayoutGraph, OwLayoutPoint, OwLayoutByKind, OwLayoutAround, OwLayoutAroundPoint, OwLayoutAroundOptions } from './layout-by-kind';
// A 3D layout method from the graph and the world's Maps and Pins, by links: groups round centres, packed apart.
export { layoutByLinks3d, unplacedByLinks3d, BY_LINKS_3D_REST, BY_LINKS_3D_VERSION } from './layout-by-links-3d';
export type { OwLayoutByLinks3d, OwLayoutByLinks3dOptions, OwLayout3dHow, OwLayout3dPart } from './layout-by-links-3d';
// The names profile (schema-dist profiles/names.md): a world's own words for the types, x_names on the World.
export { typeWord } from './names';
export type { OwNamesMap, OwWordPair } from './names';
// The address profile (schema-dist profiles/address.md): an element's three spellings (the site's address
// and the two ow:// text forms) and a world's own, with an optional moment and lens, written and read;
// readOwLinkAt finds one in prose and says where it ends (serial 123); findOwLinks finds every one in a text;
// readOwHref reads a link mark's href whole, an address inside this world or null.
export { elementAddress, parseOwLink, readOwLinkAt, findOwLinks, readOwHref, OwAddressError } from './address';
export type { OwAddress, OwAddressAt, OwAddressFound, OwAddressReading, OwAddressForm, OwAddressReason, OwHrefLink, OwHrefLinkHeld } from './address';
// Element names found in prose: read a world's names once, then find them in any text (it finds, it never writes).
export { nameFinder } from './name-finder';
export type { OwNameFound, OwNameFinder, OwNameShared, OwNameFinderOptions, OwNameFindOptions, OwNameCase } from './name-finder';
// A text field's Markdown drawn by the standard's set (a text field MAY hold CommonMark; a reader that draws
// draws headings, emphasis and strong, strike, lists, quotes, code, rules, tables and links, never raw HTML,
// never fetching an image), as HTML; an ow:// link is drawn by the caller's owLink (parseOwLink reads it).
// Taken byte for byte from Atlas's src/core (8ecb1e74), with the link grammar it reads and a label's escape.
export { markdownToHtml } from './markdown';
export { escapeHtmlText } from './prose-markdown';
export type { MarkdownDrawOptions as OwMarkdownDrawOptions } from './prose-markdown';
export { markdownLinkSpans, markdownLinkReading, escapeLinkLabel, unescapeLinkLabel } from './markdown-link-label';
export type { MarkdownLink as OwMarkdownLink, MarkdownLinkReading as OwMarkdownLinkReading } from './markdown-link-label';
// An element's full card below its name: its fields in FIELD_SCHEMA order, each with its value as a card says it (a
// date in the world's calendar, a link by its name); one rule for every card, the Waymark's View among them.
export { cardFields, cardLines, cardCalendar, worldUnit, isMarkdownField } from './card-fields';
export type { OwCardField, OwCardFieldLink, OwCardFieldsInput, OwHeldOf } from './card-fields';
// The Open with menu: the rows that open a world or an element in a tool, each with its word, from the
// OnlyWorlds tools list (baked at this release as TOOLS).
export { openersFor } from './openers';
export { TOOLS } from './tools.generated';
export type { OwTool, OwToolOpen, OwToolNeeds, OwOpener, OwOpenerKind, OwOpenerState, OwOpenerSurface, OwOpenersOptions, OwOpenerSkip, OwElementMark } from './openers';
// The door history: which tools wrote an element, newest first, from its doors field (or its last write),
// and where each entry wrote it, in the Open with menu's words.
export { doorsOf, doorWhere } from './doors';
export type { OwDoor } from './doors';

// Canonical element colour palette (colour groups and hexes generated from the distribution; hexes CVD-validated).
// The FAMILY names are the pre-4.102.0 words, deprecated, and leave in 5.0.
export { ELEMENT_GROUPS, GROUP_COLORS, GROUP_ORDER, groupOf, elementColor } from './v2';
export { ELEMENT_FAMILIES, FAMILY_COLORS, FAMILY_ORDER, familyOf } from './v2';
export type { ElementGroup, ElementFamily } from './v2';
// The link a drag between two types writes (the distribution's pairs.json, baked at this release), either order
export { dragField } from './drag';
export type { OwDragField } from './drag';
// Every link field that joins two types, from the standard's field table: what a drawn line may offer
export { linkFields } from './link-fields';
export type { OwLinkField } from './link-fields';
// A short phrase for each end of a link (the distribution's phrases.json, baked at this release; the label where it has no row)
export { linkPhrase } from './link-phrase';
export type { OwLinkPhrase } from './link-phrase';
// How an element is shown by its kind (the distribution's views.json, baked at this release)
export { VIEWS, viewOf } from './views';
export type { OwView, OwViewRow, OwViewsTable } from './views';

// Field labels: a field name as the words a tool shows (sentence case, acronyms kept), and what a field
// means in the standard's own words (the schema's sentence, baked at this release)
export { FIELD_ACRONYMS, fieldLabel, fieldDescription } from './v2';

// Element metadata (ported onto v2 slugs in 4.0; contents unchanged except number→integer)
export {
  ELEMENT_ICONS, ELEMENT_LABELS, ELEMENT_SECTIONS, FIELD_SCHEMA, PUBLIC_FIELDS,
  ONLYWORLDS_VERSION, getElementIcon, getElementLabel,
} from './v2';
export type { FieldType, FieldInfo, SectionInfo } from './v2';

// The world file: one .zip holding one world as a portable copy (Folder Format §4.1), read and written
export {
  readWorldFile, writeWorldFile, OwWorldFileError, WORLD_FILE_MAX_BYTES, WORLD_FILE_MAX_ENTRIES,
  WORLD_FILE_MEDIA_TYPE,
} from './world-file';
export { nfc } from './nfc';
export { simpleCaseFold } from './case-fold';
// A fixed name (world.json, elements/, spatial/) held only in another case, for a reader that lists a folder itself
export { misnamedFixedName } from './folder/read';
// A world file's worldFault speaks the folder read report's words for an unreadable world.json.
export type { OwFolderWorldFault } from './folder/read';
// Names compared as the profiles compare them: trimmed and without regard to case, ordered by code point
export { trimAndFold } from './room';
export { byCodePoint } from './message';
export type {
  OwReadWorldFile, OwReadWorldFileOptions, OwWorldFileEntry, OwWorldFileReason, OwWriteWorldFileOptions, OwWriteWorldFileReport,
} from './world-file';

// World lookup: the elements a question is about, ranked, no model (the Lantern Ask trial, round 2)
export { buildWorldIndex, lookupWorld, renderElement } from './lookup';
export type {
  OwWorldIndex, OwLookupHit, OwLookupReason, OwLookupLink, OwLookupElement, OwLookupOptions, OwRenderOptions,
} from './lookup';

// Ask your world: the context the server's AI proxy takes, from the elements the user sees, with proposed,
// hidden and room elements left out unless asked (REVIEW_PROPOSED_LABEL generated from the vendored dist)
export { buildAskContext, ASK_LIMITS, REVIEW_PROPOSED_LABEL } from './ask';
export type { OwAskContext, OwAskContextOptions, OwAskLeftOut } from './ask';

// A draught as plain text: one Character's context packet (draught()) as the text to paste, the
// same byte for byte as the Python package's draught_text
export { draughtText } from './draught-text';

// Photo preparation: shrink and convert a picture in the browser before uploadImage
export { preparePhoto, planPhoto, PHOTO_TYPES, PHOTO_MAX_BYTES } from './photo';
export type { OwPhotoOptions, OwPhotoPlan, OwPreparedPhoto } from './photo';

// World calendars: the calendar kernel (Atlas imports it from here; Atlas owns atlas_calendar) and
// which calendars a world holds; dates on the world's integer time line, named
export * from './calendar/index';

// Token rating surface. RFC-001 §5 left its wire fate as an open question to the
// platform owner and it was never answered in writing — so this comment said "may be
// removed in a later 4.x" for months on nobody's authority. PROBED 2026-07-29 against
// production with a demo key: GET /api/v2/tokens/status/ and /tokens/encryption-info/
// both return 200, with a 404 control on a nonexistent route proving the check meant
// something. The wire carries it. It stays, and the speculation is retired.
export { TokenResource } from './token-resource';
export type { TokenTransport } from './token-resource';
export * from './token-types';
