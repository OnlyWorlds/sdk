// GENERATED from OnlyWorlds canonical schema YAML -- do not hand-edit. Regenerate: python codegen/generate_types.py
//
// SOURCE: https://github.com/OnlyWorlds/schema-dist @ v0.34.2-dist.182
//         commit          ef5ebee3c958d610ecd8675acac8bc17293be022
//         MANIFEST sha256 3a6e2544ed56b11fe4841f6fc816c6813acc0d2ee42e3c8b0a2547145360a9a7
//         canonical 00.34.02, dist serial 182, published 2027-01-02
//
// The distribution is vendored at codegen/schema-dist/ and verified two ways by
// codegen/verify_dist.py: every file against MANIFEST.json, and MANIFEST.json
// itself against the hash recorded at pin time. The second check is the one that
// catches a moved tag -- a re-fetched manifest always agrees with the tree it
// arrived with, so contents-verification alone proves consistency, never identity.
//
// One interface per element type, extending OwElementBase. Field shapes are the v2
// wire shapes: single-links are `string | null`, multi-links `string[]`, ints
// `number | null`. Link fields use bare schema names (no `_ids` suffix). The ten
// server-managed fields (type, created_at, updated_at, change_seq, created_by, changed_by,
// changed_via, changed_client, doors, came_in), the hidden mark `hidden` (present only to a reader who
// still sees a hidden element), the stub marker `known_of` (present only on a stub), the served-only
// `x_served_trimmed` (present only on a message or a lens whose ids were left out), the left-out
// seal `left_out_seal` (a whole copy served to a reader who may not see every link) and the
// extension index signature live on OwElementBase.

/** Every element carries these. The extension index signature admits namespaced
 *  pass-through fields (atlas_* / shadow_* / x_*) returned verbatim by the server.
 *  Derived from base_properties.yaml: `World` is dropped (the API rejects it in
 *  bodies -- the key determines the world) and the ten server-managed fields, three marks and the seal are
 *  added, since they ride wire bodies and appear in no element YAML; `hidden` rides a
 *  hidden element, `known_of` only a stub, `x_served_trimmed` only a message or a lens whose ids
 *  were left out, `left_out_seal` a whole copy served to a reader who may not see every link. */
export interface OwElementBase {
  /** Element type slug (server-managed, read-only). */
  type: string;
  /** Unique identifier for the element, a UUID. New ids are minted as uuidv7; ids minted earlier as uuidv4 remain valid. */
  id: string;
  /** Name of the element. */
  name: string;
  /** Any kind of details about the element. */
  description?: string;
  /** The top level classification of the element within its type. */
  supertype?: string;
  /** The sub level classification through which the element is further sorted within its type. */
  subtype?: string;
  /** URL to an image representing the element. */
  image_url?: string;
  /** Creation timestamp (server-managed, read-only). */
  created_at?: string;
  /** Last-update timestamp (server-managed, read-only). */
  updated_at?: string;
  /** Per-world change cursor, stamped on every write (server-managed, read-only). */
  change_seq?: number;
  /** The membership that created this element (server-managed, read-only); null for the world's owner and for anything created before memberships existed. */
  created_by?: string | null;
  /** The membership whose write last changed this element (server-managed, read-only; served to the world's members only, absent for the public reader); null for the world's owner and for anything last changed before writes recorded it. */
  changed_by?: string | null;
  /** The door of the last write (server-managed, read-only; served to the world's members only, absent for the public reader): `seat` (an AI seat), `mcp`, `declared` (a client that sent X-OW-Agent), then `api`, `v1`, `sync`, `server` (the server's own writes) or `site` (the owner signed in on onlyworlds.com). The first three are the doors the platform marks as an AI's. Null for anything last changed before writes recorded it. */
  changed_via?: 'seat' | 'mcp' | 'declared' | 'api' | 'v1' | 'sync' | 'server' | 'site' | null;
  /** The name the client gave in the X-OW-Client header on the last write (server-managed, read-only; served to the world's members only, absent for the public reader): lower case letters, digits and hyphens, 1 to 32 characters, such as `sdk` or `atlas`. It is the client's claim about itself, never proof, and says nothing about whether an agent drove the write (that is `changed_via`). Null when the last write sent no name or one outside the rule, for the server's own writes, and for anything last changed before names were recorded. Sent in a write it is ignored. This SDK sends its `client` option, `sdk` by default. */
  changed_client?: string | null;
  /** Each tool that wrote this element, with the time of its last write there (server-managed, read-only): one key per tool, the name it gave in X-OW-Client or else the door word of that write (`site`, `api`, `mcp`, ...), each value the `updated_at` that write left; at most 16 keys, the one with the oldest time dropped past that. Stamped from 2026-10-29 on, so an element not written since carries none. Served to the world's members only: absent for the public reader, on a known-of stub, in the change feed's bodies and in a world file. */
  doors?: Record<string, string>;
  /** Which way this element came in (server-managed, read-only): `seat` (through an AI's seat), `other` (any other way, which does not tell whether an AI helped) or `before` (made before 2026-12-10T08:59Z, when this could not yet be told for certain). Served to the public only, and only on a world whose owner shows it: absent everywhere else, and for every member. The owner can turn it on and off at any time, and no `change_seq` moves with it: when `came_in` appears on the World or leaves it, read the elements you keep again. Sent in a write it is ignored. */
  came_in?: 'seat' | 'other' | 'before';
  /** Present, and true, only when the world's owner or a co-builder hid this element and this reader still sees it (server-managed, read-only): the owner, a co-builder, a key the owner minted, or the member who made it; to every other reader the element does not exist. Absent otherwise, whatever `fields` asked; on the read, the list, the change feed's upserts and MCP, never in the download, world sync or v1. Sent on a create (a POST, a PUT of a new id, a bulk item that creates), `hidden: true` creates the element hidden, from the owner's keys or a co-builder's; any other key gets 403 `hidden_not_allowed` and nothing is created. On any other write it is ignored: hide and unhide with hide() and unhide(). */
  hidden?: true;
  /** Present, and true, only on a stub (server-managed, read-only): an element a guest or player reaches only through its own Character's sheet. A stub keeps id, type, name, description, supertype, subtype, image_url, created_at, updated_at and change_seq, and the fields its type lists in PUBLIC_FIELDS with their values; every other field reads unset ("", null, []), created_by/changed_by/changed_via null, no extension fields, and its files are 404. Its empties are not values and not a deletion: never write a stub back. Absent: the element is whole. See isKnownOf(). */
  known_of?: true;
  /** Served only, on a message or a lens, never which ids or how many. On a message (the message profile, schema-dist `profiles/message.md`): present when ids in `characters` or `narrator` were left out because this reader may not see them, naming those fields (`characters` before `narrator`). An empty `characters` with `characters` named here is to someone the reader cannot see, never to everyone; a null `narrator` with `narrator` named is a sender the reader cannot see. On a lens (a Construct with supertype Lens, schema-dist `profiles/lens.md`): present when anchor ids were left out because this reader may not see them, naming those anchor fields in the schema's order, then `notes` when an anchor's note was left out of `x_lens` with it. A lens whose anchor fields are empty and that carries the mark is anchored (it resolves to nothing for this reader), never a filter over the whole world. Absent when nothing was left out, and always for the keyless public reader; on a lens also always for the world's owner, its co-builders and keys the owner minted. A write that carries it is refused (422 `served_trimmed_not_writable`): never send it back. See hasUnseenRecipients(), senderStatus() and resolveLens(). */
  x_served_trimmed?: string[];
  /** Served only, with an element served whole to a guest, a contributor or an AI seat in either role, and to the world's owner reading with `?as=` (the element's read, a list's rows, `?expand=`, the change feed's bodies, each write's answer): sealed text naming up to 8 of the link ids this copy left out because this reader may not see them, which only the server reads. Never to the public reader, the owner, a co-builder or a key the owner minted, nor on a read that names its fields, a Character's context, backlinks, search or a stub. Keep it with the values this read served and send it back in the PATCH, PUT or /bulk item that sends them: the write keeps each link it names that is still stored, so a link hidden from you when you read, and shown since, is not removed by your save. Never pair it with values from another read, and never compare it. A seal that cannot be read is ignored. Not a field of the world (isOwnField). */
  left_out_seal?: string;
  /** Namespaced extension fields (atlas_* / shadow_* / x_*), returned verbatim. */
  [ext: string]: unknown;
}


export type ElementType = 'ability' | 'character' | 'collective' | 'construct' | 'creature' | 'event' | 'family' | 'institution' | 'language' | 'law' | 'location' | 'map' | 'marker' | 'narrative' | 'object' | 'phenomenon' | 'pin' | 'relation' | 'species' | 'title' | 'trait' | 'zone';

export const ELEMENT_TYPES: ElementType[] = ['ability', 'character', 'collective', 'construct', 'creature', 'event', 'family', 'institution', 'language', 'law', 'location', 'map', 'marker', 'narrative', 'object', 'phenomenon', 'pin', 'relation', 'species', 'title', 'trait', 'zone'];

/** The 22 in the standard's own order (the walk's list), for messages that name them as the other packages do. Not exported from the package. */
export const STANDARD_TYPE_ORDER: readonly ElementType[] = ['ability', 'collective', 'character', 'construct', 'creature', 'event', 'family', 'institution', 'language', 'law', 'location', 'map', 'marker', 'narrative', 'object', 'phenomenon', 'pin', 'relation', 'species', 'title', 'trait', 'zone'];

/** Canonical OnlyWorlds schema version. Source: the `canonical:` value of the pinned
 *  distribution's VERSION file (see the provenance block at the top of this file). */
export const ONLYWORLDS_VERSION = '00.34.02' as const;

/** The four colour groups, named by their colour. A visual aid for drawing the 22 types,
 *  not part of the standard: colour carries the group, ELEMENT_ICONS carries the type. */
export type ElementGroup = 'blue' | 'green' | 'pink' | 'amber';

/** Per-type colour group. Source: the distribution's `presentation.json` sidecar
 *  (`types.<type>.family`): first-party drawing DEFAULTS, NOT part of the council-governed
 *  OnlyWorlds standard, and explicitly overridable by any consumer. */
export const ELEMENT_GROUPS: Record<ElementType, ElementGroup> = {
  ability: 'amber',
  character: 'blue',
  collective: 'blue',
  construct: 'pink',
  creature: 'blue',
  event: 'amber',
  family: 'blue',
  institution: 'pink',
  language: 'pink',
  law: 'pink',
  location: 'green',
  map: 'green',
  marker: 'green',
  narrative: 'amber',
  object: 'green',
  phenomenon: 'amber',
  pin: 'green',
  relation: 'amber',
  species: 'blue',
  title: 'pink',
  trait: 'blue',
  zone: 'green',
};

/** The four colour groups in the distribution's order (`colors.order`), the order the
 *  palette was checked for colour-vision separation in. */
export const GROUP_ORDER: readonly ElementGroup[] = ['blue', 'green', 'pink', 'amber'];

/** Each colour group's hex per surface mode, from the sidecar's `colors`: `light` assumes
 *  near-white surfaces, `dark` near-black (measured against #0a0a0a). Checked for
 *  colour-vision separation; dark-mode pairs sit in the 6-8 deltaE floor band, so show
 *  the icon and label with the colour, never the colour alone. */
export const GROUP_COLORS: Record<ElementGroup, { light: string; dark: string }> = {
  blue: { light: '#2a78d6', dark: '#3987e5' },
  green: { light: '#008300', dark: '#008300' },
  pink: { light: '#e87ba4', dark: '#d55181' },
  amber: { light: '#eda100', dark: '#c98500' },
};

/** Material Symbols icon name per type. Source: the distribution's `presentation.json` sidecar. */
export const ELEMENT_ICONS: Record<ElementType, string> = {
  ability: 'auto_fix_normal',
  character: 'person',
  collective: 'groups_3',
  construct: 'api',
  creature: 'bug_report',
  event: 'saved_search',
  family: 'supervisor_account',
  institution: 'account_balance',
  language: 'edit_road',
  law: 'gpp_bad',
  location: 'castle',
  map: 'map',
  marker: 'polyline',
  narrative: 'menu_book',
  object: 'webhook',
  phenomenon: 'thunderstorm',
  pin: 'push_pin',
  relation: 'link',
  species: 'crib',
  title: 'military_tech',
  trait: 'flaky',
  zone: 'pentagon',
};

/** The fields onlyworlds.com shows on a known-of element (`known_of: true`, see isKnownOf)
 *  besides the base fields, with their values; every other field of a stub reads unset.
 *  Platform behaviour, not a default to override. Source: the distribution's
 *  `presentation.json` sidecar, `types.<type>.public`. */
export const PUBLIC_FIELDS = {
  ability: [],
  character: ['physicality', 'height', 'weight', 'species', 'reputation'],
  collective: [],
  construct: [],
  creature: [],
  event: [],
  family: [],
  institution: [],
  language: [],
  law: [],
  location: [],
  map: [],
  marker: [],
  narrative: [],
  object: [],
  phenomenon: [],
  pin: [],
  relation: [],
  species: [],
  title: [],
  trait: [],
  zone: [],
} as const satisfies Record<ElementType, readonly string[]>;

/** Field grouping for display. DERIVED from the canonical schema's own document
 *  structure (top-level property groups, document order = display order). */
export interface SectionInfo { name: string; order: number; fields: string[]; }

