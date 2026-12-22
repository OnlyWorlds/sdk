//! `Intl.Collator('en')`'s order: the root collation of CLDR 48 at its default strength, as ICU has it.
//!
//! The crate's data differs from ICU's in one thing, the order of the Han characters, and it reads a lone surrogate
//! in another way. Both are met by comparing texts in which those code points are changed for others that the crate
//! orders as ICU orders the first.

use crate::tables::{HAN_COUNT, HAN_HOLDERS, UNASSIGNED_RUNS};
use crate::text::{cps, push_cp};
use crate::unicode::within;
use icu_collator::options::{CollatorOptions, Strength};
use icu_collator::{CollatorBorrowed, CollatorPreferences};
use std::cmp::Ordering;
use std::sync::LazyLock;

pub struct Collation {
    whole: Option<CollatorBorrowed<'static>>,
    /// The letters alone, no accent and no case.
    primary: Option<CollatorBorrowed<'static>>,
}

impl Collation {
    pub fn new() -> Self {
        // The data is compiled in, so this does not fail; were it to, names would order by code point.
        let made = |strength| {
            let mut options = CollatorOptions::default();
            options.strength = Some(strength);
            CollatorBorrowed::try_new(CollatorPreferences::default(), options).ok()
        };
        Collation {
            whole: made(Strength::Tertiary),
            primary: made(Strength::Primary),
        }
    }

    pub fn compare(&self, a: &[u8], b: &[u8]) -> Ordering {
        if let (Ok(a), Ok(b)) = (std::str::from_utf8(a), std::str::from_utf8(b)) {
            return self.compare_text(a, b);
        }
        let (a, b) = stand_ins(a, b);
        self.compare_text(&a, &b)
    }

    fn compare_text(&self, a: &str, b: &str) -> Ordering {
        let (Some(whole), Some(primary)) = (&self.whole, &self.primary) else {
            return a.cmp(b);
        };
        if !holds_han(a) && !holds_han(b) {
            return whole.compare(a, b);
        }
        // The order of the Han characters decides only the first level, and which texts are equal there is the same
        // in any order of them: so that level by ICU's order, and the ones after it on the texts as they are.
        primary
            .compare(&han_moved(a), &han_moved(b))
            .then_with(|| whole.compare(a, b))
    }
}

/// ICU orders a lone surrogate as it does a code point with no character, by its number; the crate reads one as
/// U+FFFD. So where one stands in either text, it and every such code point above it get a code point of plane 4,
/// where no character is, in their order.
fn stand_ins(a: &[u8], b: &[u8]) -> (String, String) {
    let open = |c: u32| (0xd800..0xe000).contains(&c) || within(UNASSIGNED_RUNS, c);
    let mut held: Vec<u32> = [a, b]
        .iter()
        .flat_map(|s| cps(s))
        .map(|(_, c)| c)
        .filter(|c| open(*c))
        .collect();
    held.sort_unstable();
    held.dedup();
    let with = |s: &[u8]| {
        let mut out = Vec::with_capacity(s.len());
        for (_, c) in cps(s) {
            match held.binary_search(&c) {
                Ok(i) => push_cp(&mut out, 0x40000 + i as u32),
                Err(_) => push_cp(&mut out, c),
            }
        }
        String::from_utf8_lossy(&out).into_owned()
    };
    (with(a), with(b))
}

/// The Han characters in the crate's order: `(first, last)`.
const CRATE_RUNS: [(u32, u32); 16] = [
    (0x4e00, 0x9fff),
    (0xfa0e, 0xfa0f),
    (0xfa11, 0xfa11),
    (0xfa13, 0xfa14),
    (0xfa1f, 0xfa1f),
    (0xfa21, 0xfa21),
    (0xfa23, 0xfa24),
    (0xfa27, 0xfa29),
    (0x3400, 0x4dbf),
    (0x20000, 0x2a6df),
    (0x2a700, 0x2b81d),
    (0x2b820, 0x2cead),
    (0x2ceb0, 0x2ebe0),
    (0x2ebf0, 0x2ee5d),
    (0x30000, 0x3134a),
    (0x31350, 0x33479),
];

