// Ported in 4.20.0 from Atlas's tests/unit/calendar.test.ts (TypeScript's transpiler, vitest -> ./expect.mjs);
// the kernel is the SDK's since then and Atlas runs its own copy of these tests against it. Ported from Atlas 02d6a6d. Edit here freely.
/**
 * Calendar kernel contract tests — every rule in the gated contract
 * (Notes/2026-07-14-calendar-design-final.md §5) plus the materials fixtures.
 *
 * Fixtures: Kirrowmoss (irregular months, 3 eras incl. closed, free 6-day
 * week), Vessach (year-grain, era gap), Dune B.G./A.G. (down-era astride 0),
 * Harptos (intercalary festivals + Shieldmeet leap + nested tendays), Shire
 * (the weekday lock via per-day in_week).
 */
import { describe, it, expect } from './expect.mjs';
import { floorDiv, floorMod, isLeapYear, yearStartStep, yearLength, absoluteYear, eraForStep, breakdownStep, formatStep, parseDate, isParseError, validateCalendarConfig, readCalendarConfig, weekdayForStep, formatYearLabel, formatDuration, approxYearLength, } from '../dist/index.js';
// ---- Fixtures ----
const KIRROWMOSS = {
    version: 1,
    grain: 'day',
    eras: [
        { name: 'Kingsreckoning', abbrev: 'KR', start: -131400, end: -3600, restart: true, closed: true },
        { name: 'Occupation Count', abbrev: 'OC', start: -3600, restart: true, closed: true },
        { name: 'Freehold Tally', abbrev: 'FT', start: 0, restart: true },
    ],
    bundles: {
        months: {
            names: ['Sowmarch', 'Thistlewane', 'Greening', 'Suncrest', 'Longhay', 'Ashfall',
                'Rootdeep', 'Frostwake', 'Bellmoot', 'Hearthtide', 'Graytide', 'Coldmark'],
            lengths: [30, 28, 32, 30, 31, 29, 30, 28, 32, 30, 29, 31], // sums to 360
        },
        week: { length: 6, names: ['Ondel', 'Tresk', 'Mireth', 'Aldun', 'Volk', 'Hearth'], mode: 'free' },
    },
    format: '{day} {month}, Year {year} {era}',
};
const VESSACH = {
    version: 1,
    grain: 'year',
    eras: [
        // Explicit end creates the REAL interior gap (the disputed Second Age).
        { name: 'First Age', abbrev: 'FA', start: -20000, end: -10000, restart: true, year_base: 0 },
        { name: 'Third Age', abbrev: 'TA', start: 0, restart: true, year_base: 0 },
    ],
    format: '{year} {era}',
};
const DUNE = {
    version: 1,
    grain: 'year',
    eras: [
        { name: 'Before Guild', abbrev: 'B.G.', start: 0, direction: 'down', restart: true },
        { name: 'After Guild', abbrev: 'A.G.', start: 0, restart: true, year_base: 0 },
    ],
    format: '{year} {era}',
};
const HARPTOS = {
    version: 1,
    grain: 'day',
    eras: [{ name: 'Dalereckoning', abbrev: 'DR', start: 0, restart: true, year_base: 0 }],
    bundles: {
        months: {
            names: ['Hammer', 'Alturiak', 'Ches', 'Tarsakh', 'Mirtul', 'Kythorn',
                'Flamerule', 'Eleasis', 'Eleint', 'Marpenoth', 'Uktar', 'Nightal'],
            lengths: [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        },
        week: { length: 10, names: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'], mode: 'nested' },
    },
    intercalary: [
        { name: 'Midwinter', after_month: 1 },
        { name: 'Greengrass', after_month: 3 },
        { name: 'Midsummer', after_month: 7 },
        { name: 'Shieldmeet', after_month: 7, every_years: 4 },
        { name: 'Highharvestide', after_month: 9 },
        { name: 'Feast of the Moon', after_month: 11 },
    ],
    format: '{day} {month}, {year} {era}',
    format_intercalary: '{intercalary}, {year} {era}',
};
const SHIRE = {
    version: 1,
    grain: 'day',
    eras: [{ name: 'Shire Reckoning', abbrev: 'S.R.', start: 0, restart: true }],
    bundles: {
        months: {
            names: ['Afteryule', 'Solmath', 'Rethe', 'Astron', 'Thrimidge', 'Forelithe',
                'Afterlithe', 'Wedmath', 'Halimath', 'Winterfilth', 'Blotmath', 'Foreyule'],
            lengths: [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        },
        week: { length: 7, names: ['Sterday', 'Sunday', 'Monday', 'Trewsday', 'Hevensday', 'Mersday', 'Highday'], mode: 'free' },
    },
    intercalary: [
        { name: '2 Yule', after_month: 0 }, // first day of the year
        { name: '1 Lithe', after_month: 6 },
        { name: "Mid-year's Day", after_month: 6, in_week: false }, // the lock: out of the week
        { name: 'Overlithe', after_month: 6, every_years: 4, in_week: false },
        { name: '2 Lithe', after_month: 6 },
        { name: '1 Yule', after_month: 12 }, // last day of the year
    ],
    format: '{day} {month}, S.R. {year}',
    format_intercalary: '{intercalary}, S.R. {year}',
};
// Minimal: eras + format on a year-grain world must feel complete.
const MINIMAL = {
    version: 1,
    grain: 'year',
    eras: [{ name: 'Third Age', abbrev: 'TA', start: 0, restart: true, year_base: 0 }],
    format: '{year} {era}',
};
// ---- Euclidean division (contract rule 1: floor, never truncation) ----
describe('floor division', () => {
    it('floors toward negative infinity', () => {
        expect(floorDiv(-400, 360)).toBe(-2);
        expect(floorDiv(400, 360)).toBe(1);
        expect(floorDiv(-360, 360)).toBe(-1);
    });
    it('floorMod stays periodic for negatives (the leap rule depends on it)', () => {
        expect(floorMod(-1, 4)).toBe(3);
        expect(floorMod(-4, 4)).toBe(0);
        expect(floorMod(-8, 4)).toBe(0);
    });
});
// ---- Absolute year index (rule 1: zero-based, step 0 opens year 0) ----
describe('absolute year index', () => {
    it('is zero-based with Euclidean floor', () => {
        expect(absoluteYear(KIRROWMOSS, 0)).toBe(0);
        expect(absoluteYear(KIRROWMOSS, 359)).toBe(0);
        expect(absoluteYear(KIRROWMOSS, 360)).toBe(1);
        expect(absoluteYear(KIRROWMOSS, -1)).toBe(-1);
        expect(absoluteYear(KIRROWMOSS, -360)).toBe(-1);
        expect(absoluteYear(KIRROWMOSS, -361)).toBe(-2);
    });
    it('year-grain: the step IS the year', () => {
        expect(absoluteYear(DUNE, 10191)).toBe(10191);
        expect(absoluteYear(DUNE, -108)).toBe(-108);
    });
});
// ---- Leap arithmetic (rule 6 + astride year 0) ----
describe('leap years', () => {
    it('fires on floorMod(absYear, N) === 0, including negatives and year 0', () => {
        expect(isLeapYear(0, 4)).toBe(true);
        expect(isLeapYear(4, 4)).toBe(true);
        expect(isLeapYear(-4, 4)).toBe(true);
        expect(isLeapYear(-1, 4)).toBe(false);
        expect(isLeapYear(3, 4)).toBe(false);
    });
    it('year lengths and starts account for leap days astride year 0', () => {
        // Harptos: 360 month days + 5 fixed festivals = 365; Shieldmeet years 366.
        expect(yearLength(HARPTOS, 0)).toBe(366);
        expect(yearLength(HARPTOS, 1)).toBe(365);
        expect(yearLength(HARPTOS, 4)).toBe(366);
        expect(yearLength(HARPTOS, -4)).toBe(366);
        // yearStart(0) is 0 by construction; year 1 starts after leap year 0.
        expect(yearStartStep(HARPTOS, 0)).toBe(0);
        expect(yearStartStep(HARPTOS, 1)).toBe(366);
        expect(yearStartStep(HARPTOS, 2)).toBe(731);
        // Negative side: year -1 (365) and year -4 (leap, 366).
        expect(yearStartStep(HARPTOS, -1)).toBe(-365);
        expect(yearStartStep(HARPTOS, -4)).toBe(-365 * 3 - 366);
        // Consistency: absoluteYear inverts yearStartStep everywhere.
        for (const y of [-5, -4, -1, 0, 1, 3, 4, 100]) {
            expect(absoluteYear(HARPTOS, yearStartStep(HARPTOS, y))).toBe(y);
            expect(absoluteYear(HARPTOS, yearStartStep(HARPTOS, y + 1) - 1)).toBe(y);
        }
    });
});
// ---- Era domains, gaps, down-eras (rules 3 + 4) ----
describe('eras', () => {
    it('selects by domain: [start, end ?? next start)', () => {
        expect(eraForStep(KIRROWMOSS, 0)?.abbrev).toBe('FT'); // boundary: latest start wins
        expect(eraForStep(KIRROWMOSS, -1)?.abbrev).toBe('OC');
        expect(eraForStep(KIRROWMOSS, -3600)?.abbrev).toBe('OC');
        expect(eraForStep(KIRROWMOSS, -3601)?.abbrev).toBe('KR');
    });
    it('an explicit end creates a REAL interior gap (Vessach Second Age)', () => {
        expect(eraForStep(VESSACH, -20000)?.abbrev).toBe('FA');
        expect(eraForStep(VESSACH, -10001)?.abbrev).toBe('FA');
        expect(eraForStep(VESSACH, -10000)).toBe(null); // the gap
        expect(eraForStep(VESSACH, -5000)).toBe(null);
        expect(eraForStep(VESSACH, 0)?.abbrev).toBe('TA');
    });
    it('gap and pre-era formatting: {era} empty, {year} = absolute year', () => {
        expect(formatStep(VESSACH, -5000)).toBe('-5000');
        expect(formatStep(VESSACH, -30000)).toBe('-30000'); // before the first era
    });
    it('down-era: start is the pivot (exclusive); the up-era owns the shared step', () => {
        expect(eraForStep(DUNE, 0)?.abbrev).toBe('A.G.');
        expect(eraForStep(DUNE, -1)?.abbrev).toBe('B.G.');
    });
    it('down-era year formula: step -1 is "1 B.G." (no year zero on the down side)', () => {
        expect(formatStep(DUNE, -1)).toBe('1 B.G.');
        expect(formatStep(DUNE, -108)).toBe('108 B.G.');
        expect(formatStep(DUNE, 0)).toBe('0 A.G.');
        expect(formatStep(DUNE, 10191)).toBe('10191 A.G.');
    });
    it('year_base picks 0- or 1-based numbering per era (the fixture conflict)', () => {
        // Kirrowmoss: 1-based (default). Step 0 = Year 1 FT.
        expect(formatStep(KIRROWMOSS, 0)).toBe('1 Sowmarch, Year 1 FT');
        // Vessach: 0-based. Step 0 = 0 TA; step 1204 = 1204 TA; step -19912 = 88 FA.
        expect(formatStep(VESSACH, 0)).toBe('0 TA');
        expect(formatStep(VESSACH, 1204)).toBe('1204 TA');
        expect(formatStep(VESSACH, -19912)).toBe('88 FA');
    });
    it('restart:false shows the absolute year index under the era label', () => {
        const cfg = {
            version: 1, grain: 'year',
            eras: [{ name: 'Common Era', abbrev: 'CE', start: -500, restart: false }],
            format: '{year} {era}',
        };
        expect(formatStep(cfg, 454)).toBe('454 CE');
        expect(formatStep(cfg, -100)).toBe('-100 CE');
    });
});
// ---- The gate-verified Kirrowmoss vector + round trips ----
describe('Kirrowmoss (irregular months, free week)', () => {
    it('the gate-verified vector: step 7603 = 14 Thistlewane, Year 22 FT', () => {
        // 21 complete years × 360 + Sowmarch 30 + day-offset 13.
        expect(formatStep(KIRROWMOSS, 7603)).toBe('14 Thistlewane, Year 22 FT');
        const r = parseDate(KIRROWMOSS, '14 Thistlewane, Year 22 FT');
        expect(isParseError(r)).toBe(false);
        if (!isParseError(r))
            expect(r.step).toBe(7603);
    });
    it('irregular month boundaries land correctly', () => {
        const b = breakdownStep(KIRROWMOSS, 30); // day after 30-day Sowmarch
        expect(b.monthName).toBe('Thistlewane');
        expect(b.day).toBe(1);
        const c = breakdownStep(KIRROWMOSS, 30 + 28); // Thistlewane has 28
        expect(c.monthName).toBe('Greening');
        expect(c.day).toBe(1);
    });
    it('free week anchors at step 0 and runs across month boundaries', () => {
        expect(weekdayForStep(KIRROWMOSS, 0)).toBe('Ondel');
        expect(weekdayForStep(KIRROWMOSS, 5)).toBe('Hearth');
        expect(weekdayForStep(KIRROWMOSS, 6)).toBe('Ondel');
        expect(weekdayForStep(KIRROWMOSS, 30)).toBe('Ondel'); // 30 mod 6 = 0: crosses months without reset
        expect(weekdayForStep(KIRROWMOSS, -1)).toBe('Hearth'); // negative steps stay periodic
    });
});
// ---- Intercalary days (rule 8 + the three-lens convergent blocker) ----
describe('Harptos (intercalary + leap + nested tendays)', () => {
    it('festival days render through format_intercalary by name', () => {
        // Year 0 (leap): Hammer 30 days, then Midwinter at offset 30.
        expect(formatStep(HARPTOS, 30)).toBe('Midwinter, 0 DR');
        const b = breakdownStep(HARPTOS, 30);
        expect(b.intercalary).toBe('Midwinter');
        expect(b.month).toBe(null);
        expect(b.day).toBe(null);
    });
    it('Shieldmeet exists only in leap years, right after Midsummer', () => {
        // Offset of Midsummer in any year: 7 months × 30 + Midwinter + Greengrass = 212.
        const y1372 = yearStartStep(HARPTOS, 1372); // 1372 mod 4 = 0: leap
        expect(formatStep(HARPTOS, y1372 + 212)).toBe('Midsummer, 1372 DR');
        expect(formatStep(HARPTOS, y1372 + 213)).toBe('Shieldmeet, 1372 DR');
        const y1373 = yearStartStep(HARPTOS, 1373); // not leap: no Shieldmeet
        expect(formatStep(HARPTOS, y1373 + 213)).toBe('1 Eleasis, 1373 DR');
    });
    it('parses an intercalary date, and rejects it in a non-leap year', () => {
        const ok = parseDate(HARPTOS, 'Shieldmeet 1372');
        expect(isParseError(ok)).toBe(false);
        if (!isParseError(ok))
            expect(formatStep(HARPTOS, ok.step)).toBe('Shieldmeet, 1372 DR');
        const bad = parseDate(HARPTOS, 'Shieldmeet 1373');
        expect(isParseError(bad)).toBe(true);
    });
    it('nested tendays: weekday from day-of-month; intercalary days have none', () => {
        expect(weekdayForStep(HARPTOS, 0)).toBe('1st'); // 1 Hammer
        expect(weekdayForStep(HARPTOS, 9)).toBe('10th');
        expect(weekdayForStep(HARPTOS, 10)).toBe('1st'); // tenday resets
        expect(weekdayForStep(HARPTOS, 30)).toBe(null); // Midwinter: no tenday slot
    });
});
// ---- The Shire weekday lock (rule 7: per-day in_week) ----
describe('Shire Reckoning (the weekday lock)', () => {
    it('counts 364 week-days per year: every date keeps its weekday across years, leap or not', () => {
        // 360 month days + 2 Yule + 1&2 Lithe (in week) = 364 = 52 × 7;
        // Mid-year's Day + Overlithe are out of the week.
        const dateWeekday = (year, month, day) => {
            const r = parseDate(SHIRE, `${day} ${month} ${year}`);
            if (isParseError(r))
                throw new Error(r.error);
            return weekdayForStep(SHIRE, r.step);
        };
        const w1 = dateWeekday(1, 'Afteryule', 1);
        for (const y of [2, 3, 4, 5, 9, 100, 1401]) { // 4, 100: leap years included
            expect(dateWeekday(y, 'Afteryule', 1)).toBe(w1);
        }
        const mid = dateWeekday(1, 'Halimath', 22); // Bilbo's birthday
        for (const y of [2, 4, 5, 1401]) {
            expect(dateWeekday(y, 'Halimath', 22)).toBe(mid);
        }
    });
    it('the out-of-week days themselves carry no weekday', () => {
        const r = parseDate(SHIRE, "Mid-year's Day 1401");
        expect(isParseError(r)).toBe(false);
        if (!isParseError(r))
            expect(weekdayForStep(SHIRE, r.step)).toBe(null);
    });
    it('in-week intercalary days DO carry weekdays (2 Yule opens the year)', () => {
        const r = parseDate(SHIRE, '2 Yule 1401');
        expect(isParseError(r)).toBe(false);
        if (!isParseError(r))
            expect(weekdayForStep(SHIRE, r.step)).not.toBe(null);
    });
});
// ---- Format token rules (rule 8) ----
describe('format tokens', () => {
    it('unknown tokens render literally; known-inapplicable render empty with collapse', () => {
        const cfg = { ...MINIMAL, format: '{day} {month}, {year} {era} {frob}' };
        expect(formatStep(cfg, 454)).toBe('454 TA {frob}');
    });
    it('a monthless calendar with a monthful format collapses cleanly', () => {
        const cfg = { ...MINIMAL, format: '{day} {month}, {year} {era}' };
        expect(formatStep(cfg, 454)).toBe('454 TA');
    });
    it('{step} always exposes the raw integer', () => {
        const cfg = { ...MINIMAL, format: '{year} {era} (step {step})' };
        expect(formatStep(cfg, 454)).toBe('454 TA (step 454)');
    });
    it('defaults exist when format is absent', () => {
        const noFmt = { version: 1, grain: 'year', eras: MINIMAL.eras };
        expect(formatStep(noFmt, 454)).toBe('454 TA');
    });
});
// ---- Parser rules (rule 9) ----
describe('parser', () => {
    it('bare numbers are ALWAYS the raw stored step', () => {
        const r = parseDate(KIRROWMOSS, '454');
        expect(!isParseError(r) && r.step === 454).toBe(true);
        const n = parseDate(KIRROWMOSS, '-480');
        expect(!isParseError(n) && n.step === -480).toBe(true);
    });
    it('matches calendar words case-insensitively', () => {
        const r = parseDate(KIRROWMOSS, '14 thistlewane, year 22 ft');
        expect(!isParseError(r) && r.step === 7603).toBe(true);
    });
    it('partial dates snap to the period start', () => {
        const yearOnly = parseDate(KIRROWMOSS, 'Year 22 FT');
        expect(!isParseError(yearOnly) && yearOnly.step === 21 * 360).toBe(true);
        const monthOnly = parseDate(KIRROWMOSS, 'Thistlewane 22'); // 22 fits as a day -> needs now
        expect(isParseError(monthOnly)).toBe(true); // no now set: never guess
        const monthYear = parseDate(KIRROWMOSS, 'Thistlewane 400'); // 400 can't be a day -> year 400
        expect(!isParseError(monthYear) && formatStep(KIRROWMOSS, monthYear.step) === '1 Thistlewane, Year 400 FT').toBe(true);
    });
    it('a month+day with no year resolves against the year containing the now', () => {
        const r = parseDate(KIRROWMOSS, 'Thistlewane 14', { now: 7900 }); // now inside year 22 FT
        expect(!isParseError(r) && r.step === 7603).toBe(true);
    });
    it('era-less years prefer the era containing the now, else the latest open era', () => {
        // Both KR and OC are closed; FT is the only open era.
        const r = parseDate(KIRROWMOSS, 'Year 12');
        expect(!isParseError(r) && r.step === 11 * 360).toBe(true);
        // With a now inside OC, the OC reading wins.
        const oc = parseDate(KIRROWMOSS, 'Year 2', { now: -3000 });
        expect(!isParseError(oc) && oc.step === -3600 + 360).toBe(true);
    });
    it('down-era years parse back across the pivot', () => {
        const r = parseDate(DUNE, '108 B.G.');
        expect(!isParseError(r) && r.step === -108).toBe(true);
    });
    it('a weekday beside a whole date is read, and one that is not the date\'s own is refused naming both', () => {
        const own = weekdayForStep(KIRROWMOSS, 7603);
        expect(own).toBe('Tresk');
        for (const s of [`${own}, 14 Thistlewane, Year 22 FT`, `${own} 14 Thistlewane Year 22 FT`, `14 Thistlewane, ${own.toUpperCase()}. Year 22 FT`]) {
            expect(parseDate(KIRROWMOSS, s)).toEqual({ step: 7603 });
        }
        expect(parseDate(KIRROWMOSS, 'Ondel, 14 Thistlewane, Year 22 FT')).toEqual({ error: 'that date falls on Tresk, not Ondel' });
        // With no year the date reads in the now's year, and is checked there.
        expect(parseDate(KIRROWMOSS, `${own}, Thistlewane 14`, { now: 7900 })).toEqual({ step: 7603 });
        expect(parseDate(KIRROWMOSS, 'Volk, Thistlewane 14', { now: 7900 })).toEqual({ error: 'that date falls on Tresk, not Volk' });
        // A refusal the date already had comes first.
        expect(parseDate(KIRROWMOSS, `${own}, Thistlewane 14`)).toEqual({ error: 'add a year (the world clock has no now set)' });
    });
    it('a weekday names no date alone, and a day outside the week has none to match', () => {
        expect(isParseError(parseDate(KIRROWMOSS, 'Tresk'))).toBe(true);
        expect(isParseError(parseDate(KIRROWMOSS, 'Tresk FT'))).toBe(true);
        // Harptos' week is nested in the months: Shieldmeet, between them, has no weekday.
        expect(parseDate(HARPTOS, 'Shieldmeet 1372')).toEqual({ step: parseDate(HARPTOS, 'Shieldmeet 1372').step });
        expect(parseDate(HARPTOS, '1st, Shieldmeet 1372')).toEqual({ error: 'that date has no weekday, not 1st' });
        expect(parseDate(HARPTOS, '3rd, 3 Hammer 1372').step).toBe(parseDate(HARPTOS, '3 Hammer 1372').step);
        expect(parseDate(HARPTOS, '3rd Hammer 1372')).toEqual({ error: 'that date falls on 1st, not 3rd' });
    });
    it('weekday names are tried last, never when they read as numbers, and only from a calendar that prints one', () => {
        const months = { names: ['Frost', 'Thaw'], lengths: [10, 10] };
        // A word that is a month's and a weekday's reads as the month.
        const shared = { version: 1, grain: 'day', bundles: { months, week: { length: 2, names: ['Frost', 'Sunday'] } } };
        expect(parseDate(shared, '3 Frost 4')).toEqual({ step: 4 * 20 + 2 });
        // A name that reads as a number is never tried: "1 Frost 4" stays day 1.
        const numeric = { version: 1, grain: 'day', bundles: { months, week: { length: 2, names: ['1', '2'] } } };
        expect(parseDate(numeric, '1 Frost 4')).toEqual({ step: 4 * 20 });
        // Fewer or more names than the week's length print no weekday, and read none.
        for (const names of [['Moonday'], ['Moonday', 'Sunday', 'Starday']]) {
            const ragged = { version: 1, grain: 'day', bundles: { months, week: { length: 2, names } } };
            expect(parseDate(ragged, 'Moonday, 1 Frost 4')).toEqual({ error: 'unrecognized: "moonday"' });
        }
    });
    it('a template with the weekday parses back, every step of three years', () => {
        for (const format of ['{weekday}, {day} {month}, Year {year} {era}', '{weekday} {day} {month} {year} {era}', '{day} {month} {year} {era}, {weekday}']) {
            const cfg = { ...KIRROWMOSS, format };
            for (let n = 7200; n < 7200 + 3 * 360; n++) {
                const p = parseDate(cfg, formatStep(cfg, n));
                if (isParseError(p) || p.step !== n) expect({ n, format, p }).toEqual({ n, format, p: { step: n } });
            }
        }
    });
    it('the stability property: format(parse(format(n))) === format(n)', () => {
        for (const cfg of [KIRROWMOSS, HARPTOS, SHIRE, DUNE, VESSACH]) {
            for (const n of [-3601, -108, -1, 0, 30, 213, 7603, 500596]) {
                const f = formatStep(cfg, n);
                const p = parseDate(cfg, f, { now: 0 });
                if (isParseError(p))
                    throw new Error(`parse failed on "${f}" (${cfg.eras?.[0]?.name}): ${p.error}`);
                expect(formatStep(cfg, p.step)).toBe(f);
            }
        }
    });
    it('rejects garbage with a reason, never a guess', () => {
        expect(isParseError(parseDate(KIRROWMOSS, 'the fifth of never'))).toBe(true);
        expect(isParseError(parseDate(KIRROWMOSS, ''))).toBe(true);
    });
});
// ---- Validation + defensive read (rule §5 general + §8) ----
describe('validation', () => {
    it('rejects year.steps alongside months (the derive rule)', () => {
        const bad = {
            ...KIRROWMOSS,
            bundles: { ...KIRROWMOSS.bundles, year: { steps: 360 } },
        };
        expect(validateCalendarConfig(bad).some((e) => e.includes('year.steps'))).toBe(true);
    });
    it('rejects overlapping era domains loudly', () => {
        const bad = {
            version: 1, grain: 'year',
            eras: [
                { name: 'A', start: 0, end: 100 },
                { name: 'B', start: 50 },
            ],
        };
        expect(validateCalendarConfig(bad).some((e) => e.includes('overlap'))).toBe(true);
    });
    it('answers with errors, never throws, when months has no names list', () => {
        for (const months of [0, '', false, {}, { names: 'abc', lengths: [1, 2, 3] }]) {
            const cfg = { ...KIRROWMOSS, bundles: { ...KIRROWMOSS.bundles, months } };
            expect(Array.isArray(validateCalendarConfig(cfg))).toBe(true);
        }
    });
    it('era gaps are legal and silent — no validation error', () => {
        expect(validateCalendarConfig(VESSACH)).toEqual([]);
    });
    it('rejects intercalary without months', () => {
        const bad = {
            version: 1, grain: 'year',
            intercalary: [{ name: 'Floating Day', after_month: 0 }],
        };
        expect(validateCalendarConfig(bad).some((e) => e.includes('Festival days need months'))).toBe(true);
    });
    it('all five fixture calendars validate clean', () => {
        for (const cfg of [KIRROWMOSS, VESSACH, DUNE, HARPTOS, SHIRE, MINIMAL]) {
            expect(validateCalendarConfig(cfg)).toEqual([]);
        }
    });
});
describe('surface helpers (2B sweep)', () => {
    it('formatYearLabel: compact "{year} {era}" for ticks; bare absolute year outside eras', () => {
        expect(formatYearLabel(KIRROWMOSS, 7603)).toBe('22 FT');
        expect(formatYearLabel(DUNE, -108)).toBe('108 B.G.');
        expect(formatYearLabel(VESSACH, -5000)).toBe('-5000'); // the era gap
    });
    it('approxYearLength: derived from months + fixed intercalary, or year.steps, else null', () => {
        expect(approxYearLength(KIRROWMOSS)).toBe(360);
        expect(approxYearLength(HARPTOS)).toBe(365); // 360 + 5 fixed festivals; Shieldmeet excluded
        expect(approxYearLength(MINIMAL)).toBe(null);
    });
    it('formatDuration: years when the span reaches a year, else step words', () => {
        expect(formatDuration(KIRROWMOSS, 360 * 19)).toBe('19 years');
        expect(formatDuration(KIRROWMOSS, 540)).toBe('1.5 years');
        expect(formatDuration(KIRROWMOSS, 14)).toBe('14 days');
        expect(formatDuration(KIRROWMOSS, 1)).toBe('1 day');
        // Year-grain worlds: the step word IS "year".
        expect(formatDuration(MINIMAL, 19)).toBe('19 years');
        // A renamed step speaks the culture's word.
        const sol = { version: 1, grain: 'day', step_name: 'sol' };
        expect(formatDuration(sol, 14)).toBe('14 sols');
    });
    it('validateCalendarConfig names each size bound, a year of year.steps with no months included', () => {
        const day = { version: 2, grain: 'day' };
        const words = (cfg) => validateCalendarConfig(cfg).filter((w) => w.includes('at most'));
        const names = (n, p) => Array.from({ length: n }, (_, i) => `${p}${i}`);
        expect(words({ ...day, eras: names(257, 'E').map((name, i) => ({ name, start: i * 10, end: i * 10 + 10 })) })).toEqual(['A calendar holds at most 256 eras']);
        expect(words({ ...day, bundles: { months: { names: names(65, 'M'), lengths: Array(65).fill(30) } } })).toEqual(['A calendar holds at most 64 months']);
        expect(words({ ...day, bundles: { week: { length: 65, names: names(65, 'D') } } })).toEqual(['A week holds at most 64 steps and 64 names']);
        const two = { months: { names: ['A', 'B'], lengths: [30, 30] } };
        const festivals = names(17, 'F').map((name) => ({ name, after_month: 1 }));
        expect(words({ ...day, bundles: two, intercalary: festivals })).toEqual(['A calendar holds at most 16 festival days']);
        const except = [8, 16, 32, 64, 128, 256, 512, 1024, 2048];
        expect(words({ ...day, bundles: two, intercalary: [{ name: 'F', after_month: 1, every_years: 4, except }] })).toEqual(['An except list holds at most 8 numbers']);
        expect(words({ ...day, grain: 'g'.repeat(257) })).toEqual(['A name or template holds at most 256 characters']);
        expect(words({ ...day, bundles: { months: { names: ['A', 'B'], lengths: [9007199254740990, 2] } } })).toEqual(['A year holds at most 2^53 - 1 steps']);
        expect(words({ ...day, bundles: { year: { steps: 9007199254740992 } } })).toEqual(['A year holds at most 2^53 - 1 steps']);
        expect(words({ ...day, bundles: { year: { steps: 9007199254740991 } } })).toEqual([]);
        expect(readCalendarConfig({ ...day, bundles: { year: { steps: 9007199254740992 } } })).toBe(null);
    });
    it('formatDuration: a step_name that is not a string reads as absent, and a whole count is exact', () => {
        expect(formatDuration({ version: 2, grain: 'day', step_name: 5 }, 3)).toBe('3 days');
        expect(formatDuration({ version: 2, grain: 'day', step_name: null }, 1)).toBe('1 day');
        expect(formatDuration({ version: 2, grain: 'day', step_name: ['sol'] }, 2)).toBe('2 days');
        expect(formatDuration({ version: 2, grain: 'day' }, 9007199254740990)).toBe('9007199254740990 days');
        expect(formatDuration({ version: 2, grain: 'day' }, 9007199254740991)).toBe('9007199254740991 days');
        expect(formatDuration({ version: 2, grain: 'day' }, 0.333)).toBe('0.33 days');
    });
});
describe('defensive read (wild configs fall back, never a broken axis)', () => {
    it('returns null on garbage', () => {
        expect(readCalendarConfig(null)).toBe(null);
        expect(readCalendarConfig('a string')).toBe(null);
        expect(readCalendarConfig({ version: 3, grain: 'day' })).toBe(null);
        expect(readCalendarConfig({ version: 1 })).toBe(null);
        expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { months: { names: ['a'], lengths: [1, 2] } } })).toBe(null);
        expect(readCalendarConfig({ version: 1, grain: 'day', eras: [{ name: 'X' }] })).toBe(null);
    });
    // The profile's grain is required and a string; an empty string is no grain (found in the Unreal port).
    it('refuses an empty or non-string grain, and reads a named one', () => {
        for (const bad of ['', 1, null, ['day']]) {
            expect(readCalendarConfig({ version: 1, grain: bad })).toBe(null);
            expect(readCalendarConfig({ version: 2, grain: bad })).toBe(null);
        }
        expect(readCalendarConfig({ version: 1, grain: 'day' })).not.toBe(null);
    });
    // Serial 89: a grain with nothing left after the room profile's White_Space trim is no grain;
    // the trim is White_Space exactly, so U+FEFF and U+200B (which trim() strips or keeps differently) stay.
    it('refuses a White_Space-only grain, by the room profile\'s trim, and the builder says so', () => {
        const ws = [0x20, 0x09, 0x0a, 0x0d, 0x85, 0xa0, 0x1680, 0x2000, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000];
        for (const cp of ws) {
            const grain = String.fromCharCode(cp, cp);
            expect(readCalendarConfig({ version: 1, grain })).toBe(null);
            expect(readCalendarConfig({ version: 2, grain })).toBe(null);
            expect(validateCalendarConfig({ version: 1, grain })).toEqual(['Grain is required']);
        }
        for (const cp of [0xfeff, 0x200b]) {
            const grain = String.fromCharCode(0x20, cp, 0x20);
            expect(readCalendarConfig({ version: 1, grain })).not.toBe(null);
            expect(validateCalendarConfig({ version: 1, grain })).toEqual([]);
        }
        expect(readCalendarConfig({ version: 1, grain: String.fromCharCode(0x20) + 'day' + String.fromCharCode(0x3000) })).not.toBe(null);
        expect(validateCalendarConfig({ version: 1, grain: 'day' })).toEqual([]);
    });
    // Serial 89 (found in the Unreal port): a day after a month the year lacks has no position.
    it('refuses an intercalary day after a month the year does not have', () => {
        const months = { names: ['A', 'B'], lengths: [10, 10] };
        const at = (after_month, extra = {}) => ({ version: 1, grain: 'day', bundles: { months, ...extra }, intercalary: [{ name: 'Gap', after_month }] });
        for (const v of [0, 1, 2]) expect(readCalendarConfig(at(v))).not.toBe(null);
        expect(readCalendarConfig(at(3))).toBe(null);
        expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { year: { steps: 10 } }, intercalary: [{ name: 'Gap', after_month: 1 }] })).toBe(null);
    });
    // Ruled for serial 90, ahead of its fixture: with no months there is no place between months,
    // so any intercalary day is unreadable, after_month 0 included; an empty list holds no day.
    it('refuses any intercalary day on a calendar with no months', () => {
        const gap = (after_month) => [{ name: 'Gap', after_month }];
        for (const bundles of [{ year: { steps: 10 } }, {}, undefined, { months: null }, { year: { steps: 10 }, months: null }]) {
            expect(readCalendarConfig({ version: 1, grain: 'day', bundles, intercalary: gap(0) })).toBe(null);
            expect(readCalendarConfig({ version: 2, grain: 'day', bundles, intercalary: [{ name: 'Leap', after_month: 0, every_years: 4 }] })).toBe(null);
            expect(readCalendarConfig({ version: 1, grain: 'day', bundles, intercalary: [] })).not.toBe(null);
            expect(readCalendarConfig({ version: 1, grain: 'day', bundles, intercalary: null })).not.toBe(null);
            expect(validateCalendarConfig({ version: 1, grain: 'day', bundles, intercalary: gap(0) })).toEqual(['Festival days need months']);
        }
        expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { months: { names: ['A'], lengths: [10] } }, intercalary: gap(0) })).not.toBe(null);
    });
    // Serial 89: an after_month below the first month names no month either.
    it('refuses an intercalary day after a negative month', () => {
        const months = { names: ['A', 'B'], lengths: [10, 10] };
        for (const v of [-1, -2, -100]) {
            expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { months }, intercalary: [{ name: 'Gap', after_month: v }] })).toBe(null);
            expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { year: { steps: 10 } }, intercalary: [{ name: 'Gap', after_month: v }] })).toBe(null);
        }
        expect(readCalendarConfig({ version: 1, grain: 'day', bundles: { months }, intercalary: [{ name: 'Gap', after_month: 0 }, { name: 'Gap2', after_month: -1 }] })).toBe(null);
    });
    // Serial 89: a format template that is not a string is ignored and the default prints.
    it('prints the default template when a format is not a string', () => {
        const base = { version: 1, grain: 'day', bundles: { months: { names: ['A', 'B'], lengths: [10, 10] } }, intercalary: [{ name: 'Gap', after_month: 1 }] };
        for (const bad of [1, null, ['{day}'], { x: 1 }]) {
            const cfg = readCalendarConfig({ ...base, format: bad, format_intercalary: bad });
            expect(cfg).not.toBe(null);
            expect(formatStep(cfg, 0)).toBe(formatStep(base, 0));
            expect(formatStep(cfg, 10)).toBe(formatStep(base, 10));
        }
    });
    // 4.42.1: a falsy non-list threw a TypeError; the profile's whole numbers and string names.
    it('refuses a falsy eras or intercalary instead of throwing', () => {
        for (const bad of [false, 0, '']) {
            expect(readCalendarConfig({ version: 1, grain: 'day', eras: bad })).toBe(null);
            expect(readCalendarConfig({ version: 1, grain: 'day', intercalary: bad })).toBe(null);
        }
    });
    it('refuses what a step, being an integer, cannot be', () => {
        const era = (e) => ({ version: 1, grain: 'year', eras: [{ name: 'A', start: 0, ...e }] });
        expect(readCalendarConfig(era({}))).not.toBe(null);
        expect(readCalendarConfig(era({ start: 0.5 }))).toBe(null);
        expect(readCalendarConfig(era({ end: 10.5 }))).toBe(null);
        expect(readCalendarConfig(era({ year_base: '1' }))).toBe(null);
        expect(readCalendarConfig(era({ year_base: 2 }))).toBe(null);
        expect(readCalendarConfig(era({ year_base: 0 }))).not.toBe(null);
        const named = (months, week) => ({ version: 1, grain: 'day', bundles: { months: { names: months, lengths: [1, 1] }, ...(week ? { week } : {}) } });
        expect(readCalendarConfig(named(['a', 'b']))).not.toBe(null);
        expect(readCalendarConfig(named(['a', 2]))).toBe(null);
        expect(readCalendarConfig(named(['a', 'b'], { length: 2, names: ['x', null] }))).toBe(null);
    });
    // 4.42.2: a mid-year down pivot (the profile's fixture) and equal-start ties.
    it('a down era has no year zero, even with a mid-year pivot', () => {
        const months = { names: ['Frost', 'Thaw'], lengths: [10, 10] }; // a 20-step year
        const cal = (pivot) => ({ version: 1, grain: 'day', bundles: { months }, eras: [
            { name: 'Before', abbrev: 'BG', start: pivot, direction: 'down' }, { name: 'After', abbrev: 'AG', start: pivot }] });
        // pivot on a year's first step: unchanged
        expect(formatStep(cal(0), -1)).toBe('10 Thaw, 1 BG');
        expect(formatStep(cal(0), -21)).toBe('10 Thaw, 2 BG');
        // pivot mid-year (step 5): the steps before it in that year are year 1, never 0
        expect(formatStep(cal(5), 4)).toBe('5 Frost, 1 BG');
        expect(formatStep(cal(5), 0)).toBe('1 Frost, 1 BG');
        expect(formatStep(cal(5), -1)).toBe('10 Thaw, 2 BG');
        expect(formatStep(cal(5), 5)).toBe('6 Frost, 1 AG');
    });
    // 4.42.3: parseDate is formatStep's inverse on both sides of a mid-year pivot.
    it('a mid-year down pivot round-trips through parseDate', () => {
        const months = { names: ['Frost', 'Thaw'], lengths: [10, 10] };
        for (const pivot of [0, 5]) {
            const cfg = { version: 1, grain: 'day', bundles: { months }, eras: [
                { name: 'Before', abbrev: 'BG', start: pivot, direction: 'down' }, { name: 'After', abbrev: 'AG', start: pivot }] };
            for (let step = -55; step <= 65; step++) {
                const r = parseDate(cfg, formatStep(cfg, step));
                expect(isParseError(r)).toBe(false);
                if (!isParseError(r))
                    expect(r.step).toBe(step);
            }
        }
    });
    // 4.42.4: a typed era names the date's era.
    it('a date the typed era does not hold is refused, not read in another era', () => {
        const cfg = { version: 1, grain: 'day', bundles: { months: { names: ['Frost', 'Thaw'], lengths: [10, 10] } }, eras: [
            { name: 'Before Gate', abbrev: 'BG', start: 5, direction: 'down' }, { name: 'After Gate', abbrev: 'AG', start: 5 }] };
        // year 1 BG holds 1 to 5 Frost only; the absolute reading landed in AG (step 39) before
        expect(isParseError(parseDate(cfg, '10 Thaw, 1 BG'))).toBe(true);
        // there is no year 0 BG; the absolute reading landed on 3 Frost, 1 BG (step 2) before
        expect(isParseError(parseDate(cfg, '3 Frost, 0 BG'))).toBe(true);
        expect(parseDate(cfg, '3 Frost, 1 BG').step).toBe(2);
        expect(parseDate(cfg, '10 Thaw, 1 AG').step).toBe(19);
    });
    it('equal starts: up over down, then the later era in the list', () => {
        const base = { version: 1, grain: 'year' };
        const ups = (a, b) => ({ ...base, eras: [{ name: a, start: 0, end: 10 }, { name: b, start: 0, end: 10 }] });
        expect(eraForStep(ups('A', 'B'), 3).name).toBe('B');
        expect(eraForStep(ups('B', 'A'), 3).name).toBe('A');
        const downs = { ...base, eras: [{ name: 'D1', start: 10, end: 0, direction: 'down' }, { name: 'D2', start: 10, end: 0, direction: 'down' }] };
        expect(eraForStep(downs, 3).name).toBe('D2');
        const nulled = { ...base, eras: [{ name: 'Down', start: 0, end: -10, direction: 'down' }, { name: 'Up', start: 0, end: 10, direction: null }] };
        expect(eraForStep(nulled, 0).name).toBe('Up');
    });
    it('accepts every fixture', () => {
        for (const cfg of [KIRROWMOSS, VESSACH, DUNE, HARPTOS, SHIRE, MINIMAL]) {
            expect(readCalendarConfig(JSON.parse(JSON.stringify(cfg)))).not.toBe(null);
        }
    });
});
// S367 critic K1: a hand-edited or foreign config with a bad step size used to
// pass the reader and hang absoluteYear (tab freeze).
describe('malformed step sizes (S367 critic K1)', () => {
    const base = { version: 1, grain: 'day' };
    it('the reader rejects non-positive, fractional or non-finite divisors and step sizes', () => {
        const bad = [
            { ...base, bundles: { months: { names: ['Frost', 'Thaw'], lengths: [-30, 10] } } },
            { ...base, bundles: { months: { names: ['Frost'], lengths: [0] } } },
            { ...base, bundles: { months: { names: ['Frost'], lengths: [2.5] } } },
            { ...base, bundles: { months: { names: ['Frost'], lengths: ['30'] } } },
            { ...base, bundles: { year: { steps: -5 } } },
            { ...base, bundles: { year: { steps: 0 } } },
            { ...base, bundles: { year: { steps: Infinity } } },
            { ...base, bundles: { year: {} } },
            { ...base, bundles: { week: { length: 0, names: [] } } },
            { ...base, bundles: { week: { length: 3, names: 'abc' } } },
            { ...base, bundles: { months: { names: ['a'], lengths: [30] } }, intercalary: [{ name: 'Leap', after_month: 1, every_years: 0 }] },
            { ...base, bundles: { months: { names: ['a'], lengths: [30] } }, intercalary: [{ name: 'Leap', after_month: 1, every_years: -4 }] },
        ];
        for (const cfg of bad)
            expect(readCalendarConfig(cfg), JSON.stringify(cfg)).toBe(null);
    });
    /** A config whose `bundles` read throws after `limit` reads: a hang turns into a failure. */
    function tripwire(bundles, limit = 1_000_000) {
        let reads = 0;
        return {
            version: 1, grain: 'day',
            get bundles() {
                reads += 1;
                if (reads > limit)
                    throw new Error('runaway loop: absoluteYear never exits');
                return bundles;
            },
        };
    }
    it('absoluteYear and formatStep terminate on a config that slips the reader', () => {
        const negMonth = tripwire({ months: { names: ['Frost', 'Thaw'], lengths: [-30, 10] } });
        expect(Number.isFinite(absoluteYear(negMonth, 100))).toBe(true);
        expect(typeof formatStep(tripwire({ months: { names: ['Frost', 'Thaw'], lengths: [-30, 10] } }), 100)).toBe('string');
        const negYear = tripwire({ year: { steps: -5 } });
        expect(Number.isFinite(absoluteYear(negYear, 100))).toBe(true);
        expect(typeof formatStep(tripwire({ year: { steps: -5 } }), 100)).toBe('string');
    });
    it('the bound never bites a valid calendar far from zero (leap-aware seed)', () => {
        for (const step of [0, 1, -1, 1e9, -1e9, 1e12, -1e12]) {
            const y = absoluteYear(HARPTOS, step);
            expect(yearStartStep(HARPTOS, y)).toBeLessThanOrEqual(step);
            expect(yearStartStep(HARPTOS, y + 1)).toBeGreaterThan(step);
        }
        // One step per month, a festival every year: the old seed was off by half the step count.
        const dense = {
            version: 1, grain: 'day',
            bundles: { months: { names: ['a'], lengths: [1] } },
            intercalary: [{ name: 'F', after_month: 1, every_years: 1 }, { name: 'G', after_month: 0, every_years: 3 }],
        };
        for (const step of [0, 7, -7, 5_000_000, -5_000_000]) {
            const y = absoluteYear(dense, step);
            expect(yearStartStep(dense, y)).toBeLessThanOrEqual(step);
            expect(yearStartStep(dense, y + 1)).toBeGreaterThan(step);
        }
    });
});

