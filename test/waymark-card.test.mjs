/**
 * The Waymark's View row and its card (@onlyworlds/sdk/waymark-card): the row stands only where a view can show the
 * element, the card draws cardFields' rows and no more than it was served, a link it can open moves it, and it opens,
 * closes and keeps the keyboard as the fan-out does. Runs against the compiled bundle (dist), in happy-dom.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';
import { mountWaymark } from '../dist/waymark.js';
import { waymarkCard } from '../dist/waymark-card.js';
import { cardCalendar, cardFields, elementAddress, formatStep } from '../dist/index.js';

const id = (n) => `0698c9de-0000-7000-8000-${String(n).padStart(12, '0')}`;
const WORLD = { id: '0695db52-5433-7332-8000-db7fe10da375', name: 'Moppetopia', time_basic_unit: 'Year' };
const ADA = {
  id: id(1), type: 'character', name: 'Ada', supertype: 'Keeper',
  description: 'Keeps the **light**.\nAnd the log.\n\n<img src=x onerror=alert(1)>',
  birth_date: 312, height: 180, physicality: 'Tall.\nSalt-greyed.', image_url: 'https://x.example/a.png', x_note: 'mine',
  location: id(2), friends: [id(3), id(4), id(5)], species: [id(6)],
};
const LAMP = { id: id(2), type: 'location', name: 'The Lamp', description: 'A light.' };
const BOB = { id: id(3), type: 'character', name: 'Bob' };
const ELEMENTS = new Map([ADA, LAMP, BOB].map((e) => [e.id, e]));
const NAMED = new Map([
  [id(4), { type: 'character', name: 'Cyd', href: '/world/elements/cyd' }],
  [id(6), { type: 'species', name: 'Human' }],
]);

function page() {
  const window = new Window({ url: 'https://surface.example/w/x' });
  const doc = window.document;
  doc.body.innerHTML = '<main><h1 class="name">Ada</h1><button class="elsewhere">Elsewhere</button></main>';
  return { window, doc, name: doc.querySelector('.name') };
}
/** A mounted mark with a view; `open()` presses the mark, `view()` presses its View row too. */
function mounted(card = { world: WORLD, elements: ELEMENTS, named: NAMED }, opts = {}) {
  const p = page();
  const dispose = mountWaymark(p.name, { world: WORLD, element: ADA, reader: 'member', view: card === null ? null : waymarkCard(card), ...opts });
  const root = p.name.querySelector('.ow-waymark');
  const q = (s) => root.querySelector(s);
  const mark = q('.ow-waymark__mark');
  const open = () => mark.click();
  const view = () => { open(); q('[data-ow-view]').click(); };
  const card$ = () => q('.ow-waymark__card');
  const pop = q('.ow-waymark__pop');
  return { ...p, dispose, root, q, mark, open, view, card$, pop };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const key = (window, target, k) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const shownRows = (m) => [...m.q('.ow-waymark__pop').ownerDocument.querySelectorAll('.ow-waymark__card-row')].map((r) => [r.dataset.owField, r.querySelector('dt').textContent]);
const row = (m, field) => m.q(`[data-ow-field="${field}"] .ow-waymark__card-value`);
const visibleRows = (menu) => [...menu.querySelectorAll('[role="menuitem"]')].filter((i) => !i.closest('[hidden]'));

test('View is the first row when the view can show the element, and no row without one', () => {
  const m = mounted();
  m.open();
  assert.equal(visibleRows(m.pop)[0].textContent, 'View');
  assert.ok(m.doc.activeElement === m.q('[data-ow-view]'), 'the menu opens on its first row');
  assert.ok(mounted(null).q('[data-ow-view]') === null, 'no view, no row');
  const p = page();
  mountWaymark(p.name, { world: WORLD, reader: 'member', view: waymarkCard({ world: WORLD, elements: ELEMENTS }) });
  assert.ok(p.name.querySelector('[data-ow-view]') === null, 'a world has no View row');
  const none = mounted({ world: WORLD, elements: new Map([[LAMP.id, LAMP]]) });
  none.open();
  assert.equal(visibleRows(none.pop).some((r) => r.textContent === 'View'), false, 'an element the Map does not hold: no row');
});

test('a View press puts the card in the fan-out\'s place, focus on its name, and the mark stays expanded until it closes', () => {
  const m = mounted();
  m.view();
  const card = m.card$();
  assert.equal(m.pop.hidden, true);
  assert.equal(card.hidden, false);
  assert.equal(card.getAttribute('role'), 'dialog');
  const heading = m.doc.getElementById(card.getAttribute('aria-labelledby'));
  assert.equal(heading.querySelector('bdi').textContent, 'Ada');
  assert.ok(m.doc.activeElement === heading);
  // The selector surfaces hold a page's redraw on while the mark is open.
  assert.ok(m.doc.querySelector('.ow-waymark__mark[aria-expanded="true"]') === m.mark);
  m.q('.ow-waymark__card-close').click();
  assert.equal(card.hidden, true);
  assert.equal(card.childNodes.length, 0, 'a closed card holds nothing');
  assert.ok(m.doc.querySelector('.ow-waymark__mark[aria-expanded="true"]') === null);
  assert.ok(m.doc.activeElement === m.mark);
});

test('the card draws cardFields\' rows in their order, each in its spoken value, and leaves out what it leaves out', () => {
  const m = mounted();
  m.view();
  const want = cardFields({ type: 'character', body: ADA, names: undefined, calendar: null, unit: 'Year', held: (x) => ELEMENTS.get(x) ?? NAMED.get(x) ?? null });
  assert.ok(want.length >= 6);
  assert.deepEqual(shownRows(m), want.map((r) => [r.field, r.label]));
  assert.equal(row(m, 'birth_date').textContent, 'Year 312');
  assert.equal(row(m, 'height').textContent, '180');
  assert.equal(row(m, 'physicality').querySelector('.ow-waymark__card-text p').textContent, 'Tall.\nSalt-greyed.');
  assert.equal(row(m, 'supertype').querySelector('.ow-waymark__card-lines').textContent, 'Keeper', 'a one-line field is words, never Markdown');
  assert.equal(m.q('.ow-waymark__card-kind').textContent, 'Character');
  assert.ok(!m.card$().textContent.includes('mine') && !m.card$().textContent.includes('a.png'));
});

test('the description is drawn as Markdown, and HTML in it is text', () => {
  const m = mounted();
  m.view();
  const text = m.q('.ow-waymark__card-text');
  assert.equal(text.querySelector('strong').textContent, 'light');
  // The line break inside the paragraph is kept, and the stylesheet is what shows it.
  assert.equal(text.querySelector('p').textContent, 'Keeps the light.\nAnd the log.');
  const style = m.doc.createElement('style');
  style.textContent = readFileSync(fileURLToPath(new URL('../dist/waymark-card.css', import.meta.url)), 'utf8');
  m.doc.head.appendChild(style);
  assert.equal(m.window.getComputedStyle(text.querySelector('p')).whiteSpace, 'pre-line');
  assert.ok(text.querySelector('img') === null);
  assert.ok(text.textContent.includes('<img src=x onerror=alert(1)>'));
});

test('a Narrative\'s story is drawn as Markdown, and a one-line field keeps its marks as typed', () => {
  const letter = { id: ADA.id, type: 'narrative', name: 'A letter', supertype: '**Message**', story: '## What moves\n\n**Freight**, and:\n\n- salt\n- rope' };
  const m = mounted({ world: WORLD, elements: new Map([[letter.id, letter]]) });
  m.view();
  const story = row(m, 'story');
  assert.equal(story.querySelector('h4').textContent, 'What moves');
  assert.equal(story.querySelector('strong').textContent, 'Freight');
  assert.deepEqual([...story.querySelectorAll('li')].map((n) => n.textContent), ['salt', 'rope']);
  assert.equal(row(m, 'supertype').textContent, '**Message**');
});

test('an element\'s address in a text is the element: pressed when held, its page or its name when named, else the word for its kind', () => {
  const ow = (type, n) => `ow://${type}/${id(n)}`;
  const human = (world, type, n) => `https://www.onlyworlds.com/w/${world}/${type}/${id(n)}`;
  const text = (description, opts = {}) => {
    const m = mounted({ world: WORLD, elements: new Map([[ADA.id, { ...ADA, description }], [BOB.id, BOB], [LAMP.id, LAMP]]), named: NAMED, ...opts });
    m.view();
    return [m, m.q('.ow-waymark__card-text')];
  };
  const drawn = (description, opts) => {
    const t = text(description, opts)[1];
    return [t.textContent, [...t.querySelectorAll('button, a, .ow-waymark__card-muted-word')].map((n) => [n.tagName, n.textContent])];
  };
  assert.deepEqual(drawn(`Met ${ow('character', 3)}, then left.`), ['Met Bob, then left.', [['BUTTON', 'Bob']]]);
  assert.deepEqual(drawn(`Met ${ow('character', 4)}.`), ['Met Cyd.', [['A', 'Cyd']]]);
  assert.deepEqual(drawn(`A ${ow('species', 6)}.`), ['A Human.', []], 'named with no page: words');
  assert.deepEqual(drawn(`Met ${ow('character', 5)}.`), ['Met Character.', [['SPAN', 'Character']]]);
  assert.deepEqual(drawn(`Met [the smith](${ow('character', 3)}).`), ['Met the smith.', [['BUTTON', 'the smith']]]);
  assert.deepEqual(drawn(`Met [the smith](${ow('character', 5)}).`), ['Met the smith.', []], 'a label nobody holds the element of stays the label');
  assert.deepEqual(drawn(`**${ow('character', 3)}** and ${ow('location', 2)}@3`), ['Bob and The Lamp', [['BUTTON', 'Bob'], ['BUTTON', 'The Lamp']]], 'inside a mark, two in a run, a moment');
  assert.deepEqual(drawn(`See ${human(WORLD.id, 'character', 3)} now`), ['See Bob now', [['BUTTON', 'Bob']]]);
  // As typed: another world's, code, a start glued to a word, and a page that cannot say which world it is.
  const other = human(id(77), 'character', 3);
  for (const t of [`See ${other} now`, `See elb${ow('character', 3)} now`]) assert.deepEqual(drawn(t), [t, []]);
  assert.deepEqual(drawn(`See \`${ow('character', 3)}\` now`), [`See ${ow('character', 3)} now`, []]);
  assert.deepEqual(drawn(`See ${human(WORLD.id, 'character', 3)} now`, { world: null }), [`See ${human(WORLD.id, 'character', 3)} now`, []]);
  // The World's short name, as its own pages write it: this World's alone, and only when the World is served with one.
  const named = { world: { ...WORLD, slug: 'moppetopia' } };
  const short = human('moppetopia', 'character', 3);
  assert.deepEqual(drawn(`See ${short} now`, named), ['See Bob now', [['BUTTON', 'Bob']]]);
  assert.deepEqual(drawn(`See ${human('moppetopia', 'character', 4)} now`, named), ['See Cyd now', [['A', 'Cyd']]]);
  assert.deepEqual(drawn(`See ${human('moppetopia', 'character', 5)} now`, named), ['See Character now', [['SPAN', 'Character']]]);
  assert.deepEqual(drawn(`See ${human(WORLD.id, 'character', 3)} now`, named), ['See Bob now', [['BUTTON', 'Bob']]]);
  for (const w of [WORLD, { ...WORLD, slug: null }, { ...WORLD, slug: 'feltropolis' }, null]) assert.deepEqual(drawn(`See ${short} now`, { world: w }), [`See ${short} now`, []]);
  // Under a label, the site's address is drawn as a web link: an element held or named here is that element, any other stays the link.
  assert.deepEqual(drawn(`Met [the smith](${short}).`, named), ['Met the smith.', [['BUTTON', 'the smith']]]);
  assert.deepEqual(drawn(`Met [](${short}).`, named), ['Met Bob.', [['BUTTON', 'Bob']]], 'no label: the name, not the address');
  assert.deepEqual(drawn(`Met [the smith](${human(WORLD.id, 'character', 4)}).`), ['Met the smith.', [['A', 'the smith']]]);
  const hrefs = (d, opts) => [...text(d, opts)[1].querySelectorAll('a')].map((a) => a.getAttribute('href'));
  assert.deepEqual(hrefs(`Met [the smith](${human('moppetopia', 'character', 4)}).`, named), ['/world/elements/cyd']);
  for (const a of [human('moppetopia', 'character', 5), other, `${short}/more`]) assert.deepEqual(hrefs(`Met [the smith](${a}).`, named), [a]);
  const [m, t] = text(`Met ${ow('character', 3)}.`);
  t.querySelector('button').click();
  assert.equal(m.q('.ow-waymark__card-name bdi').textContent, 'Bob', 'the press moves the card');
});

test('a text of images nested past any call stack is drawn, and View opens', () => {
  const n = 20_000;
  const description = `${'!['.repeat(n)}x${'](https://a.b)'.repeat(n)}`;
  const m = mounted({ world: WORLD, elements: new Map([[ADA.id, { ...ADA, description }]]) });
  m.view();
  assert.equal(m.q('.ow-waymark__card-text').textContent, 'x');
});

test('a hidden element and a proposed one say so under the name', () => {
  const said = (extra) => {
    const m = mounted({ world: WORLD, elements: new Map([[ADA.id, { ...ADA, ...extra }]]) });
    m.view();
    return [...m.card$().querySelectorAll('.ow-waymark__card-head .ow-waymark__card-muted')].map((n) => n.textContent);
  };
  assert.deepEqual(said({}), []);
  assert.deepEqual(said({ hidden: false, x_review_proposed: null }), [], 'a mark that is not set says nothing');
  assert.deepEqual(said({ hidden: true }), ['Hidden from others']);
  assert.deepEqual(said({ x_review_proposed: { by: 'Bob' } }), ['Proposed, waits for review']);
  assert.deepEqual(said({ hidden: true, x_review_proposed: { by: 'Bob' } }), ['Hidden from others', 'Proposed, waits for review']);
});

test('the page\'s own rules for headings, lists and paragraphs do not reach the text', () => {
  const body = { ...ADA, description: '# One\n\n### Three\n\nWords.\n\n- a\n\n> q' };
  const m = mounted({ world: WORLD, elements: new Map([[ADA.id, body]]) });
  const sheet = (css) => { const s = m.doc.createElement('style'); s.textContent = css; m.doc.head.appendChild(s); };
  for (const f of ['waymark.css', 'waymark-card.css']) sheet(readFileSync(fileURLToPath(new URL(`../dist/${f}`, import.meta.url)), 'utf8'));
  sheet('main h3, main h5 { font-size: 28px; text-transform: uppercase; color: rgb(1, 2, 3); margin: 40px } main ul { list-style: none; padding: 0 } main li { display: flex } main p { font-size: 20px }');
  m.view();
  const css = (s, k) => m.window.getComputedStyle(m.q(`.ow-waymark__card-text ${s}`))[k];
  assert.deepEqual([css('h3', 'fontSize'), css('h5', 'fontSize'), css('p', 'fontSize')], ['15px', '14px', '14px']);
  assert.deepEqual([css('h3', 'textTransform'), css('h5', 'marginTop'), css('ul', 'paddingLeft'), css('li', 'display')], ['none', '12px', '20px', 'list-item']);
  assert.equal(css('h3', 'color'), m.window.getComputedStyle(m.card$()).color);
  assert.notEqual(css('h3', 'color'), 'rgb(1, 2, 3)');
});

test('a link it holds moves the card there; one it can only name goes to its page or is words; the rest are counted', () => {
  const m = mounted();
  m.view();
  const friends = row(m, 'friends');
  assert.deepEqual([...friends.children].map((c) => [c.tagName, c.textContent, c.getAttribute('href')]), [
    ['BUTTON', 'Bob', null], ['A', 'Cyd', '/world/elements/cyd'], ['SPAN', '1 not shown here', null],
  ]);
  assert.deepEqual([...row(m, 'species').children].map((c) => [c.tagName, c.textContent]), [['SPAN', 'Human']], 'a name with no page is words, never a press');
  friends.querySelector('button').click();
  assert.equal(m.q('.ow-waymark__card-name bdi').textContent, 'Bob');
  assert.ok(m.doc.activeElement === m.q('.ow-waymark__card-name'), 'focus on the name it moved to');
  assert.equal(m.mark.getAttribute('aria-expanded'), 'true');
  // The mark on its name is the element's own: its link is Bob's, not Ada's.
  const atlas = m.q('.ow-waymark--in-card [data-ow-opener="onlyworlds"]');
  assert.equal(atlas.getAttribute('href'), elementAddress({ form: 'human', world: WORLD.id, type: 'character', id: BOB.id }));
});

test('an address that is not a web or relative one is never a link', () => {
  for (const href of ['javascript:alert(1)', ' java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x', '', null]) {
    const m = mounted({ world: WORLD, elements: ELEMENTS, named: new Map([[id(4), { type: 'character', name: 'Cyd', href }]]) });
    m.view();
    assert.ok(row(m, 'friends').querySelector('a') === null, JSON.stringify(href));
    assert.ok(row(m, 'friends').textContent.includes('Cyd'), JSON.stringify(href));
  }
});

test('the count is of what the served body names: a body served without the hidden ids counts nothing', () => {
  const only = (body) => {
    const m = mounted({ world: WORLD, elements: new Map([[ADA.id, body], [BOB.id, BOB]]) }, { reader: 'public' });
    m.view();
    return row(m, 'friends').textContent;
  };
  assert.equal(only({ ...ADA, friends: [BOB.id] }), 'Bob', 'the public read left the others out, and the card does not hint at them');
  assert.equal(only(ADA), 'Bob2 not shown here', 'the control: the same body served whole does count them');
});

test('a stub and a trimmed field say so', () => {
  const body = { ...ADA, known_of: true, x_served_trimmed: ['friends', 'abilities'] };
  const m = mounted({ world: WORLD, elements: new Map([[ADA.id, body]]) });
  m.view();
  assert.ok(m.q('.ow-waymark__card-head').textContent.includes('Known of: some of it is not shown to you'));
  assert.ok(row(m, 'friends').textContent.includes('Some may be left out for you'));
  assert.equal(row(m, 'abilities').textContent, 'Some may be left out for you', 'a trimmed field with nothing served still says so');
  const whole = mounted();
  whole.view();
  assert.ok(!whole.card$().textContent.includes('Known of') && !whole.card$().textContent.includes('left out for you'));
});

test('world, elements and named as functions are asked at each press, never at the mount or the menu\'s open', () => {
  let asked = 0;
  let bodies = ELEMENTS;
  const world = () => { asked++; return WORLD; };
  const m = mounted({ world, elements: () => { asked++; return bodies; }, named: () => { asked++; return NAMED; } });
  m.open();
  assert.equal(asked, 0);
  m.q('[data-ow-view]').click();
  assert.equal(asked, 3);
  bodies = new Map([[ADA.id, ADA], [BOB.id, { ...BOB, name: 'Robert' }]]);
  row(m, 'friends').querySelector('button').click();
  assert.equal(asked, 6);
  assert.equal(m.q('.ow-waymark__card-name bdi').textContent, 'Robert', 'the newer read');
  m.q('.ow-waymark__card-close').click();
  bodies = new Map();
  m.view();
  assert.equal(m.q('.ow-waymark__card-name').textContent, 'This page no longer holds this element.');
  assert.ok(m.q('.ow-waymark--in-card') === null, 'and no mark');
});

test('the calendar the World speaks words a date', () => {
  const step = (world, elements) => {
    const m = mounted({ world, elements });
    m.view();
    return row(m, 'birth_date').textContent;
  };
  assert.equal(step(WORLD, ELEMENTS), 'Year 312');
  assert.equal(step({ ...WORLD, time_basic_unit: null }, ELEMENTS), '312');
  assert.equal(step(null, ELEMENTS), '312');
  const CAL = { version: 1, grain: 'day', bundles: { year: { steps: 360 } }, eras: [{ name: 'After Founding', abbrev: 'AF', start: 0 }] };
  const world = { ...WORLD, x_calendar: id(90) };
  const elements = new Map([...ELEMENTS, [id(90), { id: id(90), type: 'construct', name: 'The reckoning', supertype: 'calendar', atlas_calendar: CAL }]]);
  const spoken = formatStep(cardCalendar(world, elements).config, 312);
  assert.notEqual(spoken, '312');
  assert.equal(step(world, elements), spoken);
});

test('a date the host hands in with its words says them, with the number small behind', () => {
  const drawnWith = (labels, world = WORLD) => {
    const m = mounted({ world, elements: new Map([...ELEMENTS].map(([k, v]) => [k, v.birth_date === 312 ? { ...v, ...labels } : v])) });
    m.view();
    return row(m, 'birth_date');
  };
  const r = drawnWith({ date_labels: { birth_date: 'Year 20 <b>BT</b>' } });
  assert.equal(r.textContent, 'Year 20 <b>BT</b> 312');
  assert.equal(r.querySelector('bdi').textContent, 'Year 20 <b>BT</b>', 'words, never markup');
  assert.equal(r.querySelector('b'), null);
  assert.equal(r.querySelector('.ow-waymark__card-muted').textContent, '312');
  assert.equal(drawnWith({}).outerHTML, drawnWith({ date_labels: { end_date: 'x' } }).outerHTML, 'without words for it, the card of before');
  assert.equal(drawnWith({}).textContent, 'Year 312');
});

test('the mark on the card\'s name opens its own fan-out, View there is where the reader is, and Escape folds one at a time', () => {
  const m = mounted();
  const seen = [];
  m.doc.addEventListener('keydown', (e) => seen.push(e.key));
  m.view();
  const inner = m.q('.ow-waymark--in-card');
  inner.querySelector('.ow-waymark__mark').click();
  const menu = inner.querySelector('.ow-waymark__pop');
  assert.equal(menu.hidden, false);
  assert.equal(m.card$().hidden, false, 'the card stays');
  const first = visibleRows(menu)[0];
  assert.equal(first.textContent, 'ViewYou are here');
  assert.equal(first.getAttribute('aria-current'), 'true');
  key(m.window, m.doc.activeElement, 'Escape');
  assert.equal(menu.hidden, true);
  assert.equal(m.card$().hidden, false, 'the first Escape goes back to the card');
  assert.ok(m.doc.activeElement === inner.querySelector('.ow-waymark__mark'));
  key(m.window, m.q('.ow-waymark__card-close'), 'Escape');
  assert.equal(m.card$().hidden, true);
  assert.ok(m.doc.activeElement === m.mark);
  assert.deepEqual(seen, [], 'no Escape they handled reached the page');
});

test('a press outside and focus leaving fold the card away; a press inside does not', async () => {
  const m = mounted();
  const press = (n) => n.dispatchEvent(new m.window.Event('pointerdown', { bubbles: true }));
  m.view();
  press(m.q('.ow-waymark__card-text'));
  assert.equal(m.card$().hidden, false);
  press(m.doc.querySelector('.elsewhere'));
  assert.equal(m.card$().hidden, true);
  m.view();
  m.doc.querySelector('.elsewhere').focus();
  await flush();
  assert.equal(m.card$().hidden, true);
  assert.ok(m.doc.activeElement === m.doc.querySelector('.elsewhere'), 'focus stays where it was put');
});

test('a second press on the mark closes the card', () => {
  const m = mounted();
  m.view();
  m.mark.dispatchEvent(new m.window.Event('pointerdown', { bubbles: true }));
  m.mark.click();
  assert.deepEqual([m.card$().hidden, m.pop.hidden], [true, true]);
});

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });
test('the card takes the tallest of its heights that fits a side of the name, and is the sheet when none does', () => {
  // happy-dom lays nothing out: a full card 440 wide in its 768 px window, as tall as its class holds it to.
  const at = (top, tall = 20) => {
    const m = mounted();
    const anchor = rect(100, top, 20, tall);
    m.root.getBoundingClientRect = () => anchor;
    const card = m.card$();
    const share = () => Number(/--(\d\d)\b/.exec([...card.classList].join(' '))?.[1] ?? 66) / 100;
    card.getBoundingClientRect = () => rect(100, anchor.bottom + 6, 440, 768 * share());
    m.view();
    return [[...card.classList].filter((c) => /--(\d\d|end|up)$/.test(c)).map((c) => c.split('--')[1]), m.root.classList.contains('ow-waymark--sheet')];
  };
  assert.deepEqual(at(40), [[], false], 'room below for the whole height');
  assert.deepEqual(at(700), [['up'], false], 'room above');
  assert.deepEqual(at(374), [['44'], false], 'mid-window: held to what fits, below first');
  assert.deepEqual(at(430), [['55', 'up'], false], 'a little lower: above, held to more');
  assert.deepEqual(at(200, 400)[1], true, 'a name that leaves neither side a third of the window: the sheet');
});

