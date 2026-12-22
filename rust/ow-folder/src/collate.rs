//! `Intl.Collator('en')`'s order: the root collation of CLDR 48, at its default strength.

use crate::tables::UNASSIGNED_RUNS;
use crate::text::{cps, push_cp};
use crate::unicode::within;
use icu_collator::options::CollatorOptions;
use icu_collator::{CollatorBorrowed, CollatorPreferences};
use std::cmp::Ordering;

pub struct Collation(Option<CollatorBorrowed<'static>>);

impl Collation {
    pub fn new() -> Self {
        // The data is compiled in, so this does not fail; were it to, names would order by code point.
        let made =
            CollatorBorrowed::try_new(CollatorPreferences::default(), CollatorOptions::default());
        Collation(made.ok())
    }

    pub fn compare(&self, a: &[u8], b: &[u8]) -> Ordering {
        let Some(collator) = &self.0 else {
            return a.cmp(b);
        };
        if let (Ok(a), Ok(b)) = (std::str::from_utf8(a), std::str::from_utf8(b)) {
            return collator.compare(a, b);
        }
        let (a, b) = stand_ins(a, b);
        collator.compare_utf8(&a, &b)
    }
}

/// ICU orders a lone surrogate as it does a code point with no character, by its number; the crate reads one as
/// U+FFFD. So where one stands in either text, it and every such code point above it get a code point of plane 4,
/// where no character is, in their order.
fn stand_ins(a: &[u8], b: &[u8]) -> (Vec<u8>, Vec<u8>) {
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
        out
    };
    (with(a), with(b))
}