describe('an era abbrev that is not a string is ignored', () => {
  const base = { version: 1, grain: 'day', bundles: { months: { names: ['Frost', 'Thaw'], lengths: [10, 10] } } };
  const withAbbrev = (abbrev) => ({ ...base, eras: [{ name: 'Old', start: 0, abbrev }] });
  it('labels the era by its name: an object, a number, true and a list', () => {
    for (const abbrev of [{}, 12, true, ['AT']]) {
      expect(formatStep(withAbbrev(abbrev), 50)).toBe('1 Thaw, 3 Old');
      expect(formatYearLabel(withAbbrev(abbrev), 50)).toBe('3 Old');
    }
  });
  it('a string abbrev still labels the era, the empty string as an empty label', () => {
    expect(formatStep(withAbbrev('OE'), 50)).toBe('1 Thaw, 3 OE');
    expect(formatStep(withAbbrev(null), 50)).toBe('1 Thaw, 3 Old');
  });
  it('parseDate reads past it instead of throwing, and matches the name', () => {
    for (const abbrev of [{}, 12, true, []]) {
      const cfg = withAbbrev(abbrev);
      expect(parseDate(cfg, '1 Thaw, 3')).toEqual({ step: 50 });
      expect(parseDate(cfg, '1 Thaw, 3 Old')).toEqual({ step: 50 });
      expect(isParseError(parseDate(cfg, '1 Thaw, 3 12'))).toBe(true);
    }
  });
  it('a list of 300 one-letter strings stays a calendar: nothing of it is counted', () => {
    const cfg = withAbbrev(Array.from({ length: 300 }, () => 'a'));
    expect(validateCalendarConfig(cfg)).toEqual([]);
    expect(readCalendarConfig(cfg)).not.toBe(null);
  });
});
