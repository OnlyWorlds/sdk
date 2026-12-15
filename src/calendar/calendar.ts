/**
 * Calendar kernel — pure arithmetic, formatting, and parsing over the world's
 * integer time line.
 *
 * The contract is the calendar design of 2026-07-14 (its §5 and §5b). The
 * binding rules, restated where they bite:
 *
 * - The number line is the only truth. A calendar names it; it never owns it.
 * - Absolute year index is ZERO-based: step 0 opens absolute year 0. All
 *   division is Euclidean floor (negatives depend on it).
 * - format(step) is total and O(config) — it never walks history.
 * - Intercalary days belong to no month and render via `format_intercalary`.
 * - A KNOWN token with no applicable value renders empty (with separator
 *   collapse); an UNKNOWN token renders literally.
 * - parse() matches calendar words case-insensitively; bare numbers are ALWAYS
 *   the raw stored step. Guaranteed property: format(parse(format(n))) ===
 *   format(n). Exact integer recovery is NOT promised under lossy formats.
 *
 * Everything here is pure. No atlas imports beyond nothing — this module is
 * consumed by the charts room, popovers, and (via freeze) the publish path.
 */

import { refuseUnknownOptions } from '../options';
import { trimWhiteSpace } from '../room';

// ---- Config shape (persisted in the `atlas_calendar` element field) ----

export interface CalendarEra {
  name: string;
  abbrev?: string;
  /** Up-era: domain start (inclusive). Down-era: the PIVOT (exclusive upper bound). */
  start: number;
  /** Up-era: domain end (exclusive); defaults to the next era's start. Down-era: lower bound (inclusive); defaults to -infinity. */
  end?: number;
  /** true (default): years number from `start`. false: pure label, {year} shows the absolute year index. */
  restart?: boolean;
  /** First year number of a restart era: 0 or 1 (default 1). */
  year_base?: 0 | 1;
  /** 'up' (default) or 'down' (BC / Dune B.G. — counts toward the pivot). Any value but the string 'down' reads as 'up' (serial 164). */
  direction?: 'up' | 'down';
  /** Closed eras format old dates but are never offered at date entry. */
  closed?: boolean;
}

export interface CalendarMonths {
  names: string[];
  /** Same length as names. */
  lengths: number[];
}

export interface CalendarWeek {
  length: number;
  names: string[];
  /** 'free' (default): runs across month boundaries, anchor step 0 = names[0].
   *  'nested': weekday = (day_of_month - 1) mod length; ragged final week legal. */
  mode?: 'free' | 'nested';
}

export interface CalendarIntercalary {
  name: string;
  /** 0 = before month 1; k = after month k. Requires months. */
  after_month: number;
  /** Present only in years where floorMod(absYear + offset, N) === 0 (the leap rule). */
  every_years?: number;
  /** Version 2: divisors that flip the rule in order, each a multiple of the one before
   *  (`every_years: 4, except: [100, 400]`: every 4, not every 100, yet every 400). */
  except?: number[];
  /** Version 2: the rule reads year absYear + offset (default 0; 1 for a calendar with no year 0). */
  offset?: number;
  /** Counts in the free-running week (default true). The Shire lock = opting
   *  exactly Mid-year's Day + Overlithe out (364 = 52 × 7). */
  in_week?: boolean;
}

export interface CalendarConfig {
  version: number;
  /** Immutable sentinel: the world's time_basic_unit at creation. Machinery only. */
  grain: string;
  /** The culture's display word for one step ("Sol"). Defaults to grain. */
  step_name?: string;
  eras?: CalendarEra[];
  bundles?: {
    /** Coarse-calendar year length. Legal ONLY when months are absent. */
    year?: { steps: number };
    months?: CalendarMonths;
    week?: CalendarWeek;
  };
  intercalary?: CalendarIntercalary[];
  /** Regular-day template. Tokens: {day} {month} {weekday} {year} {era} {step}. */
  format?: string;
  /** Intercalary-day template; may also use {intercalary}. */
  format_intercalary?: string;
}

/**
 * A step, taken apart. Fields are null when the structure doesn't exist. A date past the exact range (its
 * step, absYear plus a leap rule's offset, or its year outside ±(2^53 - 1)) is a plain number: every field
 * but `step` is null, `absYear` and `year` included.
 */
export interface StepBreakdown {
  step: number;
  /** Absolute year index (zero-based from step 0); null for a date past the exact range. */
  absYear: number | null;
  /** The era-local display year (restart arithmetic applied), or absYear when no era / restart:false; null for a date past the exact range. */
  year: number | null;
  era: CalendarEra | null;
  /** 1-based month index, or null (intercalary day / no months). */
  month: number | null;
  monthName: string | null;
  /** 1-based day within the month, or null. */
  day: number | null;
  /** Intercalary day name when the step IS one, else null. */
  intercalary: string | null;
  weekday: string | null;
}

export interface ParseResult {
  step: number;
}

export interface ParseError {
  error: string;
}

// ---- Euclidean division (the contract's floor semantics) ----

export function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}

export function floorMod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

// ---- Validation (the builder rejects loudly; wild configs fall back) ----

/** The profile's grain: a string with something left after the White_Space trim (room.md's, never trim()). */
function hasGrain(grain: unknown): boolean {
  return typeof grain === 'string' && trimWhiteSpace(grain) !== '';
}

