//! The Unicode rules, each over a table of its own (`tables.rs`) and none over the tables of `std` or a crate: NFC
//! and simple case folding at Unicode 15.1, as the TypeScript package carries them, and what the TypeScript asks its
//! runtime (upper and lower case, letters and digits, the fold of a regular expression) at that runtime's Unicode.

use crate::tables::{
    CASED_RUNS, CLASS_RUNS, COMPOSE, DECOMP, FOLD_RUNS, IGNORABLE_RUNS, LOWER_RUNS, SAME_RUNS,
    UPPER_RUNS, WORD_FOLDED, WORD_RUNS,
};
use crate::text::{cps, push_cp};
use std::cmp::Ordering;

/// Where the table sends a code point, itself when no run of `(start, count, stride, delta)` holds it.
fn mapped(runs: &[(u32, u32, u32, i32)], c: u32) -> u32 {
    let after = runs.partition_point(|r| r.0 <= c);
    let Some((start, count, stride, delta)) = after.checked_sub(1).and_then(|i| runs.get(i)) else {
        return c;
    };
    let gap = c - start;
    if gap.is_multiple_of(*stride) && gap / stride < *count {
        c.wrapping_add_signed(*delta)
    } else {
        c
    }
}

pub(crate) fn within(runs: &[(u32, u32)], c: u32) -> bool {
    let after = runs.partition_point(|r| r.0 <= c);
    after
        .checked_sub(1)
        .and_then(|i| runs.get(i))
        .is_some_and(|r| c <= r.1)
}

fn each(s: &[u8], to: impl Fn(u32) -> u32) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len());
    for (_, c) in cps(s) {
        push_cp(&mut out, to(c));
    }
    out
}

/// Simple case folding, Unicode 15.1 (CaseFolding.txt's C and S rows).
pub fn simple_case_fold(s: &[u8]) -> Vec<u8> {
    if s.is_ascii() {
        return s.to_ascii_lowercase();
    }
    each(s, |c| mapped(FOLD_RUNS, c))
}

/// Each code point upper-cased alone, and left as it is where its upper case is more than one.
pub fn upper_each(s: &[u8]) -> Vec<u8> {
    if s.is_ascii() {
        return s.to_ascii_uppercase();
    }
    each(s, |c| mapped(UPPER_RUNS, c))
}

/// JavaScript's `toLowerCase`: U+0130 becomes two code points, and a sigma that ends a word the final one.
pub fn to_lower(s: &[u8]) -> Vec<u8> {
    if s.is_ascii() {
        return s.to_ascii_lowercase();
    }
    let chars: Vec<u32> = cps(s).map(|(_, c)| c).collect();
    let mut out = Vec::with_capacity(s.len());
    // Whether the last code point before here that is not case-ignorable is a cased one.
    let mut cased_before = false;
    for (i, c) in chars.iter().copied().enumerate() {
        match c {
            0x130 => out.extend_from_slice("i\u{307}".as_bytes()),
            0x3a3 => {
                let next = chars[i + 1..].iter().find(|c| !within(IGNORABLE_RUNS, **c));
                let ends = cased_before && !next.is_some_and(|c| within(CASED_RUNS, *c));
                push_cp(&mut out, if ends { 0x3c2 } else { 0x3c3 });
            }
            c => push_cp(&mut out, mapped(LOWER_RUNS, c)),
        }
        if !within(IGNORABLE_RUNS, c) {
            cased_before = within(CASED_RUNS, c);
        }
    }
    out
}

/// `[\p{L}\p{N}_]` under the `u` flag.
pub fn is_word(c: u32) -> bool {
    if c < 0x80 {
        return (c as u8).is_ascii_alphanumeric() || c == u32::from(b'_');
    }
    within(WORD_RUNS, c)
}

/// The same class under `iu`: a code point is in when anything it folds with is.
pub fn is_word_folded(c: u32) -> bool {
    is_word(c) || WORD_FOLDED.contains(&c)
}

/// One code point standing for all a regular expression with `iu` takes for the same.
pub fn same(c: u32) -> u32 {
    if c < 0x80 {
        return u32::from((c as u8).to_ascii_uppercase());
    }
    mapped(SAME_RUNS, c)
}

const S_BASE: u32 = 0xac00;
const L_BASE: u32 = 0x1100;
const V_BASE: u32 = 0x1161;
const T_BASE: u32 = 0x11a7;
const L_COUNT: u32 = 19;
const V_COUNT: u32 = 21;
const T_COUNT: u32 = 28;
const S_COUNT: u32 = L_COUNT * V_COUNT * T_COUNT;

fn class(c: u32) -> u8 {
    let after = CLASS_RUNS.partition_point(|r| r.0 <= c);
    match after.checked_sub(1).and_then(|i| CLASS_RUNS.get(i)) {
        Some((_, last, class)) if c <= *last => *class,
        _ => 0,
    }
}

fn decompose(c: u32, out: &mut Vec<u32>) {
    let s = c.wrapping_sub(S_BASE);
    if s < S_COUNT {
        out.push(L_BASE + s / (V_COUNT * T_COUNT));
        out.push(V_BASE + s % (V_COUNT * T_COUNT) / T_COUNT);
        if !s.is_multiple_of(T_COUNT) {
            out.push(T_BASE + s % T_COUNT);
        }
        return;
    }
    match DECOMP.binary_search_by_key(&c, |d| d.0) {
        Ok(i) => {
            let (_, a, b) = DECOMP[i];
            decompose(a, out);
            if b != 0 {
                decompose(b, out);
            }
        }
        Err(_) => out.push(c),
    }
}

fn composed(a: u32, c: u32) -> Option<u32> {
    let (l, v) = (a.wrapping_sub(L_BASE), c.wrapping_sub(V_BASE));
    if l < L_COUNT && v < V_COUNT {
        return Some(S_BASE + (l * V_COUNT + v) * T_COUNT);
    }
    let (s, t) = (a.wrapping_sub(S_BASE), c.wrapping_sub(T_BASE));
    if s < S_COUNT && s % T_COUNT == 0 && t > 0 && t < T_COUNT {
        return Some(a + t);
    }
    let pair = |x: &(u32, u32, u32)| -> Ordering { (x.0, x.1).cmp(&(a, c)) };
    COMPOSE.binary_search_by(pair).ok().map(|i| COMPOSE[i].2)
}

/// Normalization Form C, Unicode 15.1.
pub fn nfc(s: &str) -> String {
    if s.chars().all(|c| c < '\u{c0}') {
        return s.to_owned();
    }
    let mut chars = Vec::new();
    for c in s.chars() {
        decompose(u32::from(c), &mut chars);
    }
    // Canonical ordering: each run of nonzero classes, stably.
    for run in chars.split_mut(|c| class(*c) == 0) {
        run.sort_by_key(|c| class(*c));
    }
    let mut out: Vec<u32> = Vec::with_capacity(chars.len());
    let mut starter: Option<usize> = None;
    let mut last = 0;
    for c in chars {
        let k = class(c);
        if let Some(at) = starter {
            if out.len() - 1 == at || (last != 0 && last < k) {
                if let Some(whole) = composed(out[at], c) {
                    out[at] = whole;
                    continue;
                }
            }
        }
        if k == 0 {
            starter = Some(out.len());
        }
        last = k;
        out.push(c);
    }
    out.into_iter().filter_map(char::from_u32).collect()
}