test('in a narrow pane the card is fixed to the window at its full height, and its own menu is not bound by the pane', () => {
  const m = mounted();
  const style = m.doc.createElement('style');
  style.textContent = 'main { overflow: auto; }';
  m.doc.head.appendChild(style);
  m.doc.querySelector('main').getBoundingClientRect = () => rect(700, 0, 324, 768);
  m.root.getBoundingClientRect = () => rect(850, 60, 20, 20);
  const card = m.card$();
  const at = () => ['x', 'y'].map((k) => parseFloat(m.root.style.getPropertyValue(`--ow-waymark-${k}`)));
  const fixed = () => m.root.classList.contains('ow-waymark--window');
  card.getBoundingClientRect = () => (fixed() ? rect(...at(), 440, 500) : rect(850, 86, 440, 500));
  m.pop.getBoundingClientRect = () => (fixed() ? rect(...at(), 300, 240) : rect(850, 86, 300, 240));
  m.view();
  assert.deepEqual([fixed(), at()], [true, [576, 86]], 'in from the right edge: 1024 - 440 - 8');
  assert.equal([...card.classList].some((c) => /card--\d/.test(c)), false, 'held to no lower height');
  // The menu of the mark inside it: its card is fixed (the stylesheet's rule, said here for a page with no stylesheet), so the pane does not clip it.
  const real = m.window.getComputedStyle.bind(m.window);
  m.window.getComputedStyle = (n) => (n === card ? { position: 'fixed', overflow: 'visible' } : real(n));
  const inner = m.q('.ow-waymark--in-card');
  const menu = inner.querySelector('.ow-waymark__pop');
  menu.getBoundingClientRect = () => rect(1024, 86, 300, 240);
  inner.querySelector('.ow-waymark__mark').click();
  assert.deepEqual([menu.classList.contains('ow-waymark__pop--end'), inner.className], [true, 'ow-waymark ow-waymark--dark ow-waymark--in-card'], 'at the card\'s left (576 - 8 - 300), outside the pane');
  m.q('.ow-waymark__card-close').click();
  assert.deepEqual([fixed(), m.root.hasAttribute('style')], [false, false]);
});