export function validateCalendarConfig(cfg: CalendarConfig): string[] {
  const errors: string[] = [];
  if (cfg.version !== 1 && cfg.version !== 2) errors.push(`Unsupported calendar version: ${cfg.version}`);
  if (!hasGrain(cfg.grain)) errors.push('Grain is required');

  const months = cfg.bundles?.months;
  if (months) {
    if (!Array.isArray(months.names) || !Array.isArray(months.lengths)
      || months.names.length === 0 || months.names.length !== months.lengths.length) {
      errors.push('months.names and months.lengths must be same-length non-empty arrays');
    } else if (months.lengths.some((l) => !Number.isInteger(l) || l < 1)) {
      errors.push('Every month length must be a whole number, 1 or more');
    }
    if (cfg.bundles?.year) errors.push('year.steps is legal only when no months are defined (year length is derived from months)');
  } else if (cfg.bundles?.year) {
    if (!Number.isInteger(cfg.bundles.year.steps) || cfg.bundles.year.steps < 1) {
      errors.push('year.steps must be a positive integer');
    }
  }

  const week = cfg.bundles?.week;
  if (week) {
    if (!Number.isInteger(week.length) || week.length < 1) errors.push('The week length must be a whole number, 1 or more');
    else if (!Array.isArray(week.names) || week.names.length !== week.length) errors.push('Give the week as many day names as its length');
  }

  const inter = cfg.intercalary ?? [];
  if (inter.length > 0 && !months) errors.push('Festival days need months');
  // Months without a names list (`0`, `''`, `false`, `{}`) count as none here; their error is pushed above.
  const monthCount = Array.isArray(months?.names) ? months.names.length : 0;
  for (const ic of inter) {
    if (!Number.isInteger(ic.after_month) || ic.after_month < 0 || ic.after_month > monthCount) {
      errors.push(`Festival day "${ic.name}": pick the month it follows`);
    }
    if (ic.every_years != null && (!Number.isInteger(ic.every_years) || ic.every_years < 1)) {
      errors.push(`Festival day "${ic.name}": every N yrs must be a whole number, 1 or more`);
    }
    const rule = leapRuleProblem(ic);
    if (rule) errors.push(`Festival day "${ic.name}": ${rule}`);
    if (cfg.version === 1 && (ic.except != null || ic.offset != null)) {
      errors.push(`Festival day "${ic.name}": except and offset need calendar version 2`);
    }
  }

  const eras = cfg.eras ?? [];
  for (const era of eras) {
    if (!era.name) errors.push('Every era needs a name');
    if (!Number.isFinite(era.start)) errors.push(`Era "${era.name}": start must be a number`);
    if (era.end != null && !Number.isFinite(era.end)) errors.push(`Era "${era.name}": end must be a number`);
    if ((era.direction ?? 'up') !== 'down' && era.end != null && era.end <= era.start) {
      errors.push(`Era "${era.name}": end must be after start`);
    }
    if ((era.direction ?? 'up') === 'down' && era.end != null && era.end >= era.start) {
      errors.push(`Era "${era.name}": a counting-down era must end below its start`);
    }
  }
  const bound = boundsProblem(cfg);
  if (bound) errors.push(bound);
  // Overlap check over resolved domains.
  const domains = resolveEraDomains(eras);
  for (let i = 0; i < domains.length; i++) {
    for (let j = i + 1; j < domains.length; j++) {
      const a = domains[i]; const b = domains[j];
      if (a.lo < b.hi && b.lo < a.hi) {
        errors.push(`Eras "${a.era.name}" and "${b.era.name}" overlap`);
      }
    }
  }
  return errors;
}

/**
 * Defensive reader for wild configs (hand-edited files, other tools). Returns
 * null when the value is not a structurally usable calendar — callers fall
 * back to bare numbers, never a broken axis.
 */
export function readCalendarConfig(value: unknown): CalendarConfig | null {
  const cfg = readCalendarStructure(value);
  // How large a calendar a reader words (the profile, serial 149): past a size bound, or with a year
  // longer than the safe integers, the value is not a calendar.
  return cfg !== null && boundsProblem(cfg) == null ? cfg : null;
}

/** What `readCalendarShape` gives: the calendar read but for the size bounds, and the first bound it passes. */
export interface CalendarShape {
  /** The calendar as `readCalendarConfig` reads it, the profile's size bounds left out. */
  config: CalendarConfig;
  /** The first size bound the calendar passes, in `validateCalendarConfig`'s own words, or null when it passes none. */
  limit: string | null;
}

/**
 * A calendar read for editing: every check of `readCalendarConfig` but the profile's size bounds (serial 149),
 * and which bound it passes. Null when the shape itself is broken, exactly where `readCalendarConfig` is null
 * for a reason other than size. A calendar past a bound is no calendar to any reader, so its owner could not
 * open it to cut it down: this gives a builder the calendar to load, with the sentence that says what to cut.
 *
 * A `config` whose `limit` is set is for editing only: never hand it to a formatter or a date reader, since
 * the bounds hold a longest year past 2^53 - 1 as well as the counts. Save it once `validateCalendarConfig`
 * is empty. Since 4.217.0.
 */
export function readCalendarShape(value: unknown): CalendarShape | null {
  const cfg = readCalendarStructure(value);
  return cfg === null ? null : { config: cfg, limit: boundsProblem(cfg) };
}

/** Every structural check of the reader, the size bounds aside: the one body both readers share. */
function readCalendarStructure(value: unknown): CalendarConfig | null {
  if (typeof value !== 'object' || value === null) return null;
  const cfg = value as CalendarConfig;
  // The profile: grain is required, a string with something left after the room profile's
  // White_Space trim; an empty or White_Space-only string is no grain (serial 89).
  if ((cfg.version !== 1 && cfg.version !== 2) || !hasGrain(cfg.grain)) return null;
  // Structural sanity only — validateCalendarConfig covers semantics. A config
  // with semantic errors (overlaps) still formats via deterministic fallbacks.
  const months = cfg.bundles?.months;
  if (months && (!Array.isArray(months.names) || !Array.isArray(months.lengths)
    || months.names.length !== months.lengths.length || months.names.length === 0
    || !months.names.every(isString))) return null;
  // A present eras or intercalary that is not a list refuses, a falsy one too: `eras: false`
  // threw a TypeError below before 4.42.1. A step is an integer, so an
  // era's start and end are whole, and year_base is 0 or 1 (the profile, calendar.md).
  if (cfg.eras != null && !Array.isArray(cfg.eras)) return null;
  if (cfg.eras?.some((e) => typeof e?.name !== 'string' || !Number.isSafeInteger(e?.start)
    || (e.end != null && !Number.isSafeInteger(e.end))
    || (e.year_base != null && e.year_base !== 0 && e.year_base !== 1))) return null;
  if (cfg.intercalary != null && (!Array.isArray(cfg.intercalary)
    || cfg.intercalary.some((i) => typeof i?.name !== 'string' || !Number.isInteger(i?.after_month)))) return null;
  // Every divisor and step size must be a positive integer, or
  // the year arithmetic can loop forever. Values, not just shapes.
  if (months && !months.lengths.every(isPositiveInt)) return null;
  const year = cfg.bundles?.year;
  if (year != null && !isPositiveInt(year.steps)) return null;
  const week = cfg.bundles?.week;
  if (week != null && (!isPositiveInt(week.length) || !Array.isArray(week.names) || !week.names.every(isString))) return null;
  if (cfg.intercalary?.some((i) => i.every_years != null && !isPositiveInt(i.every_years))) return null;
  // Version 2's leap keys (version 1 ignores them, as it ignores any unknown key).
  if (cfg.version === 2 && cfg.intercalary?.some((i) => leapRuleProblem(i) != null)) return null;
  // A day placed after a month the year does not have, past the last or below the first, has
  // no position, and a reader never invents one: the calendar is unreadable (the profile,
  // serial 89; the free week threw here). With no months, after_month names a place between
  // months that is not there: any intercalary day is unreadable, after_month 0 included (the
  // profile, serial 90).
  if (!months && cfg.intercalary != null && cfg.intercalary.length > 0) return null;
  const monthCount = months ? months.names.length : 0;
  if (cfg.intercalary?.some((i) => i.after_month < 0 || i.after_month > monthCount)) return null;
  return cfg;
}

/** The safe integers' line, 2^53 - 1: a whole number a calendar holds, its longest year and a worded date's numbers stay inside ±SAFE. */
const SAFE = Number.MAX_SAFE_INTEGER;

