/**
 * A number as a sheet shows it: a date is a number in the file, and only its format says so. What depends on the
 * reader's own system (Excel's "short date") comes out as year-month-day. Names of months and days are English.
 * Module-internal: not in the package's exports.
 */

import { work } from './refused';

/** The formats a file names by number alone. 27 to 36 and 50 to 58 are dates and times of East Asian systems, which one depends on the system. */
const BUILT_IN: Readonly<Record<number, string>> = {
  0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: '"$"#,##0_);\\("$"#,##0\\)', 6: '"$"#,##0_);\\("$"#,##0\\)',
  7: '"$"#,##0.00_);\\("$"#,##0.00\\)', 8: '"$"#,##0.00_);\\("$"#,##0.00\\)', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??',
  14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm',
  37: '#,##0_);\\(#,##0\\)', 38: '#,##0_);\\(#,##0\\)', 39: '#,##0.00_);\\(#,##0.00\\)', 40: '#,##0.00_);\\(#,##0.00\\)',
  41: '#,##0_);\\(#,##0\\);"-"_);@', 42: '"$"#,##0_);\\("$"#,##0\\);"$-"_);@', 43: '#,##0.00_);\\(#,##0.00\\);"-"_);@', 44: '"$"#,##0.00_);\\("$"#,##0.00\\);"$-"_);@',
  45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 48: '##0.0E+0', 49: '@',
};
export const builtInFormat = (id: number): string => BUILT_IN[id] ?? ((id >= 27 && id <= 36) || (id >= 50 && id <= 58) ? '[<1]h:mm:ss;yyyy-mm-dd' : 'General');

/** A piece of a format: text that stands as it is, or a code. */
interface Token {
  text: string;
  plain: boolean;
}
interface Section {
  tokens: Token[];
  when?: (v: number) => boolean;
}