export const ELEMENT_SECTIONS: Record<ElementType, SectionInfo[]> = {
  ability: [
    { name: 'Mechanics', order: 1, fields: ['activation', 'duration', 'potency', 'range', 'effects', 'challenges', 'talents', 'requisites'] },
    { name: 'World', order: 2, fields: ['prevalence', 'tradition', 'source', 'locus', 'instruments', 'systems'] },
  ],
  character: [
    { name: 'Constitution', order: 1, fields: ['physicality', 'mentality', 'height', 'weight', 'species', 'traits', 'abilities'] },
    { name: 'Origins', order: 2, fields: ['background', 'motivations', 'birth_date', 'birthplace', 'languages'] },
    { name: 'World', order: 3, fields: ['reputation', 'location', 'objects', 'institutions'] },
    { name: 'Personality', order: 4, fields: ['charisma', 'coercion', 'competence', 'compassion', 'creativity', 'courage'] },
    { name: 'Social', order: 5, fields: ['family', 'friends', 'rivals'] },
    { name: 'TTRPG', order: 6, fields: ['level', 'hit_points', 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] },
  ],
  collective: [
    { name: 'Formation', order: 1, fields: ['composition', 'count', 'formation_date', 'operator', 'equipment'] },
    { name: 'Dynamics', order: 2, fields: ['activity', 'disposition', 'state', 'abilities', 'symbolism'] },
    { name: 'World', order: 3, fields: ['species', 'characters', 'creatures', 'phenomena'] },
  ],
  construct: [
    { name: 'Nature', order: 1, fields: ['rationale', 'history', 'status', 'reach', 'start_date', 'end_date', 'founder', 'custodian'] },
    { name: 'Involves', order: 2, fields: ['characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs', 'events', 'narratives'] },
  ],
  creature: [
    { name: 'Biology', order: 1, fields: ['appearance', 'weight', 'height', 'species'] },
    { name: 'Behavior', order: 2, fields: ['habits', 'demeanor', 'traits', 'abilities', 'languages'] },
    { name: 'World', order: 3, fields: ['status', 'birth_date', 'location', 'zone'] },
    { name: 'TTRPG', order: 4, fields: ['challenge_rating', 'hit_points', 'armor_class', 'speed', 'actions'] },
  ],
  event: [
    { name: 'Nature', order: 1, fields: ['history', 'challenges', 'consequences', 'start_date', 'end_date', 'triggers'] },
    { name: 'Involves', order: 2, fields: ['characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs'] },
  ],
  family: [
    { name: 'Identity', order: 1, fields: ['spirit', 'history', 'traditions', 'traits', 'abilities', 'languages', 'ancestors'] },
    { name: 'World', order: 2, fields: ['reputation', 'estates', 'governs', 'heirlooms', 'creatures'] },
  ],
  institution: [
    { name: 'Foundation', order: 1, fields: ['doctrine', 'founding_date', 'parent_institution'] },
    { name: 'Claims', order: 2, fields: ['zones', 'objects', 'creatures'] },
    { name: 'World', order: 3, fields: ['status', 'allies', 'adversaries', 'constructs'] },
  ],
  language: [
    { name: 'Structure', order: 1, fields: ['phonology', 'grammar', 'lexicon', 'writing', 'classification'] },
    { name: 'World', order: 2, fields: ['status', 'spread', 'dialects'] },
  ],
  law: [
    { name: 'Code', order: 1, fields: ['declaration', 'purpose', 'date', 'parent_law', 'penalties'] },
    { name: 'World', order: 2, fields: ['author', 'locations', 'zones', 'prohibitions', 'adjudicators', 'enforcers'] },
  ],
  location: [
    { name: 'Setting', order: 1, fields: ['form', 'function', 'founding_date', 'parent_location', 'vehicle', 'populations'] },
    { name: 'Politics', order: 2, fields: ['political_climate', 'primary_power', 'governing_title', 'secondary_powers', 'zone', 'rival', 'partner'] },
    { name: 'World', order: 3, fields: ['customs', 'founders', 'cults', 'delicacies'] },
    { name: 'Production', order: 4, fields: ['extraction_methods', 'extraction_goods', 'industry_methods', 'industry_goods'] },
    { name: 'Commerce', order: 5, fields: ['infrastructure', 'extraction_markets', 'industry_markets', 'currencies'] },
    { name: 'Construction', order: 6, fields: ['architecture', 'buildings', 'building_methods'] },
    { name: 'Defense', order: 7, fields: ['defensibility', 'elevation', 'fighters', 'defensive_objects'] },
  ],
  map: [
    { name: 'Details', order: 1, fields: ['background_color', 'hierarchy', 'width', 'height', 'depth', 'parent_map', 'location'] },
  ],
  marker: [
    { name: 'Details', order: 1, fields: ['map', 'zone', 'x', 'y', 'z', 'order'] },
  ],
  narrative: [
    { name: 'Context', order: 1, fields: ['story', 'consequences', 'start_date', 'end_date', 'order', 'parent_narrative', 'protagonist', 'antagonist', 'narrator', 'conservator'] },
    { name: 'Involves', order: 2, fields: ['events', 'characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs', 'laws'] },
  ],
  object: [
    { name: 'Form', order: 1, fields: ['aesthetics', 'weight', 'amount', 'parent_object', 'materials', 'technology'] },
    { name: 'Function', order: 2, fields: ['utility', 'effects', 'abilities', 'consumes'] },
    { name: 'World', order: 3, fields: ['origins', 'location', 'language', 'affinities'] },
  ],
  phenomenon: [
    { name: 'Mechanics', order: 1, fields: ['expression', 'effects', 'duration', 'catalysts', 'empowerments'] },
    { name: 'World', order: 2, fields: ['mythology', 'system', 'triggers', 'wielders', 'environments'] },
  ],
  pin: [
    { name: 'Details', order: 1, fields: ['map', 'element', 'x', 'y', 'z'] },
  ],
  relation: [
    { name: 'Nature', order: 1, fields: ['background', 'start_date', 'end_date', 'intensity', 'actor', 'events'] },
    { name: 'Involves', order: 2, fields: ['characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'titles', 'constructs', 'narratives'] },
  ],
  species: [
    { name: 'Biology', order: 1, fields: ['appearance', 'life_span', 'weight', 'nourishment', 'reproduction', 'adaptations'] },
    { name: 'Psychology', order: 2, fields: ['instincts', 'sociality', 'temperament', 'communication', 'aggression', 'traits'] },
    { name: 'World', order: 3, fields: ['role', 'parent_species', 'locations', 'zones', 'affinities'] },
  ],
  title: [
    { name: 'Mandate', order: 1, fields: ['authority', 'eligibility', 'grant_date', 'revoke_date', 'issuer', 'body', 'superior_title', 'holders', 'symbols'] },
    { name: 'World', order: 2, fields: ['status', 'history', 'characters', 'institutions', 'families', 'zones', 'locations', 'objects', 'constructs', 'laws', 'collectives', 'creatures', 'phenomena', 'species', 'languages'] },
  ],
  trait: [
    { name: 'Qualitative', order: 1, fields: ['social_effects', 'physical_effects', 'functional_effects', 'personality_effects', 'behaviour_effects'] },
    { name: 'Quantitative', order: 2, fields: ['charisma', 'coercion', 'competence', 'compassion', 'creativity', 'courage'] },
    { name: 'World', order: 3, fields: ['significance', 'anti_trait', 'empowered_abilities'] },
  ],
  zone: [
    { name: 'Scope', order: 1, fields: ['role', 'shape', 'start_date', 'end_date', 'phenomena', 'linked_zones'] },
    { name: 'World', order: 2, fields: ['context', 'populations', 'titles', 'principles'] },
  ],
};

/** Single-link field names per type (bare schema names). */
export const SINGLE_LINK_FIELDS: Record<ElementType, string[]> = {
  ability: ['tradition', 'source', 'locus'],
  character: ['birthplace', 'location'],
  collective: ['operator'],
  construct: ['founder', 'custodian'],
  creature: ['location', 'zone'],
  event: [],
  family: [],
  institution: ['parent_institution'],
  language: ['classification'],
  law: ['parent_law', 'author'],
  location: ['parent_location', 'vehicle', 'primary_power', 'governing_title', 'zone', 'rival', 'partner'],
  map: ['parent_map', 'location'],
  marker: ['map', 'zone'],
  narrative: ['parent_narrative', 'protagonist', 'antagonist', 'narrator', 'conservator'],
  object: ['parent_object', 'location', 'language'],
  phenomenon: ['system'],
  pin: ['map'],
  relation: ['actor'],
  species: ['parent_species'],
  title: ['issuer', 'body', 'superior_title'],
  trait: ['anti_trait'],
  zone: [],
};

/** Multi-link field names per type (bare schema names). */
export const MULTI_LINK_FIELDS: Record<ElementType, string[]> = {
  ability: ['effects', 'talents', 'requisites', 'instruments', 'systems'],
  character: ['species', 'traits', 'abilities', 'languages', 'objects', 'institutions', 'family', 'friends', 'rivals'],
  collective: ['equipment', 'abilities', 'symbolism', 'species', 'characters', 'creatures', 'phenomena'],
  construct: ['characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs', 'events', 'narratives'],
  creature: ['species', 'traits', 'abilities', 'languages', 'actions'],
  event: ['triggers', 'characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs'],
  family: ['traditions', 'traits', 'abilities', 'languages', 'ancestors', 'estates', 'governs', 'heirlooms', 'creatures'],
  institution: ['zones', 'objects', 'creatures', 'allies', 'adversaries', 'constructs'],
  language: ['spread', 'dialects'],
  law: ['penalties', 'locations', 'zones', 'prohibitions', 'adjudicators', 'enforcers'],
  location: ['populations', 'secondary_powers', 'founders', 'cults', 'delicacies', 'extraction_methods', 'extraction_goods', 'industry_methods', 'industry_goods', 'extraction_markets', 'industry_markets', 'currencies', 'buildings', 'building_methods', 'fighters', 'defensive_objects'],
  map: [],
  marker: [],
  narrative: ['events', 'characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'relations', 'titles', 'constructs', 'laws'],
  object: ['materials', 'technology', 'effects', 'abilities', 'consumes', 'affinities'],
  phenomenon: ['catalysts', 'empowerments', 'triggers', 'wielders', 'environments'],
  pin: [],
  relation: ['events', 'characters', 'objects', 'locations', 'species', 'creatures', 'institutions', 'traits', 'collectives', 'zones', 'abilities', 'phenomena', 'languages', 'families', 'titles', 'constructs', 'narratives'],
  species: ['nourishment', 'reproduction', 'adaptations', 'traits', 'locations', 'zones', 'affinities'],
  title: ['holders', 'symbols', 'characters', 'institutions', 'families', 'zones', 'locations', 'objects', 'constructs', 'laws', 'collectives', 'creatures', 'phenomena', 'species', 'languages'],
  trait: ['empowered_abilities'],
  zone: ['phenomena', 'linked_zones', 'populations', 'titles', 'principles'],
};

/** The link a drag between two types writes, per pair: `on` the type that carries the field, `field`
 *  the link field, `holds` whether the drop puts one element inside the other (one square under the
 *  other) or only draws a line. Source: the distribution's `pairs.json` sidecar, checked against the
 *  walk at codegen; each key the two type slugs in code point order joined by `+`. A drawing aid, NOT
 *  part of the council-governed OnlyWorlds standard: a pair absent here (same-kind pairs, and fields that
 *  name a role, are absent by ruling) offers no drag and draws no line. Read it with dragField. */
export const DRAG_PAIRS: { readonly [pair: string]: { readonly on: ElementType; readonly field: string; readonly holds: boolean } } = {
  'ability+character': { on: 'character', field: 'abilities', holds: false },
  'ability+collective': { on: 'collective', field: 'abilities', holds: false },
  'ability+creature': { on: 'creature', field: 'abilities', holds: false },
  'ability+event': { on: 'event', field: 'abilities', holds: false },
  'ability+family': { on: 'family', field: 'abilities', holds: false },
  'ability+narrative': { on: 'narrative', field: 'abilities', holds: false },
  'ability+relation': { on: 'relation', field: 'abilities', holds: false },
  'ability+species': { on: 'species', field: 'adaptations', holds: false },
  'character+collective': { on: 'collective', field: 'characters', holds: false },
  'character+construct': { on: 'construct', field: 'characters', holds: false },
  'character+event': { on: 'event', field: 'characters', holds: false },
  'character+family': { on: 'character', field: 'family', holds: false },
  'character+institution': { on: 'character', field: 'institutions', holds: false },
  'character+language': { on: 'character', field: 'languages', holds: false },
  'character+location': { on: 'character', field: 'location', holds: true },
  'character+narrative': { on: 'narrative', field: 'characters', holds: false },
  'character+object': { on: 'character', field: 'objects', holds: false },
  'character+relation': { on: 'relation', field: 'characters', holds: false },
  'character+species': { on: 'character', field: 'species', holds: false },
  'character+title': { on: 'title', field: 'holders', holds: false },
  'character+trait': { on: 'character', field: 'traits', holds: false },
  'collective+creature': { on: 'collective', field: 'creatures', holds: false },
  'collective+event': { on: 'event', field: 'collectives', holds: false },
  'collective+location': { on: 'location', field: 'populations', holds: false },
  'collective+narrative': { on: 'narrative', field: 'collectives', holds: false },
  'collective+object': { on: 'collective', field: 'equipment', holds: false },
  'collective+phenomenon': { on: 'collective', field: 'phenomena', holds: false },
  'collective+relation': { on: 'relation', field: 'collectives', holds: false },
  'collective+species': { on: 'collective', field: 'species', holds: false },
  'collective+title': { on: 'title', field: 'collectives', holds: false },
  'collective+zone': { on: 'zone', field: 'populations', holds: false },
  'construct+creature': { on: 'construct', field: 'creatures', holds: false },
  'construct+event': { on: 'construct', field: 'events', holds: false },
  'construct+family': { on: 'construct', field: 'families', holds: false },
  'construct+institution': { on: 'construct', field: 'institutions', holds: false },
  'construct+language': { on: 'construct', field: 'languages', holds: false },
  'construct+location': { on: 'construct', field: 'locations', holds: false },
  'construct+narrative': { on: 'construct', field: 'narratives', holds: false },
  'construct+object': { on: 'construct', field: 'objects', holds: false },
  'construct+phenomenon': { on: 'construct', field: 'phenomena', holds: false },
  'construct+relation': { on: 'construct', field: 'relations', holds: false },
  'construct+species': { on: 'construct', field: 'species', holds: false },
  'construct+title': { on: 'construct', field: 'titles', holds: false },
  'construct+trait': { on: 'construct', field: 'traits', holds: false },
  'construct+zone': { on: 'construct', field: 'zones', holds: false },
  'creature+event': { on: 'event', field: 'creatures', holds: false },
  'creature+family': { on: 'family', field: 'creatures', holds: false },
  'creature+institution': { on: 'institution', field: 'creatures', holds: false },
  'creature+language': { on: 'creature', field: 'languages', holds: false },
  'creature+location': { on: 'creature', field: 'location', holds: true },
  'creature+narrative': { on: 'narrative', field: 'creatures', holds: false },
  'creature+relation': { on: 'relation', field: 'creatures', holds: false },
  'creature+species': { on: 'creature', field: 'species', holds: false },
  'creature+title': { on: 'title', field: 'creatures', holds: false },
  'creature+trait': { on: 'creature', field: 'traits', holds: false },
  'creature+zone': { on: 'creature', field: 'zone', holds: true },
  'event+family': { on: 'event', field: 'families', holds: false },
  'event+institution': { on: 'event', field: 'institutions', holds: false },
  'event+language': { on: 'event', field: 'languages', holds: false },
  'event+location': { on: 'event', field: 'locations', holds: false },
  'event+narrative': { on: 'narrative', field: 'events', holds: true },
  'event+object': { on: 'event', field: 'objects', holds: false },
  'event+phenomenon': { on: 'event', field: 'phenomena', holds: false },
  'event+relation': { on: 'event', field: 'relations', holds: false },
  'event+species': { on: 'event', field: 'species', holds: false },
  'event+title': { on: 'event', field: 'titles', holds: false },
  'event+trait': { on: 'event', field: 'traits', holds: false },
  'event+zone': { on: 'event', field: 'zones', holds: false },
  'family+language': { on: 'family', field: 'languages', holds: false },
  'family+location': { on: 'family', field: 'estates', holds: false },
  'family+narrative': { on: 'narrative', field: 'families', holds: false },
  'family+object': { on: 'family', field: 'heirlooms', holds: false },
  'family+relation': { on: 'relation', field: 'families', holds: false },
  'family+title': { on: 'title', field: 'families', holds: false },
  'family+trait': { on: 'family', field: 'traits', holds: false },
  'institution+narrative': { on: 'narrative', field: 'institutions', holds: false },
  'institution+object': { on: 'institution', field: 'objects', holds: false },
  'institution+relation': { on: 'relation', field: 'institutions', holds: false },
  'institution+title': { on: 'title', field: 'institutions', holds: false },
  'language+location': { on: 'language', field: 'spread', holds: false },
  'language+narrative': { on: 'narrative', field: 'languages', holds: false },
  'language+relation': { on: 'relation', field: 'languages', holds: false },
  'language+title': { on: 'title', field: 'languages', holds: false },
  'law+location': { on: 'law', field: 'locations', holds: false },
  'law+narrative': { on: 'narrative', field: 'laws', holds: false },
  'law+zone': { on: 'law', field: 'zones', holds: false },
  'location+narrative': { on: 'narrative', field: 'locations', holds: false },
  'location+object': { on: 'object', field: 'location', holds: true },
  'location+phenomenon': { on: 'phenomenon', field: 'environments', holds: false },
  'location+relation': { on: 'relation', field: 'locations', holds: false },
  'location+species': { on: 'species', field: 'locations', holds: false },
  'location+title': { on: 'title', field: 'locations', holds: false },
  'location+zone': { on: 'location', field: 'zone', holds: true },
  'narrative+object': { on: 'narrative', field: 'objects', holds: false },
  'narrative+phenomenon': { on: 'narrative', field: 'phenomena', holds: false },
  'narrative+relation': { on: 'narrative', field: 'relations', holds: false },
  'narrative+species': { on: 'narrative', field: 'species', holds: false },
  'narrative+title': { on: 'narrative', field: 'titles', holds: false },
  'narrative+trait': { on: 'narrative', field: 'traits', holds: false },
  'narrative+zone': { on: 'narrative', field: 'zones', holds: false },
  'object+relation': { on: 'relation', field: 'objects', holds: false },
  'object+title': { on: 'title', field: 'symbols', holds: false },
  'phenomenon+relation': { on: 'relation', field: 'phenomena', holds: false },
  'phenomenon+title': { on: 'title', field: 'phenomena', holds: false },
  'phenomenon+zone': { on: 'zone', field: 'phenomena', holds: false },
  'relation+species': { on: 'relation', field: 'species', holds: false },
  'relation+title': { on: 'relation', field: 'titles', holds: false },
  'relation+trait': { on: 'relation', field: 'traits', holds: false },
  'relation+zone': { on: 'relation', field: 'zones', holds: false },
  'species+title': { on: 'title', field: 'species', holds: false },
  'species+trait': { on: 'species', field: 'traits', holds: false },
  'species+zone': { on: 'species', field: 'zones', holds: false },
  'title+zone': { on: 'title', field: 'zones', holds: false },
};

/** A short phrase for each end of a link, per link field (`type.field`): `out` read from the element that
 *  holds the field, `back` from the element it names, `side` the one a tool shows when a line has room for
 *  one. Source: the distribution's `phrases.json` sidecar, checked against the walk at codegen. A drawing aid,
 *  NOT part of the council-governed OnlyWorlds standard: a field with no row is shown with its label. Read it
 *  with linkPhrase, which answers for every link field. */
export const LINK_PHRASES: { readonly [field: string]: { readonly out: string; readonly back: string; readonly side: 'out' | 'back' } } = {
  "ability.effects": { out: "causes", back: "caused by", side: 'out' },
  "ability.instruments": { out: "uses", back: "used in", side: 'out' },
  "ability.locus": { out: "rooted at", back: "seat of", side: 'out' },
  "ability.requisites": { out: "requires", back: "required by", side: 'out' },
  "ability.source": { out: "powered by", back: "powers", side: 'out' },
  "ability.systems": { out: "tied to", back: "tied to", side: 'out' },
  "ability.talents": { out: "helped by", back: "helps", side: 'out' },
  "ability.tradition": { out: "rooted in", back: "tradition of", side: 'out' },
  "character.abilities": { out: "can use", back: "ability of", side: 'out' },
  "character.birthplace": { out: "born at", back: "birthplace of", side: 'out' },
  "character.family": { out: "belongs to", back: "includes", side: 'out' },
  "character.friends": { out: "close to", back: "named a friend by", side: 'out' },
  "character.institutions": { out: "affiliated with", back: "affiliated with", side: 'out' },
  "character.languages": { out: "knows", back: "known by", side: 'out' },
  "character.location": { out: "is at", back: "location of", side: 'out' },
  "character.objects": { out: "tied to", back: "tied to", side: 'out' },
  "character.rivals": { out: "rival of", back: "named a rival by", side: 'out' },
  "character.species": { out: "belongs to", back: "includes", side: 'out' },
  "character.traits": { out: "has", back: "trait of", side: 'out' },
  "collective.abilities": { out: "can use", back: "ability of", side: 'out' },
  "collective.characters": { out: "includes", back: "part of", side: 'back' },
  "collective.creatures": { out: "includes", back: "part of", side: 'back' },
  "collective.equipment": { out: "equipped with", back: "equipment of", side: 'out' },
  "collective.operator": { out: "directed by", back: "directs", side: 'out' },
  "collective.phenomena": { out: "affected by", back: "affects", side: 'out' },
  "collective.species": { out: "includes", back: "part of", side: 'out' },
  "collective.symbolism": { out: "marked by", back: "symbol of", side: 'out' },
  "construct.abilities": { out: "tied to", back: "tied to", side: 'out' },
  "construct.characters": { out: "tied to", back: "tied to", side: 'out' },
  "construct.collectives": { out: "tied to", back: "tied to", side: 'out' },
  "construct.constructs": { out: "tied to", back: "tied to", side: 'out' },
  "construct.creatures": { out: "tied to", back: "tied to", side: 'out' },
  "construct.custodian": { out: "maintained by", back: "maintains", side: 'out' },
  "construct.events": { out: "tied to", back: "tied to", side: 'out' },
  "construct.families": { out: "tied to", back: "tied to", side: 'out' },
  "construct.founder": { out: "founded by", back: "founder of", side: 'out' },
  "construct.institutions": { out: "tied to", back: "tied to", side: 'out' },
  "construct.languages": { out: "tied to", back: "tied to", side: 'out' },
  "construct.locations": { out: "tied to", back: "tied to", side: 'out' },
  "construct.narratives": { out: "tied to", back: "tied to", side: 'out' },
  "construct.objects": { out: "tied to", back: "tied to", side: 'out' },
  "construct.phenomena": { out: "tied to", back: "tied to", side: 'out' },
  "construct.relations": { out: "tied to", back: "tied to", side: 'out' },
  "construct.species": { out: "tied to", back: "tied to", side: 'out' },
  "construct.titles": { out: "tied to", back: "tied to", side: 'out' },
  "construct.traits": { out: "tied to", back: "tied to", side: 'out' },
  "construct.zones": { out: "tied to", back: "tied to", side: 'out' },
  "creature.abilities": { out: "can use", back: "ability of", side: 'out' },
  "creature.actions": { out: "can use", back: "ability of", side: 'out' },
  "creature.languages": { out: "knows", back: "known by", side: 'out' },
  "creature.location": { out: "found at", back: "location of", side: 'out' },
  "creature.species": { out: "belongs to", back: "includes", side: 'out' },
  "creature.traits": { out: "has", back: "trait of", side: 'out' },
  "creature.zone": { out: "lives in", back: "home to", side: 'out' },
  "event.abilities": { out: "involves", back: "involved in", side: 'out' },
  "event.characters": { out: "known to", back: "knows of", side: 'back' },
  "event.collectives": { out: "involves", back: "involved in", side: 'out' },
  "event.constructs": { out: "involves", back: "involved in", side: 'out' },
  "event.creatures": { out: "involves", back: "involved in", side: 'out' },
  "event.families": { out: "involves", back: "involved in", side: 'out' },
  "event.institutions": { out: "involves", back: "involved in", side: 'out' },
  "event.languages": { out: "involves", back: "involved in", side: 'out' },
  "event.locations": { out: "involves", back: "involved in", side: 'out' },
  "event.objects": { out: "involves", back: "involved in", side: 'out' },
  "event.phenomena": { out: "involves", back: "involved in", side: 'out' },
  "event.relations": { out: "involves", back: "involved in", side: 'out' },
  "event.species": { out: "involves", back: "involved in", side: 'out' },
  "event.titles": { out: "involves", back: "involved in", side: 'out' },
  "event.traits": { out: "involves", back: "involved in", side: 'out' },
  "event.triggers": { out: "triggered by", back: "led to", side: 'out' },
  "event.zones": { out: "involves", back: "involved in", side: 'out' },
  "family.abilities": { out: "carries", back: "runs in", side: 'back' },
  "family.ancestors": { out: "descends from", back: "ancestor of", side: 'out' },
  "family.creatures": { out: "tied to", back: "tied to", side: 'out' },
  "family.estates": { out: "holds", back: "estate of", side: 'back' },
  "family.governs": { out: "governs", back: "governed by", side: 'out' },
  "family.heirlooms": { out: "hands down", back: "heirloom of", side: 'back' },
  "family.languages": { out: "speaks", back: "spoken by", side: 'out' },
  "family.traditions": { out: "keeps", back: "kept by", side: 'out' },
  "family.traits": { out: "carries", back: "runs in", side: 'back' },
  "institution.adversaries": { out: "opposed to", back: "opposed to", side: 'out' },
  "institution.allies": { out: "allied with", back: "allied with", side: 'out' },
  "institution.constructs": { out: "maintains", back: "maintained by", side: 'out' },
  "institution.creatures": { out: "keeps", back: "kept by", side: 'out' },
  "institution.objects": { out: "holds", back: "held by", side: 'out' },
  "institution.parent_institution": { out: "part of", back: "includes", side: 'out' },
  "institution.zones": { out: "claims", back: "claimed by", side: 'out' },
  "language.classification": { out: "belongs to", back: "includes", side: 'out' },
  "language.dialects": { out: "has dialect", back: "dialect of", side: 'back' },
  "language.spread": { out: "used in", back: "uses", side: 'out' },
  "law.adjudicators": { out: "interpreted by", back: "interprets", side: 'out' },
  "law.author": { out: "issued by", back: "issued", side: 'out' },
  "law.enforcers": { out: "enforced by", back: "enforces", side: 'out' },
  "law.locations": { out: "applies in", back: "under", side: 'out' },
  "law.parent_law": { out: "derives from", back: "basis of", side: 'out' },
  "law.penalties": { out: "punishes with", back: "penalty under", side: 'out' },
  "law.prohibitions": { out: "forbids", back: "forbidden by", side: 'out' },
  "law.zones": { out: "applies in", back: "under", side: 'out' },
  "location.building_methods": { out: "builds by", back: "used at", side: 'out' },
  "location.buildings": { out: "has", back: "stands at", side: 'out' },
  "location.cults": { out: "practices", back: "practiced at", side: 'out' },
  "location.currencies": { out: "trades in", back: "currency at", side: 'out' },
  "location.defensive_objects": { out: "defended by", back: "defends", side: 'out' },
  "location.delicacies": { out: "savors", back: "delicacy at", side: 'out' },
  "location.extraction_goods": { out: "extracts", back: "extracted at", side: 'out' },
  "location.extraction_markets": { out: "sends extracted goods to", back: "extraction market of", side: 'out' },
  "location.extraction_methods": { out: "extracts by", back: "used at", side: 'out' },
  "location.fighters": { out: "defended by", back: "defends", side: 'out' },
  "location.founders": { out: "founded by", back: "founder of", side: 'out' },
  "location.governing_title": { out: "governed by", back: "governs", side: 'out' },
  "location.industry_goods": { out: "makes", back: "made at", side: 'out' },
  "location.industry_markets": { out: "sends industry goods to", back: "industry market of", side: 'out' },
  "location.industry_methods": { out: "works by", back: "used at", side: 'out' },
  "location.parent_location": { out: "part of", back: "contains", side: 'out' },
  "location.partner": { out: "partner of", back: "partner of", side: 'out' },
  "location.populations": { out: "home to", back: "residing in", side: 'back' },
  "location.primary_power": { out: "ruled by", back: "rules", side: 'out' },
  "location.rival": { out: "rival of", back: "rival of", side: 'out' },
  "location.secondary_powers": { out: "partly ruled by", back: "partly rules", side: 'out' },
  "location.vehicle": { out: "inside of", back: "contains", side: 'out' },
  "location.zone": { out: "belongs to", back: "includes", side: 'out' },
  "map.location": { out: "shows", back: "shown on", side: 'out' },
  "map.parent_map": { out: "part of", back: "contains", side: 'out' },
  "marker.map": { out: "placed on", back: "holds", side: 'out' },
  "marker.zone": { out: "marks", back: "marked by", side: 'out' },
  "narrative.abilities": { out: "involves", back: "involved in", side: 'out' },
  "narrative.antagonist": { out: "set against", back: "antagonist of", side: 'back' },
  "narrative.characters": { out: "involves", back: "involved in", side: 'out' },
  "narrative.collectives": { out: "involves", back: "involved in", side: 'out' },
  "narrative.conservator": { out: "preserved by", back: "preserves", side: 'out' },
  "narrative.constructs": { out: "involves", back: "involved in", side: 'out' },
  "narrative.creatures": { out: "involves", back: "involved in", side: 'out' },
  "narrative.events": { out: "tells of", back: "told in", side: 'back' },
  "narrative.families": { out: "involves", back: "involved in", side: 'out' },
  "narrative.institutions": { out: "involves", back: "involved in", side: 'out' },
  "narrative.languages": { out: "involves", back: "involved in", side: 'out' },
  "narrative.laws": { out: "involves", back: "involved in", side: 'out' },
  "narrative.locations": { out: "involves", back: "involved in", side: 'out' },
  "narrative.narrator": { out: "told by", back: "narrator of", side: 'back' },
  "narrative.objects": { out: "involves", back: "involved in", side: 'out' },
  "narrative.parent_narrative": { out: "part of", back: "contains", side: 'out' },
  "narrative.phenomena": { out: "involves", back: "involved in", side: 'out' },
  "narrative.protagonist": { out: "centers on", back: "protagonist of", side: 'back' },
  "narrative.relations": { out: "involves", back: "involved in", side: 'out' },
  "narrative.species": { out: "involves", back: "involved in", side: 'out' },
  "narrative.titles": { out: "involves", back: "involved in", side: 'out' },
  "narrative.traits": { out: "involves", back: "involved in", side: 'out' },
  "narrative.zones": { out: "involves", back: "involved in", side: 'out' },
  "object.abilities": { out: "grants", back: "granted by", side: 'out' },
  "object.affinities": { out: "resonates with", back: "resonates with", side: 'out' },
  "object.consumes": { out: "consumes", back: "consumed by", side: 'out' },
  "object.effects": { out: "causes", back: "caused by", side: 'out' },
  "object.language": { out: "needs", back: "needed for", side: 'out' },
  "object.location": { out: "is at", back: "holds", side: 'out' },
  "object.materials": { out: "made of", back: "material of", side: 'out' },
  "object.parent_object": { out: "part of", back: "contains", side: 'out' },
  "object.technology": { out: "uses", back: "used in", side: 'out' },
  "phenomenon.catalysts": { out: "sparked by", back: "sparks", side: 'out' },
  "phenomenon.empowerments": { out: "tied to", back: "tied to", side: 'out' },
  "phenomenon.environments": { out: "occurs at", back: "site of", side: 'out' },
  "phenomenon.system": { out: "part of", back: "includes", side: 'out' },
  "phenomenon.triggers": { out: "triggered by", back: "triggers", side: 'out' },
  "phenomenon.wielders": { out: "wielded by", back: "wields", side: 'back' },
  "pin.map": { out: "placed on", back: "holds", side: 'out' },
  "relation.abilities": { out: "involves", back: "involved in", side: 'out' },
  "relation.actor": { out: "centers on", back: "center of", side: 'out' },
  "relation.characters": { out: "involves", back: "involved in", side: 'out' },
  "relation.collectives": { out: "involves", back: "involved in", side: 'out' },
  "relation.constructs": { out: "involves", back: "involved in", side: 'out' },
  "relation.creatures": { out: "involves", back: "involved in", side: 'out' },
  "relation.events": { out: "involves", back: "involved in", side: 'out' },
  "relation.families": { out: "involves", back: "involved in", side: 'out' },
  "relation.institutions": { out: "involves", back: "involved in", side: 'out' },
  "relation.languages": { out: "involves", back: "involved in", side: 'out' },
  "relation.locations": { out: "involves", back: "involved in", side: 'out' },
  "relation.narratives": { out: "involves", back: "involved in", side: 'out' },
  "relation.objects": { out: "involves", back: "involved in", side: 'out' },
  "relation.phenomena": { out: "involves", back: "involved in", side: 'out' },
  "relation.species": { out: "involves", back: "involved in", side: 'out' },
  "relation.titles": { out: "involves", back: "involved in", side: 'out' },
  "relation.traits": { out: "involves", back: "involved in", side: 'out' },
  "relation.zones": { out: "involves", back: "involved in", side: 'out' },
  "species.adaptations": { out: "adapted with", back: "adaptation of", side: 'out' },
  "species.affinities": { out: "tied to", back: "tied to", side: 'out' },
  "species.locations": { out: "found at", back: "home to", side: 'out' },
  "species.nourishment": { out: "feeds on", back: "food for", side: 'out' },
  "species.parent_species": { out: "subspecies of", back: "parent species of", side: 'out' },
  "species.reproduction": { out: "reproduces by", back: "reproduction of", side: 'out' },
  "species.traits": { out: "has", back: "trait of", side: 'out' },
  "species.zones": { out: "found in", back: "home to", side: 'out' },
  "title.body": { out: "part of", back: "includes", side: 'out' },
  "title.characters": { out: "tied to", back: "tied to", side: 'out' },
  "title.collectives": { out: "tied to", back: "tied to", side: 'out' },
  "title.constructs": { out: "tied to", back: "tied to", side: 'out' },
  "title.creatures": { out: "tied to", back: "tied to", side: 'out' },
  "title.families": { out: "tied to", back: "tied to", side: 'out' },
  "title.holders": { out: "held by", back: "holds", side: 'back' },
  "title.institutions": { out: "tied to", back: "tied to", side: 'out' },
  "title.issuer": { out: "issued by", back: "issued", side: 'out' },
  "title.languages": { out: "tied to", back: "tied to", side: 'out' },
  "title.laws": { out: "tied to", back: "tied to", side: 'out' },
  "title.locations": { out: "tied to", back: "tied to", side: 'out' },
  "title.objects": { out: "tied to", back: "tied to", side: 'out' },
  "title.phenomena": { out: "tied to", back: "tied to", side: 'out' },
  "title.species": { out: "tied to", back: "tied to", side: 'out' },
  "title.superior_title": { out: "answers to", back: "has authority over", side: 'out' },
  "title.symbols": { out: "marked by", back: "symbol of", side: 'back' },
  "title.zones": { out: "tied to", back: "tied to", side: 'out' },
  "trait.anti_trait": { out: "opposite of", back: "opposite of", side: 'out' },
  "trait.empowered_abilities": { out: "strengthens", back: "strengthened by", side: 'out' },
  "zone.linked_zones": { out: "tied to", back: "tied to", side: 'out' },
  "zone.phenomena": { out: "affected by", back: "affects", side: 'out' },
  "zone.populations": { out: "home to", back: "residing in", side: 'back' },
  "zone.principles": { out: "shaped by", back: "shapes", side: 'out' },
  "zone.titles": { out: "overseen by", back: "oversees", side: 'out' },
};

/** The room profile's pairs (schema-dist `profiles/room.md`, a convention on the 22 types,
 *  never a change to the standard): a parlor's line, board entry, work item, spec, heart,
 *  vote, sitting or member card. An element is a room element when its type and supertype,
 *  each trimmed and compared without regard to case, match one of these AND it carries the
 *  mark (ROOM_MARK, a non-empty string); a pair without the mark is lore (a novel's letters
 *  are Narratives with supertype Message). A lore view leaves room elements out unless the
 *  person asks; the room's own views show them whole. Match with isRoomElement. Source:
 *  `profiles/room.fixture.json`'s `pairs`, checked against the page's table at codegen. */
export const ROOM_PAIRS: ReadonlyArray<{ readonly type: ElementType; readonly supertype: string }> = [
  { type: 'narrative', supertype: 'Message' },
  { type: 'narrative', supertype: 'Board' },
  { type: 'narrative', supertype: 'Report' },
  { type: 'relation', supertype: 'Work item' },
  { type: 'construct', supertype: 'Spec' },
  { type: 'relation', supertype: 'Heart' },
  { type: 'relation', supertype: 'Take' },
  { type: 'relation', supertype: 'Vote' },
  { type: 'event', supertype: 'Sitting' },
  { type: 'character', supertype: 'Member' },
];

/** The room profile's mark: the extension field the parlor writes on every room element, the id
 *  of the world (a world's parlor) or of the sitting (a workshop) the room belongs to. Source:
 *  `profiles/room.fixture.json`'s `mark.field`, checked against room.md at codegen. */
export const ROOM_MARK = 'x_room_of' as const;

/** The reading aids (schema-dist `profiles/lens.md` rule 4 and `profiles/room.md`): the charter, its
 *  guide and its domains, which every tool's front door shows first and a lore view leaves out. An
 *  element is one when its type and supertype, each trimmed and compared without regard to case, match
 *  one of these AND it carries the mark READING_AID_MARK; the pair without the mark is lore (a kingdom's
 *  Charter in a novel's world). Module-internal: match with isCharterElement. Source:
 *  `profiles/lens.fixture.json`'s `reading_aid_pairs`, as it writes them, checked against the pages. */
export const READING_AID_PAIRS: ReadonlyArray<{ readonly type: ElementType; readonly supertype: string }> = [
  { type: 'law', supertype: 'charter' },
  { type: 'construct', supertype: 'guide' },
  { type: 'construct', supertype: 'domain' },
];

/** The reading aids' mark: the id of the world the aid belongs to. Source: `profiles/lens.fixture.json`'s
 *  `reading_aid_mark.field`, checked against lens.md and room.md at codegen. Module-internal. */
export const READING_AID_MARK = 'x_charter_of' as const;

/** The charter profile's three pairs (schema-dist `profiles/charter.md`): the Charter (the rules here), the
 *  Guide (start here) and the Domains (the places in the world), each with the aid it is. An element is a
 *  reading aid when its type and supertype, each trimmed and compared without regard to case, match one
 *  of these AND it carries the mark `x_charter_of`, read by presence: match with isCharterElement, read
 *  the packet with charterOf. Source: `profiles/charter.fixture.json`'s `pairs`, checked against the
 *  page's table and the lens fixture's reading_aid_pairs. */
export const CHARTER_PAIRS: ReadonlyArray<{ readonly type: ElementType; readonly supertype: string; readonly aid: 'charter' | 'guide' | 'domain' }> = [
  { type: 'law', supertype: 'Charter', aid: 'charter' },
  { type: 'construct', supertype: 'Guide', aid: 'guide' },
  { type: 'construct', supertype: 'Domain', aid: 'domain' },
];

/** A row of views.json: how elements of one kind are shown. */
export interface OwViewRow {
  /** The row's own name, distinct in the table. */
  readonly id: string;
  /** What the row matches: a type, a type with a supertype, or a profile's pair (`type/Supertype`), which
   *  matches only with that profile's mark, by its own reader (room: isRoomElement; charter: isCharterElement). */
  readonly kind: { readonly type: string; readonly supertype?: string } | { readonly profile: string; readonly pair: string };
  /** The page that defines the kind. */
  readonly from: string;
  /** The fields that give the one sentence, the first that holds something winning. */
  readonly sentence?: readonly string[];
  /** The fields shown open first, in order. */
  readonly lead?: readonly string[];
  /** The fields shown folded, each under its label. */
  readonly fold?: readonly { readonly field: string; readonly label: string }[];
  /** The layout, one of the table's `layouts`; `by` the link a conversation follows. */
  readonly layout: { readonly name: string; readonly by?: string };
  /** Marks this kind's page shows at its head after the table's own banners. */
  readonly banner?: readonly string[];
}

/** views.json without its `_meta`: the banners every page shows, the layouts, the rows. */
export interface OwViewsTable {
  readonly version: 3;
  readonly banners: readonly { readonly mark: string; readonly defined_by: string }[];
  readonly layouts: { readonly [name: string]: string };
  readonly rows: readonly OwViewRow[];
}

/** How an element is shown by its kind: the distribution's `views.json` sidecar (serial 113 on), checked
 *  against the walk and the profiles' pairs at codegen, without its `_meta`. Presentation, NOT part of the
 *  council-governed OnlyWorlds standard, and nothing in it says who may see or do what. Read it with
 *  viewOf; the frozen copy is VIEWS. */
export const VIEWS_TABLE: OwViewsTable = {
  "version": 3,
  "banners": [
    {
      "mark": "known_of",
      "defined_by": "onlyworlds.com, not the standard: a known-of stub, known_of: true (the API document, https://www.onlyworlds.com/api/v2/openapi.json)"
    },
    {
      "mark": "hidden",
      "defined_by": "onlyworlds.com, not the standard: hidden: true, served only to readers who still see the element (the API document, https://www.onlyworlds.com/api/v2/openapi.json)"
    },
    {
      "mark": "x_review_proposed",
      "defined_by": "profiles/review.md"
    },
    {
      "mark": "x_review_checked",
      "defined_by": "profiles/review.md"
    },
    {
      "mark": "x_served_trimmed",
      "defined_by": "onlyworlds.com, not the standard: ids the server left out of a list, the field named (the API document, https://www.onlyworlds.com/api/v2/openapi.json; profiles/message.md reads it)"
    }
  ],
  "layouts": {
    "document": "the fields in the row's order, each drawn once: lead open, then the rest, then fold; a field the row names in both lead and fold is drawn in the lead. The rest are the type's section fields in the schema's own order (schema/<type>.yaml: its sections as listed, and each section's fields as listed) that the row puts in neither lead nor fold. A generic link (a Pin's `element`) is one field of the order, under its schema name and at its place, never its two keys as two entries: it is read as the two keys schema.json gives it (`type_key`, `id_key`), and it holds something only when both are strings with something left after trimming; one alone, or both empty, holds nothing. A field that holds nothing (absent, null, a string with nothing left after trimming, a list with no items, an object with no keys; a list of blank strings holds something here, whatever a banner reads of one) is not drawn: an empty lead field is skipped, and a fold whose field holds nothing draws no fold. A tool that draws empty fields to be filled draws them at their own place in this order; it never moves a field. The base fields outside every section (name, description, supertype, subtype, image_url) are the page's head, unless the row names one in lead or fold, where it is drawn, and only there. A row names only the type's base and section fields, never an extension key, and extension keys and a world's own fields are not in the order. A kind with no row is a document.",
    "conversation": "the element within its chain by the named link, oldest first by created_at, read and ordered as profiles/message.md orders messages, stopping at an id already visited; each line's own fields drawn as a document draws them; a tool that shows one element and no thread draws that element as a document, and this layout asks nothing of it"
  },
  "rows": [
    {
      "id": "report",
      "kind": {
        "profile": "room",
        "pair": "narrative/Report"
      },
      "from": "profiles/report.md",
      "sentence": [
        "description",
        "story"
      ],
      "lead": [
        "description",
        "consequences"
      ],
      "fold": [
        {
          "field": "story",
          "label": "The full report"
        }
      ],
      "layout": {
        "name": "document"
      }
    },
    {
      "id": "charter",
      "kind": {
        "profile": "charter",
        "pair": "law/Charter"
      },
      "from": "profiles/charter.md",
      "sentence": [
        "description"
      ],
      "lead": [
        "description"
      ],
      "layout": {
        "name": "document"
      }
    },
    {
      "id": "message",
      "kind": {
        "type": "narrative",
        "supertype": "Message"
      },
      "from": "profiles/message.md",
      "sentence": [
        "description",
        "story"
      ],
      "lead": [
        "story"
      ],
      "layout": {
        "name": "conversation",
        "by": "parent_narrative"
      }
    },
    {
      "id": "room-line",
      "kind": {
        "profile": "room",
        "pair": "narrative/Message"
      },
      "from": "profiles/room.md, profiles/message.md",
      "sentence": [
        "description",
        "story"
      ],
      "lead": [
        "story"
      ],
      "layout": {
        "name": "conversation",
        "by": "parent_narrative"
      },
      "banner": [
        "x_room_of"
      ]
    }
  ]
};

/** Each type's generic links (Pin's `element`) and the two keys a served body carries for each,
 *  `[type_key, id_key]`, from the walk's decode_schema. Read by viewOf; not exported. */
export const GENERIC_LINKS: { readonly [type: string]: { readonly [field: string]: readonly [string, string] } } = {"pin": {"element": ["element_type", "element_id"]}};

/** Each field's sentence from the standard (the schema's `desc`, as written): `base` for the fields
 *  every element has, `types` for each type's own, `world` for the World's. Pin's generic `element`
 *  also gives its two data keys, `element_type` and `element_id`, the link's sentence with a half-note.
 *  Source: the walk's decode_schema, which is schema-dist's schema.json. Read by fieldDescription. */
export const FIELD_DESCRIPTIONS: {
  readonly base: { readonly [field: string]: string };
  readonly types: { readonly [type: string]: { readonly [field: string]: string } };
  readonly world: { readonly [field: string]: string };
} = {
  base: {
    "id": "Unique identifier for the element, a UUID. New ids are minted as uuidv7; ids minted earlier as uuidv4 remain valid",
    "name": "Name of the element",
    "description": "Any kind of details about the element",
    "supertype": "The top level classification of the element within its type",
    "subtype": "The sub level classification through which the element is further sorted within its type",
    "image_url": "URL to an image representing the element",
    "world": "UUID of the world the element is part of",
  },
  types: {
    ability: {
      "activation": "Method or conditions under which the ability is activated",
      "duration": "Length of time the ability remains active or its effects persist, in the world's time unit (World time_basic_unit)",
      "potency": "Relative measure of the ability's inherent potency or force, used for scaling or comparison purposes",
      "range": "Effective reach or distance at which the ability can be used, in the world's distance unit (World distance_unit)",
      "effects": "Phenomena that result from the ability's use, such as environmental changes or sensory effects",
      "challenges": "Describes specific difficulties or constraints that make the ability hard to master or use effectively",
      "talents": "Traits that naturally enhance or improve performance with this ability",
      "requisites": "Constructs that must be satisfied for the ability to be used, such as rituals, permissions, or required roles",
      "prevalence": "How widely the ability is known or practiced, among whom, and how it has spread",
      "tradition": "The school, custom, or teaching, as a construct, in which this ability is practiced",
      "source": "The phenomenon that serves as the enabling force or condition that allows this ability to function",
      "locus": "Location where the ability is most strongly rooted, developed, or traditionally practiced",
      "instruments": "Objects or tools required to activate, channel, or perform the ability",
      "systems": "Frameworks, magical or otherwise, that the ability is associated with",
    },
    collective: {
      "composition": "Internal structure or demographic makeup of the collective",
      "count": "Number of members in the collective (approximate or exact)",
      "formation_date": "Date the collective was formed, in the world's time unit (World time_basic_unit)",
      "operator": "Institution that manages or directs the collective",
      "equipment": "Tools or gear in possession of and/or regularly used by the collective",
      "activity": "Primary behaviors or actions the collective engages in",
      "disposition": "Usual temper and attitude of the collective, and how steady or volatile it is",
      "state": "Current condition or operational status of the collective",
      "abilities": "Abilities commonly shared among members of the collective, or abilities of that collective as a whole",
      "symbolism": "Cultural expressions, rituals, or symbols that unify or distinguish the collective",
      "species": "Species that compose or participate in the collective",
      "characters": "Characters who are members of the collective",
      "creatures": "Creatures associated with or included in the collective",
      "phenomena": "Phenomena that influence or characterize the collective",
    },
    character: {
      "physicality": "The character's visible physical features and body attributes",
      "mentality": "The character's mindset, emotional tone, and style of thinking",
      "height": "The character's approximate or exact height, in the world's length unit (World length_unit)",
      "weight": "The character's approximate or exact weight, in the world's mass unit (World mass_unit)",
      "species": "Species the character might belong to",
      "traits": "Traits for notable behavioral, physical, or systemic characteristics",
      "abilities": "Abilities the character might perform, control, or invoke",
      "background": "History, upbringing, or formative experiences of the character",
      "motivations": "Core desires, goals, or values that drive the character's choices and behavior",
      "birth_date": "Moment of birth, in the world's time unit (World time_basic_unit)",
      "birthplace": "Location where the character was born",
      "languages": "Languages the character can understand, speak, or use for communication",
      "reputation": "How the character is seen: what others say and think of them, by whom and where",
      "location": "The character's present physical location",
      "objects": "Key objects owned by or symbolically linked to the character",
      "institutions": "Institutions the character is affiliated with",
      "charisma": "Ability to attract, inspire, and influence others",
      "coercion": "Capacity to dominate, intimidate, or apply force to shape outcomes",
      "competence": "Skill in planning, understanding, and managing complex systems or situations",
      "compassion": "Willingness to empathize with and care for others",
      "creativity": "Ability to generate novel ideas, perspectives, or solutions",
      "courage": "Readiness to face danger, risk, or adversity",
      "family": "Families the character belongs to by blood or adoption",
      "friends": "Characters the character considers close allies or companions",
      "rivals": "Characters the character is in active opposition or competition with",
      "level": "Progression rank of the character in a game system",
      "hit_points": "Total health available to the character",
      "STR": "Physical force and carrying capacity",
      "DEX": "Agility, coordination, and reflexes",
      "CON": "Endurance and resistance to strain",
      "INT": "Reasoning, memory, and learning",
      "WIS": "Intuition, awareness, and judgment",
      "CHA": "Persuasiveness and personal magnetism",
    },
    construct: {
      "rationale": "The internal reasoning, structure, or justification of how the construct functions or makes sense within the world",
      "history": "The historical development or ideation of the construct, and its place in wider historical contexts",
      "status": "The present condition or operational status of the construct",
      "reach": "The geographic, cultural, or political extent of the construct's influence",
      "start_date": "The point in time when the construct began or was first established, in the world's time unit (World time_basic_unit)",
      "end_date": "The point in time when the construct ceased to function or lost its meaning, in the world's time unit (World time_basic_unit)",
      "founder": "Character who conceived or initiated the construct",
      "custodian": "Institution maintaining, enforcing, or exploiting the construct",
      "characters": "Characters relevant to the construct",
      "objects": "Objects relevant to the construct",
      "locations": "Locations relevant to the construct",
      "species": "Species relevant to the construct",
      "creatures": "Creatures relevant to the construct",
      "institutions": "Institutions relevant to the construct",
      "traits": "Traits relevant to the construct",
      "collectives": "Collectives relevant to the construct",
      "zones": "Zones relevant to the construct",
      "abilities": "Abilities relevant to the construct",
      "phenomena": "Phenomena relevant to the construct",
      "languages": "Languages relevant to the construct",
      "families": "Families relevant to the construct",
      "relations": "Relations relevant to the construct",
      "titles": "Titles relevant to the construct",
      "constructs": "Other constructs relevant to the construct",
      "events": "Events relevant to the construct",
      "narratives": "Narratives relevant to the construct",
    },
    creature: {
      "appearance": "Visual description of the creature",
      "weight": "Approximate or exact weight of the creature, in the world's mass unit (World mass_unit)",
      "height": "Approximate height of the creature, in the world's length unit (World length_unit)",
      "species": "Species this creature belongs to",
      "habits": "Typical behaviors, instincts, or recurring actions the creature tends to display",
      "demeanor": "The emotional tone or attitude the creature conveys through posture, expression, or aggression",
      "traits": "Traits that influence the creature's behavior, capabilities, or appearance",
      "abilities": "Innate or learned abilities the creature can perform or activate",
      "languages": "Languages the creature can understand, speak, or otherwise use to communicate",
      "status": "Current condition or situation of the creature",
      "birth_date": "The time of the creature's birth, in the world's time unit (World time_basic_unit)",
      "location": "Specific location where the creature is currently found or most associated with",
      "zone": "Larger area or region commonly inhabited or currently claimed by the creature",
      "challenge_rating": "Difficulty or threat level of the creature in a gameplay context",
      "hit_points": "Total health or durability value in combat",
      "armor_class": "Defense rating against physical attacks or effects",
      "speed": "Typical movement speed, in the world's distance unit (World distance_unit) per round",
      "actions": "Combat or tactical abilities the creature can perform or use",
    },
    event: {
      "history": "Historical context and background of the event",
      "challenges": "Adversity or difficulties faced during the event",
      "consequences": "Outcomes and impacts resulting from the event",
      "start_date": "Date on which the event began, in the world's time unit (World time_basic_unit)",
      "end_date": "Date on which the event concluded, in the world's time unit (World time_basic_unit)",
      "triggers": "Events that precipitated this event",
      "characters": "Characters who know about the event: they were present, aware of it, or involved in it",
      "objects": "Objects relevant to the event",
      "locations": "Locations relevant to the event",
      "species": "Species relevant to the event",
      "creatures": "Creatures relevant to the event",
      "institutions": "Institutions relevant to the event",
      "traits": "Traits relevant to the event",
      "collectives": "Groups or collectives relevant to the event",
      "zones": "Zones relevant to the event",
      "abilities": "Abilities relevant to the event",
      "phenomena": "Natural or supernatural phenomena relevant to the event",
      "languages": "Languages relevant to the event",
      "families": "Families relevant to the event",
      "relations": "Interpersonal or political relations relevant to the event",
      "titles": "Titles relevant to the event",
      "constructs": "Concepts, systems or other constructs relevant to the event",
    },
    family: {
      "spirit": "The core values or shared ethos that the family embodies",
      "history": "Background or origin story of the family",
      "traditions": "Cultural practices, symbols, or customs overseen by the family",
      "traits": "Traits possibly found among members of the family",
      "abilities": "Abilities or special qualities possibly present in the family",
      "languages": "Languages spoken by, or associated with the family",
      "ancestors": "Notable forebears or historic characters in the family's lineage",
      "reputation": "Current social, political, or general standing of the family",
      "estates": "Key locations owned, governed, or symbolically tied to the family",
      "governs": "Institutions administered or managed by the family",
      "heirlooms": "Important objects or artifacts handed down by the family",
      "creatures": "Creatures owned, bonded to, or representing the family",
    },
    institution: {
      "doctrine": "Core belief, mission, or purpose that drives the institution",
      "founding_date": "Date when the institution was established, in the world's time unit (World time_basic_unit)",
      "parent_institution": "Institution that governs, embodies, or originated this one",
      "zones": "Areas the institution controls or claims authority over",
      "objects": "Significant objects owned or tied to the institution's operations, holdings, or identity",
      "creatures": "Creatures under the institution's protection, use, or symbolic control",
      "status": "Current political, cultural, or functional standing of the institution in the world",
      "allies": "Institutions this one actively cooperates or aligns with",
      "adversaries": "Institutions this one opposes, competes with, or is in conflict with",
      "constructs": "Conceptual, procedural, or structural systems created or maintained by the institution",
    },
    language: {
      "phonology": "The language's sound systems, including phonemes, tone, and pronunciation rules",
      "grammar": "Rules governing syntax, morphology, and sentence structure",
      "lexicon": "Vocabulary principles or full word lists used in the language",
      "writing": "Script or notation system used to represent the language in written form",
      "classification": "Linguistic group or typological category the language belongs to",
      "status": "Current vitality, reputation, or dominance of the language",
      "spread": "Geographical areas where the language is used or spoken",
      "dialects": "Variants or dialect languages derived from the language",
    },
    law: {
      "declaration": "The formal wording, expression, or decree of the law",
      "purpose": "The intent, motivation, or justification for the law's creation",
      "date": "Date the law was formally established, in the world's time unit (World time_basic_unit)",
      "parent_law": "A law that this law derives from, modifies, or enhances",
      "penalties": "Consequences intended to be applied when the law is contravened",
      "author": "The institution that created or issued the law",
      "locations": "Locations where the law is supported or enforced",
      "zones": "Zones where the law is supported or enforced",
      "prohibitions": "Things that the law explicitly or effectively forbids",
      "adjudicators": "Titles responsible for interpreting or ruling on the law's application and jurisdiction",
      "enforcers": "Titles responsible for enforcing or imposing the law",
    },
    location: {
      "form": "Visual and environmental aspects of the location",
      "function": "Main use, role, or purpose of the location within the world",
      "founding_date": "Date on which the location was founded, established, or designated, in the world's time unit (World time_basic_unit)",
      "parent_location": "Wider location that this location is part of",
      "vehicle": "The Object this place is the inside of: a ship, a train, an airship, a walking city, a station that moves. Set it when the place moves with the thing; a place inside another place uses parent_location instead",
      "populations": "Distinct collective groups or communities residing within the location",
      "political_climate": "Political structure, stability, and dynamics of the location",
      "primary_power": "Institution that has the highest degree of political control over the location",
      "governing_title": "Title of the office that governs the location, assigned by its primary power",
      "secondary_powers": "Institutions with significant political control",
      "zone": "Zone of interest that is associated with the location",
      "rival": "Location with an active, traditional, or historical rivalry with this one",
      "partner": "Location with active, cooperative, or historical ties to this one",
      "customs": "Cultural practices, habits, or festivals",
      "founders": "Individual(s) who founded or named the location",
      "cults": "Significant religious constructs practiced or recognized at the location",
      "delicacies": "Organisms or other species locally consumed or celebrated as specialty foods",
      "extraction_methods": "Techniques or strategies used to gather natural resources",
      "extraction_goods": "Products and materials that are gathered or obtained",
      "industry_methods": "Techniques or workflows used to refine or manufacture goods",
      "industry_goods": "Products and materials that are refined or manufactured",
      "infrastructure": "Roads, ports, and other physical systems that enable the movement of goods and people",
      "extraction_markets": "Locations that receive extracted goods through trade, interchange, or seizure",
      "industry_markets": "Locations that receive industrial goods through trade, interchange, or seizure",
      "currencies": "Trade media recognized or circulated at the location",
      "architecture": "Look, form, and materials used in the built environment and location design",
      "buildings": "Notable structural objects at the location",
      "building_methods": "Techniques or systems used to construct structures at the location",
      "defensibility": "Qualities of natural, constructed, and implemented defenses at the location",
      "elevation": "Height or elevation of the location relative to surrounding terrain, in the world's distance unit (World distance_unit)",
      "fighters": "Military units or forces responsible for defending the location",
      "defensive_objects": "Objects or installations for defending the location",
    },
    map: {
      "background_color": "Color of the space around the map when zoomed out",
      "hierarchy": "Orders the maps that stand side by side (floors, decks, layers): the maps with the same parent_map; without one, the maps of the same location; without either, the maps of the world itself. Lower is deeper or earlier. Nesting is said by parent_map and location, not by this number",
      "width": "In pixels",
      "height": "In pixels",
      "depth": "In pixels",
      "parent_map": "Map within which this map is contained",
      "location": "Location element that this map represents",
    },
    marker: {
      "map": "Map this marker is placed on",
      "zone": "Zone that this marker helps to define",
      "x": "x coordinate, from bottom left of the map",
      "y": "y coordinate, from bottom left of the map",
      "z": "z coordinate, in case of depth",
      "order": "Sequence position when markers define a polygon or line (0 = first point); without it, markers keep the order they were made in",
    },
    narrative: {
      "story": "Content of the narrative, as told or remembered",
      "consequences": "Outcomes or legacy of the narrative",
      "start_date": "Date when the narrative is first told or recorded, in the world's time unit (World time_basic_unit); the span it recounts lives on its events",
      "end_date": "Date when the narrative stops being told, in the world's time unit (World time_basic_unit); empty while it is still told",
      "order": "Position of this narrative within a parent narrative's sequence",
      "parent_narrative": "Larger narrative that this narrative takes place in",
      "protagonist": "Primary character of the narrative",
      "antagonist": "Opposing character of the narrative",
      "narrator": "Character credited with telling or recording the narrative",
      "conservator": "Institution that preserves or curates the narrative",
      "events": "Events relevant to the narrative",
      "characters": "Characters relevant to the narrative",
      "objects": "Objects relevant to the narrative",
      "locations": "Locations relevant to the narrative",
      "species": "Species relevant to the narrative",
      "creatures": "Creatures relevant to the narrative",
      "institutions": "Institutions relevant to the narrative",
      "traits": "Traits relevant to the narrative",
      "collectives": "Groups relevant to the narrative",
      "zones": "Zones relevant to the narrative",
      "abilities": "Abilities relevant to the narrative",
      "phenomena": "Phenomena relevant to the narrative",
      "languages": "Languages relevant to the narrative",
      "families": "Families relevant to the narrative",
      "relations": "Relationships relevant to the narrative",
      "titles": "Titles relevant to the narrative",
      "constructs": "Constructs relevant to the narrative",
      "laws": "Laws relevant to the narrative",
    },
    object: {
      "aesthetics": "Appearance, design, or visual presentation of the object",
      "weight": "Approximate or exact mass of the object, in the world's mass unit (World mass_unit)",
      "amount": "The number of identical units in this object entry",
      "parent_object": "Larger object that this one is part of or contained within",
      "materials": "The physical matter that constitutes the object",
      "technology": "Mechanisms relating to the object's design or operation",
      "utility": "Intended purpose or primary use of the object",
      "effects": "Phenomena potentially triggered or emitted on object use",
      "abilities": "Abilities that the object grants or enables",
      "consumes": "What might be used or depleted on object use",
      "origins": "Background or history of the object",
      "location": "Physical place where the object is currently located or stored",
      "language": "Required to read, understand, or activate the object",
      "affinities": "Traits that resonate with or enhance the object's use, function, or effects",
    },
    phenomenon: {
      "expression": "How the phenomenon manifests or takes shape in the world",
      "effects": "The primary outcomes or changes caused by the phenomenon",
      "duration": "The amount of time the phenomenon lasts, in the world's time unit (World time_basic_unit)",
      "catalysts": "Objects or materials that initiate or enhance the phenomenon",
      "empowerments": "Abilities that initiate or enhance the phenomenon, or are initiated or enhanced by it",
      "mythology": "Cultural, religious, or narrative meaning associated with the phenomenon",
      "system": "Broader phenomenon that this one is part of or linked to",
      "triggers": "Conceptual mechanisms or patterns that cause the phenomenon to activate",
      "wielders": "Characters capable of intentionally directing or controlling the phenomenon",
      "environments": "Locations where the phenomenon occurs or is known to manifest",
    },
    pin: {
      "map": "Map that the pin is placed on",
      "element": "The element this pin places on the map, of any type",
      "element_type": "The element this pin places on the map, of any type (type discriminator half of the generic link)",
      "element_id": "The element this pin places on the map, of any type (UUID half of the generic link)",
      "x": "x coordinate, from bottom left of the map",
      "y": "y coordinate, from bottom left of the map",
      "z": "z coordinate, in case of depth (optional)",
    },
    relation: {
      "background": "History and origin of the relation",
      "start_date": "Date when the relation began, in the world's time unit (World time_basic_unit)",
      "end_date": "Date when the relation ended if any, in the world's time unit (World time_basic_unit)",
      "intensity": "Strength of the relation, on a relative scale of 0 to 100",
      "actor": "Primary character defining the relation",
      "events": "Events where the relation is involved or relevant",
      "characters": "Characters relevant to the relation",
      "objects": "Objects relevant to the relation",
      "locations": "Locations relevant to the relation",
      "species": "Species relevant to the relation",
      "creatures": "Creatures relevant to the relation",
      "institutions": "Institutions relevant to the relation",
      "traits": "Traits relevant to the relation",
      "collectives": "Collectives relevant to the relation",
      "zones": "Zones relevant to the relation",
      "abilities": "Abilities relevant to the relation",
      "phenomena": "Phenomena relevant to the relation",
      "languages": "Languages relevant to the relation",
      "families": "Families relevant to the relation",
      "titles": "Titles relevant to the relation",
      "constructs": "Concepts, contracts, or principles relevant to the relation",
      "narratives": "Narratives relevant to the relation",
    },
    species: {
      "appearance": "Typical physical or form features of the species",
      "life_span": "Average or typical life expectancy of an individual, in the world's time unit (World time_basic_unit)",
      "weight": "Average or typical adult weight, in the world's mass unit (World mass_unit)",
      "nourishment": "Other species consumed as food sources",
      "reproduction": "Reproductive method(s) of the species",
      "adaptations": "Special physiological or evolutionary abilities",
      "instincts": "Innate behavioral drives and survival tendencies",
      "sociality": "Typical patterns of social behavior",
      "temperament": "Overall behavioral disposition",
      "communication": "How members of the species typically communicate",
      "aggression": "General aggressiveness level, on relative scale of 0 to 100",
      "traits": "Traits associated with the species",
      "role": "The species' ecological or cultural function in the world",
      "parent_species": "Species that the species is considered a subspecies of",
      "locations": "Locations associated with the species or its habitat",
      "zones": "Zones associated with the species or its habitat",
      "affinities": "Phenomena associated with the species or its behavior",
    },
    title: {
      "authority": "Rights or powers granted by the title",
      "eligibility": "Conditions or qualifications for receiving or holding the title",
      "grant_date": "Date on which the title was created or first granted, in the world's time unit (World time_basic_unit); a holder's own span is a Relation, not this field",
      "revoke_date": "Date on which the title ended or was abolished, in the world's time unit (World time_basic_unit); a holder's own span is a Relation, not this field",
      "issuer": "Institution that formally created or granted the title",
      "body": "Institution in which the title functions or holds relevance",
      "superior_title": "Another title that has authority over this one",
      "holders": "Characters who currently hold or represent the title",
      "symbols": "Objects that symbolize or authorize the title",
      "status": "Current state or general condition of the title",
      "history": "Background information on the title's origin, evolution, or significance",
      "characters": "Characters otherwise relevant to the title",
      "institutions": "Institutions relevant to the title",
      "families": "Families relevant to the title",
      "zones": "Zones relevant to the title",
      "locations": "Locations relevant to the title",
      "objects": "Objects otherwise relevant to the title",
      "constructs": "Constructs relevant to the title",
      "laws": "Laws relevant to the title",
      "collectives": "Collectives relevant to the title",
      "creatures": "Creatures relevant to the title",
      "phenomena": "Phenomena relevant to the title",
      "species": "Species relevant to the title",
      "languages": "Languages relevant to the title",
    },
    trait: {
      "social_effects": "Relating to social relationships, reputation, or interaction dynamics",
      "physical_effects": "Relating to physical changes, limitations, or enhancements",
      "functional_effects": "Relating to practical or learned performance or aptitude",
      "personality_effects": "Relating to temperament, mental state, or personality expression",
      "behaviour_effects": "Relating to visible aspects and patterns of behavior",
      "charisma": "Affecting a character's charisma score",
      "coercion": "Affecting a character's coercion score",
      "competence": "Affecting a character's competence score",
      "compassion": "Affecting a character's compassion score",
      "creativity": "Affecting a character's creativity score",
      "courage": "Affecting a character's courage score",
      "significance": "Describes the trait's societal, symbolic, or systemic presence",
      "anti_trait": "Opposing trait that contradicts or nullifies the trait",
      "empowered_abilities": "Abilities strengthened or enabled by the trait",
    },
    zone: {
      "role": "The operational function or intent of the zone",
      "shape": "How the zone's markers are joined: polygon (a closed area: the last marker joins the first) or line (an open path, drawn in marker order). Lowercase. Empty, absent, or any other value means the shape is not stated, and a reader draws a polygon",
      "start_date": "Date when the zone becomes extant or relevant, in the world's time unit (World time_basic_unit)",
      "end_date": "Date when the zone ceases to be meaningful or enforced, in the world's time unit (World time_basic_unit)",
      "phenomena": "Phenomena that affect, define, or occur within the zone",
      "linked_zones": "Other zones that are associated with the zone",
      "context": "Historical and key knowledge about the zone",
      "populations": "Distinct collective groups or communities residing within the zone",
      "titles": "Titles assigned to represent, manage, or protect the zone",
      "principles": "Constructs at work within the zone, upon it, or through it",
    },
  },
  world: {
    "id": "Unique identifier for the world, uuidv7 format",
    "name": "Name of the world",
    "description": "Detailed description of the world",
    "image_url": "URL to an image representing the world",
    "created_at": "When the world was created, as the tool holding it recorded it",
    "updated_at": "When the world's own settings last changed (its name, description, image, time and units)",
    "public_read": "Whether the world can be read by anyone, without a credential",
    "time_format_equivalents": "List of integers representing the equivalent number of basic units for each time format step (e.g., [1, 7, 30, 365] for Day, Week, Month, Year if basic unit is Day)",
    "time_format_names": "List of strings for the names of time format steps (e.g., ['Day', 'Week', 'Month', 'Year'])",
    "time_basic_unit": "The fundamental unit of time measurement (e.g., 'Year', 'Day')",
    "time_range_min": "The earliest point in time representable or tracked in the world's timeline",
    "time_range_max": "The latest point in time representable or tracked in the world's timeline",
    "time_current": "The current point in time within the world's timeline",
    "length_unit": "The unit the world's lengths are counted in (Character and Creature height), as free text. Recommended: 'mm', 'cm', 'm', 'in', 'ft'; a world's own unit ('hands') is shown as written",
    "mass_unit": "The unit the world's masses are counted in (Character, Creature, Object and Species weight), as free text. Recommended: 'g', 'kg', 't', 'lb'; a world's own unit ('stone') is shown as written",
    "distance_unit": "The unit the world's distances are counted in (Ability range, Creature speed, Location elevation), as free text. Recommended: 'm', 'km', 'ft', 'mi'; a world's own unit ('leagues') is shown as written",
  },
};

/** The review profile's label (schema-dist `profiles/review.md`, rule 1): the words a reader that
 *  hands a world on (a context for an AI, a pack, a share) puts on each proposed element it keeps,
 *  one whose `x_review_proposed` is present (a doubt, rule 4, included; an empty mark is settled).
 *  buildAskContext writes it on the element's first line. Source: rule 1's own sentence, read at
 *  codegen. */
export const REVIEW_PROPOSED_LABEL = 'proposed, not yet reviewed' as const;

/** The message profile's pair (schema-dist `profiles/message.md`, a convention on the 22 types,
 *  never a change to the standard): a message between a world's members is a Narrative with this
 *  supertype, the type and supertype each trimmed and compared without regard to case. Match with
 *  isMessage. Source: `profiles/message.fixture.json`'s `pair`, checked against the page and against
 *  ROOM_PAIRS at codegen. */
export const MESSAGE_PAIR: { readonly type: ElementType; readonly supertype: string } = { type: 'narrative', supertype: 'Message' };

/** The message profile's read mark: one Relation per reader with this supertype, the reader's
 *  Character in `readerField`, the ids of the messages read in `messagesField`. Source:
 *  `profiles/message.fixture.json`'s `read_mark`, checked against the page and the walk at codegen. */
export const MESSAGE_READ_MARK = {
  type: 'relation', supertype: 'Read', readerField: 'actor', messagesField: 'narratives',
} as const;

/** The message profile's Note: a member's own line in the world, never a message (addressed to
 *  nobody, never unread, in no thread), a Narrative with this supertype, matched as MESSAGE_PAIR
 *  is. Match with isNote. Source: `profiles/message.fixture.json`'s `note_pair`, checked against the
 *  page at codegen. */
export const NOTE_PAIR: { readonly type: ElementType; readonly supertype: string } = { type: 'narrative', supertype: 'Note' };


// ---------------------------------------------------------------------------
// FIELD_SCHEMA -- per-type field metadata (type, link target, required flag).
//
// GENERATED since 2026-07-29. It was ~650 hand-maintained lines, publicly
// exported, with a test that checked only that its keys matched ELEMENT_TYPES
// and that nothing was still typed 'number' -- not one field name, link target
// or required flag was ever compared to the schema. It was wrong in two places
// when the comparison was finally run:
//
//   collective.equipment  target 'construct' -> 'object'. The founding case of
//     the ruling table (rulings.yaml: collective-equipment-target), ruled on
//     2026-07-23 and fixed the same week in the GENERATED path, while this
//     hand-maintained copy of the same fact in the same package kept shipping
//     the decommissioned v1 value on `latest` for six days. The fix went where
//     someone happened to be looking.
//   relation.relations    removed. A multi_link to 'relation' that does not
//     exist in relation.yaml at all -- a phantom field, exported, that the v2
//     API would 422 on as an unknown key.
//
// Two DECLARED deviations from a naive schema read, both matching what codegen
// already emits for the interfaces:
//   - pin.element is a `generic-link` and is split into element_type (text) +
//     element_id (single_link, target 'any'), which is what the v2 wire serves.
//   - `integer_max` / `max` are deprecated (removal at 5.0.0) and emitted by
//     nothing. The schema's `minimum:` and `maximum:` are advisory -- the wire
//     does not enforce them (rulings.yaml, maximum-is-advisory-and-zero-means-
//     unbounded). The walk's decode_schema and schema.json carry them as display
//     data; flatten_fields, which this table is built from, does not, and no
//     validation is ever generated from one.
//
// `required: true` appears on `name` only, which is all the schema requires since
// canonical 00.30.02 (rulings.yaml: nullable-by-default). Through 4.3.0 this table copied
// the older pin/marker lists, so a form built from it demanded coordinates the server
// does not; 4.4.0 to 4.7.0 dropped them by hand.
// ---------------------------------------------------------------------------

/** Field type definitions for OnlyWorlds elements. */
export type FieldType =
  | 'text'           // Text fields
  | 'integer'        // Positive integers
  /**
   * @deprecated Since 4.1.0. Emitted by nothing, and scheduled for removal in 5.0.0.
   *
   * No `FIELD_SCHEMA` entry has ever carried this type, in the entire history of
   * this repository. It was meant to surface the schema's `maximum:` constraint,
   * and that constraint is **advisory**: the server declares no `MaxValueValidator` and
   * the wire stores `charisma: 9999` against a `maximum: 100` field (201, verbatim).
   * The walk's schema.json carries the bounds as display data (a slider's range),
   * never as a rule, so this type would promise what no field keeps. A public type
   * member meaning "hint the wire ignores" is one consumers read as validation.
   */
  | 'integer_max'
  | 'single_link'    // Single element reference
  | 'multi_link';    // Array of element references

/** Field metadata structure. */
export interface FieldInfo {
  type: FieldType;
  target?: string;    // For link fields: target element type
  /** @deprecated Since 4.1.0. Never populated; removed in 5.0.0. See `FieldType.integer_max`. */
  max?: number;
  required?: boolean; // True only for `name`, the one field the wire requires (rulings.yaml: nullable-by-default)
}

export const FIELD_SCHEMA = {
  ability: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Mechanics
    activation: { type: 'text' },
    duration: { type: 'integer' },
    potency: { type: 'integer' },
    range: { type: 'integer' },
    effects: { type: 'multi_link', target: 'phenomenon' },
    challenges: { type: 'text' },
    talents: { type: 'multi_link', target: 'trait' },
    requisites: { type: 'multi_link', target: 'construct' },
    // World
    prevalence: { type: 'text' },
    tradition: { type: 'single_link', target: 'construct' },
    source: { type: 'single_link', target: 'phenomenon' },
    locus: { type: 'single_link', target: 'location' },
    instruments: { type: 'multi_link', target: 'object' },
    systems: { type: 'multi_link', target: 'construct' }
  },
  character: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Constitution
    physicality: { type: 'text' },
    mentality: { type: 'text' },
    height: { type: 'integer' },
    weight: { type: 'integer' },
    species: { type: 'multi_link', target: 'species' },
    traits: { type: 'multi_link', target: 'trait' },
    abilities: { type: 'multi_link', target: 'ability' },
    // Origins
    background: { type: 'text' },
    motivations: { type: 'text' },
    birth_date: { type: 'integer' },
    birthplace: { type: 'single_link', target: 'location' },
    languages: { type: 'multi_link', target: 'language' },
    // World
    reputation: { type: 'text' },
    location: { type: 'single_link', target: 'location' },
    objects: { type: 'multi_link', target: 'object' },
    institutions: { type: 'multi_link', target: 'institution' },
    // Personality
    charisma: { type: 'integer' },
    coercion: { type: 'integer' },
    competence: { type: 'integer' },
    compassion: { type: 'integer' },
    creativity: { type: 'integer' },
    courage: { type: 'integer' },
    // Social
    family: { type: 'multi_link', target: 'family' },
    friends: { type: 'multi_link', target: 'character' },
    rivals: { type: 'multi_link', target: 'character' },
    // TTRPG
    level: { type: 'integer' },
    hit_points: { type: 'integer' },
    STR: { type: 'integer' },
    DEX: { type: 'integer' },
    CON: { type: 'integer' },
    INT: { type: 'integer' },
    WIS: { type: 'integer' },
    CHA: { type: 'integer' }
  },
  collective: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Formation
    composition: { type: 'text' },
    count: { type: 'integer' },
    formation_date: { type: 'integer' },
    operator: { type: 'single_link', target: 'institution' },
    equipment: { type: 'multi_link', target: 'object' },
    // Dynamics
    activity: { type: 'text' },
    disposition: { type: 'text' },
    state: { type: 'text' },
    abilities: { type: 'multi_link', target: 'ability' },
    symbolism: { type: 'multi_link', target: 'construct' },
    // World
    species: { type: 'multi_link', target: 'species' },
    characters: { type: 'multi_link', target: 'character' },
    creatures: { type: 'multi_link', target: 'creature' },
    phenomena: { type: 'multi_link', target: 'phenomenon' }
  },
  construct: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Nature
    rationale: { type: 'text' },
    history: { type: 'text' },
    status: { type: 'text' },
    reach: { type: 'text' },
    start_date: { type: 'integer' },
    end_date: { type: 'integer' },
    founder: { type: 'single_link', target: 'character' },
    custodian: { type: 'single_link', target: 'institution' },
    // Involves
    characters: { type: 'multi_link', target: 'character' },
    objects: { type: 'multi_link', target: 'object' },
    locations: { type: 'multi_link', target: 'location' },
    species: { type: 'multi_link', target: 'species' },
    creatures: { type: 'multi_link', target: 'creature' },
    institutions: { type: 'multi_link', target: 'institution' },
    traits: { type: 'multi_link', target: 'trait' },
    collectives: { type: 'multi_link', target: 'collective' },
    zones: { type: 'multi_link', target: 'zone' },
    abilities: { type: 'multi_link', target: 'ability' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    languages: { type: 'multi_link', target: 'language' },
    families: { type: 'multi_link', target: 'family' },
    relations: { type: 'multi_link', target: 'relation' },
    titles: { type: 'multi_link', target: 'title' },
    constructs: { type: 'multi_link', target: 'construct' },
    events: { type: 'multi_link', target: 'event' },
    narratives: { type: 'multi_link', target: 'narrative' }
  },
  creature: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Biology
    appearance: { type: 'text' },
    weight: { type: 'integer' },
    height: { type: 'integer' },
    species: { type: 'multi_link', target: 'species' },
    // Behavior
    habits: { type: 'text' },
    demeanor: { type: 'text' },
    traits: { type: 'multi_link', target: 'trait' },
    abilities: { type: 'multi_link', target: 'ability' },
    languages: { type: 'multi_link', target: 'language' },
    // World
    status: { type: 'text' },
    birth_date: { type: 'integer' },
    location: { type: 'single_link', target: 'location' },
    zone: { type: 'single_link', target: 'zone' },
    // TTRPG
    challenge_rating: { type: 'integer' },
    hit_points: { type: 'integer' },
    armor_class: { type: 'integer' },
    speed: { type: 'integer' },
    actions: { type: 'multi_link', target: 'ability' }
  },
  event: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Nature
    history: { type: 'text' },
    challenges: { type: 'text' },
    consequences: { type: 'text' },
    start_date: { type: 'integer' },
    end_date: { type: 'integer' },
    triggers: { type: 'multi_link', target: 'event' },
    // Involves
    characters: { type: 'multi_link', target: 'character' },
    objects: { type: 'multi_link', target: 'object' },
    locations: { type: 'multi_link', target: 'location' },
    species: { type: 'multi_link', target: 'species' },
    creatures: { type: 'multi_link', target: 'creature' },
    institutions: { type: 'multi_link', target: 'institution' },
    traits: { type: 'multi_link', target: 'trait' },
    collectives: { type: 'multi_link', target: 'collective' },
    zones: { type: 'multi_link', target: 'zone' },
    abilities: { type: 'multi_link', target: 'ability' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    languages: { type: 'multi_link', target: 'language' },
    families: { type: 'multi_link', target: 'family' },
    relations: { type: 'multi_link', target: 'relation' },
    titles: { type: 'multi_link', target: 'title' },
    constructs: { type: 'multi_link', target: 'construct' }
  },
  family: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Identity
    spirit: { type: 'text' },
    history: { type: 'text' },
    traditions: { type: 'multi_link', target: 'construct' },
    traits: { type: 'multi_link', target: 'trait' },
    abilities: { type: 'multi_link', target: 'ability' },
    languages: { type: 'multi_link', target: 'language' },
    ancestors: { type: 'multi_link', target: 'character' },
    // World
    reputation: { type: 'text' },
    estates: { type: 'multi_link', target: 'location' },
    governs: { type: 'multi_link', target: 'institution' },
    heirlooms: { type: 'multi_link', target: 'object' },
    creatures: { type: 'multi_link', target: 'creature' }
  },
  institution: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Foundation
    doctrine: { type: 'text' },
    founding_date: { type: 'integer' },
    parent_institution: { type: 'single_link', target: 'institution' },
    // Claims
    zones: { type: 'multi_link', target: 'zone' },
    objects: { type: 'multi_link', target: 'object' },
    creatures: { type: 'multi_link', target: 'creature' },
    // World
    status: { type: 'text' },
    allies: { type: 'multi_link', target: 'institution' },
    adversaries: { type: 'multi_link', target: 'institution' },
    constructs: { type: 'multi_link', target: 'construct' }
  },
  language: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Structure
    phonology: { type: 'text' },
    grammar: { type: 'text' },
    lexicon: { type: 'text' },
    writing: { type: 'text' },
    classification: { type: 'single_link', target: 'construct' },
    // World
    status: { type: 'text' },
    spread: { type: 'multi_link', target: 'location' },
    dialects: { type: 'multi_link', target: 'language' }
  },
  law: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Code
    declaration: { type: 'text' },
    purpose: { type: 'text' },
    date: { type: 'integer' },
    parent_law: { type: 'single_link', target: 'law' },
    penalties: { type: 'multi_link', target: 'construct' },
    // World
    author: { type: 'single_link', target: 'institution' },
    locations: { type: 'multi_link', target: 'location' },
    zones: { type: 'multi_link', target: 'zone' },
    prohibitions: { type: 'multi_link', target: 'construct' },
    adjudicators: { type: 'multi_link', target: 'title' },
    enforcers: { type: 'multi_link', target: 'title' }
  },
  location: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Setting
    form: { type: 'text' },
    function: { type: 'text' },
    founding_date: { type: 'integer' },
    parent_location: { type: 'single_link', target: 'location' },
    vehicle: { type: 'single_link', target: 'object' },
    populations: { type: 'multi_link', target: 'collective' },
    // Politics
    political_climate: { type: 'text' },
    primary_power: { type: 'single_link', target: 'institution' },
    governing_title: { type: 'single_link', target: 'title' },
    secondary_powers: { type: 'multi_link', target: 'institution' },
    zone: { type: 'single_link', target: 'zone' },
    rival: { type: 'single_link', target: 'location' },
    partner: { type: 'single_link', target: 'location' },
    // World
    customs: { type: 'text' },
    founders: { type: 'multi_link', target: 'character' },
    cults: { type: 'multi_link', target: 'construct' },
    delicacies: { type: 'multi_link', target: 'species' },
    // Production
    extraction_methods: { type: 'multi_link', target: 'construct' },
    extraction_goods: { type: 'multi_link', target: 'construct' },
    industry_methods: { type: 'multi_link', target: 'construct' },
    industry_goods: { type: 'multi_link', target: 'construct' },
    // Commerce
    infrastructure: { type: 'text' },
    extraction_markets: { type: 'multi_link', target: 'location' },
    industry_markets: { type: 'multi_link', target: 'location' },
    currencies: { type: 'multi_link', target: 'construct' },
    // Construction
    architecture: { type: 'text' },
    buildings: { type: 'multi_link', target: 'object' },
    building_methods: { type: 'multi_link', target: 'construct' },
    // Defense
    defensibility: { type: 'text' },
    elevation: { type: 'integer' },
    fighters: { type: 'multi_link', target: 'construct' },
    defensive_objects: { type: 'multi_link', target: 'object' }
  },
  map: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Details
    background_color: { type: 'text' },
    hierarchy: { type: 'integer' },
    width: { type: 'integer' },
    height: { type: 'integer' },
    depth: { type: 'integer' },
    parent_map: { type: 'single_link', target: 'map' },
    location: { type: 'single_link', target: 'location' }
  },
  marker: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Details
    map: { type: 'single_link', target: 'map' },
    zone: { type: 'single_link', target: 'zone' },
    x: { type: 'integer' },
    y: { type: 'integer' },
    z: { type: 'integer' },
    order: { type: 'integer' }
  },
  narrative: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Context
    story: { type: 'text' },
    consequences: { type: 'text' },
    start_date: { type: 'integer' },
    end_date: { type: 'integer' },
    order: { type: 'integer' },
    parent_narrative: { type: 'single_link', target: 'narrative' },
    protagonist: { type: 'single_link', target: 'character' },
    antagonist: { type: 'single_link', target: 'character' },
    narrator: { type: 'single_link', target: 'character' },
    conservator: { type: 'single_link', target: 'institution' },
    // Involves
    events: { type: 'multi_link', target: 'event' },
    characters: { type: 'multi_link', target: 'character' },
    objects: { type: 'multi_link', target: 'object' },
    locations: { type: 'multi_link', target: 'location' },
    species: { type: 'multi_link', target: 'species' },
    creatures: { type: 'multi_link', target: 'creature' },
    institutions: { type: 'multi_link', target: 'institution' },
    traits: { type: 'multi_link', target: 'trait' },
    collectives: { type: 'multi_link', target: 'collective' },
    zones: { type: 'multi_link', target: 'zone' },
    abilities: { type: 'multi_link', target: 'ability' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    languages: { type: 'multi_link', target: 'language' },
    families: { type: 'multi_link', target: 'family' },
    relations: { type: 'multi_link', target: 'relation' },
    titles: { type: 'multi_link', target: 'title' },
    constructs: { type: 'multi_link', target: 'construct' },
    laws: { type: 'multi_link', target: 'law' }
  },
  object: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Form
    aesthetics: { type: 'text' },
    weight: { type: 'integer' },
    amount: { type: 'integer' },
    parent_object: { type: 'single_link', target: 'object' },
    materials: { type: 'multi_link', target: 'construct' },
    technology: { type: 'multi_link', target: 'construct' },
    // Function
    utility: { type: 'text' },
    effects: { type: 'multi_link', target: 'phenomenon' },
    abilities: { type: 'multi_link', target: 'ability' },
    consumes: { type: 'multi_link', target: 'construct' },
    // World
    origins: { type: 'text' },
    location: { type: 'single_link', target: 'location' },
    language: { type: 'single_link', target: 'language' },
    affinities: { type: 'multi_link', target: 'trait' }
  },
  phenomenon: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Mechanics
    expression: { type: 'text' },
    effects: { type: 'text' },
    duration: { type: 'integer' },
    catalysts: { type: 'multi_link', target: 'object' },
    empowerments: { type: 'multi_link', target: 'ability' },
    // World
    mythology: { type: 'text' },
    system: { type: 'single_link', target: 'phenomenon' },
    triggers: { type: 'multi_link', target: 'construct' },
    wielders: { type: 'multi_link', target: 'character' },
    environments: { type: 'multi_link', target: 'location' }
  },
  pin: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Details
    map: { type: 'single_link', target: 'map' },
    element_type: { type: 'text' },
    element_id: { type: 'single_link', target: 'any' },
    x: { type: 'integer' },
    y: { type: 'integer' },
    z: { type: 'integer' }
  },
  relation: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Nature
    background: { type: 'text' },
    start_date: { type: 'integer' },
    end_date: { type: 'integer' },
    intensity: { type: 'integer' },
    actor: { type: 'single_link', target: 'character' },
    events: { type: 'multi_link', target: 'event' },
    // Involves
    characters: { type: 'multi_link', target: 'character' },
    objects: { type: 'multi_link', target: 'object' },
    locations: { type: 'multi_link', target: 'location' },
    species: { type: 'multi_link', target: 'species' },
    creatures: { type: 'multi_link', target: 'creature' },
    institutions: { type: 'multi_link', target: 'institution' },
    traits: { type: 'multi_link', target: 'trait' },
    collectives: { type: 'multi_link', target: 'collective' },
    zones: { type: 'multi_link', target: 'zone' },
    abilities: { type: 'multi_link', target: 'ability' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    languages: { type: 'multi_link', target: 'language' },
    families: { type: 'multi_link', target: 'family' },
    titles: { type: 'multi_link', target: 'title' },
    constructs: { type: 'multi_link', target: 'construct' },
    narratives: { type: 'multi_link', target: 'narrative' }
  },
  species: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Biology
    appearance: { type: 'text' },
    life_span: { type: 'integer' },
    weight: { type: 'integer' },
    nourishment: { type: 'multi_link', target: 'species' },
    reproduction: { type: 'multi_link', target: 'construct' },
    adaptations: { type: 'multi_link', target: 'ability' },
    // Psychology
    instincts: { type: 'text' },
    sociality: { type: 'text' },
    temperament: { type: 'text' },
    communication: { type: 'text' },
    aggression: { type: 'integer' },
    traits: { type: 'multi_link', target: 'trait' },
    // World
    role: { type: 'text' },
    parent_species: { type: 'single_link', target: 'species' },
    locations: { type: 'multi_link', target: 'location' },
    zones: { type: 'multi_link', target: 'zone' },
    affinities: { type: 'multi_link', target: 'phenomenon' }
  },
  title: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Mandate
    authority: { type: 'text' },
    eligibility: { type: 'text' },
    grant_date: { type: 'integer' },
    revoke_date: { type: 'integer' },
    issuer: { type: 'single_link', target: 'institution' },
    body: { type: 'single_link', target: 'institution' },
    superior_title: { type: 'single_link', target: 'title' },
    holders: { type: 'multi_link', target: 'character' },
    symbols: { type: 'multi_link', target: 'object' },
    // World
    status: { type: 'text' },
    history: { type: 'text' },
    characters: { type: 'multi_link', target: 'character' },
    institutions: { type: 'multi_link', target: 'institution' },
    families: { type: 'multi_link', target: 'family' },
    zones: { type: 'multi_link', target: 'zone' },
    locations: { type: 'multi_link', target: 'location' },
    objects: { type: 'multi_link', target: 'object' },
    constructs: { type: 'multi_link', target: 'construct' },
    laws: { type: 'multi_link', target: 'law' },
    collectives: { type: 'multi_link', target: 'collective' },
    creatures: { type: 'multi_link', target: 'creature' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    species: { type: 'multi_link', target: 'species' },
    languages: { type: 'multi_link', target: 'language' }
  },
  trait: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Qualitative
    social_effects: { type: 'text' },
    physical_effects: { type: 'text' },
    functional_effects: { type: 'text' },
    personality_effects: { type: 'text' },
    behaviour_effects: { type: 'text' },
    // Quantitative
    charisma: { type: 'integer' },
    coercion: { type: 'integer' },
    competence: { type: 'integer' },
    compassion: { type: 'integer' },
    creativity: { type: 'integer' },
    courage: { type: 'integer' },
    // World
    significance: { type: 'text' },
    anti_trait: { type: 'single_link', target: 'trait' },
    empowered_abilities: { type: 'multi_link', target: 'ability' }
  },
  zone: {
    // Base fields (shared by all elements)
    name: { type: 'text', required: true },
    description: { type: 'text', required: false },
    supertype: { type: 'text', required: false },
    subtype: { type: 'text', required: false },
    image_url: { type: 'text', required: false },
    // Scope
    role: { type: 'text' },
    shape: { type: 'text' },
    start_date: { type: 'integer' },
    end_date: { type: 'integer' },
    phenomena: { type: 'multi_link', target: 'phenomenon' },
    linked_zones: { type: 'multi_link', target: 'zone' },
    // World
    context: { type: 'text' },
    populations: { type: 'multi_link', target: 'collective' },
    titles: { type: 'multi_link', target: 'title' },
    principles: { type: 'multi_link', target: 'construct' }
  }
} as const satisfies Record<ElementType, Record<string, FieldInfo>>;
export interface AbilityV2 extends OwElementBase {
  type: "ability";
  /** Method or conditions under which the ability is activated */
  activation?: string;
  /** Length of time the ability remains active or its effects persist, in the world's time unit (World time_basic_unit) */
  duration: number | null;
  /** Relative measure of the ability's inherent potency or force, used for scaling or comparison purposes */
  potency: number | null;
  /** Effective reach or distance at which the ability can be used, in the world's distance unit (World distance_unit) */
  range: number | null;
  /** Describes specific difficulties or constraints that make the ability hard to master or use effectively */
  challenges?: string;
  /** How widely the ability is known or practiced, among whom, and how it has spread */
  prevalence?: string;
  /** The school, custom, or teaching, as a construct, in which this ability is practiced */
  tradition: string | null;  // -> construct
  /** The phenomenon that serves as the enabling force or condition that allows this ability to function */
  source: string | null;  // -> phenomenon
  /** Location where the ability is most strongly rooted, developed, or traditionally practiced */
  locus: string | null;  // -> location
  /** Phenomena that result from the ability's use, such as environmental changes or sensory effects */
  effects: string[];  // -> phenomenon
  /** Traits that naturally enhance or improve performance with this ability */
  talents: string[];  // -> trait
  /** Constructs that must be satisfied for the ability to be used, such as rituals, permissions, or required roles */
  requisites: string[];  // -> construct
  /** Objects or tools required to activate, channel, or perform the ability */
  instruments: string[];  // -> object
  /** Frameworks, magical or otherwise, that the ability is associated with */
  systems: string[];  // -> construct
}

