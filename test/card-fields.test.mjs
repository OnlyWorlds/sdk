/**
 * An element's full card below its name (src/card-fields.ts, 4.258.0): the cases of the first card that drew this rule,
 * run on the built package. Its date-step cases are read through a date field's row, since the package keeps that
 * step inside `cardFields`; the words for what is not drawn stay that card's. Added here: the kind word by supertype
 * first, and the input's fence.
 */
import { describe, expect, it } from './expect.mjs';
import { cardCalendar, cardFields, cardLines, formatStep, worldUnit } from '../dist/index.js';

const id = (n) => `77777777-7777-4777-8777-${String(n).padStart(12, '0')}`;
const CAL = { version: 1, grain: 'day', bundles: { year: { steps: 360 } }, eras: [{ name: 'After Founding', abbrev: 'AF', start: 0 }] };
const CAL_EL = { id: id(90), type: 'construct', name: 'The reckoning', supertype: 'calendar', atlas_calendar: CAL };
const held = (x) => (x === id(1) ? { type: 'location', name: 'The quay' } : x === id(2) ? { type: 'character', name: '  ' } : x === id(3) ? { type: 'species', name: 'Gulls' } : null);
const rows = (type, body, extra = {}) => cardFields({ type, body, held, names: null, calendar: null, unit: null, ...extra });
const dateText = (step, calendar, unit) => rows('character', { birth_date: step }, { calendar, unit })[0].text;

describe('F1 and S5, the lines of a text', () => {
  it('keeps line breaks, folds blank runs, reads CR and CRLF as one break', () => {
    expect(cardLines('  A sword.\r\nShe keeps\rthe gate.\n\n \t \n\nEnd.  ')).toBe('A sword.\nShe keeps\nthe gate.\n\nEnd.');
    expect(cardLines('\n\n  \n')).toBe('');
    expect(cardLines(42)).toBe('');
    expect(cardLines(null)).toBe('');
  });
});

describe('F2, the rows', () => {
  it('draws every kind in schema order and leaves out what has no value', () => {
    const r = rows('character', {
      id: id(50), type: 'character', world: 'w', name: 'Kira', description: 'Left to the card.', image_url: 'https://evil.example/x.png',
      supertype: 'Warrior', subtype: '', physicality: '  ', mentality: null, height: 180, weight: 2.5,
      species: [id(3), id(3), id(9)], traits: [], birth_date: 300, birthplace: id(1), friends: [id(2)], rivals: [id(8)],
      background: { not: 'text' }, level: '12', x_secret: 'machinery', created_at: '2026-01-01',
    });
    expect(r.map((x) => x.field)).toEqual(['supertype', 'height', 'weight', 'species', 'birth_date', 'birthplace', 'friends', 'rivals']);
    const by = Object.fromEntries(r.map((x) => [x.field, x]));
    expect(by.supertype).toMatchObject({ kind: 'text', text: 'Warrior', label: 'Supertype' });
    expect(by.height).toMatchObject({ kind: 'value', text: '180' });
    expect(by.weight).toMatchObject({ kind: 'value', text: '2.5' });
    expect(by.species).toMatchObject({ kind: 'links', missing: 1, links: [{ id: id(3), type: 'species', title: 'Gulls' }] });
    expect(by.birth_date).toMatchObject({ kind: 'value', text: '300' });
    expect(by.birthplace.links).toEqual([{ id: id(1), type: 'location', title: 'The quay' }]);
    expect(by.friends.links[0].title).toBe('Character with no name');
    expect(by.rivals).toMatchObject({ kind: 'links', links: [], missing: 1 });
  });

  it('M3: a trimmed field keeps a row when nothing of it is served', () => {
    const r = rows('narrative', { name: 'To you', supertype: 'Message', characters: [], x_served_trimmed: ['characters', 7] });
    const c = r.find((x) => x.field === 'characters');
    expect(c).toMatchObject({ kind: 'none', trimmed: true, links: [], missing: 0 });
    expect(r.find((x) => x.field === 'supertype').trimmed).toBe(false);
  });

  it('an unknown type or no body draws no rows', () => {
    expect(rows('nope', { a: 1 })).toEqual([]);
    expect(cardFields({ type: 'character', body: undefined, held, names: null, calendar: null, unit: null })).toEqual([]);
  });

  it('an Institution has no story field: its story is not a row', () => {
    expect(rows('institution', { name: 'Hall', story: 'Built twice.' })).toEqual([]);
  });

  it('a Narrative story is a row of lines', () => {
    expect(rows('narrative', { story: 'One.\r\n\r\n\r\nTwo.' })[0]).toMatchObject({ field: 'story', kind: 'text', text: 'One.\n\nTwo.' });
  });
});