/** The profile's size bounds (serial 149): eras, months, a week's steps and names, intercalary days, an `except`, one name or template. */
const MAX_ERAS = 256;
const MAX_MONTHS = 64;
const MAX_WEEK = 64;
const MAX_INTERCALARY = 16;
const MAX_EXCEPT = 8;
const MAX_TEXT = 256;

/** A string longer than MAX_TEXT Unicode code points, as decoded, untrimmed and not normalised; anything else is not this bound's business. */
function tooLong(s: unknown): boolean {
  if (typeof s !== 'string' || s.length <= MAX_TEXT) return false;
  if (s.length > 2 * MAX_TEXT) return true;
  let n = 0;
  for (const _ of s) if (++n > MAX_TEXT) return true;
  return false;
}

/**
 * Which of the profile's size bounds the value exceeds, or null: more than 256 eras, 64 months, a week of
 * more than 64 steps or 64 names, 16 intercalary entries, a version-2 `except` longer than 8 (in version 1
 * it is an unknown key), a name or template longer than 256 characters, or a longest year (the months'
 * lengths plus every intercalary entry, or with no months `year.steps`) past 2^53 - 1. Shapes it does not
 * hold are left to the other checks.
 */
function boundsProblem(cfg: CalendarConfig): string | null {
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const months = cfg.bundles?.months;
  const week = cfg.bundles?.week;
  const eras = list(cfg.eras) as (CalendarEra | null)[];
  const inter = list(cfg.intercalary) as (CalendarIntercalary | null)[];
  const monthNames = list(months?.names);
  const dayNames = list(week?.names);
  if (eras.length > MAX_ERAS) return `A calendar holds at most ${MAX_ERAS} eras`;
  if (monthNames.length > MAX_MONTHS) return `A calendar holds at most ${MAX_MONTHS} months`;
  if ((typeof week?.length === 'number' && week.length > MAX_WEEK) || dayNames.length > MAX_WEEK) {
    return `A week holds at most ${MAX_WEEK} steps and ${MAX_WEEK} names`;
  }
  if (inter.length > MAX_INTERCALARY) return `A calendar holds at most ${MAX_INTERCALARY} festival days`;
  if (cfg.version === 2 && inter.some((i) => Array.isArray(i?.except) && i.except.length > MAX_EXCEPT)) {
    return `An except list holds at most ${MAX_EXCEPT} numbers`;
  }
  if (tooLong(cfg.grain) || tooLong(cfg.step_name) || tooLong(cfg.format) || tooLong(cfg.format_intercalary)
    || eras.some((e) => tooLong(e?.name) || tooLong(e?.abbrev))
    || monthNames.some(tooLong) || dayNames.some(tooLong) || inter.some((i) => tooLong(i?.name))) {
    return `A name or template holds at most ${MAX_TEXT} characters`;
  }
  if (months && Array.isArray(months.lengths)) {
    // Each length is a safe integer by now: the sum is exact until it passes the line, and stays past it after.
    let longest = inter.length;
    for (const l of months.lengths) if (typeof l === 'number') longest += l;
    if (longest > SAFE) return 'A year holds at most 2^53 - 1 steps';
  } else if (cfg.bundles?.year && typeof cfg.bundles.year.steps === 'number' && cfg.bundles.year.steps > SAFE) {
    // A calendar with no months: its year is year.steps, held to the same line.
    return 'A year holds at most 2^53 - 1 steps';
  }
  return null;
}

/**
 * Why an entry's version-2 leap keys can't be read, or null. `except` must be a list of
 * whole numbers, each above and a multiple of the one before (the first of `every_years`),
 * so "the last divisor that matches" has one meaning and the closed-form count holds;
 * `offset` a whole number; neither without `every_years`. `null` reads as absent.
 */
function leapRuleProblem(ic: CalendarIntercalary): string | null {
  const ex: unknown = ic.except;
  const off: unknown = ic.offset;
  if (ex == null && off == null) return null;
  if (ic.every_years == null) return 'except and offset need every_years';
  if (off != null && !Number.isSafeInteger(off)) return 'offset must be a whole number';
  if (ex != null) {
    if (!Array.isArray(ex)) return 'except must be a list';
    let prev = ic.every_years;
    for (const d of ex) {
      if (!isPositiveInt(d) || d <= prev || d % prev !== 0) {
        return 'each except must be a multiple of the number before it, and larger';
      }
      prev = d;
    }
  }
  return null;
}

function isString(s: unknown): s is string {
  return typeof s === 'string';
}

function isPositiveInt(n: unknown): n is number {
  return Number.isSafeInteger(n) && (n as number) >= 1;
}

// ---- Year arithmetic ----

/** A leap entry's rule as read: period, the except chain and the offset (both version 2 only). */
interface LeapRule {
  n: number;
  except: number[];
  offset: number;
}

function leapRule(cfg: CalendarConfig, ic: CalendarIntercalary): LeapRule {
  const v2 = cfg.version === 2;
  return { n: ic.every_years as number, except: (v2 && ic.except) || [], offset: (v2 && ic.offset) || 0 };
}

function leapRules(cfg: CalendarConfig, inter: CalendarIntercalary[]): LeapRule[] {
  return inter.filter((i) => i.every_years != null).map((i) => leapRule(cfg, i));
}

interface YearShape {
  /** Base year length: months + non-leap intercalary (or year.steps, or 1). */
  baseLen: number;
  /** Leap entries' rules (one extra step each in the years a rule selects). */
  rules: LeapRule[];
}

function yearShape(cfg: CalendarConfig): YearShape {
  const months = cfg.bundles?.months;
  const inter = cfg.intercalary ?? [];
  const rules = leapRules(cfg, inter);
  if (months) {
    const base = months.lengths.reduce((a, b) => a + b, 0)
      + inter.filter((i) => i.every_years == null).length;
    return { baseLen: base, rules };
  }
  return { baseLen: cfg.bundles?.year?.steps ?? 1, rules };
}

/** True when the rule selects absolute year y: floorMod(y + offset, n) === 0, flipped by each except dividing it. */
function ruleHolds(r: LeapRule, y: number): boolean {
  let on = sumMod(y, r.offset, r.n) === 0;
  for (const d of r.except) if (sumMod(y, r.offset, d) === 0) on = !on;
  return on;
}

/**
 * floorMod(y + offset, m), each term reduced first: y + offset in a double rounds once it passes 2^53 (an offset
 * of 2^53 - 1 counted year 3's leap day wrong), while each remainder is below m and their sum is exact.
 */
function sumMod(y: number, offset: number, m: number): number {
  return floorMod(floorMod(y, m) + floorMod(offset, m), m);
}

/** How many k in [a, b) have floorMod(k + offset, m) === 0. */
function multiplesIn(a: number, b: number, m: number, offset: number): number {
  // Only offset's remainder counts, and taking it first keeps both sums exact (see sumMod).
  const o = floorMod(offset, m);
  return floorDiv(b - 1 + o, m) - floorDiv(a - 1 + o, m);
}