export interface CollectiveV2 extends OwElementBase {
  type: "collective";
  /** Internal structure or demographic makeup of the collective */
  composition?: string;
  /** Number of members in the collective (approximate or exact) */
  count: number | null;
  /** Date the collective was formed, in the world's time unit (World time_basic_unit) */
  formation_date: number | null;
  /** Primary behaviors or actions the collective engages in */
  activity?: string;
  /** Usual temper and attitude of the collective, and how steady or volatile it is */
  disposition?: string;
  /** Current condition or operational status of the collective */
  state?: string;
  /** Institution that manages or directs the collective */
  operator: string | null;  // -> institution
  /** Tools or gear in possession of and/or regularly used by the collective */
  equipment: string[];  // -> object
  /** Abilities commonly shared among members of the collective, or abilities of that collective as a whole */
  abilities: string[];  // -> ability
  /** Cultural expressions, rituals, or symbols that unify or distinguish the collective */
  symbolism: string[];  // -> construct
  /** Species that compose or participate in the collective */
  species: string[];  // -> species
  /** Characters who are members of the collective */
  characters: string[];  // -> character
  /** Creatures associated with or included in the collective */
  creatures: string[];  // -> creature
  /** Phenomena that influence or characterize the collective */
  phenomena: string[];  // -> phenomenon
}

