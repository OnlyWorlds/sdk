/** A text file's bytes as text. Module-internal: not in the package's exports. */

/** Windows' one-byte table where it differs from Latin-1, 0x80 to 0x9F; 0 where it has no character. */
const CP1252 = [
  0x20ac, 0, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0, 0x17d, 0,
  0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0, 0x17e, 0x178,
];

/** Written out here: some Node releases read 0x80 to 0x9F of `windows-1252` as Latin-1's control characters. */
function windows1252(data: Uint8Array): string | null {
  let high = 0;
  let letters = 0;
  let out = '';
  for (let at = 0; at < data.length; at += 8192) {
    const codes: number[] = [];
    for (const b of data.subarray(at, at + 8192)) {
      const code = b >= 0x80 && b < 0xa0 ? CP1252[b - 0x80] : b;
      if (code === 0 && b !== 0) return null;
      if (b >= 0xc0) high++;
      else if ((b | 32) >= 0x61 && (b | 32) <= 0x7a) letters++;
      codes.push(code);
    }
    out += String.fromCharCode(...codes);
  }
  // A text in Cyrillic or Greek letters, from another one-byte table: read by this one it would be nonsense.
  return high > letters ? null : out;
}

const count = (text: string, what: RegExp): number => (text.match(what) ?? []).length;

/** What no text holds: a control character other than the tab, the line ends and the page break. */
const BINARY = /[\0-\x08\x0e-\x1f]/;

/** The bytes as text with even line ends, or null when they are no text. */
export function decodeText(data: Uint8Array): string | null {
  const utf16 = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : null;
  let text: string | null;
  if (utf16 !== null) {
    text = new TextDecoder(utf16).decode(data);
  } else {
    // The mark, where it has one, is left out by the decoder.
    text = new TextDecoder().decode(data);
    const lost = count(text, /\uFFFD/g);
    // A UTF-8 text with one broken place is still one: more of its characters past ASCII came through than were lost.
    if (lost > 0 && lost >= count(text, /[^\0-\x7f\uFFFD]/g)) text = windows1252(data);
  }
  text = text?.replace(/\x1a$/, '') ?? null; // how DOS ended a text
  return text === null || BINARY.test(text) ? null : text.replace(/\r\n?/g, '\n');
}

/** Signs that a text is Markdown. One is enough: a dash before a line is none, people write that anywhere. */
const MARKDOWN = [
  /^#{1,6} \S/m,
  /^ {0,3}(?:```|~~~)/m,
  /\[[^\]\n]{1,300}\]\([^)\s]{1,2000}\)/,
  /(?:^|\s)\*\*[^\s*][^*\n]{0,300}\*\*/m,
  /^\|[^\n]{0,2000}\|[ \t]*\n\|[ \t]{0,20}:?-[-:| \t]{0,2000}$/m,
];

export const looksLikeMarkdown = (text: string): boolean => MARKDOWN.some((sign) => sign.test(text));

/**
 * Characters that are in a text and that no program draws, made to carry words unseen: Unicode's tag characters, apart
 * from a flag emoji's own, and its second set of variation selectors, apart from the one that may follow an ideograph.
 */
const UNDRAWN = /\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]{1,6}\u{E007F}|\p{Ideographic}[\u{E0100}-\u{E01EF}]|[\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]+/gu;

/** The text without them, and how many passages of them there were. */
export function withoutUndrawn(text: string): { text: string; passages: number } {
  let passages = 0;
  const seen = text.replace(UNDRAWN, (m) => {
    if (!/^[\u{E0000}-\u{E01EF}]/u.test(m)) return m;
    passages++;
    return '';
  });
  return { text: seen, passages };
}