/**
 * Signed count of the years k the rule selects with 0 <= k < y, minus those with y <= k < 0.
 * Closed form: each except is a multiple of the divisor before it (the reader refuses any
 * other list), so its years are a subset of the last term's and the terms alternate.
 */
function leapYearsBefore(y: number, r: LeapRule): number {
  const [a, b, sign] = y >= 0 ? [0, y, 1] : [y, 0, -1];
  let count = multiplesIn(a, b, r.n, r.offset);
  let s = -1;
  for (const d of r.except) {
    count += s * multiplesIn(a, b, d, r.offset);
    s = -s;
  }
  return sign * count;
}

/** True when absolute year y contains a leap entry with period N (the version-1 rule). */
export function isLeapYear(y: number, N: number): boolean {
  return floorMod(y, N) === 0;
}

/** True when the intercalary day falls in absolute year y: always without `every_years`, else by its rule. */
export function intercalaryInYear(cfg: CalendarConfig, ic: CalendarIntercalary, y: number): boolean {
  return ic.every_years == null || ruleHolds(leapRule(cfg, ic), y);
}

/** First step of absolute year y. yearStart(0) === 0 by construction. */
export function yearStartStep(cfg: CalendarConfig, y: number): number {
  const shape = yearShape(cfg);
  let start = y * shape.baseLen;
  for (const r of shape.rules) start += leapYearsBefore(y, r);
  return start;
}

/** Length in steps of absolute year y. */
export function yearLength(cfg: CalendarConfig, y: number): number {
  const shape = yearShape(cfg);
  let len = shape.baseLen;
  for (const r of shape.rules) if (ruleHolds(r, y)) len += 1;
  return len;
}

/** A rule's mean leap days per year: 1/n − 1/e1 + 1/e2 − … */
function meanLeap(r: LeapRule): number {
  let m = 1 / r.n;
  let s = -1;
  for (const d of r.except) {
    m += s / d;
    s = -s;
  }
  return m;
}

/** Correction laps allowed per direction. A valid config needs about
 *  (leap periods + 2); the cap only stops a malformed one from hanging. */
const MAX_YEAR_CORRECTION = 10_000;

/** Absolute year index of a step. Zero-based; closed-form seed + bounded correction. */
export function absoluteYear(cfg: CalendarConfig, step: number): number {
  const shape = yearShape(cfg);
  // Seed on the MEAN year length (leap days included) so the correction stays
  // a few laps at any distance from zero.
  const meanLen = shape.rules.reduce((a, r) => a + meanLeap(r), shape.baseLen);
  let y = floorDiv(step, meanLen);
  if (!Number.isFinite(y)) return y; // non-finite step or zero-length year: nothing to correct
  // Bounded laps: a config that slips the reader must not hang.
  for (let i = 0; i < MAX_YEAR_CORRECTION && step < yearStartStep(cfg, y); i++) y -= 1;
  for (let i = 0; i < MAX_YEAR_CORRECTION && step >= yearStartStep(cfg, y + 1); i++) y += 1;
  return y;
}

// ---- Era arithmetic ----

export interface EraDomain {
  era: CalendarEra;
  lo: number; // inclusive
  hi: number; // exclusive
}

export function resolveEraDomains(eras: CalendarEra[]): EraDomain[] {
  const sorted = [...eras].sort((a, b) => a.start - b.start);
  // The next UP era after each, found in one pass from the end (a search of the rest of the list for each era
  // made this quadratic in the era count: 150,000 eras took 38.7 s a label).
  const nextUps: (CalendarEra | undefined)[] = new Array(sorted.length);
  let after: CalendarEra | undefined;
  for (let i = sorted.length - 1; i >= 0; i--) {
    nextUps[i] = after;
    if ((sorted[i].direction ?? 'up') !== 'down') after = sorted[i];
  }
  const out: EraDomain[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const era = sorted[i];
    if ((era.direction ?? 'up') === 'down') {
      // Domain [end-or--inf, start): counts toward the pivot; pivot belongs to the next (up) era.
      out.push({ era, lo: era.end ?? -Infinity, hi: era.start });
    } else {
      // An open end runs to the next UP era's start: a down era holds no step at or above its
      // pivot, so it never ends an up era (before 4.76.0 an up era at 0 listed before a down
      // era with pivot 0 ended where it began, decided by list order).
      const nextUp = nextUps[i];
      out.push({ era, lo: era.start, hi: era.end ?? nextUp?.start ?? Infinity });
    }
  }
  return out;
}

/**
 * The era owning a step: domain containment; overlaps resolve to the latest start, then an
 * up era over a down one, then the later era in the list (the profile, calendar.md). The
 * comparator was `up ? -1 : 1` before 4.42.2: inconsistent for two eras of one direction,
 * so their order was the sort's, not the list's.
 */
export function eraForStep(cfg: CalendarConfig, step: number): CalendarEra | null {
  const eras = cfg.eras ?? [];
  if (eras.length === 0) return null;
  const holding = resolveEraDomains(eras).filter((d) => step >= d.lo && step < d.hi);
  if (holding.length === 0) return null;
  const place = new Map(eras.map((e, i) => [e, i]));
  const down = (e: CalendarEra) => ((e.direction ?? 'up') === 'down' ? 1 : 0);
  holding.sort((a, b) => (b.era.start - a.era.start)
    || (down(a.era) - down(b.era))
    || ((place.get(b.era) ?? 0) - (place.get(a.era) ?? 0)));
  return holding[0].era;
}

/** The display year for a step under an era (or the absolute year without one). */
export function displayYear(cfg: CalendarConfig, step: number, era: CalendarEra | null): number {
  const abs = absoluteYear(cfg, step);
  if (!era || era.restart === false) return abs;
  const base = era.year_base ?? 1;
  if ((era.direction ?? 'up') === 'down') {
    // Counted from the year holding the step just before the pivot, which is year `base`
    // (step -1 with pivot 0 and base 1 => year 1: no year zero on the down side). A pivot
    // mid-year read its own year's earlier steps as year base - 1 (0) before 4.42.2; a
    // pivot on a year's first step reads as it always did. The mirror of the up side.
    return absoluteYear(cfg, era.start - 1) - abs + base;
  }
  return abs - absoluteYear(cfg, era.start) + base;
}

// ---- The year's day sequence (months + intercalary interleave) ----

interface DaySlot {
  kind: 'month' | 'intercalary';
  month?: number;     // 1-based, kind 'month'
  day?: number;       // 1-based within month
  intercalary?: CalendarIntercalary;
}