export interface CharacterV2 extends OwElementBase {
  type: "character";
  /** The character's visible physical features and body attributes */
  physicality?: string;
  /** The character's mindset, emotional tone, and style of thinking */
  mentality?: string;
  /** The character's approximate or exact height, in the world's length unit (World length_unit) */
  height: number | null;
  /** The character's approximate or exact weight, in the world's mass unit (World mass_unit) */
  weight: number | null;
  /** History, upbringing, or formative experiences of the character */
  background?: string;
  /** Core desires, goals, or values that drive the character's choices and behavior */
  motivations?: string;
  /** Moment of birth, in the world's time unit (World time_basic_unit) */
  birth_date: number | null;
  /** How the character is seen: what others say and think of them, by whom and where */
  reputation?: string;
  /** Ability to attract, inspire, and influence others */
  charisma: number | null;
  /** Capacity to dominate, intimidate, or apply force to shape outcomes */
  coercion: number | null;
  /** Skill in planning, understanding, and managing complex systems or situations */
  competence: number | null;
  /** Willingness to empathize with and care for others */
  compassion: number | null;
  /** Ability to generate novel ideas, perspectives, or solutions */
  creativity: number | null;
  /** Readiness to face danger, risk, or adversity */
  courage: number | null;
  /** Progression rank of the character in a game system */
  level: number | null;
  /** Total health available to the character */
  hit_points: number | null;
  /** Physical force and carrying capacity */
  STR: number | null;
  /** Agility, coordination, and reflexes */
  DEX: number | null;
  /** Endurance and resistance to strain */
  CON: number | null;
  /** Reasoning, memory, and learning */
  INT: number | null;
  /** Intuition, awareness, and judgment */
  WIS: number | null;
  /** Persuasiveness and personal magnetism */
  CHA: number | null;
  /** Location where the character was born */
  birthplace: string | null;  // -> location
  /** The character's present physical location */
  location: string | null;  // -> location
  /** Species the character might belong to */
  species: string[];  // -> species
  /** Traits for notable behavioral, physical, or systemic characteristics */
  traits: string[];  // -> trait
  /** Abilities the character might perform, control, or invoke */
  abilities: string[];  // -> ability
  /** Languages the character can understand, speak, or use for communication */
  languages: string[];  // -> language
  /** Key objects owned by or symbolically linked to the character */
  objects: string[];  // -> object
  /** Institutions the character is affiliated with */
  institutions: string[];  // -> institution
  /** Families the character belongs to by blood or adoption */
  family: string[];  // -> family
  /** Characters the character considers close allies or companions */
  friends: string[];  // -> character
  /** Characters the character is in active opposition or competition with */
  rivals: string[];  // -> character
}

