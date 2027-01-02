/**
 * `@onlyworlds/sdk/text`: a file somebody has as text, for a page that hands it on to an AI or makes a world of it.
 * Bytes in, Markdown out, in a browser and in Node alike: no request is made, no page is needed, nothing in the file
 * is run or followed.
 *
 * The text is what a person sees who opens the file. What is hidden in it, deleted under tracked changes or said in a
 * comment never gets into the text; `left` says how much of each there was, so that a page can tell before anything is
 * sent. One thing is in the text that a person sees only by pointing at it: where a link leads. It is often what a note
 * is worth. Only addresses of the web and of mail are kept (`http`, `https`, `mailto`); of any other link only its words.
 *
 * Two limits: a text behind a picture, or off the page, is read as if it were seen, and a text inside a picture is not
 * read.
 */
import { recogniseExport, recogniseExportText, type OwExportApp } from '../convert/recognise';
import { readExcel } from './excel';
import { headingsOf, type OwTextHeading } from './headings';
import { Tally, type OwTextLeftOut } from './markdown';
import { openDocument, readOpenSheets, readOpenText } from './open-document';
import { Parts } from './parts';
import { decodeText, looksLikeMarkdown, withoutUndrawn } from './plain';
import { begin, Refused, type OwTextRefusal } from './refused';
import { separated, sheetsText, type OwColumnFigures, type OwSheet } from './sheet';
import { readWord } from './word';

export { sharedDocument } from './shared';
export { TEXT_FEW_VALUES } from './sheet';
export type { OwColumnFigures, OwExportApp, OwSheet, OwTextHeading, OwTextLeftOut, OwTextRefusal };

/** The largest file read, and the most text a file may give (counted in UTF-8). */
export const TEXT_MAX_BYTES_IN = 20 * 1024 * 1024;
export const TEXT_MAX_BYTES_OUT = 2 * 1024 * 1024;

/**
 * What kind of file gave the text: plain text, Markdown, a Word file (.docx), an OpenDocument text (.odt), or tables: an
 * Excel file (.xlsx), an OpenDocument one (.ods), or values separated by commas, semicolons or tabs (.csv, .tsv).
 */
export type OwTextKind = 'text' | 'markdown' | 'word' | 'opendocument' | 'sheet';

/** How much of something a file holds and its text does not. */
export interface OwTextLeft {
  what: OwTextLeftOut;
  /** How many: passages for what is deleted or hidden, those that touch counted as one; in a sheet, cells. */
  count: number;
}

/** What `readText` answers: the text, or why there is none. */
export type OwText =
  | {
      ok: true;
      kind: OwTextKind;
      /** The text, as Markdown where the file has headings, lists or tables. Never empty. It holds where each link leads. */
      text: string;
      /** Its length as a person counts it: in characters (code points), not in JavaScript's units. */
      characters: number;
      /** Its headings in order, each with the part that stands under it; empty when it has none. A sheet's name is one. */
      headings: OwTextHeading[];
      /** With the kind `sheet`: the same tables as data, each row by the names of its columns. */
      tables?: OwSheet[];
      /** What was in the file and is not in the text; empty when that is nothing. */
      left: OwTextLeft[];
    }
  | {
      ok: false;
      reason: OwTextRefusal;
      /** Whose export it is, with the reason `export`. */
      app?: OwExportApp;
      /** With the reason `empty`: what the file holds beside text. */
      left?: OwTextLeft[];
    };

/**
 * The text of a file somebody has: plain text, Markdown, .docx, .xlsx, .odt, .ods, .csv or .tsv, told by what is in it,
 * never by its name. Never throws for what is in the file; anything but bytes is a TypeError.
 */
export function readText(data: Uint8Array): OwText {
  if (!(data instanceof Uint8Array)) throw new TypeError('readText: data is the file\'s bytes, a Uint8Array.');
  begin();
  try {
    return read(data);
  } catch (err) {
    // Whatever goes wrong in a file made to go wrong is the file's fault, and no reason to stop a page.
    return { ok: false, reason: err instanceof Refused ? err.reason : 'damaged' };
  }
}

function read(data: Uint8Array): OwText {
  // First, so that the two always agree on what a file is.
  const is = recogniseExport(data);
  if (is.kind === 'export' || is.kind === 'wrong-format') return { ok: false, reason: 'export', app: is.app };
  if (is.kind === 'world' || is.kind === 'empty' || is.kind === 'damaged') return { ok: false, reason: is.kind };
  if (is.kind === 'notes' && is.in === 'pdf') return { ok: false, reason: 'pdf' };
  if (data.length > TEXT_MAX_BYTES_IN) return { ok: false, reason: 'too_large' };
  const starts = (...bytes: number[]): boolean => bytes.every((b, i) => data[i] === b);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return { ok: false, reason: ofOldOffice(data) };
  const tally = new Tally();
  if (starts(0x50, 0x4b)) return ofZip(new Parts(data), tally);

  const text = decodeText(data);
  if (text === null) return { ok: false, reason: 'unknown' };
  // A text in another encoding than UTF-8 is one `recogniseExport` could not read: its rules, now that it can be.
  const now = recogniseExportText(text);
  if (now.kind === 'export' || now.kind === 'wrong-format') return { ok: false, reason: 'export', app: now.app };
  if (now.kind === 'empty') return { ok: false, reason: 'empty' };
  const no = noProse(text);
  if (no !== null) return { ok: false, reason: no };
  const { text: seen, passages } = withoutUndrawn(text);
  const values = separated(seen);
  if (values !== null) { tally.add('hidden', passages); return ofSheets([values], tally); }
  return answer(looksLikeMarkdown(text) ? 'markdown' : 'text', text, tally);
}