/** The slots of absolute year y, in step order. O(config). */
function yearSlots(cfg: CalendarConfig, y: number): DaySlot[] {
  const months = cfg.bundles?.months;
  if (!months) return [];
  const inter = cfg.intercalary ?? [];
  const active = (ic: CalendarIntercalary): boolean => intercalaryInYear(cfg, ic, y);
  const slots: DaySlot[] = [];
  const push = (afterMonth: number): void => {
    for (const ic of inter) if (ic.after_month === afterMonth && active(ic)) slots.push({ kind: 'intercalary', intercalary: ic });
  };
  push(0);
  for (let m = 1; m <= months.names.length; m++) {
    for (let d = 1; d <= months.lengths[m - 1]; d++) slots.push({ kind: 'month', month: m, day: d });
    push(m);
  }
  return slots;
}

interface YearRun {
  start: number;
  length: number;
  month: number;            // 0 for an intercalary day
  slot: DaySlot | null;     // the intercalary day's slot; null for a month's run of days
}

/**
 * yearSlots as runs: each intercalary day one run, each month one run of its days, so finding a slot is
 * arithmetic and a long month costs nothing. Null where a month's length is not an integer (or names and
 * lengths are not arrays, or fewer lengths than names): the list is built for those, so an odd input
 * answers as it did.
 */
function yearRuns(cfg: CalendarConfig, y: number): YearRun[] | null {
  const months = cfg.bundles?.months;
  if (!months) return [];
  const { names, lengths } = months;
  if (!Array.isArray(names) || !Array.isArray(lengths) || lengths.length < names.length) return null;
  for (let m = 0; m < names.length; m++) if (!Number.isInteger(lengths[m])) return null;
  const inter = cfg.intercalary ?? [];
  const runs: YearRun[] = [];
  let at = 0;
  const push = (afterMonth: number): void => {
    for (const ic of inter) {
      if (ic.after_month === afterMonth && intercalaryInYear(cfg, ic, y)) {
        runs.push({ start: at, length: 1, month: 0, slot: { kind: 'intercalary', intercalary: ic } });
        at += 1;
      }
    }
  };
  push(0);
  for (let m = 1; m <= names.length; m++) {
    const days = lengths[m - 1];
    if (days > 0) {
      runs.push({ start: at, length: days, month: m, slot: null });
      at += days;
    }
    push(m);
  }
  return runs;
}

/** One year's slots, in yearSlots' order, asked the four questions its callers ask. */
class YearLayout {
  private readonly runs: YearRun[] | null;
  private readonly list: DaySlot[] | null;
  readonly total: number;

  constructor(cfg: CalendarConfig, y: number) {
    this.runs = yearRuns(cfg, y);
    this.list = this.runs === null ? yearSlots(cfg, y) : null;
    const last = this.runs?.[this.runs.length - 1];
    this.total = this.list !== null ? this.list.length : last ? last.start + last.length : 0;
  }

  /** slots[i]: undefined unless i is a whole index inside the year. */
  at(i: number): DaySlot | undefined {
    if (this.list !== null) return this.list[i];
    if (!(Number.isInteger(i) && i >= 0 && i < this.total)) return undefined;
    const runs = this.runs as YearRun[];
    let lo = 0;
    let hi = runs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (runs[mid].start <= i) lo = mid; else hi = mid - 1;
    }
    const r = runs[lo];
    return r.slot ?? { kind: 'month', month: r.month, day: i - r.start + 1 };
  }

  /** The intercalary days out of the week at the indexes 0, 1, ... below offset; reading past the year's last
   * slot throws, as the loop it replaces did. */
  skippedBefore(offset: number): number {
    let n = 0;
    if (this.list !== null) {
      for (let i = 0; i < offset; i++) {
        const s = this.list[i];
        if (s.kind === 'intercalary' && s.intercalary?.in_week === false) n += 1;
      }
      return n;
    }
    if (!(offset > 0)) return n; // the loop never runs: zero, a negative or NaN
    if (offset > this.total) throw new TypeError("Cannot read properties of undefined (reading 'kind')");
    for (const r of this.runs as YearRun[]) {
      if (r.start >= offset) break;
      if (r.slot !== null && r.slot.intercalary?.in_week === false) n += 1;
    }
    return n;
  }

  indexOfIntercalary(intercalary: CalendarIntercalary): number {
    if (this.list !== null) return this.list.findIndex((s) => s.kind === 'intercalary' && s.intercalary === intercalary);
    const r = (this.runs as YearRun[]).find((x) => x.slot !== null && x.slot.intercalary === intercalary);
    return r ? r.start : -1;
  }

  indexOfDay(month: number, day: number): number {
    if (this.list !== null) return this.list.findIndex((s) => s.kind === 'month' && s.month === month && s.day === day);
    const r = (this.runs as YearRun[]).find((x) => x.slot === null && x.month === month);
    if (!r || !Number.isInteger(day) || day < 1 || day > r.length) return -1;
    return r.start + day - 1;
  }
}

// ---- Weekday ----

function skippedWeekDaysPerYear(cfg: CalendarConfig): { base: number; rules: LeapRule[] } {
  const inter = (cfg.intercalary ?? []).filter((i) => i.in_week === false);
  return {
    base: inter.filter((i) => i.every_years == null).length,
    rules: leapRules(cfg, inter),
  };
}

/** Weekday name for a step, or null (no week / nested outside months / skipped intercalary day). */
export function weekdayForStep(cfg: CalendarConfig, step: number, pre?: StepPosition): string | null {
  const week = cfg.bundles?.week;
  if (!week || week.length < 1 || week.names.length !== week.length) return null;
  const pos = pre ?? positionOf(cfg, step);
  if ((week.mode ?? 'free') === 'nested') {
    if (pos.slot?.kind !== 'month') return null;
    return week.names[floorMod((pos.slot.day as number) - 1, week.length)];
  }
  // Free mode: counted steps exclude in_week:false intercalary days. Anchor: counted 0 -> names[0].
  if (pos.slot?.kind === 'intercalary' && pos.slot.intercalary?.in_week === false) return null;
  const skipped = skippedWeekDaysPerYear(cfg);
  const y = pos.absYear;
  let skippedBeforeYear = y * skipped.base;
  for (const r of skipped.rules) skippedBeforeYear += leapYearsBefore(y, r);
  const skippedInYear = pos.slots ? pos.slots.skippedBefore(pos.offset) : 0;
  const counted = step - skippedBeforeYear - skippedInYear;
  return week.names[floorMod(counted, week.length)];
}

// ---- Breakdown + format ----

interface StepPosition {
  absYear: number;
  offset: number;           // steps into the year
  slot: DaySlot | null;     // null when no months
  slots: YearLayout | null;
}

function positionOf(cfg: CalendarConfig, step: number): StepPosition {
  const y = absoluteYear(cfg, step);
  const offset = step - yearStartStep(cfg, y);
  if (!cfg.bundles?.months) return { absYear: y, offset, slot: null, slots: null };
  const slots = new YearLayout(cfg, y);
  return { absYear: y, offset, slot: slots.at(offset) ?? null, slots };
}

/** Past the safe integers' line on either side (NaN is not: it answers as it always did). */
function pastExact(n: number): boolean {
  return Math.abs(n) > SAFE;
}