export interface ConstructV2 extends OwElementBase {
  type: "construct";
  /** The internal reasoning, structure, or justification of how the construct functions or makes sense within the world */
  rationale?: string;
  /** The historical development or ideation of the construct, and its place in wider historical contexts */
  history?: string;
  /** The present condition or operational status of the construct */
  status?: string;
  /** The geographic, cultural, or political extent of the construct's influence */
  reach?: string;
  /** The point in time when the construct began or was first established, in the world's time unit (World time_basic_unit) */
  start_date: number | null;
  /** The point in time when the construct ceased to function or lost its meaning, in the world's time unit (World time_basic_unit) */
  end_date: number | null;
  /** Character who conceived or initiated the construct */
  founder: string | null;  // -> character
  /** Institution maintaining, enforcing, or exploiting the construct */
  custodian: string | null;  // -> institution
  /** Characters relevant to the construct */
  characters: string[];  // -> character
  /** Objects relevant to the construct */
  objects: string[];  // -> object
  /** Locations relevant to the construct */
  locations: string[];  // -> location
  /** Species relevant to the construct */
  species: string[];  // -> species
  /** Creatures relevant to the construct */
  creatures: string[];  // -> creature
  /** Institutions relevant to the construct */
  institutions: string[];  // -> institution
  /** Traits relevant to the construct */
  traits: string[];  // -> trait
  /** Collectives relevant to the construct */
  collectives: string[];  // -> collective
  /** Zones relevant to the construct */
  zones: string[];  // -> zone
  /** Abilities relevant to the construct */
  abilities: string[];  // -> ability
  /** Phenomena relevant to the construct */
  phenomena: string[];  // -> phenomenon
  /** Languages relevant to the construct */
  languages: string[];  // -> language
  /** Families relevant to the construct */
  families: string[];  // -> family
  /** Relations relevant to the construct */
  relations: string[];  // -> relation
  /** Titles relevant to the construct */
  titles: string[];  // -> title
  /** Other constructs relevant to the construct */
  constructs: string[];  // -> construct
  /** Events relevant to the construct */
  events: string[];  // -> event
  /** Narratives relevant to the construct */
  narratives: string[];  // -> narrative
}