test('a fan-out beside the card takes the side that fits it', () => {
  const at = (left) => {
    const m = mounted();
    m.view();
    const card = m.card$();
    card.getBoundingClientRect = () => rect(left, 100, 440, 400);
    const inner = m.q('.ow-waymark--in-card');
    const pop = inner.querySelector('.ow-waymark__pop');
    pop.getBoundingClientRect = () => rect(left + 448, 100, 300, 240);
    inner.querySelector('.ow-waymark__mark').click();
    return [pop.classList.contains('ow-waymark__pop--end'), inner.classList.contains('ow-waymark--sheet')];
  };
  assert.deepEqual(at(100), [false, false], 'at its right');
  assert.deepEqual(at(500), [true, false], 'at its left when the right would cross the window');
  assert.deepEqual(at(290), [false, true], 'neither, and this stub never moves with the window\'s place: the sheet, over the card');
});

test('no element the card makes carries a style attribute, and the disposer leaves the target as it was', () => {
  for (const ground of ['dark', 'paper']) {
    const m = mounted(undefined, { ground });
    m.view();
    m.q('.ow-waymark--in-card .ow-waymark__mark').click();
    assert.equal(m.doc.querySelectorAll('[style]').length, 0);
    m.dispose();
    assert.equal(m.name.innerHTML, 'Ada');
  }
});

