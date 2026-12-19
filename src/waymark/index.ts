// The Waymark's fan-out: what the OnlyWorlds mark beside a world's or an element's name opens. The rows
// are the core's, never decided here: openersFor gives the Open with rows and each one's word, doorsOf
// and doorWhere the member's last door, elementAddress the link Copy link copies. This module only draws
// them, so it is the one part of the package that touches the DOM, and it ships at its own subpath
// (`@onlyworlds/sdk/waymark`, with `@onlyworlds/sdk/waymark.css`); the core never imports it.
//
// No inline style in the markup: surfaces run `style-src 'self'`, so every node is built with classes and
// the stylesheet does the rest. The one value a class cannot hold, where a box fixed to the window stands, is set
// through the wrapper's CSSOM (two custom properties), which that policy allows, and taken off when it closes. A plain mount function and a disposer, not a custom element.

import { elementAddress } from '../address';
import { doorsOf, doorWhere } from '../doors';
import { openersFor, type OwOpener, type OwOpenerSkip, type OwOpenerState, type OwTool } from '../openers';
import { refuseUnknownOptions } from '../options';
import { typeWord } from '../names';
import { TOOLS } from '../tools.generated';
import { CHEVRON_GLYPH, COPY_GLYPH, LENS_GLYPH, MARK_PATH, TOOL_GLYPH, VIEW_GLYPH, type Glyph } from './glyphs';

/** Who reads the fan-out: a member of the world, a guest (a seat in it, a member too), or the public (signed out). */
export type OwWaymarkReader = 'member' | 'guest' | 'public';

/** How a person reaches the fan-out: `mark`, the OnlyWorlds mark beside the name, a button; `menu`, an "Open with" entry the surface puts in its own "..." menu, and no mark; `both`, the mark and the entry. */
export type OwWaymarkEntry = 'mark' | 'menu' | 'both';

/** One lens the reader may read the element through: its id (an element id, as the address takes it) and its name. */
export interface OwWaymarkLens {
  id: string;
  name: string;
}

/** What a view draws for one element: the nodes of its card, in order, and the parts the Waymark works on. */
export interface OwWaymarkShown {
  /** The card's children. */
  nodes: readonly Node[];
  /** The element's name in the card: it takes the focus when the card opens, and carries the element's own mark. */
  heading: HTMLElement;
  /** The element as this reader was served it, for that mark; null, no mark. */
  element: { id: string; type: string; name: string; [k: string]: unknown } | null;
  /** Called after the card is placed, when its size is known. */
  placed?: () => void;
}

/** What the View row opens: `waymarkCard` of `@onlyworlds/sdk/waymark-card` makes one. */
export interface OwWaymarkView {
  /** Whether the element can be shown; asked at each open of the menu, and false leaves the View row out. */
  has(id: string): boolean;
  /** Draws an element's card. `headingId` is the id its heading takes, `open` moves the card to another element, `close` closes it and gives the focus back. */
  show(o: { doc: Document; id: string; headingId: string; open: (id: string) => void; close: () => void }): OwWaymarkShown;
}

/** What `mountWaymark` takes. Only `world` and `reader` are required. */
export interface OwWaymarkOptions {
  /** The world: its id and name, as `GET /world` or a folder's `world.json` gives them (its `x_names`, when there, words the type). */
  world: { id: string; name: string; [k: string]: unknown };
  /** The element, as the API serves it (`id`, `type`, `name`; a member's body carries `doors`); absent, the fan-out is the world's own. */
  element?: { id: string; type: string; name: string; [k: string]: unknown } | null;
  /** `member`, `guest` or `public`. The public face shows the name line without the last door, the rows that need nothing, those that need an account as rows that open nothing ("Needs an account"), and Copy link. */
  reader: OwWaymarkReader;
  /** The client name of the surface's own tool; its row says "You are here". The site passes `onlyworlds`. */
  tool?: string | null;
  /** Whether the reader is signed in; null when the surface cannot know, and then no row says so. */
  signedIn?: boolean | null;
  /** False in a desktop app, which cannot see the browser's sign-in. Default true. */
  browser?: boolean;
  /** True on a phone. Default false. */
  phone?: boolean;
  /** The tools list's rows. Default `TOOLS`, the list baked into this release. */
  tools?: readonly OwTool[];
  /** The lenses the surface offers, for the Through row; absent or empty, no Through row. Never shown to the public. */
  lenses?: readonly OwWaymarkLens[] | null;
  /** The ground the fan-out sits on: `dark` (the brand cyan mark) or `paper` (the mark in a dark ink). Default `dark`. */
  ground?: 'dark' | 'paper';
  /** The way in: `mark`, `menu` or `both`. Default `mark`. */
  entry?: OwWaymarkEntry;
  /** With `menu` or `both`: the surface's own visible element (its "..." button) that takes focus when the fan-out, opened from the entry, closes by Escape; absent, the entry takes it. Refused with `mark`. */
  returnFocus?: HTMLElement | null;
  /**
   * Called once for each tools row left out because it cannot be read (`openersFor`'s `onSkip`), at the mount,
   * in the list's order; the rest of the menu is drawn. Absent or null: one `console.warn` line at the mount names them.
   */
  onSkip?: ((skip: OwOpenerSkip) => void) | null;
  /** What the View row opens, on an element: `waymarkCard({ world, elements })` of `@onlyworlds/sdk/waymark-card`. Absent or null, no View row. */
  view?: OwWaymarkView | null;
}

/** The disposer `mountWaymark` returns: call it to remove every node, listener and timer the fan-out added. */
export interface OwWaymark {
  (): void;
  /** With `entry: 'menu'` or `'both'`, the "Open with" button for the surface to put in its own "..." menu (it opens the fan-out); with `mark`, null. */
  readonly entry: HTMLButtonElement | null;
}