export interface CreatureV2 extends OwElementBase {
  type: "creature";
  /** Visual description of the creature */
  appearance?: string;
  /** Approximate or exact weight of the creature, in the world's mass unit (World mass_unit) */
  weight: number | null;
  /** Approximate height of the creature, in the world's length unit (World length_unit) */
  height: number | null;
  /** Typical behaviors, instincts, or recurring actions the creature tends to display */
  habits?: string;
  /** The emotional tone or attitude the creature conveys through posture, expression, or aggression */
  demeanor?: string;
  /** Current condition or situation of the creature */
  status?: string;
  /** The time of the creature's birth, in the world's time unit (World time_basic_unit) */
  birth_date: number | null;
  /** Difficulty or threat level of the creature in a gameplay context */
  challenge_rating: number | null;
  /** Total health or durability value in combat */
  hit_points: number | null;
  /** Defense rating against physical attacks or effects */
  armor_class: number | null;
  /** Typical movement speed, in the world's distance unit (World distance_unit) per round */
  speed: number | null;
  /** Specific location where the creature is currently found or most associated with */
  location: string | null;  // -> location
  /** Larger area or region commonly inhabited or currently claimed by the creature */
  zone: string | null;  // -> zone
  /** Species this creature belongs to */
  species: string[];  // -> species
  /** Traits that influence the creature's behavior, capabilities, or appearance */
  traits: string[];  // -> trait
  /** Innate or learned abilities the creature can perform or activate */
  abilities: string[];  // -> ability
  /** Languages the creature can understand, speak, or otherwise use to communicate */
  languages: string[];  // -> language
  /** Combat or tactical abilities the creature can perform or use */
  actions: string[];  // -> ability
}