describe('a date the server has worded (date_labels)', () => {
  const cal = cardCalendar({ x_calendar: id(90) }, new Map([[id(90), CAL_EL]]));
  const date = (body, extra) => rows('event', { start_date: 230, ...body }, extra).find((r) => r.field === 'start_date');
  it('says the words, with the step beside them, over a calendar and a unit', () => {
    for (const extra of [{}, { calendar: cal }, { unit: 'years' }]) expect(date({ date_labels: { start_date: 'Year 20 BT' } }, extra)).toMatchObject({ kind: 'value', text: 'Year 20 BT', number: '230' });
    expect(date({ start_date: -4, date_labels: { start_date: ' Year 4\n BT ' } })).toMatchObject({ text: 'Year 4 BT', number: '-4' });
  });
  it('is as it was where there are no words for it, to the key', () => {
    const plain = date({});
    for (const l of [undefined, null, [], 'Year 20 BT', {}, { end_date: 'x' }, { start_date: '' }, { start_date: '  ' }, { start_date: 20 }, { start_date: { a: 1 } }, Object.create({ start_date: 'inherited' })]) expect(date({ date_labels: l })).toEqual(plain);
    expect(Object.keys(plain)).not.toContain('number');
    expect(date({ start_date: 2.5, date_labels: { start_date: 'Year 20 BT' } })).toEqual(date({ start_date: 2.5 }));
  });
  it('words for a field that is no date, or is not in the element, are passed over', () => {
    const labels = { height: 'tall', birth_date: 'Year 1', death_date: 'Year 9' }, r = rows('character', { height: 180, birth_date: 1, date_labels: labels });
    expect(r.map((x) => [x.field, x.text, x.number])).toEqual([['height', '180', undefined], ['birth_date', 'Year 1', '1']]);
  });
});

describe('F3 and S1, a date', () => {
  const cal = cardCalendar({ x_calendar: id(90) }, new Map([[id(90), CAL_EL]]));
  it('speaks the calendar for a whole step', () => {
    expect(cal).not.toBeNull();
    expect(dateText(400, cal, 'years')).toBe(formatStep(cal.config, 400));
    expect(rows('character', { birth_date: 400 }, { calendar: cal })[0].text).toBe(formatStep(cal.config, 400));
  });
  it('a fraction is drawn as written, never through the calendar', () => {
    expect(dateText(2.5, cal, 'years')).toBe('2.5');
    expect(dateText(-0.5, null, null)).toBe('-0.5');
  });
  it('else the unit as written, else the bare step', () => {
    expect(dateText(12, null, 'Year')).toBe('Year 12');
    expect(dateText(12, null, null)).toBe('12');
    expect(worldUnit({ time_basic_unit: ' cycles ' })).toBe(' cycles ');
    expect(worldUnit({ time_basic_unit: '   ' })).toBeNull();
    expect(worldUnit(null)).toBeNull();
  });
  it('a date field only by its name; other integers as numbers', () => {
    const r = rows('event', { start_date: 5, end_date: 7, duration: 9 }, { unit: 'Day' });
    // An Event has no duration field: left out.
    expect(r.map((x) => [x.field, x.text])).toEqual([['start_date', 'Day 5'], ['end_date', 'Day 7']]);
    expect(rows('phenomenon', { duration: 9 }, { unit: 'Day' }).map((x) => [x.field, x.text])).toEqual([['duration', '9']]);
  });
  it('N4 and N8: read once per bodies and World; a World that is no object is no calendar', () => {
    const bodies = new Map([[id(90), CAL_EL]]);
    const w = { x_calendar: id(90) };
    expect(cardCalendar(w, bodies)).toBe(cardCalendar(w, bodies));
    expect(cardCalendar(null, bodies)).toBeNull();
    expect(cardCalendar('x', new Map())).toBeNull();
  });
});

describe('the package: the kind word and the fence', () => {
  it("a target with no name says the world's word for its supertype first, then for its type", () => {
    const names = { version: 1, types: { character: { one: 'Employee' } }, supertypes: { character: { Warrior: { one: 'Fighter' } } } };
    const by = (x) => (x === id(4) ? { type: 'character', name: null, supertype: 'Warrior' } : x === id(5) ? { type: 'character', name: '' } : null);
    const r = cardFields({ type: 'character', body: { friends: [id(4), id(5)] }, held: by, names, calendar: null, unit: null });
    expect(r[0].links.map((l) => l.title)).toEqual(['Fighter with no name', 'Employee with no name']);
  });
  it('a key the input does not take is refused', () => {
    let err = null;
    try { cardFields({ type: 'character', body: {}, held, names: null, calendar: null, unit: null, calender: null }); } catch (e) { err = e; }
    expect(err instanceof TypeError).toBe(true);
    expect(err.message.startsWith("cardFields: unknown option 'calender'")).toBe(true);
  });
});