function ofZip(parts: Parts, tally: Tally): OwText {
  const open = openDocument(parts);
  if (open === 'text') return answer('opendocument', readOpenText(parts, tally), tally);
  if (open === 'sheet') return ofSheets(readOpenSheets(parts, tally), tally);
  const main = parts.main();
  if (main?.root.name === 'w:document') return answer('word', readWord(parts, main.name, main.root, tally), tally);
  if (main?.root.name === 's:workbook') return ofSheets(readExcel(parts, main.name, main.root, tally), tally);
  return { ok: false, reason: ofApple(parts) ? 'pages' : 'unknown' };
}

/** Pages, Numbers and Keynote all keep one form: today's in parts of their own binary kind, the older one in XML. */
function ofApple(parts: Parts): boolean {
  return parts.some(/\.iwa$/) || (parts.some(/(?:^|\/)index\.zip$/) && parts.some(/(?:^|\/)metadata\//))
    || (parts.some(/(?:^|\/)index\.(?:xml|apxl)(?:\.gz)?$/) && parts.some(/(?:^|\/)buildversionhistory\.plist$/));
}

function ofSheets(sheets: OwSheet[], tally: Tally): OwText {
  const all = answer('sheet', sheetsText(sheets), tally);
  return all.ok ? { ok: true, kind: all.kind, text: all.text, characters: all.characters, headings: all.headings, tables: sheets, left: all.left } : all;
}

/** What a text file can be that is no text for a person: a web page's source, rich text, data. */
function noProse(text: string): OwTextRefusal | null {
  const head = text.slice(0, 4000).trimStart();
  if (head.startsWith('{\\rtf')) return 'rtf';
  if (/^(?:from:|mime-version:|snapshot-content-location:)/i.test(head) && /^content-type:\s{0,5}multipart\//im.test(head)) return 'web_page'; // saved as one file
  if (head.startsWith('<')) {
    if (/<(?:!doctype\s{1,20}html|html|head|body)[\s>]/i.test(head)) return 'web_page';
    if (/^<(?:\?xml|!doctype|svg)/i.test(head)) return 'unknown';
    // A piece of a page; a Markdown file may open with a tag too, and is then told by its own signs.
    if (/^<(?:!--|(?:style|script|title|meta|link|div|p|span|h[1-6]|table|ul|ol|center|section|article|main|header|nav|a|img|b|i|font)[\s>/])/i.test(head) && !looksLikeMarkdown(text)) return 'web_page';
    return null;
  }
  return /^(?:\{\s{0,20}["}]|\[\s{0,20}[[{"\]])/.test(head) ? 'unknown' : null;
}

/** Microsoft's container of before 2007: told by the names in its directory, each in UTF-16. */
function ofOldOffice(data: Uint8Array): OwTextRefusal {
  const holds = (name: string): boolean => {
    const first = name.charCodeAt(0);
    search: for (let at = data.indexOf(first); at >= 0; at = data.indexOf(first, at + 1)) {
      // A name fills its own 64 bytes of the directory, and every entry begins on a multiple of 128.
      if (at % 128 !== 0) continue;
      for (let i = 0; i <= name.length; i++) {
        if (data[at + 2 * i] !== (i < name.length ? name.charCodeAt(i) : 0) || data[at + 2 * i + 1] !== 0) continue search;
      }
      return true;
    }
    return false;
  };
  if (holds('EncryptedPackage')) return 'locked';
  if (holds('WordDocument')) return 'old_word';
  return holds('Workbook') || holds('Book') ? 'old_excel' : 'unknown';
}

function answer(kind: OwTextKind, raw: string, tally: Tally): OwText {
  const { text, passages } = withoutUndrawn(raw);
  tally.add('hidden', passages);
  const left = tally.list();
  if (!/\S/.test(text)) return left.length > 0 ? { ok: false, reason: 'empty', left } : { ok: false, reason: 'empty' };
  if (new TextEncoder().encode(text).length > TEXT_MAX_BYTES_OUT) return { ok: false, reason: 'too_large' };
  let characters = 0;
  for (const _ of text) characters++;
  return { ok: true, kind, text, characters, headings: headingsOf(text), left };
}