export interface EventV2 extends OwElementBase {
  type: "event";
  /** Historical context and background of the event */
  history?: string;
  /** Adversity or difficulties faced during the event */
  challenges?: string;
  /** Outcomes and impacts resulting from the event */
  consequences?: string;
  /** Date on which the event began, in the world's time unit (World time_basic_unit) */
  start_date: number | null;
  /** Date on which the event concluded, in the world's time unit (World time_basic_unit) */
  end_date: number | null;
  /** Events that precipitated this event */
  triggers: string[];  // -> event
  /** Characters who know about the event: they were present, aware of it, or involved in it */
  characters: string[];  // -> character
  /** Objects relevant to the event */
  objects: string[];  // -> object
  /** Locations relevant to the event */
  locations: string[];  // -> location
  /** Species relevant to the event */
  species: string[];  // -> species
  /** Creatures relevant to the event */
  creatures: string[];  // -> creature
  /** Institutions relevant to the event */
  institutions: string[];  // -> institution
  /** Traits relevant to the event */
  traits: string[];  // -> trait
  /** Groups or collectives relevant to the event */
  collectives: string[];  // -> collective
  /** Zones relevant to the event */
  zones: string[];  // -> zone
  /** Abilities relevant to the event */
  abilities: string[];  // -> ability
  /** Natural or supernatural phenomena relevant to the event */
  phenomena: string[];  // -> phenomenon
  /** Languages relevant to the event */
  languages: string[];  // -> language
  /** Families relevant to the event */
  families: string[];  // -> family
  /** Interpersonal or political relations relevant to the event */
  relations: string[];  // -> relation
  /** Titles relevant to the event */
  titles: string[];  // -> title
  /** Concepts, systems or other constructs relevant to the event */
  constructs: string[];  // -> construct
}

export interface FamilyV2 extends OwElementBase {
  type: "family";
  /** The core values or shared ethos that the family embodies */
  spirit?: string;
  /** Background or origin story of the family */
  history?: string;
  /** Current social, political, or general standing of the family */
  reputation?: string;
  /** Cultural practices, symbols, or customs overseen by the family */
  traditions: string[];  // -> construct
  /** Traits possibly found among members of the family */
  traits: string[];  // -> trait
  /** Abilities or special qualities possibly present in the family */
  abilities: string[];  // -> ability
  /** Languages spoken by, or associated with the family */
  languages: string[];  // -> language
  /** Notable forebears or historic characters in the family's lineage */
  ancestors: string[];  // -> character
  /** Key locations owned, governed, or symbolically tied to the family */
  estates: string[];  // -> location
  /** Institutions administered or managed by the family */
  governs: string[];  // -> institution
  /** Important objects or artifacts handed down by the family */
  heirlooms: string[];  // -> object
  /** Creatures owned, bonded to, or representing the family */
  creatures: string[];  // -> creature
}

export interface InstitutionV2 extends OwElementBase {
  type: "institution";
  /** Core belief, mission, or purpose that drives the institution */
  doctrine?: string;
  /** Date when the institution was established, in the world's time unit (World time_basic_unit) */
  founding_date: number | null;
  /** Current political, cultural, or functional standing of the institution in the world */
  status?: string;
  /** Institution that governs, embodies, or originated this one */
  parent_institution: string | null;  // -> institution
  /** Areas the institution controls or claims authority over */
  zones: string[];  // -> zone
  /** Significant objects owned or tied to the institution's operations, holdings, or identity */
  objects: string[];  // -> object
  /** Creatures under the institution's protection, use, or symbolic control */
  creatures: string[];  // -> creature
  /** Institutions this one actively cooperates or aligns with */
  allies: string[];  // -> institution
  /** Institutions this one opposes, competes with, or is in conflict with */
  adversaries: string[];  // -> institution
  /** Conceptual, procedural, or structural systems created or maintained by the institution */
  constructs: string[];  // -> construct
}

export interface LanguageV2 extends OwElementBase {
  type: "language";
  /** The language's sound systems, including phonemes, tone, and pronunciation rules */
  phonology?: string;
  /** Rules governing syntax, morphology, and sentence structure */
  grammar?: string;
  /** Vocabulary principles or full word lists used in the language */
  lexicon?: string;
  /** Script or notation system used to represent the language in written form */
  writing?: string;
  /** Current vitality, reputation, or dominance of the language */
  status?: string;
  /** Linguistic group or typological category the language belongs to */
  classification: string | null;  // -> construct
  /** Geographical areas where the language is used or spoken */
  spread: string[];  // -> location
  /** Variants or dialect languages derived from the language */
  dialects: string[];  // -> language
}