/** A format's sections, each in its pieces. What only takes up room (`_x`, `*x`) and colours are left out. */
function sections(written: string): Section[] {
  const out: Section[] = [{ tokens: [] }];
  // Some programs write the word for "no format" in their own language.
  const format = /^(?:Standard|Standaard|Est\u00e1ndar|Geral|Generale)$/i.test(written) ? 'General' : written.replace(/G\/(?:\u901a\u7528\u683c\u5f0f|\u6a19\u6e96|\ud45c\uc900)/g, 'General');
  const at = /"([^"]*)"?|\\(.)|_.|\*.|\[([^\]]*)\]|(AM\/PM|A\/P|General|E[+-]|;|.)/gis;
  for (const m of format.matchAll(at)) {
    const now = out[out.length - 1];
    const [, quoted, escaped, bracket, code] = m;
    if (quoted !== undefined || escaped !== undefined) {
      now.tokens.push({ text: quoted ?? escaped, plain: true });
    } else if (bracket !== undefined) {
      const test = /^(<=|>=|<>|<|>|=)\s*(-?\d+(?:\.\d+)?)$/.exec(bracket);
      const money = /^\$([^-]*)(?:-(.*))?$/.exec(bracket);
      if (test !== null) {
        const n = Number(test[2]);
        now.when = { '<': (v: number) => v < n, '>': (v: number) => v > n, '<=': (v: number) => v <= n, '>=': (v: number) => v >= n, '=': (v: number) => v === n, '<>': (v: number) => v !== n }[test[1]];
      } else if (/^(?:h+|m+|s+)$/i.test(bracket)) {
        now.tokens.push({ text: `[${bracket.toLowerCase()}]`, plain: false });
      } else if (money !== null) {
        // The system's own long date and its own time.
        if (/^F800$/i.test(money[2] ?? '')) return sections('yyyy-mm-dd');
        if (/^F400$/i.test(money[2] ?? '')) return sections('h:mm:ss');
        if (money[1] !== '') now.tokens.push({ text: money[1], plain: true });
      }
    } else if (code === ';') {
      out.push({ tokens: [] });
    } else if (code !== undefined) {
      const last = now.tokens[now.tokens.length - 1];
      // The letters of a date come in runs: yyyy, mm.
      if (/^[ymdhs]$/i.test(code) && last !== undefined && !last.plain && last.text[0] === code.toLowerCase()) last.text += code.toLowerCase();
      else now.tokens.push({ text: /^[ymdhs]$/i.test(code) ? code.toLowerCase() : code, plain: !/^(?:[ymdhs0#?.,%@/]|E[+-]|AM\/PM|A\/P|General)$/i.test(code) });
    }
  }
  return out;
}

/** The most different formats of one file kept in pieces; past them each is taken apart again. */
const KEPT = 2000;

export class Formats {
  private readonly parsed = new Map<string, Section[]>();

  constructor(private readonly from1904: boolean) {}

  private of(format: string): Section[] {
    let found = this.parsed.get(format);
    if (found === undefined) {
      found = sections(format.slice(0, 1000));
      work(20 * Math.min(1000, format.length));
      if (this.parsed.size < KEPT) this.parsed.set(format, found);
    }
    return found;
  }

  /** A text in a cell of this format: a fourth section, or one with an `@`, is for texts. `;;;` shows none. */
  text(value: string, format: string): string {
    const all = this.of(format);
    const mine = all.length >= 4 ? all[3] : all.find((s) => s.tokens.some((t) => !t.plain && t.text === '@'));
    return mine === undefined ? value : mine.tokens.map((t) => (!t.plain && t.text === '@' ? value : t.plain ? t.text : '')).join('');
  }

  /** A number in a cell of this format. */
  number(value: number, format: string): string {
    const all = this.of(format);
    const numeric = all.length > 3 ? all.slice(0, 3) : all.length > 1 && all[all.length - 1].tokens.some((t) => !t.plain && t.text === '@') ? all.slice(0, -1) : all;
    let at = 0;
    let bare = false; // whether the section says the sign itself
    if (numeric.some((s) => s.when !== undefined)) {
      at = numeric.findIndex((s, i) => (s.when !== undefined ? s.when(value) : i === numeric.length - 1 || (i === 1 && value < 0)));
      if (at < 0) return general(value);
      bare = at > 0 && numeric[at].when === undefined && value < 0 && numeric.length > 2;
    } else if (value < 0 && numeric.length > 1) {
      at = 1;
      bare = true;
    } else if (value === 0 && numeric.length > 2) {
      at = 2;
    }
    const { tokens } = numeric[at];
    work(10 * tokens.length);
    const codes = tokens.filter((t) => !t.plain).map((t) => t.text);
    if (tokens.length === 0 && all.length === 1) return general(value);
    if (codes.some((c) => /^(?:[ymdhs]+|\[[hms]+\])$/.test(c))) return date(value, tokens, this.from1904) ?? general(value);
    const size = bare ? Math.abs(value) : value;
    if (codes.some((c) => /^General$/i.test(c)) || codes.includes('@')) {
      return tokens.map((t) => (t.plain ? t.text : /^General$|^@$/i.test(t.text) ? general(size) : '')).join('');
    }
    return number(size, tokens);
  }
}

/** What a cell with no format shows: a sheet gives it eleven places; a long whole number is given in full. */
export function general(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  const size = Math.abs(v);
  if (Number.isInteger(v) && size < 1e15) return String(v);
  if (size >= 1e11 || size < 1e-4) return exponent(Number(v.toPrecision(6)).toExponential());
  const whole = size < 1 ? 1 : Math.floor(Math.log10(size)) + 1;
  const places = Math.max(0, 10 - whole);
  const fixed = `${v < 0 ? '-' : ''}${rounded(size, places)}`;
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
}

const exponent = (text: string): string => text.replace(/e([+-])(\d)$/, 'E$10$2').replace('e', 'E');

/** To so many places, a 5 up as people round: the binary form of 47.675 lies under it. */
function rounded(v: number, places: number): string {
  const exact = Number(v.toPrecision(15));
  const moved = places <= 12 && exact < 1e9 && !String(exact).includes('e') ? Math.round(Number(`${exact}e${places}`)) : NaN;
  return (Number.isSafeInteger(moved) ? Number(`${moved}e-${places}`) : exact).toFixed(places);
}

/** A whole number's digits in threes, counted from the right. */
function grouped(digits: string): string {
  if (!/^\d+$/.test(digits)) return digits;
  const out: string[] = [];
  for (let end = digits.length; end > 0; end -= 3) out.unshift(digits.slice(Math.max(0, end - 3), end));
  return out.join(',');
}

function number(v: number, tokens: readonly Token[]): string {
  const digit = (t: Token): boolean => !t.plain && /^[0#?]$/.test(t.text);
  const first = tokens.findIndex(digit);
  // A format with no place for a digit shows its own words only.
  if (first < 0) return tokens.map((t) => (t.plain || t.text === '%' ? t.text : '')).join('');
  if (tokens.some((t) => !t.plain && t.text === '/')) return general(v); // a fraction
  let last = first;
  tokens.forEach((t, i) => { if (digit(t)) last = i; });
  const isCode = (t: Token, text: string): boolean => !t.plain && t.text === text;
  const dot = tokens.findIndex((t) => isCode(t, '.'));
  const power = tokens.findIndex((t) => !t.plain && /^E[+-]$/i.test(t.text));
  const percent = tokens.filter((t) => isCode(t, '%')).length;
  let wholeEnd = dot >= 0 ? dot : power >= 0 ? power : last + 1;
  // A comma after the last place divides by a thousand; one between two places groups.
  let thousands = 0;
  let grouping = wholeEnd;
  while (grouping > first && isCode(tokens[grouping - 1], ',')) { grouping--; thousands++; }
  for (let i = last + 1; i < tokens.length && isCode(tokens[i], ','); i++) thousands++;
  const groups = tokens.slice(first, grouping).some((t) => isCode(t, ','));
  const size = Math.abs(v) * 100 ** percent / 1000 ** thousands;
  const decimals = dot < 0 ? [] : tokens.slice(dot + 1, power >= 0 ? power : undefined).filter(digit);

  let digits: string;
  let tail = '';
  if (power >= 0) {
    const [m, e] = Number(size.toPrecision(15)).toExponential(Math.min(decimals.length, 30)).split('e');
    digits = m;
    const places = tokens.slice(power + 1).filter((t) => isCode(t, '0')).length;
    tail = `E${e.startsWith('-') ? '-' : tokens[power].text.endsWith('+') ? '+' : ''}${e.slice(1).padStart(places, '0')}`;
  } else {
    digits = rounded(size, Math.min(decimals.length, 30));
    if (digits.includes('e')) return general(v);
  }
  const [whole, rest = ''] = digits.split('.');
  // Places marked `#` show no zero that only fills.
  let shown = rest.length;
  while (shown > 0 && rest[shown - 1] === '0' && decimals[shown - 1]?.text !== '0') shown--;
  const wholePlaces = tokens.slice(first, wholeEnd).filter(digit);
  const least = wholePlaces.length - wholePlaces.findIndex((t) => t.text === '0');
  let filled = whole === '0' && !wholePlaces.some((t) => t.text === '0') ? '' : whole.padStart(wholePlaces.some((t) => t.text === '0') ? least : 0, '0');
  if (groups) filled = grouped(filled);

  // The digits go in from the right; what is written between two places (a telephone number's dash) stays between them.
  const between = !groups && tokens.slice(first, wholeEnd).some((t) => t.plain);
  let out = '';
  if (between) {
    let left = filled;
    const parts: string[] = [];
    for (let i = wholeEnd - 1; i >= first; i--) {
      if (!digit(tokens[i])) { if (tokens[i].plain) parts.unshift(tokens[i].text); continue; }
      const take = i === first ? left : left.slice(-1);
      left = i === first ? '' : left.slice(0, -1);
      parts.unshift(take);
    }
    out = parts.join('');
  } else {
    out = filled;
  }
  if (dot >= 0) out += `.${rest.slice(0, shown)}`;
  out += tail;
  const before = tokens.slice(0, first).map((t) => (t.plain || t.text === '%' ? t.text : '')).join('');
  const after = tokens.slice(last + 1).map((t) => (t.plain || t.text === '%' ? t.text : '')).join('');
  return `${v < 0 && /[1-9]/.test(out) ? '-' : ''}${before}${out}${after}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A day's number as a date; null when a sheet has none for it. Day 60 is the 29 February 1900 that never was. */
function date(v: number, tokens: readonly Token[], from1904: boolean): string | null {
  const fine = tokens.findIndex((t, i) => !t.plain && t.text === '.' && tokens[i + 1]?.text === '0');
  let places = 0;
  if (fine >= 0) while (!tokens[fine + 1 + places]?.plain && tokens[fine + 1 + places]?.text === '0') places++;
  const unit = 10 ** Math.min(places, 3);
  const ticks = Math.round(Number((v * 86400 * unit).toPrecision(15)));
  const all = Math.floor(ticks / unit);
  const serial = Math.floor(all / 86400) + (from1904 ? 1462 : 0);
  if (v < 0 || serial > 2_958_465) return null;
  const second = all % 86400;
  const fake = serial === 60;
  const day = new Date(Date.UTC(1899, 11, serial < 60 ? 31 + serial : 30 + serial));
  const [y, mo, d] = fake ? [1900, 1, 29] : serial === 0 ? [1900, 0, 0] : [day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()];
  const weekday = (serial + 6) % 7;
  const h = Math.floor(second / 3600);
  const half = tokens.some((t) => !t.plain && /^(?:AM\/PM|A\/P)$/i.test(t.text));
  const two = (n: number, text: string): string => String(n).padStart(text.length > 1 ? 2 : 1, '0');
  const code = (t: Token | undefined): string => (t === undefined || t.plain ? '' : t.text);
  /** An `m` is a minute right after an hour or right before a second. */
  const minute = (i: number): boolean => {
    for (let k = i - 1; k >= 0; k--) { const c = code(tokens[k]); if (/^\[?h/.test(c)) return true; if (/^\[?[ymds]/.test(c)) break; }
    for (let k = i + 1; k < tokens.length; k++) { const c = code(tokens[k]); if (/^\[?s/.test(c)) return true; if (/^\[?[ymdh]/.test(c)) break; }
    return false;
  };
  return tokens.map((t, i) => {
    if (t.plain) return t.text;
    const c = t.text;
    if (c[0] === 'y') return c.length > 2 ? String(y).padStart(4, '0') : String(y % 100).padStart(2, '0');
    if (c[0] === 'd') return c.length > 3 ? DAYS[weekday] : c.length === 3 ? DAYS[weekday].slice(0, 3) : two(d, c);
    if (c[0] === 'm') {
      if (c.length < 3 && minute(i)) return two(Math.floor(second / 60) % 60, c);
      return c.length === 5 ? MONTHS[mo][0] : c.length > 3 ? MONTHS[mo] : c.length === 3 ? MONTHS[mo].slice(0, 3) : two(mo + 1, c);
    }
    if (c[0] === 'h') return two(half ? (h + 11) % 12 + 1 : h, c);
    if (c[0] === 's') return two(second % 60, c);
    if (c[0] === '[') {
      const total = Math.floor(all / (c[1] === 'h' ? 3600 : c[1] === 'm' ? 60 : 1));
      return String(total).padStart(c.length - 2, '0');
    }
    if (/^AM\/PM$/i.test(c)) return h < 12 ? 'AM' : 'PM';
    if (/^A\/P$/i.test(c)) return h < 12 ? 'A' : 'P';
    if (i > fine && i <= fine + places && fine >= 0) return i === fine + 1 ? String(ticks % unit).padStart(Math.min(places, 3), '0') : '';
    return c === '@' || c === '0' || c === '#' || c === '?' ? '' : c;
  }).join('');
}