/** The leap rules' non-zero offsets, as leapRule reads them (version 2 only: version 1 reads no offset). */
function leapOffsets(cfg: CalendarConfig): number[] {
  if (cfg.version !== 2 || !Array.isArray(cfg.intercalary)) return [];
  return cfg.intercalary.filter((ic) => ic.every_years != null && ic.offset).map((ic) => ic.offset as number);
}

/** A date past the exact range, as a plain number: every field null but the step (the profile, serial 149). */
function plainBreakdown(step: number): StepBreakdown {
  return { step, absYear: null, year: null, era: null, month: null, monthName: null, day: null, intercalary: null, weekday: null };
}

export function breakdownStep(cfg: CalendarConfig, step: number): StepBreakdown {
  // A date whose step, year index plus a leap rule's offset, or year in its era is past the exact range is
  // a plain number (the profile, serial 149): never a rounded label, never a throw.
  if (pastExact(step)) return plainBreakdown(step);
  const pos = positionOf(cfg, step);
  if (leapOffsets(cfg).some((o) => pastExact(pos.absYear + o))) return plainBreakdown(step);
  const era = eraForStep(cfg, step);
  const year = displayYear(cfg, step, era);
  if (pastExact(year)) return plainBreakdown(step);
  const months = cfg.bundles?.months;
  const slot = pos.slot;
  return {
    step,
    absYear: pos.absYear,
    year,
    era,
    month: slot?.kind === 'month' ? (slot.month as number) : null,
    monthName: slot?.kind === 'month' && months ? months.names[(slot.month as number) - 1] : null,
    day: slot?.kind === 'month' ? (slot.day as number) : null,
    intercalary: slot?.kind === 'intercalary' ? (slot.intercalary as CalendarIntercalary).name : null,
    weekday: weekdayForStep(cfg, step, pos),
  };
}

const KNOWN_TOKENS = ['day', 'month', 'weekday', 'year', 'era', 'step', 'intercalary'] as const;

const DEFAULT_FORMAT_MONTHS = '{day} {month}, {year} {era}';
const DEFAULT_FORMAT_PLAIN = '{year} {era}';
const DEFAULT_FORMAT_INTERCALARY = '{intercalary}, {year} {era}';

/**
 * Substitute + collapse. KNOWN tokens with no value render empty and adjacent
 * separators collapse; UNKNOWN tokens render literally (visible, never
 * swallowed).
 */
/**
 * Placeholder for a KNOWN token that resolved to nothing, so the collapse pass
 * can find and absorb it along with any separators hugging it.
 *
 * U+E000 is a private-use code point, deliberately NOT a raw NUL. A NUL byte
 * makes ripgrep classify this entire file as BINARY, so every content search
 * over it silently returns no matches — while `--count` still returns a
 * plausible number, which is worse than an obvious failure. 704 lines of
 * calendar logic were invisible to search until this changed. Whatever this
 * sentinel becomes, it must never be NUL.
 */
const EMPTY_KNOWN = '\uE000';

function renderTemplate(template: string, values: Record<string, string | null>): string {
  let out = template.replace(/\{([a-z_]+)\}/g, (whole, token: string) => {
    if (!(KNOWN_TOKENS as readonly string[]).includes(token)) return whole; // unknown: literal
    const v = values[token];
    return v == null || v === '' ? EMPTY_KNOWN : v;
  });
  // Collapse around empty-known markers: absorb adjacent separators/spaces.
  out = collapseEmpty(out).replace(/\s{2,}/g, ' ').trim();
  return trimEdges(out);
}

const isSpace = (ch: string): boolean => /\s/.test(ch);
const isMark = (ch: string): boolean => ch === ',' || ch === ';' || ch === '·';

/**
 * What `/\s*[,;·]?\s*MARKER\s*[,;·]?\s*` with the g flag replaced by one space (MARKER: EMPTY_KNOWN), in one
 * pass: each marker takes the white space, at most one mark and white space before it (back to where the
 * last replacement ended) and the same after it. As a regular expression it took quadratic time on a long
 * run of marks or white space that held no marker.
 */
function collapseEmpty(text: string): string {
  let i = text.indexOf(EMPTY_KNOWN);
  if (i === -1) return text;
  const n = text.length;
  let done = 0;
  let out = '';
  while (i !== -1) {
    let j = i;
    while (j > done && isSpace(text[j - 1])) j--;
    if (j > done && isMark(text[j - 1])) {
      j--;
      while (j > done && isSpace(text[j - 1])) j--;
    }
    let k = i + 1;
    while (k < n && isSpace(text[k])) k++;
    if (k < n && isMark(text[k])) {
      k++;
      while (k < n && isSpace(text[k])) k++;
    }
    out += text.slice(done, j) + ' ';
    done = k;
    i = text.indexOf(EMPTY_KNOWN, done);
  }
  return out + text.slice(done);
}

/** What `/^[\s,;·]+|[\s,;·]+$/g` removed; its second half took quadratic time on a long run of marks. */
function trimEdges(text: string): string {
  let a = 0;
  let b = text.length;
  while (a < b && (isSpace(text[a]) || isMark(text[a]))) a++;
  while (b > a && (isSpace(text[b - 1]) || isMark(text[b - 1]))) b--;
  return text.slice(a, b);
}

/** Format a step. Total: every integer formats to a string under every readable config. */
export function formatStep(cfg: CalendarConfig, step: number): string {
  const b = breakdownStep(cfg, step);
  if (b.absYear === null || b.year === null) return String(step); // past the exact range: the plain number
  const values: Record<string, string | null> = {
    day: b.day != null ? String(b.day) : null,
    month: b.monthName,
    weekday: b.weekday,
    year: String(b.year),
    era: b.era ? (eraAbbrev(b.era) ?? b.era.name) : null,
    step: String(step),
    intercalary: b.intercalary,
  };
  // A template that is not a string is ignored and the default prints (the profile: a reader
  // may ignore the format templates, serial 89; renderTemplate threw on one).
  const template = b.intercalary != null
    ? (typeof cfg.format_intercalary === 'string' ? cfg.format_intercalary : DEFAULT_FORMAT_INTERCALARY)
    : (typeof cfg.format === 'string' ? cfg.format : (cfg.bundles?.months ? DEFAULT_FORMAT_MONTHS : DEFAULT_FORMAT_PLAIN));
  return renderTemplate(template, values);
}

/**
 * Compact year-level label: "{year} {era-abbrev}" — the axis-tick wording when
 * zoomed wide (full formatStep at tick density would be a wall of month names).
 * Outside every era: the absolute year index alone.
 */
export function formatYearLabel(cfg: CalendarConfig, step: number): string {
  // Past the exact range, the plain number, as formatStep prints it.
  if (pastExact(step)) return String(step);
  const offsets = leapOffsets(cfg);
  if (offsets.length > 0) {
    const y = absoluteYear(cfg, step);
    if (offsets.some((o) => pastExact(y + o))) return String(step);
  }
  const era = eraForStep(cfg, step);
  const year = displayYear(cfg, step, era);
  if (pastExact(year)) return String(step);
  const eraLabel = era ? (eraAbbrev(era) ?? era.name) : '';
  return eraLabel ? `${year} ${eraLabel}` : String(year);
}

