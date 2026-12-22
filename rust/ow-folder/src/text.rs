//! Strings as JavaScript has them, and the few of its and Python's string rules the answers lean on.
//!
//! A JavaScript string is UTF-16 and may hold half of a surrogate pair, which a Rust `String` cannot. Text here is
//! WTF-8: UTF-8 in which such a lone half is written as the three bytes its number would take. A pair is always
//! written joined, as one code point of four bytes. So equal strings have equal bytes, byte order is code point
//! order, and a part of a text is found by its bytes.

use crate::unicode;

/// Whether the bytes end in a lone high surrogate (`ED A0..AF xx`).
fn ends_high(s: &[u8]) -> bool {
    matches!(s, [.., 0xed, 0xa0..=0xaf, _])
}

/// Add one code point, a lone surrogate included. It does not join halves: see `push_unit`.
pub fn push_cp(out: &mut Vec<u8>, c: u32) {
    let low = |shift: u32| 0x80 | ((c >> shift) & 0x3f) as u8;
    if c < 0x80 {
        out.push(c as u8);
    } else if c < 0x800 {
        out.extend([0xc0 | (c >> 6) as u8, low(0)]);
    } else if c < 0x10000 {
        out.extend([0xe0 | (c >> 12) as u8, low(6), low(0)]);
    } else {
        out.extend([0xf0 | (c >> 18) as u8, low(12), low(6), low(0)]);
    }
}

/// Add one UTF-16 unit, as an escape in a JSON string names one: a low half after a high one makes the pair.
pub fn push_unit(out: &mut Vec<u8>, unit: u16) {
    let u = u32::from(unit);
    if (0xdc00..0xe000).contains(&u) && ends_high(out) {
        let (high, _) = decode(out, out.len() - 3);
        out.truncate(out.len() - 3);
        push_cp(out, 0x10000 + ((high & 0x3ff) << 10) + (u & 0x3ff));
    } else {
        push_cp(out, u);
    }
}

/// The code point that starts at byte `i`, and how many bytes it takes (at least 1, also past the end).
pub fn decode(s: &[u8], i: usize) -> (u32, usize) {
    let at = |k: usize| u32::from(s.get(i + k).copied().unwrap_or(0));
    let b = at(0);
    if b < 0x80 {
        (b, 1)
    } else if b < 0xe0 {
        ((b & 0x1f) << 6 | (at(1) & 0x3f), 2)
    } else if b < 0xf0 {
        ((b & 0x0f) << 12 | (at(1) & 0x3f) << 6 | (at(2) & 0x3f), 3)
    } else {
        (
            (b & 0x07) << 18 | (at(1) & 0x3f) << 12 | (at(2) & 0x3f) << 6 | (at(3) & 0x3f),
            4,
        )
    }
}

/// The code points of a text, each with the byte it starts at.
pub fn cps(s: &[u8]) -> impl Iterator<Item = (usize, u32)> + '_ {
    let mut i = 0;
    std::iter::from_fn(move || {
        if i >= s.len() {
            return None;
        }
        let start = i;
        let (c, n) = decode(s, i);
        i += n;
        Some((start, c))
    })
}

/// How many code points a text holds.
pub fn count(s: &[u8]) -> usize {
    s.iter().filter(|b| **b & 0xc0 != 0x80).count()
}

fn trim(s: &[u8], space: fn(u32) -> bool) -> &[u8] {
    let mut a = 0;
    while a < s.len() {
        let (c, n) = decode(s, a);
        if !space(c) {
            break;
        }
        a += n;
    }
    let mut rest = s.get(a..).unwrap_or_default();
    while !rest.is_empty() {
        let mut k = rest.len() - 1;
        while k > 0 && rest[k] & 0xc0 == 0x80 {
            k -= 1;
        }
        if !space(decode(rest, k).0) {
            break;
        }
        rest = &rest[..k];
    }
    rest
}

/// Unicode's White_Space, what the profiles trim by.
fn is_white_space(c: u32) -> bool {
    matches!(c, 0x09..=0x0d | 0x20 | 0x85 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000)
}

/// Python's `str.isspace`: White_Space and the four separators U+001C to U+001F.
fn is_py_space(c: u32) -> bool {
    is_white_space(c) || matches!(c, 0x1c..=0x1f)
}

/// Trimmed by White_Space, then folded: "trimmed and without regard to case".
pub fn fold(s: &[u8]) -> Vec<u8> {
    unicode::simple_case_fold(trim(s, is_white_space))
}

/// Python's `str.strip()`.
pub fn py_strip(s: &str) -> &str {
    let is = |c: char| is_py_space(c as u32);
    s.trim_matches(is)
}

/// Python's `" ".join(s.split())`.
pub fn py_squeeze(s: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len());
    let mut gap = false;
    for (i, c) in cps(s) {
        if is_py_space(c) {
            gap = true;
            continue;
        }
        if gap && !out.is_empty() {
            out.push(b' ');
        }
        gap = false;
        out.extend_from_slice(&s[i..i + decode(s, i).1]);
    }
    out
}