const OPTION_KEYS: readonly string[] = [
  'world', 'element', 'reader', 'tool', 'signedIn', 'browser', 'phone', 'tools', 'lenses', 'ground', 'entry',
  'returnFocus', 'onSkip', 'view',
];
const READERS: readonly unknown[] = ['member', 'guest', 'public'];
const GROUNDS: readonly unknown[] = ['dark', 'paper'];
const ENTRIES: readonly unknown[] = ['mark', 'menu', 'both'];
const SVG = 'http://www.w3.org/2000/svg';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TOAST_MS = 2000;
/** The gap between the name and the fan-out, as the stylesheet draws it (`calc(100% + 6px)`). */
const GAP = 6;
const POP_END = 'ow-waymark__pop--end';
const POP_UP = 'ow-waymark__pop--up';
const TOAST_END = 'ow-waymark__toast--end';
const TOAST_UP = 'ow-waymark__toast--up';
/** On the root when neither side fits: the fan-out is drawn as the sheet at any width. */
const SHEET = 'ow-waymark--sheet';
/** On the root when the part around the mark is too small and the window is not: the box is fixed to the window beside the mark. */
const WINDOW = 'ow-waymark--window';
/** Where a box fixed to the window stands, read by the stylesheet. */
const SPOT_X = '--ow-waymark-x';
const SPOT_Y = '--ow-waymark-y';
/** The least a box fixed to the window keeps from its edges. */
const EDGE = 8;
/** The gap between the card and the fan-out of the mark inside it, as the stylesheet draws it. */
const CARD_GAP = 8;
/** The card's heights, tallest first: the stylesheet's own (no class), then the share of the window each class holds it to. */
const CARD_STEPS = ['', 'ow-waymark__card--55', 'ow-waymark__card--44', 'ow-waymark__card--33'];
const COPIED = 'Link copied';
const NOT_COPIED = 'Could not copy the link.';
/** The state word openersFor gives the surface's own row. */
const HERE: OwOpenerState = 'You are here';
/** The state word openersFor gives a web row when the device has no connection: the row is drawn disabled. */
const OFFLINE: OwOpenerState = 'Needs a connection';
/** The state word openersFor gives the public a row that needs an account: the row is drawn disabled. */
const NO_ACCOUNT: OwOpenerState = 'Needs an account';
/** A web address (`http:` or `https:`): its row opens in a new tab. */
const WEB_LINK = /^https?:/i;
let mounted = 0;

const fail = (what: string): never => {
  throw new TypeError(`mountWaymark: ${what}`);
};

/** A state word that says the row cannot open now: drawn grey. The surface's own row is grey too, as where the reader is (its own class); the rest open (in the browser, at the world) and keep the text colour. */
function cannotOpen(state: OwOpenerState | null): boolean {
  return state !== null && (state.startsWith('Sign in to ') || state === 'Needs the world on this phone' || state === OFFLINE || state === NO_ACCOUNT);
}