/**
 * The base year length in steps (leap days excluded), or null when the
 * calendar has no year structure above the step. Consumers use it as a
 * zoom threshold (ticks tighter than a year → full dates, else year labels).
 */
export function approxYearLength(cfg: CalendarConfig): number | null {
  if (cfg.bundles?.months) {
    return cfg.bundles.months.lengths.reduce((a, b) => a + b, 0)
      + (cfg.intercalary ?? []).filter(i => i.every_years == null).length;
  }
  return cfg.bundles?.year?.steps ?? null;
}

/**
 * A duration in steps, spoken: "19 years" when the calendar has year
 * structure and the span reaches it, else "12 days" in the step word. Uses
 * the BASE year length (leap days are noise at duration granularity); one
 * decimal below 10 years, whole above. Pure.
 */
export function formatDuration(cfg: CalendarConfig, steps: number): string {
  const n = Math.abs(steps);
  // A step_name that is not a string reads as absent (the profile's rule for an optional key of the wrong kind).
  const stepName: unknown = cfg.step_name;
  const unit = ((typeof stepName === 'string' ? stepName : null) ?? cfg.grain ?? 'step').trim() || 'step';
  const plural = (word: string, v: number): string => (v === 1 ? word : `${word}s`);
  const yearLen = cfg.bundles?.months
    ? cfg.bundles.months.lengths.reduce((a, b) => a + b, 0)
      + (cfg.intercalary ?? []).filter(i => i.every_years == null).length
    : cfg.bundles?.year?.steps ?? (unit.toLowerCase() === 'year' ? 1 : null);
  if (yearLen != null && yearLen > 1 && n >= yearLen) {
    const years = n / yearLen;
    const rounded = years >= 10 ? Math.round(years) : Math.round(years * 10) / 10;
    return `${rounded} ${plural('year', rounded)}`;
  }
  // A whole count is shown as it is: n * 100 is not exact past 2^53 / 100, and 9007199254740990 came back a day short.
  const shown = Number.isInteger(n) ? n : Math.round(n * 100) / 100;
  return `${shown} ${plural(unit, shown)}`;
}

/**
 * The first step of each month in absolute year y, in order. O(config) — walks
 * month lengths + intercalary placement, never the year's days. Empty when the
 * calendar has no months.
 */
export function monthStartSteps(cfg: CalendarConfig, y: number): { month: number; name: string; step: number }[] {
  const months = cfg.bundles?.months;
  if (!months) return [];
  const inter = cfg.intercalary ?? [];
  const active = (ic: CalendarIntercalary): boolean => intercalaryInYear(cfg, ic, y);
  const out: { month: number; name: string; step: number }[] = [];
  let offset = inter.filter((i) => i.after_month === 0 && active(i)).length;
  const start = yearStartStep(cfg, y);
  for (let m = 1; m <= months.names.length; m++) {
    out.push({ month: m, name: months.names[m - 1], step: start + offset });
    offset += months.lengths[m - 1] + inter.filter((i) => i.after_month === m && active(i)).length;
  }
  return out;
}

/**
 * Mid-rung label for dense axis ticks: "11 Greening 454" — day, month, display
 * year, NO era word (the era bands carry the era; a label wall repeating "FT"
 * is noise). Intercalary steps read "Hearthmoot 454". Monthless calendars fall
 * back to the year label.
 */
export function formatMidLabel(cfg: CalendarConfig, step: number): string {
  const b = breakdownStep(cfg, step);
  if (b.intercalary != null) return `${b.intercalary} ${b.year}`;
  if (b.monthName != null && b.day != null) return `${b.day} ${b.monthName} ${b.year}`;
  return formatYearLabel(cfg, step);
}

// ---- Parse ----

export interface ParseOptions {
  /** The world's now (used to default a missing year, per contract rule 9). */
  now?: number | null;
}

/** Every key `ParseOptions` declares; parseDate refuses any other by name (`{ Now: 12 }` would parse as if no now were set). */
const PARSE_OPTION_KEYS: readonly (keyof ParseOptions)[] = ['now'];

interface EraMatch { era: CalendarEra; }

/** An era's `abbrev` when it is a string; any other kind is ignored, so `{era}` prints the name (ruled 2026-11-27). */
function eraAbbrev(era: CalendarEra): string | undefined {
  const a: unknown = era.abbrev;
  return typeof a === 'string' ? a : undefined;
}

function findEra(cfg: CalendarConfig, word: string): EraMatch | null {
  const lower = word.toLowerCase();
  for (const era of cfg.eras ?? []) {
    const abbrev = eraAbbrev(era);
    if (abbrev && abbrev.toLowerCase() === lower) return { era };
    if (era.name.toLowerCase() === lower) return { era };
  }
  return null;
}

/** Absolute year for an era-local display year (inverse of displayYear). */
export function absYearForEraYear(cfg: CalendarConfig, era: CalendarEra, Y: number): number {
  if (era.restart === false) return Y;
  const base = era.year_base ?? 1;
  // Down: the mirror of displayYear's count from the year holding the step before the pivot
  // (4.42.3; with a mid-year pivot the old absoluteYear(start) - (Y - base + 1) read one year early).
  if ((era.direction ?? 'up') === 'down') return absoluteYear(cfg, era.start - 1) - (Y - base);
  return absoluteYear(cfg, era.start) + (Y - base);
}

/** Preferred era when the input names none: the era holding the now, else the latest-started open era, else the latest-started. */
function defaultEra(cfg: CalendarConfig, now: number | null | undefined): CalendarEra | null {
  const eras = cfg.eras ?? [];
  if (eras.length === 0) return null;
  if (now != null) {
    const holder = eraForStep(cfg, now);
    if (holder) return holder;
  }
  const open = eras.filter((e) => !e.closed);
  const pool = open.length > 0 ? open : eras;
  return [...pool].sort((a, b) => b.start - a.start)[0];
}

/**
 * Parse a written date to a step.
 *
 * Accepted shapes (calendar words case-insensitive):
 *   "-454" / "454"                      -> the raw stored step, always
 *   "454 AE" / "Year 12 FT"             -> year (+ era)
 *   "Frostwane 454" / "12 Frostwane 454" (+ era)
 *   "Shieldmeet 1372" (+ era)           -> intercalary day
 *   "Frostwane 12" (no year)            -> resolved against the now's year
 *   "Moonday, 12 Frostwane 454"         -> a weekday beside a whole date: refused when it
 *                                          is not that date's own, and naming no date alone
 * Partial dates snap to the period's first step. Missing year with no now =
 * error (never guess). p(f(n)) == n is NOT promised; f(p(f(n))) == f(n) is.
 */