/// Python's `int(s)` for a query value: a sign and ASCII digits, single underscores between them, spaces around.
/// The value is a double, so one of hundreds of digits is infinite.
pub fn py_int(raw: &str) -> Option<f64> {
    let s = py_strip(raw);
    let digits = s.strip_prefix(['+', '-']).unwrap_or(s);
    let whole = digits
        .split('_')
        .all(|part| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit()));
    if !whole {
        return None;
    }
    s.replace('_', "").parse().ok()
}

/// Python's `repr(s)`, for the refusals that quote a value.
pub fn py_repr(s: &str) -> String {
    let quote = if s.contains('\'') && !s.contains('"') {
        '"'
    } else {
        '\''
    };
    let mut out = String::from(quote);
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c == quote => {
                out.push('\\');
                out.push(c);
            }
            c => out.push(c),
        }
    }
    out.push(quote);
    out
}

/// A UUID as Python's `uuid.UUID(str)` reads one, or `None`.
pub fn uuid_key(s: &[u8]) -> Option<u128> {
    if let Some(key) = plain_uuid(s) {
        return Some(key);
    }
    let without = |s: &[u8], word: &[u8]| {
        let mut out = Vec::with_capacity(s.len());
        let mut i = 0;
        while i < s.len() {
            if s[i..].starts_with(word) {
                i += word.len();
            } else {
                out.push(s[i]);
                i += 1;
            }
        }
        out
    };
    let s = without(&without(s, b"urn:"), b"uuid:");
    let brace = |b: &u8| matches!(b, b'{' | b'}');
    let start = s.iter().take_while(|b| brace(b)).count();
    let end = s.len() - s.iter().rev().take_while(|b| brace(b)).count();
    let hex: Vec<u8> = s
        .get(start..end)?
        .iter()
        .copied()
        .filter(|b| *b != b'-')
        .collect();
    (hex.len() == 32).then(|| hex_key(&hex))?
}

/// The spelling nearly every id has: 36 characters, a hyphen at each of the four places.
fn plain_uuid(s: &[u8]) -> Option<u128> {
    if s.len() != 36 || [8, 13, 18, 23].iter().any(|i| s[*i] != b'-') {
        return None;
    }
    let mut hex = [0; 32];
    let digits = s
        .iter()
        .enumerate()
        .filter(|(i, _)| !matches!(i, 8 | 13 | 18 | 23));
    for (to, (_, b)) in hex.iter_mut().zip(digits) {
        *to = *b;
    }
    hex_key(&hex)
}

fn hex_key(hex: &[u8]) -> Option<u128> {
    hex.iter().try_fold(0u128, |n, b| {
        Some(n << 4 | u128::from((*b as char).to_digit(16)?))
    })
}

/// A UUID's canonical form.
pub fn uuid_text(key: u128) -> String {
    let h = format!("{key:032x}");
    format!(
        "{}-{}-{}-{}-{}",
        &h[..8],
        &h[8..12],
        &h[12..16],
        &h[16..20],
        &h[20..]
    )
}

/// A number as JavaScript's `String(n)` writes a finite one.
pub fn push_number(out: &mut Vec<u8>, n: f64) {
    if n.fract() == 0.0 && n.abs() < 1e15 {
        // Whole and small: its digits as they are. Negative zero is 0.
        out.extend_from_slice((n as i64).to_string().as_bytes());
        return;
    }
    if n < 0.0 {
        out.push(b'-');
    }
    // The shortest digits that read back as the number, as both languages choose them: `d.ddde-x`.
    let shortest = format!("{:e}", n.abs());
    let (mantissa, exponent) = shortest.split_once('e').unwrap_or((&shortest, "0"));
    let digits: Vec<u8> = mantissa.bytes().filter(u8::is_ascii_digit).collect();
    let k = digits.len() as i32;
    // The place of the decimal point, counted from the first digit.
    let point = exponent.parse::<i32>().unwrap_or(0) + 1;
    let zeros = |out: &mut Vec<u8>, n: i32| out.extend((0..n).map(|_| b'0'));
    if (k..=21).contains(&point) {
        out.extend_from_slice(&digits);
        zeros(out, point - k);
    } else if (1..=21).contains(&point) {
        let (whole, part) = digits.split_at(point as usize);
        out.extend_from_slice(whole);
        out.push(b'.');
        out.extend_from_slice(part);
    } else if (-5..=0).contains(&point) {
        out.extend_from_slice(b"0.");
        zeros(out, -point);
        out.extend_from_slice(&digits);
    } else {
        let (first, rest) = digits.split_at(1);
        out.extend_from_slice(first);
        if !rest.is_empty() {
            out.push(b'.');
            out.extend_from_slice(rest);
        }
        out.push(b'e');
        out.push(if point > 0 { b'+' } else { b'-' });
        out.extend_from_slice((point - 1).abs().to_string().as_bytes());
    }
}
