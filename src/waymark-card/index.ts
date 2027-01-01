// The Waymark's card: what the View row of the fan-out opens, an element read in place. The rows are the
// core's, never decided here (cardFields, cardLines, cardCalendar, worldUnit), and its description is drawn by
// markdownToHtml; this module only draws them. It ships at its own subpath (`@onlyworlds/sdk/waymark-card`,
// with `@onlyworlds/sdk/waymark-card.css`), so a page whose marks offer no View loads none of it. The
// fan-out (../waymark) places the card, opens and closes it, and keeps the keyboard.
//
// No inline style anywhere, as in the fan-out: every node is built with classes.

import { findOwLinks, type OwAddressReading } from '../address';
import { cardCalendar, cardFields, cardLines, isMarkdownField, worldUnit, type OwCardField } from '../card-fields';
import { isHiddenMark } from '../marks';
import { markdownToHtml } from '../markdown';
import { typeWord } from '../names';
import { refuseUnknownOptions } from '../options';
import { handsOnAsProposed } from '../review';
import type { OwWaymarkShown, OwWaymarkView } from '../waymark/index';

/** An element the surface can name but not show: its type, its name, and its own page when it has one. */
export interface OwWaymarkCardNamed {
  type: string;
  name: string | null;
  /** The element's own page, an `http(s)` or relative address; absent, the name is drawn as plain words. */
  href?: string | null;
}

/** What `waymarkCard` takes. Each value may be a function, asked at every press, so a card never shows an older read. */
export interface OwWaymarkCardOptions {
  /**
   * The World as served: its `x_names`, its `time_basic_unit` and the calendar it speaks word the card, and its `id`
   * and `slug` say which of the site's addresses in a text are this world's.
   */
  world: object | null | (() => object | null);
  /** The elements this reader was served, by id, each body whole. An id in it is one the card can open. */
  elements: ReadonlyMap<string, Record<string, unknown>> | (() => ReadonlyMap<string, Record<string, unknown>>);
  /** Elements this reader may see by name but the surface holds no body of, by id: drawn as a link to their page, or as words. */
  named?: ReadonlyMap<string, OwWaymarkCardNamed> | null | (() => ReadonlyMap<string, OwWaymarkCardNamed> | null);
}

const OPTION_KEYS = ['world', 'elements', 'named'] as const;
const KNOWN_OF = 'Known of: some of it is not shown to you';
const HIDDEN = 'Hidden from others';
const PROPOSED = 'Proposed, waits for review';
const TRIMMED = 'Some may be left out for you';
const NOT_HELD = 'This page no longer holds this element.';

const fail = (what: string): never => {
  throw new TypeError(`waymarkCard: ${what}`);
};
const isMap = (v: unknown): boolean =>
  v !== null && typeof v === 'object' && typeof (v as Map<string, unknown>).get === 'function' && typeof (v as Map<string, unknown>).has === 'function' && typeof (v as Map<string, unknown>).values === 'function';

/** An `http(s)` or relative address as written; null for any other scheme or no address. */
function pageAddress(href: unknown): string | null {
  if (typeof href !== 'string' || href.trim() === '') return null;
  try {
    const { protocol } = new URL(href, 'https://relative.invalid/');
    return protocol === 'https:' || protocol === 'http:' ? href : null;
  } catch {
    return null;
  }
}