export function parseDate(cfg: CalendarConfig, input: string, opts: ParseOptions = {}): ParseResult | ParseError {
  // A TypeError, not a ParseError: a misspelt `now` is the caller's bug, not the input's.
  refuseUnknownOptions('parseDate', opts, PARSE_OPTION_KEYS);
  const raw = input.trim();
  if (raw === '') return { error: 'empty date' };

  // Bare number = the raw stored step, always (contract rule 9).
  if (/^-?\d+$/.test(raw)) return { step: parseInt(raw, 10) };

  // Normalize input AND candidate keys identically (case-insensitive matching,
  // punctuation-tolerant: "S.R." must match "s r", "B.G." must match "b g").
  const normalize = (s: string): string =>
    ` ${s.toLowerCase().replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()} `;

  const months = cfg.bundles?.months;
  const inter = cfg.intercalary ?? [];

  let era: CalendarEra | null = null;
  let monthIndex: number | null = null;
  let intercalary: CalendarIntercalary | null = null;
  // Eat NAMES from the normalized string BEFORE extracting numbers — some
  // calendar names legitimately contain digits ("2 Yule").
  let rest = normalize(raw).replace(/ year /g, ' ');

  const eat = (name: string): boolean => {
    const needle = normalize(name);
    if (rest.includes(needle)) { rest = rest.replace(needle, ' '); return true; }
    return false;
  };

  // Eras first (longest names first so "After Empire" beats "Empire").
  const eraCandidates = [...(cfg.eras ?? [])]
    .flatMap((e) => { const a = eraAbbrev(e); return [{ key: e.name, e }, ...(a ? [{ key: a, e }] : [])]; })
    .sort((a, b) => b.key.length - a.key.length);
  for (const c of eraCandidates) if (eat(c.key)) { era = c.e; break; }

  const interCandidates = [...inter].sort((a, b) => b.name.length - a.name.length);
  for (const c of interCandidates) if (eat(c.name)) { intercalary = c; break; }

  if (!intercalary && months) {
    for (let m = 1; m <= months.names.length; m++) {
      if (eat(months.names[m - 1])) { monthIndex = m; break; }
    }
  }

  // A weekday name last, longest first, and only from a calendar that prints one (as many names as
  // the week's length): a word that is a month's and a weekday's reads as the month, and a name that
  // reads as a number is never tried. It names no date alone; the date must be whole without it, and
  // a weekday that is not that date's own is refused (`checked` below), never guessed past.
  let weekday: string | null = null;
  const week = cfg.bundles?.week;
  if (week && week.length >= 1 && Array.isArray(week.names) && week.names.length === week.length) {
    const dayNames = week.names
      .filter((n) => typeof n === 'string' && normalize(n).trim() !== '' && !/^-?\d+$/.test(normalize(n).trim()))
      .sort((a, b) => b.length - a.length);
    for (const n of dayNames) if (eat(n)) { weekday = n; break; }
  }
  const checked = (r: ParseResult | ParseError): ParseResult | ParseError => {
    if (weekday == null || isParseError(r)) return r;
    const own = weekdayForStep(cfg, r.step);
    if (own === weekday) return r;
    return { error: own == null ? `that date has no weekday, not ${weekday}` : `that date falls on ${own}, not ${weekday}` };
  };

  // What remains must be numbers only.
  const numbers: number[] = [];
  for (const p of rest.trim().split(/\s+/).filter(Boolean)) {
    if (/^-?\d+$/.test(p)) numbers.push(parseInt(p, 10));
    else return { error: `unrecognized: "${p}"` };
  }

  // Distribute numbers: with a month, [day?, year?]; with an intercalary, [year?]; else [year].
  let day: number | null = null;
  let year: number | null = null;
  if (monthIndex != null) {
    if (numbers.length === 2) {
      // Day-first and day-second both occur ("12 Frostwane 454" / "Frostwane 12, 454"):
      // the day is the one that fits the month; ties resolve day-first.
      const len = months ? months.lengths[monthIndex - 1] : 0;
      const [a, b] = numbers;
      if (a >= 1 && a <= len) { day = a; year = b; }
      else if (b >= 1 && b <= len) { day = b; year = a; }
      else return { error: `no day in ${months?.names[monthIndex - 1]} matches ${a}/${b}` };
    } else if (numbers.length === 1) {
      const len = months ? months.lengths[monthIndex - 1] : 0;
      const n = numbers[0];
      // One number beside a month: a plausible day resolves against the now's
      // year; otherwise it is the year (snap to the month's first day).
      if (n >= 1 && n <= len) { day = n; year = null; } else { year = n; }
    } else if (numbers.length !== 0) {
      return { error: 'too many numbers' };
    }
  } else if (intercalary != null) {
    if (numbers.length > 1) return { error: 'too many numbers' };
    year = numbers[0] ?? null;
  } else {
    if (numbers.length !== 1) return { error: 'expected a year' };
    year = numbers[0];
  }

  // Resolve to a step for a given absolute year.
  const resolveInYear = (abs: number): ParseResult | ParseError => {
    const start = yearStartStep(cfg, abs);
    if (monthIndex == null && intercalary == null) return { step: start };
    const slots = new YearLayout(cfg, abs);
    if (intercalary != null) {
      const idx = slots.indexOfIntercalary(intercalary);
      if (idx === -1) return { error: `${intercalary.name} does not occur in that year` };
      return { step: start + idx };
    }
    const idx = slots.indexOfDay(monthIndex as number, day ?? 1);
    if (idx === -1) return { error: 'that day does not exist in that month' };
    return { step: start + idx };
  };

  if (year == null) {
    if (opts.now == null) return { error: 'add a year (the world clock has no now set)' };
    return checked(resolveInYear(absoluteYear(cfg, opts.now)));
  }

  const target = era ?? defaultEra(cfg, opts.now);
  if (!target) return checked(resolveInYear(year));

  // Era arithmetic first; if the resulting step falls OUTSIDE the era's own
  // domain (e.g. "S.R. -10" — format shows absolute years outside era
  // domains, often under a literal era word in the template), fall back to
  // the absolute-year reading so format(parse(format(n))) stays stable.
  const viaEra = resolveInYear(absYearForEraYear(cfg, target, year));
  if (isParseError(viaEra)) return viaEra;
  if (eraForStep(cfg, viaEra.step) === target) return checked(viaEra);
  const viaAbs = resolveInYear(year);
  // A typed era names the date's era: an absolute reading that lands in an era
  // is a date the input never named ("10 Thaw, 1 BG" read as "10 Thaw, 2 AG"
  // when year 1 BG holds only 1 to 5 Frost). Refused; the fallback stays for a
  // step in no era, where format prints the absolute year (4.42.4).
  if (era && !isParseError(viaAbs) && eraForStep(cfg, viaAbs.step) !== null) {
    return { error: `not a date in ${era.name}` };
  }
  return checked(viaAbs);
}

export function isParseError(r: ParseResult | ParseError): r is ParseError {
  return (r as ParseError).error !== undefined;
}