test('waymarkCard refuses an unknown key and a value of the wrong kind, and mountWaymark a view that is not one', () => {
  const refused = (o, words) => assert.throws(() => waymarkCard(o), (e) => e instanceof TypeError && e.message.includes(words), words);
  refused({ world: WORLD, element: ELEMENTS }, "unknown option 'element'");
  refused({ world: WORLD }, 'elements is a Map');
  refused({ world: WORLD, elements: { a: 1 } }, 'elements is a Map');
  refused({ world: 'x', elements: ELEMENTS }, 'world is the World');
  refused({ world: WORLD, elements: ELEMENTS, named: [] }, 'named is a Map');
  refused(null, 'options is an object');
  const p = page();
  assert.throws(() => mountWaymark(p.name, { world: WORLD, element: ADA, reader: 'member', view: { elements: ELEMENTS } }), /view is null or what waymarkCard/);
  assert.equal(p.name.innerHTML, 'Ada', 'nothing drawn');
  const m = mounted({ world: WORLD, elements: () => [] });
  assert.throws(() => waymarkCard({ world: WORLD, elements: () => [] }).show({ doc: m.doc, id: ADA.id, headingId: 'h', open() {}, close() {} }), /elements\(\) returned no Map/);
});

test('every class the card draws is in its stylesheet or the Waymark\'s, and the menu\'s entry carries none of the card', () => {
  const read = (f) => readFileSync(fileURLToPath(new URL(`../dist/${f}`, import.meta.url)), 'utf8');
  const css = read('waymark-card.css') + read('waymark.css');
  const m = mounted({ world: WORLD, elements: new Map([[ADA.id, { ...ADA, known_of: true }], [BOB.id, BOB]]), named: NAMED });
  m.view();
  const used = new Set([...m.card$().querySelectorAll('[class]')].flatMap((n) => (n.getAttribute('class') ?? '').split(/\s+/)).filter((c) => c.startsWith('ow-waymark__card')));
  assert.ok(used.size >= 14, `${used.size}`);
  assert.deepEqual([...used].filter((c) => !css.includes(`.${c}`)), ['ow-waymark__card-plain'], 'a plain value needs no rule of its own');
  assert.ok(!read('waymark.js').includes('not shown here') && read('waymark-card.js').includes('not shown here'));
});

test('the two stylesheets ask only for weights the house font has', () => {
  const LATO = ['400', '700', '900'];
  for (const [file, least] of [['waymark.css', 5], ['waymark-card.css', 2]]) {
    const css = readFileSync(fileURLToPath(new URL(`../dist/${file}`, import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const weights = [...css.matchAll(/font(?:-weight)?:\s*(\d{3}|bold|bolder|lighter)\b/g)].map((m) => m[1]);
    assert.ok(weights.length >= least, `${file}: ${weights.length} weights read`);
    assert.deepEqual(weights.filter((w) => !LATO.includes(w)), [], file);
  }
});
