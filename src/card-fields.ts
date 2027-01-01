/**
 * What an element's full card says below its name: its fields, one row each, in `FIELD_SCHEMA` order (4.258.0). One
 * rule for every card that shows an element whole, the Waymark's View card among them, taken into the package with
 * the cases of the first card that drew it; the drawing and its words stay each card's own. Pure: no DOM, no fetch.
 *
 * - **Left out**: `name` and `description` (a card draws them itself), `image_url` (an address on any host, never
 *   fetched here), every field the schema does not name for the type (`id`, `type`, `world`, times, every `x_` key),
 *   and a field with no value (an empty or blank string, `null`, an empty list, a wrong kind), unless the element's
 *   `x_served_trimmed` names it: then its row holds no value and says the server may have left some of it out.
 * - **Text**: line ends as `\n`, a line of white space alone blank, a run of blank lines one, trimmed at both ends
 *   (`cardLines`). A text field may hold Markdown; the row keeps it as text, and a card that draws it uses
 *   `markdownToHtml`.
 * - **Integer**: a whole number in a field named `date` or ending `_date` speaks the world's calendar, else its unit
 *   and the step, else the step; any other finite number is written as it is, never rounded.
 * - **A date the server has worded** (4.295.0): where the element's `date_labels` holds words for a date field whose
 *   value is a whole number, `text` is those words and `number` the step, as written. They win over `calendar`: whoever
 *   worded them knew which calendar this reader may hear. Words for anything else are passed over.
 * - **Links**: a target the caller holds (`held`) is its name, else "<kind> with no name" (the world's own word for
 *   its type and supertype, else the type's name); a target not held is counted in `missing`; a repeated id once.
 */

import { refuseUnknownOptions } from './options';
import { typeWord } from './names';
import { fieldLabel } from './v2/labels';
import { FIELD_SCHEMA } from './v2/types.generated';
import { formatStep, speakingCalendar, type WorldCalendar } from './calendar/index';

/** A link target drawn in a row. */
export interface OwCardFieldLink {
  id: string;
  type: string;
  /** Its name, else "<kind> with no name". */
  title: string;
}

/** One field of the card. */
export interface OwCardField {
  field: string;
  /** The field's label (`fieldLabel`). */
  label: string;
  /** `text` a block of lines; `value` a number or a date; `links` names to press; `none` a trimmed field with nothing served. */
  kind: 'text' | 'value' | 'links' | 'none';
  /** The words of a `text` or `value` row; '' otherwise. */
  text: string;
  /** The step of a date whose `text` is the words of the element's `date_labels`, for a card to show beside them; absent on every other row (4.295.0). */
  number?: string;
  links: OwCardFieldLink[];
  /** Link targets `held` answered null for. */
  missing: number;
  /** The server left some of this field out for this reader (the element's `x_served_trimmed` names it). */
  trimmed: boolean;
}

/** A link target as the caller holds it, or null when it holds none. */
export type OwHeldOf = (id: string) => { type: string; name: string | null; supertype?: unknown } | null;

export interface OwCardFieldsInput {
  /** The element's type, lower case (`character`). */
  type: string;
  /** The element as served. */
  body: Record<string, unknown> | undefined | null;
  held: OwHeldOf;
  /** The World's `x_names`, as served. */
  names: unknown;
  /** The world's speaking calendar (`cardCalendar`), or null. */
  calendar: WorldCalendar | null;
  /** The World's `time_basic_unit` (`worldUnit`), or null. */
  unit: string | null;
}

const INPUT_KEYS = ['type', 'body', 'held', 'names', 'calendar', 'unit'] as const;
const LEFT_OUT = new Set(['name', 'description', 'image_url']);
const SCHEMA = FIELD_SCHEMA as unknown as Record<string, Record<string, { type: string }>>;

/** The standard's text fields that keep their one-line meaning. */
const ONE_LINE = new Set(['name', 'supertype', 'subtype', 'image_url']);
/** Text fields a program reads, not prose: a map's colour, a pin's type word, a zone's shape. */
const READ_BY_PROGRAMS = new Set(['map.background_color', 'pin.element_type', 'zone.shape']);

/**
 * Whether a reader draws this field's value as Markdown (4.261.0): a field `FIELD_SCHEMA` types `text` on the type
 * (a text field may hold CommonMark; `markdownToHtml` draws it), but for the four that keep their one-line meaning
 * (`name`, `supertype`, `subtype`, `image_url`) and the three a program reads (`map.background_color`,
 * `pin.element_type`, `zone.shape`). A Narrative's `story` is drawn. A field the schema does not name for the type (a
 * custom field, an `x_` key) and a type that is not one of the 22 lowercase keys answer false. One rule for every
 * reader that draws an element's fields, taken from the first one that drew them.
 */
export function isMarkdownField(type: string, field: string): boolean {
  if (ONE_LINE.has(field) || READ_BY_PROGRAMS.has(`${type}.${field}`)) return false;
  if (!Object.prototype.hasOwnProperty.call(SCHEMA, type)) return false;
  const fields = SCHEMA[type];
  return Object.prototype.hasOwnProperty.call(fields, field) && fields[field].type === 'text';
}