/**
 * The card of the Waymark's View row, for `mountWaymark`'s `view` option: an element's kind and name, its
 * description, then every field of its type that holds a value, in `FIELD_SCHEMA` order and in its spoken form
 * (`cardFields`), and Close. The description and every field `isMarkdownField` names (a Narrative's `story` among
 * them) are drawn as Markdown (`markdownToHtml`), in the stylesheet's own look wherever the mark stands.
 *
 * An element's address in one of those texts, bare or under a label, is the element: in `elements` its name is a
 * button that moves the card there, in `named` a link to its page or its name, and otherwise the word for its kind (a
 * label stays the label). The site's own address names this world by its id or by the `slug` the World is served
 * with; under a label it is the element when the card holds or names it, else the web link it is. An address in
 * another world, and a world's own, stay as typed, and so does one in code.
 *
 * It shows what it is handed and reads nothing itself: `elements` is what this reader was served. A link to an
 * element in `elements` is a button that moves the card there; to one in `named`, a link to its page, or its name
 * alone when it has no `href`; the rest are counted, "2 not shown here". The count is of the ids the served body
 * names: an id the server left out of the body is never counted. A body marked `known_of` says some of it is not
 * shown, one that is hidden (`hidden`) or proposed (`x_review_proposed`) says which, and a field the server trimmed (`x_served_trimmed`) says some may be left out.
 *
 * `world`, `elements` and `named` may each be a function, asked at every press of View and every press that moves
 * the card, never at the mount. With `elements` a Map, an element that is not in it has no View row; with a
 * function the row is drawn unasked, and a card whose element the Map no longer holds says so.
 *
 * Refuses an unknown option key and a value of the wrong kind (a TypeError). The page loads
 * `@onlyworlds/sdk/waymark-card.css` beside `waymark.css`.
 */