/** "12 Oct", with the year when it is not this year's, in the reader's own time zone. */
function shapedOn(at: string, now: Date): string {
  const d = new Date(at);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

/**
 * Draw the Waymark into `target`, the element that holds a world's or an element's name: the OnlyWorlds
 * mark at its end (`entry: 'mark'`), or nothing visible there and an "Open with" entry for the surface's
 * own menu (`entry: 'menu'`), or both (`entry: 'both'`), each opening the same fan-out: the name line
 * (and, for a member or guest, "Last shaped in Atlas, 12 Oct" from `doorsOf` and `doorWhere`), the Open
 * with rows `openersFor` gives, each with its word, the Through row when the surface offers lenses, and
 * Copy link last, which copies the site's address with the world's id (`elementAddress`) and says "Link
 * copied" and closes; with no clipboard, or the copy refused, the fan-out stays open and the toast says
 * "Could not copy the link." over the address, selected in a read-only line to copy by hand, until the
 * fan-out closes. Focus moving out of the fan-out closes it and stays where it was moved.
 *
 * The surface's own row (the `tool` option's, "You are here") leads nowhere: a button with
 * `aria-current="page"` and no link, which closes the fan-out and returns focus to what opened it.
 *
 * The connection is read at each open (`navigator.onLine`; no navigator reads as online), and the rows
 * drawn for it: offline, every row whose link is a web address says "Needs a connection" (`openersFor`
 * with `online: false`) and is drawn grey (`ow-waymark__row--cannot`) as a link with no href,
 * `aria-disabled="true"`, still in the arrow and Tab order; pressing it (a click, Enter or Space) does
 * nothing and the fan-out stays open. While the fan-out is open, the window's `online` and `offline`
 * events redraw the rows in place, and focus on a row stays on that row. Copy link is unaffected.
 *
 * For the public reader, a tool that needs an account says "Needs an account" and is drawn the same
 * way: grey, a link with no href, `aria-disabled="true"`, in the arrow and Tab order, doing nothing
 * when pressed. A tool whose row opens a public world with nothing signed in (`open.opens_public`) is
 * a live row there.
 *
 * Keyboard: the mark is a button and the fan-out a menu; Tab goes from the mark through the rows in
 * order, the arrow keys, Home and End move within it, Escape closes it and returns focus to what opened
 * it: the mark, or for the entry `returnFocus` when given (the surface's "..." button, which stays
 * visible when its menu closes), else the entry. Every Escape the fan-out handles stops there
 * (`stopPropagation`), so a page's own Escape listener does not also run; an Escape while it is closed
 * is the page's. A click outside closes it.
 *
 * Placement: below the name at its start, unless it would cross the box that clips it (the nearest
 * ancestor of `target` whose overflow on that axis is not visible, within the window, else the window):
 * measured at each open, it then opens at the name's end (class `ow-waymark__pop--end`) or above the
 * name (`ow-waymark__pop--up`), where that side fits; the toast takes the same side. When neither side
 * of an axis fits that box (a mark in a narrow pane, or mid-window in a narrow window) but the window has
 * the room, it stands beside the mark fixed to the window, over the pane, so nothing clips it (class
 * `ow-waymark--window` on the wrapper), and follows the mark when the page scrolls. When the window has no
 * room above or below either, or the page holds a fixed box inside a part of its own (a transform around
 * the mark), it opens as the sheet from the bottom (class `ow-waymark--sheet` on the wrapper). At 480 px
 * wide and below (every portrait phone, and a desktop window as narrow) the stylesheet draws it as that
 * sheet, and no side is chosen. The page must load `@onlyworlds/sdk/waymark.css`. No node carries a style
 * attribute, but for the wrapper's two position values while a box is fixed to the window.
 *
 * View: with a `view` (`waymarkCard` of `@onlyworlds/sdk/waymark-card`, its stylesheet beside this one) and
 * an element it can show, the first row is "View". Pressed, the fan-out gives way to the element's card in
 * the same place, focus on its name; Escape, Close or a press outside folds it away, and the first two give
 * focus back as the menu does. What opened it keeps `aria-expanded="true"` until the card closes. The card's
 * name carries a mark of its own, whose fan-out stands beside the card and says of View "You are here".
 *
 * Refuses, before anything is drawn, an unknown option key by name and a value of the wrong kind (a
 * TypeError), and an address `elementAddress` refuses (an `OwAddressError`: a world id that is not an
 * id, an unknown type, an element or lens id that is not a UUID). A tools row that is not one is no refusal:
 * `openersFor` leaves it out and the rest is drawn, and `onSkip` hears each such row once, at the mount (the
 * rows are read twice, with a connection and without, and only the first read reports); with no `onSkip`, one
 * `console.warn` line at the mount names them. Returns the disposer.
 */
export function mountWaymark(target: Element, options: OwWaymarkOptions): OwWaymark {
  return mount(target, options, null);
}

/** `inCard`: the card whose name carries this mark, for the fan-out that stands beside it; null for a page's own mark. */
function mount(target: Element, options: OwWaymarkOptions, inCard: HTMLElement | null): OwWaymark {
  if (target === null || typeof target !== 'object' || typeof (target as Element).appendChild !== 'function' || !(target as Element).ownerDocument) {
    fail('target is the DOM element that holds the name');
  }
  if (options === null || typeof options !== 'object' || Array.isArray(options)) fail('options is an object ({ world, reader, ... })');
  refuseUnknownOptions('mountWaymark', options, OPTION_KEYS);
  const {
    world, element = null, reader, tool = null, signedIn = null, browser = true, phone = false,
    tools = TOOLS, lenses = null, ground = 'dark', entry = 'mark', returnFocus = null, onSkip = null, view = null,
  } = options;
  if (world === null || typeof world !== 'object' || typeof world.id !== 'string' || typeof world.name !== 'string') {
    fail('world is an object with a string id and name');
  }
  if (element !== null && (typeof element !== 'object' || typeof element.id !== 'string' || typeof element.type !== 'string' || typeof element.name !== 'string')) {
    fail('element is null or an element body with a string id, type and name');
  }
  if (!READERS.includes(reader)) fail(`reader is 'member', 'guest' or 'public'; got ${JSON.stringify(reader)}`);
  if (!GROUNDS.includes(ground)) fail(`ground is 'dark' or 'paper'; got ${JSON.stringify(ground)}`);
  if (!ENTRIES.includes(entry)) fail(`entry is 'mark', 'menu' or 'both'; got ${JSON.stringify(entry)}`);
  if (returnFocus !== null) {
    if (entry === 'mark') fail("returnFocus is for entry 'menu' or 'both': with the mark alone, focus returns to the mark");
    const View = target.ownerDocument.defaultView?.HTMLElement;
    const isElement = View ? returnFocus instanceof View : typeof returnFocus === 'object' && (returnFocus as Node).nodeType === 1;
    if (!isElement) fail("returnFocus is an HTMLElement: the surface's own button that takes focus back");
  }
  if (view !== null && (typeof view !== 'object' || typeof view.has !== 'function' || typeof view.show !== 'function')) {
    fail('view is null or what waymarkCard (@onlyworlds/sdk/waymark-card) returns');
  }
  if (lenses !== null && !Array.isArray(lenses)) fail('lenses is an array of { id, name } or null');
  for (const l of lenses ?? []) {
    if (l === null || typeof l !== 'object' || typeof l.id !== 'string' || typeof l.name !== 'string') fail('each lens is { id, name }, both strings');
  }

  // Every word and link is read before a node is made, so a refusal draws nothing.
  const isPublic = reader === 'public';
  const kind = element === null ? 'world' : 'element';
  const address = element === null
    ? { form: 'human' as const, world: world.id }
    : { form: 'human' as const, world: world.id, type: element.type, id: element.id };
  // The rows with a connection and without: both read now, so a refusal draws nothing; the open picks one.
  // A tools row left out is the same row in both, so the caller hears it from the first read only (its
  // handler, or with none the one console line), and the second passes it over.
  const rowsFor = (online: boolean, skip: ((s: OwOpenerSkip) => void) | null): OwOpener[] =>
    openersFor(tools, kind, address, { tool, audience: isPublic ? 'public' : 'member', signedIn, browser, phone, online }, { element, onSkip: skip });
  const rowsOnline = rowsFor(true, onSkip);
  const rowsOffline = rowsFor(false, () => {});
  const throughLenses = isPublic ? [] : [...(lenses ?? [])];
  const linkFor = (lens: string | null): string => elementAddress({ ...address, lens });
  for (const l of throughLenses) linkFor(l.id);
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  const timers = win ?? globalThis;
  /** Whether the device has a connection, as the browser says; no navigator reads as online. */
  const isOnline = (): boolean => timers.navigator?.onLine !== false;
  const last = !isPublic && element !== null ? doorsOf(element, tools)[0] : undefined;
  const doorLine = last === undefined ? null : `Last shaped ${doorWhere(last)}, ${shapedOn(last.at, new Date())}`;
  const typeLine = element === null ? null : typeWord(world, element.type) ?? element.type.charAt(0).toUpperCase() + element.type.slice(1);

  const n = ++mounted;
  const listeners: [EventTarget, string, EventListener, boolean][] = [];
  const openListeners: [EventTarget, string, EventListener, boolean][] = [];
  const on = (list: typeof listeners, t: EventTarget, type: string, fn: EventListener, capture = false): void => {
    t.addEventListener(type, fn, capture);
    list.push([t, type, fn, capture]);
  };
  const offAll = (list: typeof listeners): void => {
    for (const [t, type, fn, capture] of list.splice(0)) t.removeEventListener(type, fn, capture);
  };

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const markSvg = (cls: string): SVGSVGElement => {
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = doc.createElementNS(SVG, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('fill-rule', 'nonzero');
    path.setAttribute('d', MARK_PATH);
    svg.appendChild(path);
    return svg;
  };
  const glyph = (shapes: Glyph, cls: string): SVGSVGElement => {
    const svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const [tag, attrs] of shapes) {
      const shape = doc.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
      svg.appendChild(shape);
    }
    return svg;
  };

  // The wrapper anchors the fan-out at the end of the name, for both ways in.
  const root = el('span', `ow-waymark ow-waymark--${ground}${inCard === null ? '' : ' ow-waymark--in-card'}`);
  const menuId = `ow-waymark-${n}-menu`;
  const nameId = `ow-waymark-${n}-name`;

  let mark: HTMLButtonElement | null = null;
  if (entry !== 'menu') {
    mark = el('button', 'ow-waymark__mark');
    mark.type = 'button';
    mark.setAttribute('aria-label', 'Open with');
    mark.setAttribute('aria-haspopup', 'menu');
    mark.setAttribute('aria-expanded', 'false');
    mark.setAttribute('aria-controls', menuId);
    mark.appendChild(markSvg('ow-waymark__glyph'));
    root.appendChild(mark);
  }
  const menuEntry: HTMLButtonElement | null = entry !== 'mark' ? el('button', 'ow-waymark-entry', 'Open with') : null;
  if (menuEntry !== null) {
    menuEntry.type = 'button';
    menuEntry.setAttribute('aria-haspopup', 'menu');
    menuEntry.setAttribute('aria-expanded', 'false');
    menuEntry.setAttribute('aria-controls', menuId);
  }
  const openers = [mark, menuEntry].filter((b): b is HTMLButtonElement => b !== null);
  // The one that opened the fan-out, and where focus goes back when it closes.
  let openedBy: HTMLButtonElement = openers[0];
  const focusBack = (): HTMLElement => (openedBy === menuEntry ? returnFocus ?? menuEntry : openedBy);

  const scrim = el('div', 'ow-waymark__scrim');
  scrim.hidden = true;
  root.appendChild(scrim);
  const pop = el('div', 'ow-waymark__pop');
  pop.hidden = true;
  root.appendChild(pop);
  pop.appendChild(el('div', 'ow-waymark__grab'));

  // 1. The name line.
  const head = el('div', 'ow-waymark__head');
  const tile = el('span', 'ow-waymark__tile');
  tile.appendChild(markSvg('ow-waymark__glyph'));
  head.appendChild(tile);
  const names = el('div', 'ow-waymark__names');
  const name = el('div', 'ow-waymark__name', element === null ? world.name : element.name);
  name.id = nameId;
  names.appendChild(name);
  if (typeLine !== null) {
    const sub = el('div', 'ow-waymark__sub');
    sub.appendChild(el('span', 'ow-waymark__type', typeLine));
    sub.appendChild(el('span', 'ow-waymark__world', `in ${world.name}`));
    names.appendChild(sub);
  }
  head.appendChild(names);
  pop.appendChild(head);
  if (doorLine !== null) pop.appendChild(el('div', 'ow-waymark__door', doorLine));

  const menu = el('div', 'ow-waymark__menu');
  menu.id = menuId;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-labelledby', nameId);
  pop.appendChild(menu);

  // View, first: the element's card in the fan-out's place. In the card's own fan-out it is the row the reader is at.
  let viewRow: HTMLButtonElement | null = null;
  if (element !== null && (view !== null || inCard !== null)) {
    viewRow = el('button', `ow-waymark__row${inCard === null ? '' : ' ow-waymark__row--here'}`);
    viewRow.type = 'button';
    viewRow.setAttribute('role', 'menuitem');
    viewRow.appendChild(glyph(VIEW_GLYPH, 'ow-waymark__icon'));
    viewRow.appendChild(el('span', 'ow-waymark__label', 'View'));
    if (inCard === null) viewRow.dataset.owView = '';
    else {
      viewRow.setAttribute('aria-current', 'true');
      viewRow.dataset.owHere = '';
      viewRow.appendChild(el('span', 'ow-waymark__state', HERE));
    }
    menu.appendChild(viewRow);
  }
  // The card the View row opens: the fan-out's own box, filled at each press.
  let card: HTMLDivElement | null = null;
  const cardHeadingId = `ow-waymark-${n}-card`;
  if (element !== null && view !== null) {
    card = el('div', 'ow-waymark__pop ow-waymark__card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', cardHeadingId);
    card.hidden = true;
    root.appendChild(card);
  }

  const section = (label: string): HTMLDivElement => {
    const group = el('div', 'ow-waymark__group');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    const heading = el('div', 'ow-waymark__sec', label);
    heading.setAttribute('aria-hidden', 'true');
    group.appendChild(heading);
    menu.appendChild(group);
    return group;
  };

  // 2. Open with: the rows as openersFor gives them, each with its word. The surface's own row ("You are
  // here") leads nowhere: a button, not a link, drawn grey, that closes the fan-out and gives focus back. A
  // web row opens in a new tab (`target="_blank"`, `rel="noopener"`). A row that
  // needs a connection the device lacks, or (for the public) an account, is a link with no href, aria-disabled: it stays in the arrow and
  // Tab order and does nothing when pressed.
  const openWith = section('Open with');
  const rowNode = (r: OwOpener): HTMLElement => {
    const cls = `ow-waymark__row${cannotOpen(r.state) ? ' ow-waymark__row--cannot' : r.state === HERE ? ' ow-waymark__row--here' : ''}`;
    let a: HTMLAnchorElement | HTMLButtonElement;
    if (r.state === HERE) {
      a = el('button', cls);
      a.type = 'button';
      a.setAttribute('aria-current', 'page');
      a.dataset.owHere = '';
    } else if (r.state === OFFLINE || r.state === NO_ACCOUNT) {
      a = el('a', cls);
      a.tabIndex = 0;
      a.setAttribute('aria-disabled', 'true');
    } else {
      a = el('a', cls);
      // Safari leaves a link out of the Tab order unless it carries a tabindex; every row is reached alike.
      a.tabIndex = 0;
      a.href = r.href;
      // A web row opens in a new tab, so the page the reader came from stays; a link that opens an app
      // on the device (any other scheme) is handed to the device as it is.
      if (WEB_LINK.test(r.href)) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
    }
    a.setAttribute('role', 'menuitem');
    a.dataset.owOpener = r.id;
    a.appendChild(r.id === 'onlyworlds' ? markSvg('ow-waymark__icon') : glyph(TOOL_GLYPH, 'ow-waymark__icon'));
    a.appendChild(el('span', 'ow-waymark__label', r.name));
    if (r.state !== null) a.appendChild(el('span', 'ow-waymark__state', r.state));
    return a;
  };
  let drawn: HTMLElement[] = [];
  let drawnOnline: boolean | null = null;
  // Draws the rows for the connection the device has now, in place of the ones drawn before (the same
  // connection keeps the same rows). When focus was on a row, the new row with the same id takes it
  // before the old one goes, so focus never leaves the fan-out; nothing else moves.
  const drawRows = (): void => {
    const online = isOnline();
    if (online === drawnOnline) return;
    drawnOnline = online;
    const active = doc.activeElement as HTMLElement | null;
    const kept = active !== null && drawn.includes(active) ? active.dataset.owOpener : undefined;
    const fresh = (online ? rowsOnline : rowsOffline).map(rowNode);
    for (const a of fresh) openWith.appendChild(a);
    if (kept !== undefined) fresh.find((a) => a.dataset.owOpener === kept)?.focus();
    for (const a of drawn) a.remove();
    drawn = fresh;
  };
  drawRows();

  // 3. Through: a lens, when the surface offers any (no moment without a time bar).
  let chosenLens: string | null = null;
  let lensToggle: HTMLButtonElement | null = null;
  let lensList: HTMLDivElement | null = null;
  let lensValue: HTMLSpanElement | null = null;
  if (throughLenses.length > 0) {
    const through = section('Through');
    lensToggle = el('button', 'ow-waymark__row');
    lensToggle.type = 'button';
    lensToggle.setAttribute('role', 'menuitem');
    lensToggle.setAttribute('aria-haspopup', 'true');
    lensToggle.setAttribute('aria-expanded', 'false');
    lensToggle.appendChild(glyph(LENS_GLYPH, 'ow-waymark__icon ow-waymark__icon--small'));
    lensToggle.appendChild(el('span', 'ow-waymark__label', 'In a lens'));
    lensValue = el('span', 'ow-waymark__state');
    lensToggle.appendChild(lensValue);
    lensToggle.appendChild(glyph(CHEVRON_GLYPH, 'ow-waymark__chevron'));
    through.appendChild(lensToggle);
    lensList = el('div', 'ow-waymark__lenses');
    lensList.setAttribute('role', 'group');
    lensList.setAttribute('aria-label', 'In a lens');
    lensList.hidden = true;
    for (const l of throughLenses) {
      const b = el('button', 'ow-waymark__row ow-waymark__row--lens', l.name);
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', 'false');
      b.dataset.owLens = l.id;
      lensList.appendChild(b);
    }
    through.appendChild(lensList);
  }

  // 4. Copy link, last, after a line.
  const sep = el('div', 'ow-waymark__sep');
  sep.setAttribute('role', 'separator');
  menu.appendChild(sep);
  const copy = el('button', 'ow-waymark__row');
  copy.type = 'button';
  copy.setAttribute('role', 'menuitem');
  copy.appendChild(glyph(COPY_GLYPH, 'ow-waymark__icon ow-waymark__icon--small'));
  copy.appendChild(el('span', 'ow-waymark__label', 'Copy link'));
  menu.appendChild(copy);

  const toast = el('div', 'ow-waymark__toast');
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  const toastLine = el('span', 'ow-waymark__toast-line');
  toastLine.appendChild(glyph(COPY_GLYPH, 'ow-waymark__icon ow-waymark__icon--small'));
  const toastWords = el('span', 'ow-waymark__label', COPIED);
  toastWords.id = `ow-waymark-${n}-toast`;
  toastLine.appendChild(toastWords);
  toast.appendChild(toastLine);
  // After a failed copy: the address, read-only, to select and copy by hand.
  const addressLine = el('input', 'ow-waymark__address');
  addressLine.type = 'text';
  addressLine.readOnly = true;
  addressLine.setAttribute('aria-labelledby', toastWords.id);
  addressLine.hidden = true;
  toast.appendChild(addressLine);
  root.appendChild(toast);

  // Behaviour.
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const items = (): HTMLElement[] =>
    Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')).filter((i) => !i.closest('[hidden]'));
  const cardOpen = (): boolean => card !== null && !card.hidden;
  const isOpen = (): boolean => !pop.hidden || cardOpen();

  // The side the fan-out opens on, measured at each open against the box that clips it on each axis: the
  // nearest ancestor of the target whose overflow on that axis is not visible, within the window, else
  // the window. At the name's end (POP_END) when the start would cross that box's right edge and the end
  // fits; above the name (POP_UP) when below would cross its bottom and above fits. When both sides of an
  // axis cross, the wrapper takes SHEET and the stylesheet draws the sheet, whatever the width. The toast
  // shares the anchor and takes the same side. The sheet (a fixed pop) has none.
  const overflowOf = (cs: CSSStyleDeclaration, axis: 'x' | 'y'): string => {
    const [x, y = x] = (cs.overflow || '').trim().split(/\s+/);
    return (axis === 'x' ? cs.overflowX || x : cs.overflowY || y) || 'visible';
  };
  const clipBox = (view: Window, axis: 'x' | 'y'): [number, number] => {
    const edge = axis === 'x'
      ? doc.documentElement.clientWidth || view.innerWidth
      : doc.documentElement.clientHeight || view.innerHeight;
    for (let node = root.parentElement; node !== null && node !== doc.body && node !== doc.documentElement; node = node.parentElement) {
      const cs = view.getComputedStyle(node);
      if (overflowOf(cs, axis) === 'visible') {
        // A part fixed to the window is clipped by nothing around it.
        if (cs.position === 'fixed') break;
        continue;
      }
      const r = node.getBoundingClientRect();
      return axis === 'x' ? [Math.max(0, r.left), Math.min(edge, r.right)] : [Math.max(0, r.top), Math.min(edge, r.bottom)];
    }
    return [0, edge];
  };
  // How the last open stood: '', SHEET or WINDOW. "Link copied", shown after the close, keeps its place.
  let modeAtOpen = '';
  const setMode = (mode: string): void => {
    root.classList.toggle(SHEET, mode === SHEET);
    root.classList.toggle(WINDOW, mode === WINDOW);
  };
  const clearSpot = (): void => {
    root.style.removeProperty(SPOT_X);
    root.style.removeProperty(SPOT_Y);
    // Read first: Chromium and WebKit write the attribute out late, and one removed unread comes back empty.
    if (root.getAttribute('style') !== null) root.removeAttribute('style');
  };
  // Beside the mark, whatever is around it: within the window's width, below the mark, or above when only that fits
  // (`up` given: that side, held within the window). Null when the window is too narrow, or neither side fits.
  const spotFor = (view: Window, size: DOMRect, up: boolean | null): { x: number; y: number; up: boolean } | null => {
    const vw = doc.documentElement.clientWidth || view.innerWidth;
    const vh = doc.documentElement.clientHeight || view.innerHeight;
    if (size.width + 2 * EDGE > vw) return null;
    const mark = root.getBoundingClientRect();
    const x = Math.max(EDGE, Math.min(mark.left, vw - size.width - EDGE));
    const below = mark.bottom + GAP;
    const above = mark.top - GAP - size.height;
    if (up !== null) return { x, y: Math.max(EDGE, Math.min(up ? above : below, vh - size.height - EDGE)), up };
    if (below + size.height <= vh) return { x, y: below, up: false };
    return above >= 0 ? { x, y: above, up: true } : null;
  };
  const setSpot = (spot: { x: number; y: number }): void => {
    root.style.setProperty(SPOT_X, `${Math.round(spot.x)}px`);
    root.style.setProperty(SPOT_Y, `${Math.round(spot.y)}px`);
  };
  let spotUp = false;
  // The fan-out of the mark inside a card stands at the card's right or left, level with its top or its foot.
  const place = (box: HTMLElement): boolean => {
    box.classList.remove(POP_END, POP_UP);
    setMode('');
    clearSpot();
    let end = false;
    let up = false;
    let sheet = false;
    if (win !== null && win.getComputedStyle(box).position !== 'fixed') {
      const at = box.getBoundingClientRect();
      const anchor = (inCard ?? root).getBoundingClientRect();
      const [left, right] = clipBox(win, 'x');
      const [top, bottom] = clipBox(win, 'y');
      const startCrosses = at.right > right;
      const endCrosses = (inCard === null ? anchor.right : anchor.left - CARD_GAP) - at.width < left;
      const belowCrosses = at.bottom > bottom;
      const aboveCrosses = (inCard === null ? anchor.top - GAP : anchor.bottom) - at.height < top;
      sheet = (startCrosses && endCrosses) || (belowCrosses && aboveCrosses);
      end = !sheet && startCrosses;
      up = !sheet && belowCrosses;
      const spot = sheet ? spotFor(win, at, null) : null;
      if (spot !== null) {
        setSpot(spot);
        setMode(WINDOW);
        // A transform (or the like) around the mark holds a fixed box inside itself: read where it landed.
        const landed = box.getBoundingClientRect();
        if (Math.abs(landed.left - spot.x) <= 1 && Math.abs(landed.top - spot.y) <= 1) {
          modeAtOpen = WINDOW;
          spotUp = spot.up;
          toast.classList.remove(TOAST_END, TOAST_UP);
          return false;
        }
        clearSpot();
      }
    }
    modeAtOpen = sheet ? SHEET : '';
    setMode(modeAtOpen);
    box.classList.toggle(POP_END, end);
    box.classList.toggle(POP_UP, up);
    toast.classList.toggle(TOAST_END, end);
    toast.classList.toggle(TOAST_UP, up);
    return sheet;
  };
  // The card takes the tallest of its heights that fits a side; with none, it is the sheet.
  const placeCard = (box: HTMLElement): void => {
    for (const step of CARD_STEPS) {
      box.classList.remove(...CARD_STEPS.slice(1));
      if (step !== '') box.classList.add(step);
      if (!place(box)) return;
    }
  };
  const boxOpen = (): HTMLElement => (card !== null && !card.hidden ? card : pop);
  // Fixed to the window, the box goes with its mark when what is around it scrolls (its own scrolling moves nothing).
  const onScroll = (e: Event): void => {
    if (win === null || !root.classList.contains(WINDOW) || (e.target !== doc && root.contains(e.target as Node))) return;
    const spot = spotFor(win, boxOpen().getBoundingClientRect(), spotUp);
    if (spot !== null) setSpot(spot);
  };
  // The window's own size moved: the side is chosen again.
  const onResize = (): void => {
    if (!isOpen() || !root.classList.contains(WINDOW)) return;
    if (cardOpen()) placeCard(card!);
    else place(pop);
  };
  let cardMark: OwWaymark | null = null;
  const clearCard = (): void => {
    cardMark?.();
    cardMark = null;
    card?.replaceChildren();
  };
  const showCard = (id: string): void => {
    if (card === null || view === null) return;
    const shown = view.show({ doc, id, headingId: cardHeadingId, open: showCard, close: () => close(true) });
    clearCard();
    card.replaceChildren(el('div', 'ow-waymark__grab'), ...shown.nodes);
    if (shown.element !== null) {
      try {
        cardMark = mount(shown.heading, { world, element: shown.element, reader, tool, signedIn, browser, phone, tools, lenses, ground, onSkip: () => {} }, card);
      } catch {
        // An element whose address cannot be written (an id that is not one) shows its card with no mark.
      }
    }
    pressedInside = false;
    card.hidden = false;
    pop.hidden = true;
    placeCard(card);
    shown.placed?.();
    shown.heading.focus({ preventScroll: true });
  };
  const open = (from: HTMLButtonElement, focus: 'first' | 'last'): void => {
    if (isOpen()) return;
    openedBy = from;
    pressedInside = false;
    drawRows();
    if (viewRow !== null && element !== null && view !== null) viewRow.hidden = !view.has(element.id);
    pop.hidden = false;
    scrim.hidden = false;
    place(pop);
    from.setAttribute('aria-expanded', 'true');
    on(openListeners, doc, 'pointerdown', onOutside as EventListener, true);
    on(openListeners, doc, 'focusin', onFocusIn as EventListener, true);
    on(openListeners, doc, 'scroll', onScroll, true);
    if (win !== null) {
      on(openListeners, win, 'resize', onResize);
      on(openListeners, win, 'online', onConnection);
      on(openListeners, win, 'offline', onConnection);
    }
    const list = items();
    (focus === 'first' ? list[0] : list[list.length - 1])?.focus();
  };
  const failed = (): boolean => !addressLine.hidden;
  /** The toast hides, and the side it took from the fan-out's last open goes with it (the sheet too, once the fan-out is closed). */
  const hideToast = (): void => {
    toast.hidden = true;
    toast.classList.remove(TOAST_END, TOAST_UP);
    if (!isOpen()) setMode('');
  };
  const close = (refocus: boolean): void => {
    if (!isOpen()) return;
    pop.hidden = true;
    pop.classList.remove(POP_END, POP_UP);
    if (card !== null) {
      card.hidden = true;
      card.classList.remove(POP_END, POP_UP, ...CARD_STEPS.slice(1));
      clearCard();
    }
    scrim.hidden = true;
    clearSpot();
    openedBy.setAttribute('aria-expanded', 'false');
    offAll(openListeners);
    // The failed copy's toast lives as long as the fan-out.
    if (failed()) {
      hideToast();
      addressLine.hidden = true;
      toast.classList.remove('ow-waymark__toast--failed');
    }
    // A toast still showing keeps its place until it hides; "Link copied" restores it (copied).
    if (toast.hidden) setMode('');
    if (refocus) focusBack().focus();
  };
  const copied = (): void => {
    toastWords.textContent = COPIED;
    setMode(modeAtOpen);
    toast.hidden = false;
    if (toastTimer !== null) timers.clearTimeout(toastTimer);
    toastTimer = timers.setTimeout(() => {
      toastTimer = null;
      hideToast();
    }, TOAST_MS);
  };
  // The fan-out stays open, and the toast with it, holding the address selected for a copy by hand.
  const notCopied = (text: string): void => {
    if (toastTimer !== null) timers.clearTimeout(toastTimer);
    toastTimer = null;
    toastWords.textContent = NOT_COPIED;
    addressLine.value = text;
    addressLine.hidden = false;
    toast.classList.add('ow-waymark__toast--failed');
    toast.hidden = false;
    addressLine.focus();
    addressLine.select();
  };

  // A press inside the fan-out on something that takes no focus (the name line, the padding) sends focus
  // to the body; that is not leaving it (onFocusOut).
  let pressedInside = false;
  function onOutside(e: Event): void {
    const t = e.target as Node | null;
    pressedInside = t !== null && (root.contains(t) || menuEntry?.contains(t) === true);
    if (pressedInside) return;
    close(false);
  }
  // A press on the button that opened the fan-out moves focus out of it, which closes it (onFocusOut)
  // before the click lands: the click then must not open it again.
  let openAtPress = false;
  const onOpenerPress = (): void => {
    openAtPress = isOpen();
  };
  const onOpenerClick = (e: Event): void => {
    const wasOpen = openAtPress || isOpen();
    openAtPress = false;
    if (wasOpen) close(false);
    else open(e.currentTarget as HTMLButtonElement, 'first');
  };
  // An Escape the fan-out handles is its own: the page's listeners above it (a document's Escape that
  // leaves the page) do not also run. An Escape it does not handle (the fan-out closed) goes on as it came.
  const owned = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopPropagation();
  };
  const onOpenerKey = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(e.currentTarget as HTMLButtonElement, e.key === 'ArrowDown' ? 'first' : 'last');
    } else if (e.key === 'Escape' && isOpen()) {
      owned(e);
      close(true);
    }
  };
  // A disabled row (it needs a connection, or an account the visitor lacks) does nothing: no link to
  // follow, and the fan-out stays open.
  const disabled = (n: HTMLElement): boolean => n.getAttribute('aria-disabled') === 'true';
  const onMenuKey = (e: KeyboardEvent): void => {
    pressedInside = false;
    const list = items();
    const at = list.indexOf(doc.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (e.key === 'ArrowDown') next = list[(at + 1) % list.length];
    else if (e.key === 'ArrowUp') next = list[(at - 1 + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    else if (e.key === 'Escape') {
      owned(e);
      close(true);
      return;
    } else if ((e.key === 'Enter' || e.key === ' ') && disabled(e.target as HTMLElement)) {
      e.preventDefault();
      return;
    } else if (e.key === ' ' && (e.target as HTMLElement).tagName === 'A') {
      e.preventDefault();
      (e.target as HTMLElement).click();
      return;
    } else return;
    e.preventDefault();
    next?.focus();
  };
  const onMenuClick = (e: Event): void => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.ow-waymark__row');
    if (row === null) return;
    if (disabled(row)) {
      e.preventDefault();
      return;
    }
    if (row === lensToggle) {
      const show = lensList!.hidden;
      lensList!.hidden = !show;
      lensToggle.setAttribute('aria-expanded', String(show));
    } else if (row.dataset.owLens !== undefined) {
      chosenLens = chosenLens === row.dataset.owLens ? null : row.dataset.owLens;
      for (const b of Array.from(lensList!.children) as HTMLElement[]) b.setAttribute('aria-checked', String(b.dataset.owLens === chosenLens));
      lensValue!.textContent = throughLenses.find((l) => l.id === chosenLens)?.name ?? '';
    } else if (row === copy) {
      const text = linkFor(chosenLens);
      const clipboard = timers.navigator?.clipboard;
      if (!clipboard) notCopied(text);
      else {
        clipboard.writeText(text).then(
          () => {
            if (disposed) return;
            close(true);
            copied();
          },
          () => {
            if (!disposed && isOpen()) notCopied(text);
          },
        );
      }
    } else if (row.dataset.owView !== undefined) {
      showCard(element!.id);
    } else if (row.dataset.owHere !== undefined) {
      close(true);
    } else {
      close(false);
    }
  };
  // Focus moved out of the fan-out (Tab off the last row, Shift+Tab off the first, a click elsewhere):
  // it closes, and focus stays where the person put it.
  // Focus with nowhere to go (Tab off the last row at the end of the page) lands on the body with no
  // relatedTarget: read where it settled on the next tick. A window losing focus (the document no longer
  // has it) is not leaving, and keeps the fan-out open.
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  const inside = (n: Node | null): boolean => n !== null && (pop.contains(n) || toast.contains(n) || card?.contains(n) === true);
  const onFocusOut = (e: FocusEvent): void => {
    const to = e.relatedTarget as Node | null;
    if (to !== null) {
      if (!inside(to)) close(false);
      return;
    }
    if (settleTimer !== null) timers.clearTimeout(settleTimer);
    settleTimer = timers.setTimeout(() => {
      settleTimer = null;
      const pressed = pressedInside;
      pressedInside = false;
      if (!isOpen() || pressed || !doc.hasFocus()) return;
      if (!inside(doc.activeElement)) close(false);
    }, 0);
  };
  // A primary press on the Waymark's own controls (a fan-out row, the card's buttons and links, Close)
  // keeps the focus where it is; the click still lands. Safari gives a pressed button no focus and moves
  // it to the nearest ancestor that takes one, such as a heading with a tabindex around the mark, which
  // onFocusOut read as leaving: the fan-out closed before View landed. Text and the address field keep
  // their press, so text stays selectable.
  const onControlPress = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    const control = (e.target as Element | null)?.closest?.('button, a[href], [role="menuitem"]') ?? null;
    if (control !== null && inside(control)) e.preventDefault();
  };
  // Focus arriving outside the fan-out while it is open. The way back from a window that lost focus (Tab
  // off the end of the page into the browser's toolbar, then on into the page's first control) passes no
  // focusout from inside it, so this is what reads that focus has left.
  const onFocusIn = (e: FocusEvent): void => {
    if (isOpen() && !inside(e.target as Node | null)) close(false);
  };

  // The connection came or went while the fan-out is open (listened to only then): the rows redraw.
  const onConnection = (): void => {
    if (isOpen()) drawRows();
  };

  for (const b of openers) {
    on(listeners, b, 'pointerdown', onOpenerPress as EventListener);
    on(listeners, b, 'click', onOpenerClick as EventListener);
    on(listeners, b, 'keydown', onOpenerKey as EventListener);
  }
  on(listeners, pop, 'keydown', onMenuKey as EventListener);
  on(listeners, toast, 'keydown', ((e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen()) {
      owned(e);
      close(true);
    }
  }) as EventListener);
  if (card !== null) {
    on(listeners, card, 'keydown', ((e: KeyboardEvent) => {
      pressedInside = false;
      if (e.key === 'Escape') {
        owned(e);
        close(true);
      }
    }) as EventListener);
  }
  on(listeners, menu, 'click', onMenuClick as EventListener);
  on(listeners, scrim, 'click', (() => close(true)) as EventListener);
  on(listeners, root, 'focusout', onFocusOut as EventListener);
  on(listeners, root, 'mousedown', onControlPress as EventListener);

  target.appendChild(root);

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    offAll(openListeners);
    offAll(listeners);
    if (toastTimer !== null) timers.clearTimeout(toastTimer);
    toastTimer = null;
    if (settleTimer !== null) timers.clearTimeout(settleTimer);
    settleTimer = null;
    clearCard();
    root.remove();
    menuEntry?.remove();
  };
  return Object.defineProperty(dispose, 'entry', { value: menuEntry, enumerable: true }) as OwWaymark;
}