/** A text field as a card shows it: line ends as `\n`, a line of white space alone blank, a run of blank lines one, trimmed. '' for anything but a string. */
export function cardLines(v: unknown): string {
  if (typeof v !== 'string') return '';
  const out: string[] = [];
  for (const line of v.replace(/\r\n?/g, '\n').split('\n')) {
    const blank = line.trim() === '';
    if (blank && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(blank ? '' : line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n').trim();
}

const isDateField = (field: string): boolean => field === 'date' || field.endsWith('_date');

/** A whole step in the calendar, else the unit and the step, else the step; a fraction as written. */
function stepWords(step: number, calendar: WorldCalendar | null, unit: string | null): string {
  if (!Number.isInteger(step)) return String(step);
  if (calendar) return formatStep(calendar.config, step);
  return unit ? `${unit} ${step}` : String(step);
}

/** The words `date_labels` holds for a field, on one line; null when it holds none. */
function wordedBy(labels: unknown, field: string): string | null {
  if (labels === null || typeof labels !== 'object' || Array.isArray(labels) || !Object.prototype.hasOwnProperty.call(labels, field)) return null;
  const words = (labels as Record<string, unknown>)[field];
  return typeof words === 'string' ? words.replace(/\s+/g, ' ').trim() || null : null;
}

/** The World's `time_basic_unit` when it is a string with something in it, as written; else null. */
export function worldUnit(world: unknown): string | null {
  const u = world && typeof world === 'object' ? (world as Record<string, unknown>).time_basic_unit : null;
  return typeof u === 'string' && u.trim() !== '' ? u : null;
}

const calendars = new WeakMap<object, { world: unknown; calendar: WorldCalendar | null }>();

/**
 * The world's speaking calendar (`speakingCalendar`) for a card, read once for one read's bodies and World and kept,
 * never once per card. `bodies` is the elements the card is drawn from, by id; a World that is not an object reads as
 * no calendar.
 */
export function cardCalendar(world: unknown, bodies: ReadonlyMap<string, Record<string, unknown>>): WorldCalendar | null {
  const kept = calendars.get(bodies);
  if (kept && kept.world === world) return kept.calendar;
  const calendar = world && typeof world === 'object' && !Array.isArray(world) ? speakingCalendar(world, bodies.values() as Iterable<never>) : null;
  calendars.set(bodies, { world, calendar });
  return calendar;
}

function trimmedOf(body: Record<string, unknown>): Set<string> {
  const v = body.x_served_trimmed;
  return new Set(Array.isArray(v) ? v.filter((f): f is string => typeof f === 'string' && f !== '') : []);
}

/** The world's word for a kind (its supertype's word first, then its type's), else the type's name capitalised. */
function kindWord(names: unknown, type: string, supertype?: unknown): string {
  const own = names ? typeWord({ x_names: names }, type, { supertype: typeof supertype === 'string' ? supertype : null }) : null;
  return own || type.charAt(0).toUpperCase() + type.slice(1);
}

/** An element's fields as its full card shows them, in `FIELD_SCHEMA` order; [] for a type the schema does not name or no body. */
export function cardFields(o: OwCardFieldsInput): OwCardField[] {
  refuseUnknownOptions('cardFields', o, INPUT_KEYS);
  const body = o.body;
  const schema = SCHEMA[o.type];
  if (!body || !schema) return [];
  const trimmed = trimmedOf(body);
  const linkOf = (id: string): OwCardFieldLink | null => {
    const h = o.held(id);
    if (!h) return null;
    const name = typeof h.name === 'string' && h.name.trim() ? h.name.trim() : null;
    return { id, type: h.type, title: name ?? `${kindWord(o.names, h.type, h.supertype)} with no name` };
  };
  const rows: OwCardField[] = [];
  for (const [field, spec] of Object.entries(schema)) {
    if (LEFT_OUT.has(field)) continue;
    const v = body[field];
    const row: OwCardField = { field, label: fieldLabel(field), kind: 'none', text: '', links: [], missing: 0, trimmed: trimmed.has(field) };
    if (spec.type === 'text') {
      const t = cardLines(v);
      if (t) { row.kind = 'text'; row.text = t; }
    } else if (spec.type === 'integer') {
      if (typeof v === 'number' && Number.isFinite(v)) {
        row.kind = 'value';
        const words = isDateField(field) && Number.isInteger(v) ? wordedBy(body.date_labels, field) : null;
        row.text = words ?? (isDateField(field) ? stepWords(v, o.calendar, o.unit) : String(v));
        if (words !== null) row.number = String(v);
      }
    } else if (spec.type === 'single_link' || spec.type === 'multi_link') {
      const ids = spec.type === 'single_link' ? (typeof v === 'string' && v !== '' ? [v] : []) : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : [];
      const seen = new Set<string>();
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        const l = linkOf(id);
        if (l) row.links.push(l); else row.missing++;
      }
      if (seen.size) row.kind = 'links';
    }
    if (row.kind !== 'none' || row.trimmed) rows.push(row);
  }
  return rows;
}