/// The code point at a place in the crate's order.
fn crate_han(mut place: u32) -> Option<char> {
    for (first, last) in CRATE_RUNS {
        let count = last - first + 1;
        if place < count {
            return char::from_u32(first + place);
        }
        place -= count;
    }
    None
}

/// The runs of `han.bin` (see tools/tables.mjs), as `(first, last, place of the first in ICU's order)`, sorted.
static ICU_RUNS: LazyLock<Vec<(u32, u32, u32)>> = LazyLock::new(|| {
    let mut bytes = include_bytes!("han.bin").iter().copied();
    let mut number = || {
        let mut n = 0u32;
        for shift in (0..32).step_by(7) {
            let b = bytes.next()?;
            n |= u32::from(b & 0x7f) << shift;
            if b < 0x80 {
                return Some(n);
            }
        }
        None
    };
    let mut runs = Vec::new();
    let (mut end, mut place) = (0u32, 0);
    while let (Some(gap), Some(count)) = (number(), number()) {
        let first = if gap % 2 == 0 {
            end.wrapping_add(gap / 2)
        } else {
            end.wrapping_sub(gap / 2 + 1)
        };
        end = first.wrapping_add(count);
        runs.push((first, end.wrapping_sub(1), place));
        place += count;
    }
    debug_assert_eq!(place, HAN_COUNT);
    runs.sort_unstable();
    runs
});

/// Whether the text has a character that is Han, is made of one or is ordered as one. None is below U+2E80.
fn holds_han(s: &str) -> bool {
    s.chars()
        .any(|c| c >= '\u{2e80}' && (moved(c).is_some() || made_of(c).is_some()))
}

fn made_of(c: char) -> Option<&'static str> {
    let at = HAN_HOLDERS.binary_search_by_key(&u32::from(c), |h| h.0);
    at.ok().map(|i| HAN_HOLDERS[i].1)
}

/// The character that stands in the crate's order where this Han one stands in ICU's.
fn moved(c: char) -> Option<char> {
    let c = u32::from(c);
    let after = ICU_RUNS.partition_point(|r| r.0 <= c);
    let (first, last, place) = ICU_RUNS.get(after.checked_sub(1)?)?;
    if c > *last {
        return None;
    }
    crate_han(place + (c - first))
}

fn han_moved(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match made_of(c) {
            Some(parts) => out.extend(parts.chars().map(|p| moved(p).unwrap_or(p))),
            None => out.push(moved(c).unwrap_or(c)),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_two_orders_hold_the_same_characters() {
        let crates: u32 = CRATE_RUNS.iter().map(|(a, b)| b - a + 1).sum();
        let icus: u32 = ICU_RUNS.iter().map(|(a, b, _)| b - a + 1).sum();
        assert_eq!((crates, icus), (HAN_COUNT, HAN_COUNT));
        for (first, last) in CRATE_RUNS {
            assert!((first..=last).all(|c| char::from_u32(c).and_then(moved).is_some()));
        }
    }

    #[test]
    fn names_order_as_node_orders_them() {
        let collation = Collation::new();
        // Written by Node 22: `names.sort(new Intl.Collator('en').compare)`.
        let names: [&[u8]; 12] = [
            b"_x",
            "\u{1f409}".as_bytes(),
            b"10",
            b"9",
            b"ada",
            b"Ada",
            "\u{e1}da".as_bytes(),
            "\u{5344}".as_bytes(),
            "\u{3400}".as_bytes(),
            "\u{4e91}".as_bytes(),
            b"\xed\xa0\x80",
            "\u{e000}".as_bytes(),
        ];
        for pair in names.windows(2) {
            assert_eq!(
                collation.compare(pair[0], pair[1]),
                Ordering::Less,
                "{pair:?}"
            );
        }
    }
}