export interface LawV2 extends OwElementBase {
  type: "law";
  /** The formal wording, expression, or decree of the law */
  declaration?: string;
  /** The intent, motivation, or justification for the law's creation */
  purpose?: string;
  /** Date the law was formally established, in the world's time unit (World time_basic_unit) */
  date: number | null;
  /** A law that this law derives from, modifies, or enhances */
  parent_law: string | null;  // -> law
  /** The institution that created or issued the law */
  author: string | null;  // -> institution
  /** Consequences intended to be applied when the law is contravened */
  penalties: string[];  // -> construct
  /** Locations where the law is supported or enforced */
  locations: string[];  // -> location
  /** Zones where the law is supported or enforced */
  zones: string[];  // -> zone
  /** Things that the law explicitly or effectively forbids */
  prohibitions: string[];  // -> construct
  /** Titles responsible for interpreting or ruling on the law's application and jurisdiction */
  adjudicators: string[];  // -> title
  /** Titles responsible for enforcing or imposing the law */
  enforcers: string[];  // -> title
}

export interface LocationV2 extends OwElementBase {
  type: "location";
  /** Visual and environmental aspects of the location */
  form?: string;
  /** Main use, role, or purpose of the location within the world */
  function?: string;
  /** Date on which the location was founded, established, or designated, in the world's time unit (World time_basic_unit) */
  founding_date: number | null;
  /** Political structure, stability, and dynamics of the location */
  political_climate?: string;
  /** Cultural practices, habits, or festivals */
  customs?: string;
  /** Roads, ports, and other physical systems that enable the movement of goods and people */
  infrastructure?: string;
  /** Look, form, and materials used in the built environment and location design */
  architecture?: string;
  /** Qualities of natural, constructed, and implemented defenses at the location */
  defensibility?: string;
  /** Height or elevation of the location relative to surrounding terrain, in the world's distance unit (World distance_unit) */
  elevation: number | null;
  /** Wider location that this location is part of */
  parent_location: string | null;  // -> location
  /** The Object this place is the inside of: a ship, a train, an airship, a walking city, a station that moves. Set it when the place moves with the thing; a place inside another place uses parent_location instead */
  vehicle: string | null;  // -> object
  /** Institution that has the highest degree of political control over the location */
  primary_power: string | null;  // -> institution
  /** Title of the office that governs the location, assigned by its primary power */
  governing_title: string | null;  // -> title
  /** Zone of interest that is associated with the location */
  zone: string | null;  // -> zone
  /** Location with an active, traditional, or historical rivalry with this one */
  rival: string | null;  // -> location
  /** Location with active, cooperative, or historical ties to this one */
  partner: string | null;  // -> location
  /** Distinct collective groups or communities residing within the location */
  populations: string[];  // -> collective
  /** Institutions with significant political control */
  secondary_powers: string[];  // -> institution
  /** Individual(s) who founded or named the location */
  founders: string[];  // -> character
  /** Significant religious constructs practiced or recognized at the location */
  cults: string[];  // -> construct
  /** Organisms or other species locally consumed or celebrated as specialty foods */
  delicacies: string[];  // -> species
  /** Techniques or strategies used to gather natural resources */
  extraction_methods: string[];  // -> construct
  /** Products and materials that are gathered or obtained */
  extraction_goods: string[];  // -> construct
  /** Techniques or workflows used to refine or manufacture goods */
  industry_methods: string[];  // -> construct
  /** Products and materials that are refined or manufactured */
  industry_goods: string[];  // -> construct
  /** Locations that receive extracted goods through trade, interchange, or seizure */
  extraction_markets: string[];  // -> location
  /** Locations that receive industrial goods through trade, interchange, or seizure */
  industry_markets: string[];  // -> location
  /** Trade media recognized or circulated at the location */
  currencies: string[];  // -> construct
  /** Notable structural objects at the location */
  buildings: string[];  // -> object
  /** Techniques or systems used to construct structures at the location */
  building_methods: string[];  // -> construct
  /** Military units or forces responsible for defending the location */
  fighters: string[];  // -> construct
  /** Objects or installations for defending the location */
  defensive_objects: string[];  // -> object
}

export interface MapV2 extends OwElementBase {
  type: "map";
  /** Color of the space around the map when zoomed out */
  background_color?: string;
  /** Orders the maps that stand side by side (floors, decks, layers): the maps with the same parent_map; without one, the maps of the same location; without either, the maps of the world itself. Lower is deeper or earlier. Nesting is said by parent_map and location, not by this number */
  hierarchy: number | null;
  /** In pixels */
  width: number | null;
  /** In pixels */
  height: number | null;
  /** In pixels */
  depth: number | null;
  /** Map within which this map is contained */
  parent_map: string | null;  // -> map
  /** Location element that this map represents */
  location: string | null;  // -> location
}

export interface MarkerV2 extends OwElementBase {
  type: "marker";
  /** x coordinate, from bottom left of the map */
  x: number | null;
  /** y coordinate, from bottom left of the map */
  y: number | null;
  /** z coordinate, in case of depth */
  z: number | null;
  /** Sequence position when markers define a polygon or line (0 = first point); without it, markers keep the order they were made in */
  order: number | null;
  /** Map this marker is placed on */
  map: string | null;  // -> map
  /** Zone that this marker helps to define */
  zone: string | null;  // -> zone
}

export interface NarrativeV2 extends OwElementBase {
  type: "narrative";
  /** Content of the narrative, as told or remembered */
  story?: string;
  /** Outcomes or legacy of the narrative */
  consequences?: string;
  /** Date when the narrative is first told or recorded, in the world's time unit (World time_basic_unit); the span it recounts lives on its events */
  start_date: number | null;
  /** Date when the narrative stops being told, in the world's time unit (World time_basic_unit); empty while it is still told */
  end_date: number | null;
  /** Position of this narrative within a parent narrative's sequence */
  order: number | null;
  /** Larger narrative that this narrative takes place in */
  parent_narrative: string | null;  // -> narrative
  /** Primary character of the narrative */
  protagonist: string | null;  // -> character
  /** Opposing character of the narrative */
  antagonist: string | null;  // -> character
  /** Character credited with telling or recording the narrative */
  narrator: string | null;  // -> character
  /** Institution that preserves or curates the narrative */
  conservator: string | null;  // -> institution
  /** Events relevant to the narrative */
  events: string[];  // -> event
  /** Characters relevant to the narrative */
  characters: string[];  // -> character
  /** Objects relevant to the narrative */
  objects: string[];  // -> object
  /** Locations relevant to the narrative */
  locations: string[];  // -> location
  /** Species relevant to the narrative */
  species: string[];  // -> species
  /** Creatures relevant to the narrative */
  creatures: string[];  // -> creature
  /** Institutions relevant to the narrative */
  institutions: string[];  // -> institution
  /** Traits relevant to the narrative */
  traits: string[];  // -> trait
  /** Groups relevant to the narrative */
  collectives: string[];  // -> collective
  /** Zones relevant to the narrative */
  zones: string[];  // -> zone
  /** Abilities relevant to the narrative */
  abilities: string[];  // -> ability
  /** Phenomena relevant to the narrative */
  phenomena: string[];  // -> phenomenon
  /** Languages relevant to the narrative */
  languages: string[];  // -> language
  /** Families relevant to the narrative */
  families: string[];  // -> family
  /** Relationships relevant to the narrative */
  relations: string[];  // -> relation
  /** Titles relevant to the narrative */
  titles: string[];  // -> title
  /** Constructs relevant to the narrative */
  constructs: string[];  // -> construct
  /** Laws relevant to the narrative */
  laws: string[];  // -> law
}

export interface ObjectV2 extends OwElementBase {
  type: "object";
  /** Appearance, design, or visual presentation of the object */
  aesthetics?: string;
  /** Approximate or exact mass of the object, in the world's mass unit (World mass_unit) */
  weight: number | null;
  /** The number of identical units in this object entry */
  amount: number | null;
  /** Intended purpose or primary use of the object */
  utility?: string;
  /** Background or history of the object */
  origins?: string;
  /** Larger object that this one is part of or contained within */
  parent_object: string | null;  // -> object
  /** Physical place where the object is currently located or stored */
  location: string | null;  // -> location
  /** Required to read, understand, or activate the object */
  language: string | null;  // -> language
  /** The physical matter that constitutes the object */
  materials: string[];  // -> construct
  /** Mechanisms relating to the object's design or operation */
  technology: string[];  // -> construct
  /** Phenomena potentially triggered or emitted on object use */
  effects: string[];  // -> phenomenon
  /** Abilities that the object grants or enables */
  abilities: string[];  // -> ability
  /** What might be used or depleted on object use */
  consumes: string[];  // -> construct
  /** Traits that resonate with or enhance the object's use, function, or effects */
  affinities: string[];  // -> trait
}

export interface PhenomenonV2 extends OwElementBase {
  type: "phenomenon";
  /** How the phenomenon manifests or takes shape in the world */
  expression?: string;
  /** The primary outcomes or changes caused by the phenomenon */
  effects?: string;
  /** The amount of time the phenomenon lasts, in the world's time unit (World time_basic_unit) */
  duration: number | null;
  /** Cultural, religious, or narrative meaning associated with the phenomenon */
  mythology?: string;
  /** Broader phenomenon that this one is part of or linked to */
  system: string | null;  // -> phenomenon
  /** Objects or materials that initiate or enhance the phenomenon */
  catalysts: string[];  // -> object
  /** Abilities that initiate or enhance the phenomenon, or are initiated or enhanced by it */
  empowerments: string[];  // -> ability
  /** Conceptual mechanisms or patterns that cause the phenomenon to activate */
  triggers: string[];  // -> construct
  /** Characters capable of intentionally directing or controlling the phenomenon */
  wielders: string[];  // -> character
  /** Locations where the phenomenon occurs or is known to manifest */
  environments: string[];  // -> location
}

export interface PinV2 extends OwElementBase {
  type: "pin";
  /** x coordinate, from bottom left of the map */
  x: number | null;
  /** y coordinate, from bottom left of the map */
  y: number | null;
  /** z coordinate, in case of depth (optional) */
  z: number | null;
  /** Map that the pin is placed on */
  map: string | null;  // -> map
  /** The element this pin places on the map, of any type (type discriminator half of the generic link). */
  element_type: string | null;
  /** The element this pin places on the map, of any type (UUID half of the generic link). */
  element_id: string | null;
}

export interface RelationV2 extends OwElementBase {
  type: "relation";
  /** History and origin of the relation */
  background?: string;
  /** Date when the relation began, in the world's time unit (World time_basic_unit) */
  start_date: number | null;
  /** Date when the relation ended if any, in the world's time unit (World time_basic_unit) */
  end_date: number | null;
  /** Strength of the relation, on a relative scale of 0 to 100 */
  intensity: number | null;
  /** Primary character defining the relation */
  actor: string | null;  // -> character
  /** Events where the relation is involved or relevant */
  events: string[];  // -> event
  /** Characters relevant to the relation */
  characters: string[];  // -> character
  /** Objects relevant to the relation */
  objects: string[];  // -> object
  /** Locations relevant to the relation */
  locations: string[];  // -> location
  /** Species relevant to the relation */
  species: string[];  // -> species
  /** Creatures relevant to the relation */
  creatures: string[];  // -> creature
  /** Institutions relevant to the relation */
  institutions: string[];  // -> institution
  /** Traits relevant to the relation */
  traits: string[];  // -> trait
  /** Collectives relevant to the relation */
  collectives: string[];  // -> collective
  /** Zones relevant to the relation */
  zones: string[];  // -> zone
  /** Abilities relevant to the relation */
  abilities: string[];  // -> ability
  /** Phenomena relevant to the relation */
  phenomena: string[];  // -> phenomenon
  /** Languages relevant to the relation */
  languages: string[];  // -> language
  /** Families relevant to the relation */
  families: string[];  // -> family
  /** Titles relevant to the relation */
  titles: string[];  // -> title
  /** Concepts, contracts, or principles relevant to the relation */
  constructs: string[];  // -> construct
  /** Narratives relevant to the relation */
  narratives: string[];  // -> narrative
}

export interface SpeciesV2 extends OwElementBase {
  type: "species";
  /** Typical physical or form features of the species */
  appearance?: string;
  /** Average or typical life expectancy of an individual, in the world's time unit (World time_basic_unit) */
  life_span: number | null;
  /** Average or typical adult weight, in the world's mass unit (World mass_unit) */
  weight: number | null;
  /** Innate behavioral drives and survival tendencies */
  instincts?: string;
  /** Typical patterns of social behavior */
  sociality?: string;
  /** Overall behavioral disposition */
  temperament?: string;
  /** How members of the species typically communicate */
  communication?: string;
  /** General aggressiveness level, on relative scale of 0 to 100 */
  aggression: number | null;
  /** The species' ecological or cultural function in the world */
  role?: string;
  /** Species that the species is considered a subspecies of */
  parent_species: string | null;  // -> species
  /** Other species consumed as food sources */
  nourishment: string[];  // -> species
  /** Reproductive method(s) of the species */
  reproduction: string[];  // -> construct
  /** Special physiological or evolutionary abilities */
  adaptations: string[];  // -> ability
  /** Traits associated with the species */
  traits: string[];  // -> trait
  /** Locations associated with the species or its habitat */
  locations: string[];  // -> location
  /** Zones associated with the species or its habitat */
  zones: string[];  // -> zone
  /** Phenomena associated with the species or its behavior */
  affinities: string[];  // -> phenomenon
}

export interface TitleV2 extends OwElementBase {
  type: "title";
  /** Rights or powers granted by the title */
  authority?: string;
  /** Conditions or qualifications for receiving or holding the title */
  eligibility?: string;
  /** Date on which the title was created or first granted, in the world's time unit (World time_basic_unit); a holder's own span is a Relation, not this field */
  grant_date: number | null;
  /** Date on which the title ended or was abolished, in the world's time unit (World time_basic_unit); a holder's own span is a Relation, not this field */
  revoke_date: number | null;
  /** Current state or general condition of the title */
  status?: string;
  /** Background information on the title's origin, evolution, or significance */
  history?: string;
  /** Institution that formally created or granted the title */
  issuer: string | null;  // -> institution
  /** Institution in which the title functions or holds relevance */
  body: string | null;  // -> institution
  /** Another title that has authority over this one */
  superior_title: string | null;  // -> title
  /** Characters who currently hold or represent the title */
  holders: string[];  // -> character
  /** Objects that symbolize or authorize the title */
  symbols: string[];  // -> object
  /** Characters otherwise relevant to the title */
  characters: string[];  // -> character
  /** Institutions relevant to the title */
  institutions: string[];  // -> institution
  /** Families relevant to the title */
  families: string[];  // -> family
  /** Zones relevant to the title */
  zones: string[];  // -> zone
  /** Locations relevant to the title */
  locations: string[];  // -> location
  /** Objects otherwise relevant to the title */
  objects: string[];  // -> object
  /** Constructs relevant to the title */
  constructs: string[];  // -> construct
  /** Laws relevant to the title */
  laws: string[];  // -> law
  /** Collectives relevant to the title */
  collectives: string[];  // -> collective
  /** Creatures relevant to the title */
  creatures: string[];  // -> creature
  /** Phenomena relevant to the title */
  phenomena: string[];  // -> phenomenon
  /** Species relevant to the title */
  species: string[];  // -> species
  /** Languages relevant to the title */
  languages: string[];  // -> language
}

export interface TraitV2 extends OwElementBase {
  type: "trait";
  /** Relating to social relationships, reputation, or interaction dynamics */
  social_effects?: string;
  /** Relating to physical changes, limitations, or enhancements */
  physical_effects?: string;
  /** Relating to practical or learned performance or aptitude */
  functional_effects?: string;
  /** Relating to temperament, mental state, or personality expression */
  personality_effects?: string;
  /** Relating to visible aspects and patterns of behavior */
  behaviour_effects?: string;
  /** Affecting a character's charisma score */
  charisma: number | null;
  /** Affecting a character's coercion score */
  coercion: number | null;
  /** Affecting a character's competence score */
  competence: number | null;
  /** Affecting a character's compassion score */
  compassion: number | null;
  /** Affecting a character's creativity score */
  creativity: number | null;
  /** Affecting a character's courage score */
  courage: number | null;
  /** Describes the trait's societal, symbolic, or systemic presence */
  significance?: string;
  /** Opposing trait that contradicts or nullifies the trait */
  anti_trait: string | null;  // -> trait
  /** Abilities strengthened or enabled by the trait */
  empowered_abilities: string[];  // -> ability
}

export interface ZoneV2 extends OwElementBase {
  type: "zone";
  /** The operational function or intent of the zone */
  role?: string;
  /** How the zone's markers are joined: polygon (a closed area: the last marker joins the first) or line (an open path, drawn in marker order). Lowercase. Empty, absent, or any other value means the shape is not stated, and a reader draws a polygon */
  shape?: string;
  /** Date when the zone becomes extant or relevant, in the world's time unit (World time_basic_unit) */
  start_date: number | null;
  /** Date when the zone ceases to be meaningful or enforced, in the world's time unit (World time_basic_unit) */
  end_date: number | null;
  /** Historical and key knowledge about the zone */
  context?: string;
  /** Phenomena that affect, define, or occur within the zone */
  phenomena: string[];  // -> phenomenon
  /** Other zones that are associated with the zone */
  linked_zones: string[];  // -> zone
  /** Distinct collective groups or communities residing within the zone */
  populations: string[];  // -> collective
  /** Titles assigned to represent, manage, or protect the zone */
  titles: string[];  // -> title
  /** Constructs at work within the zone, upon it, or through it */
  principles: string[];  // -> construct
}