export function waymarkCard(options: OwWaymarkCardOptions): OwWaymarkView {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) fail('options is an object ({ world, elements, named })');
  refuseUnknownOptions('waymarkCard', options, OPTION_KEYS);
  const { world, elements, named = null } = options;
  const isWorld = (w: unknown): boolean => w === null || (typeof w === 'object' && !Array.isArray(w));
  if (typeof world !== 'function' && !isWorld(world)) fail('world is the World as served, null, or a function that returns it');
  if (typeof elements !== 'function' && !isMap(elements)) fail('elements is a Map of id to element body, or a function that returns one');
  if (named !== null && typeof named !== 'function' && !isMap(named)) fail('named is a Map of id to { type, name, href }, null, or a function that returns one');

  const worldNow = (): object | null => {
    const w = typeof world === 'function' ? world() : world;
    return isWorld(w) ? w : fail('world() returned neither a World nor null');
  };
  const elementsNow = (): ReadonlyMap<string, Record<string, unknown>> => {
    const m = typeof elements === 'function' ? elements() : elements;
    return isMap(m) ? m : fail('elements() returned no Map of id to element body');
  };
  const namedNow = (): ReadonlyMap<string, OwWaymarkCardNamed> | null => {
    const m = typeof named === 'function' ? named() : named;
    return m === null || isMap(m) ? m : fail('named() returned neither a Map nor null');
  };

  const show = ({ doc, id, headingId, open, close }: Parameters<OwWaymarkView['show']>[0]): OwWaymarkShown => {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
      const node = doc.createElement(tag);
      node.className = `ow-waymark__card-${cls}`;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const w = worldNow();
    const bodies = elementsNow();
    const names = namedNow();
    const held = bodies.get(id);
    const body = held !== null && typeof held === 'object' && typeof held.type === 'string' ? held : null;
    const type = body === null ? '' : (body.type as string);
    const supertype = typeof body?.supertype === 'string' ? body.supertype : null;
    const kind = body === null ? '' : typeWord(w, type, { supertype }) ?? type.charAt(0).toUpperCase() + type.slice(1);
    const name = typeof body?.name === 'string' && body.name.trim() !== '' ? body.name : body === null ? NOT_HELD : `${kind} with no name`;

    const head = el('div', 'head');
    if (kind !== '') head.appendChild(el('div', 'kind', kind));
    const heading = el('div', 'name');
    heading.id = headingId;
    heading.tabIndex = -1;
    heading.setAttribute('role', 'heading');
    heading.setAttribute('aria-level', '2');
    const words = doc.createElement('bdi');
    words.textContent = name;
    heading.appendChild(words);
    head.appendChild(heading);
    if (body?.known_of === true) head.appendChild(el('div', 'muted', KNOWN_OF));
    if (body !== null && isHiddenMark(body)) head.appendChild(el('div', 'muted', HIDDEN));
    if (body !== null && handsOnAsProposed(body)) head.appendChild(el('div', 'muted', PROPOSED));

    const main = el('div', 'body');
    const bdi = (text: string): HTMLElement => {
      const node = doc.createElement('bdi');
      node.textContent = text;
      return node;
    };
    const typeName = (t: string, s: unknown = null): string =>
      typeWord(w, t, { supertype: typeof s === 'string' ? s : null }) ?? t.charAt(0).toUpperCase() + t.slice(1);
    /** An element as a press that moves the card, a link to its page, or words; `cls` the look of the first two. */
    const pressOr = (x: string, cls: string): HTMLElement => {
      const href = pageAddress(names?.get(x)?.href);
      if (bodies.has(x)) {
        const b = el('button', cls);
        b.type = 'button';
        b.addEventListener('click', () => open(x));
        return b;
      }
      if (href === null) return el('span', 'plain');
      const a = el('a', cls);
      a.href = href;
      a.tabIndex = 0;
      return a;
    };
    const worldId = typeof (w as { id?: unknown } | null)?.id === 'string' ? (w as { id: string }).id.toLowerCase() : null;
    const slug = (w as { slug?: unknown } | null)?.slug;
    const thisWorld = (r: OwAddressReading): boolean => r.world === null || (r.worldIsSlug ? r.world === slug : r.world.toLowerCase() === worldId);
    /** An element this World's address names, and the id the surface holds it by (as written, then lowercase), or null. */
    const elementOf = (written: string, r: OwAddressReading): { type: string; held: string | null } | null => {
      if (r.id === null || r.type === null || !thisWorld(r)) return null;
      const at = written.toLowerCase().indexOf(r.id);
      const ids = [at === -1 ? r.id : written.slice(at, at + r.id.length), r.id];
      return { type: r.type, held: ids.find((x) => bodies.has(x) || names?.has(x) === true) ?? null };
    };
    const titleOf = (x: string, t: string): string => {
      const e = bodies.get(x) ?? names?.get(x);
      const n = e?.name;
      return typeof n === 'string' && n.trim() !== '' ? n.trim() : `${typeName(typeof e?.type === 'string' ? e.type : t, (e as { supertype?: unknown })?.supertype)} with no name`;
    };
    /** The addresses in a drawn text's plain runs, each as its element; a link's own words and code are left alone. */
    const readAddresses = (parent: Node): void => {
      for (const child of Array.from(parent.childNodes)) {
        if (child.nodeType === 1) {
          if (!/^(a|button|code|pre)$/i.test((child as Element).tagName)) readAddresses(child);
          continue;
        }
        const text = child.nodeType === 3 ? child.textContent ?? '' : '';
        const parts: Node[] = [];
        let from = 0;
        for (const f of findOwLinks(text)) {
          const e = elementOf(text.slice(f.start, f.end), f.reading);
          if (e === null) continue;
          parts.push(doc.createTextNode(text.slice(from, f.start)));
          const node = e.held === null ? el('span', 'muted-word', typeName(e.type)) : pressOr(e.held, 'ref');
          if (e.held !== null) node.appendChild(bdi(titleOf(e.held, e.type)));
          parts.push(node);
          from = f.end;
        }
        if (parts.length === 0) continue;
        parts.push(doc.createTextNode(text.slice(from)));
        for (const p of parts) parent.insertBefore(p, child);
        parent.removeChild(child);
      }
    };
    /** A whole string that is one address of an element of this World, or null. */
    const wholeAddress = (address: string): { type: string; held: string | null } | null => {
      const f = findOwLinks(address)[0];
      return f !== undefined && f.start === 0 && f.end === address.length ? elementOf(address, f.reading) : null;
    };
    const drawn = (text: string): HTMLElement => {
      const node = el('div', 'text');
      const held: string[] = [];
      // markdownToHtml writes every character of the text escaped but its own marks, so what is parsed here is the package's
      // markup alone, and the slot it is asked to write around the label of an address this card holds.
      const html = doc.createElement('template');
      html.innerHTML = markdownToHtml(text, {
        breaks: true,
        owLink: (address, labelHtml) => {
          const e = wholeAddress(address);
          if (e === null || e.held === null || labelHtml.trim() === '') return null;
          held.push(e.held);
          return `<span data-ow-ref="${held.length - 1}">${labelHtml}</span>`;
        },
      });
      for (const slot of Array.from(html.content.querySelectorAll<HTMLElement>('[data-ow-ref]'))) {
        const press = pressOr(held[Number(slot.dataset.owRef)], 'ref');
        press.append(...Array.from(slot.childNodes));
        slot.replaceWith(press);
      }
      // The site's own address under a label is drawn as the web link it is: one to an element held here is that element.
      for (const a of Array.from(html.content.querySelectorAll('a'))) {
        const address = a.getAttribute('href') ?? '';
        const e = wholeAddress(address);
        if (e === null || e.held === null) continue;
        const press = pressOr(e.held, 'ref');
        if (a.textContent === address) press.appendChild(bdi(titleOf(e.held, e.type)));
        else press.append(...Array.from(a.childNodes));
        a.replaceWith(press);
      }
      readAddresses(html.content);
      node.appendChild(html.content);
      return node;
    };
    const description = cardLines(body?.description);
    if (description !== '') main.appendChild(drawn(description));
    const rows = body === null ? [] : cardFields({
      type, body, names: (w as { x_names?: unknown } | null)?.x_names, calendar: cardCalendar(w, bodies), unit: worldUnit(w),
      held: (x) => {
        const b = bodies.get(x);
        if (b !== null && typeof b === 'object' && typeof b.type === 'string') return { type: b.type, name: typeof b.name === 'string' ? b.name : null, supertype: b.supertype };
        const n = names?.get(x);
        return n !== null && typeof n === 'object' && typeof n.type === 'string' ? { type: n.type, name: typeof n.name === 'string' ? n.name : null } : null;
      },
    });
    const value = (r: OwCardField): HTMLElement => {
      const dd = el('dd', 'value');
      if (r.kind === 'text') dd.appendChild(isMarkdownField(type, r.field) ? drawn(r.text) : el('span', 'lines', r.text));
      else if (r.kind === 'value') {
        const said = el('span', 'plain', r.number === undefined ? r.text : '');
        // somebody's own words for a date, in their own direction, and the number small behind them
        if (r.number !== undefined) said.append(bdi(r.text), ' ', el('span', 'muted', r.number));
        dd.appendChild(said);
      }
      for (const l of r.links) {
        const node = pressOr(l.id, 'link');
        node.appendChild(bdi(l.title));
        dd.appendChild(node);
      }
      if (r.missing > 0) dd.appendChild(el('span', 'muted', `${r.missing} not shown here`));
      if (r.trimmed) dd.appendChild(el('span', 'muted', TRIMMED));
      return dd;
    };
    if (rows.length > 0) {
      const list = el('dl', 'rows');
      for (const r of rows) {
        const row = el('div', `row${r.kind === 'text' ? ' ow-waymark__card-row--block' : ''}`);
        row.dataset.owField = r.field;
        row.appendChild(el('dt', 'label', r.label));
        row.appendChild(value(r));
        list.appendChild(row);
      }
      main.appendChild(list);
    }

    const foot = el('div', 'foot');
    const shut = el('button', 'close', 'Close');
    shut.type = 'button';
    shut.addEventListener('click', close);
    foot.appendChild(shut);

    return {
      nodes: [head, main, foot],
      heading,
      element: body === null ? null : { ...body, id, type, name },
      // The middle scrolls: it is a Tab stop only while it holds more than it shows, so the keyboard can scroll it.
      placed: () => {
        if (main.scrollHeight <= main.clientHeight + 1) return;
        main.tabIndex = 0;
        main.setAttribute('role', 'region');
        main.setAttribute('aria-label', 'Details');
      },
    };
  };

  return { has: (id) => typeof elements === 'function' || elements.has(id), show };
}
