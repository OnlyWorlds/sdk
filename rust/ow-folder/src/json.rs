//! JSON as JavaScript reads and writes it: `JSON.parse`'s values (a repeated key keeps its last value in its first
//! place, keys that are array indices come first) and `JSON.stringify`'s text.

use crate::text::{cps, push_number, push_unit};
use std::borrow::Cow;
use std::collections::HashMap;

/// An object's key: one of the port's own names, or one a file wrote.
pub type Key = Cow<'static, [u8]>;

#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(f64),
    /// WTF-8 (see `text`).
    Text(Vec<u8>),
    List(Vec<Value>),
    Object(Vec<(Key, Value)>),
}

impl Value {
    pub fn as_text(&self) -> Option<&[u8]> {
        match self {
            Value::Text(s) => Some(s),
            _ => None,
        }
    }

    /// `null`, or the empty string: a link the file leaves unset.
    pub fn is_unset(&self) -> bool {
        match self {
            Value::Null => true,
            Value::Text(s) => s.is_empty(),
            _ => false,
        }
    }
}

/// The deepest nesting a file is read at: an object or array at the top is depth 1.
pub const MAX_DEPTH: usize = 200;

/// Why a file's text was not read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fault {
    NotJson,
    TooDeep,
    NumberOutOfRange,
}

/// A file's bytes parsed: UTF-8 with no fault, a byte order mark passed over, the depth counted in the text before
/// the parse, and no number too large for a double.
pub fn parse_file(data: &[u8]) -> Result<Value, Fault> {
    let text = utf8(data).ok_or(Fault::NotJson)?;
    if too_deep(text) {
        return Err(Fault::TooDeep);
    }
    let value = Parser { s: text, i: 0 }.whole().ok_or(Fault::NotJson)?;
    if holds_infinity(&value) {
        return Err(Fault::NumberOutOfRange);
    }
    Ok(value)
}

/// The members of an object text of any depth, or `None` when it is no JSON or no object. A list or object it holds
/// is checked and comes back as an empty list: the one caller (a cursor) reads only what is neither.
pub fn parse_members(data: &[u8]) -> Option<Vec<(Key, Value)>> {
    let mut p = Parser {
        s: utf8(data)?,
        i: 0,
    };
    p.space();
    p.eat(b'{')?;
    let members = p.members(true)?;
    p.end()?;
    Some(members)
}

/// The bytes as a fatal UTF-8 decoder reads them: refused when broken, one byte order mark passed over.
fn utf8(data: &[u8]) -> Option<&[u8]> {
    let text = std::str::from_utf8(data).ok()?;
    Some(text.strip_prefix('\u{feff}').unwrap_or(text).as_bytes())
}

/// Whether the text opens a list or object deeper than `MAX_DEPTH`, whatever else is wrong with it.
fn too_deep(s: &[u8]) -> bool {
    let mut depth = 0isize;
    let mut in_string = false;
    let mut i = 0;
    while let Some(b) = s.get(i) {
        match b {
            b'\\' if in_string => i += 1,
            b'"' => in_string = !in_string,
            _ if in_string => {}
            b'{' | b'[' => {
                depth += 1;
                if depth > MAX_DEPTH as isize {
                    return true;
                }
            }
            b'}' | b']' => depth -= 1,
            _ => {}
        }
        i += 1;
    }
    false
}

fn holds_infinity(value: &Value) -> bool {
    match value {
        Value::Number(n) => n.is_infinite(),
        Value::List(items) => items.iter().any(holds_infinity),
        Value::Object(members) => members.iter().any(|(_, v)| holds_infinity(v)),
        _ => false,
    }
}

/// Strict JSON over bytes that are UTF-8. `None` is a syntax error.
struct Parser<'a> {
    s: &'a [u8],
    i: usize,
}

impl Parser<'_> {
    fn peek(&self) -> Option<u8> {
        self.s.get(self.i).copied()
    }

    fn eat(&mut self, b: u8) -> Option<()> {
        (self.peek()? == b).then(|| self.i += 1)
    }

    fn space(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\t' | b'\n' | b'\r')) {
            self.i += 1;
        }
    }

    fn end(&mut self) -> Option<()> {
        self.space();
        self.peek().is_none().then_some(())
    }

    fn whole(mut self) -> Option<Value> {
        let value = self.value()?;
        self.end()?;
        Some(value)
    }

    /// One value. It calls itself for what a value holds, so its text is first held to `MAX_DEPTH`.
    fn value(&mut self) -> Option<Value> {
        self.space();
        match self.peek()? {
            b'{' => {
                self.i += 1;
                Some(Value::Object(self.members(false)?))
            }
            b'[' => {
                self.i += 1;
                let mut items = Vec::new();
                self.space();
                if self.eat(b']').is_some() {
                    return Some(Value::List(items));
                }
                loop {
                    items.push(self.value()?);
                    self.space();
                    if self.eat(b',').is_none() {
                        self.eat(b']')?;
                        items.shrink_to_fit();
                        return Some(Value::List(items));
                    }
                }
            }
            _ => self.scalar(),
        }
    }

    /// An object's members, its opening brace read. `shallow`: a list or object among them is passed over.
    fn members(&mut self, shallow: bool) -> Option<Vec<(Key, Value)>> {
        let mut members = Members::default();
        self.space();
        if self.eat(b'}').is_some() {
            return Some(Vec::new());
        }
        loop {
            let key = self.key()?;
            self.space();
            let value = if shallow && matches!(self.peek(), Some(b'{' | b'[')) {
                self.pass_over()?;
                Value::List(Vec::new())
            } else {
                self.value()?
            };
            members.put(key, value);
            self.space();
            if self.eat(b',').is_none() {
                self.eat(b'}')?;
                return Some(members.in_order());
            }
        }
    }

    fn key(&mut self) -> Option<Vec<u8>> {
        self.space();
        let key = self.string()?;
        self.space();
        self.eat(b':')?;
        Some(key)
    }

    /// Check a value of any depth and keep nothing, with a stack of its own.
    fn pass_over(&mut self) -> Option<()> {
        let mut open = Vec::new();
        loop {
            self.space();
            match self.peek()? {
                b'{' => {
                    self.i += 1;
                    self.space();
                    if self.eat(b'}').is_none() {
                        self.key()?;
                        open.push(b'}');
                        continue;
                    }
                }
                b'[' => {
                    self.i += 1;
                    self.space();
                    if self.eat(b']').is_none() {
                        open.push(b']');
                        continue;
                    }
                }
                _ => {
                    self.scalar()?;
                }
            }
            // A value ended: close what it ends, or go on to the next one beside it.
            loop {
                let Some(close) = open.last().copied() else {
                    return Some(());
                };
                self.space();
                if self.eat(b',').is_some() {
                    if close == b'}' {
                        self.key()?;
                    }
                    break;
                }
                self.eat(close)?;
                open.pop();
            }
        }
    }

    fn scalar(&mut self) -> Option<Value> {
        match self.peek()? {
            b'"' => self.string().map(Value::Text),
            b't' => self.word(b"true", Value::Bool(true)),
            b'f' => self.word(b"false", Value::Bool(false)),
            b'n' => self.word(b"null", Value::Null),
            _ => self.number(),
        }
    }

    fn word(&mut self, word: &[u8], value: Value) -> Option<Value> {
        self.s.get(self.i..)?.starts_with(word).then(|| {
            self.i += word.len();
            value
        })
    }

    fn digits(&mut self) -> Option<()> {
        let from = self.i;
        while matches!(self.peek(), Some(b'0'..=b'9')) {
            self.i += 1;
        }
        (self.i > from).then_some(())
    }

    fn number(&mut self) -> Option<Value> {
        let from = self.i;
        let _ = self.eat(b'-');
        if self.eat(b'0').is_none() {
            self.digits()?;
        }
        if self.eat(b'.').is_some() {
            self.digits()?;
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.i += 1;
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.i += 1;
            }
            self.digits()?;
        }
        let text = std::str::from_utf8(self.s.get(from..self.i)?).ok()?;
        text.parse().ok().map(Value::Number)
    }

    fn string(&mut self) -> Option<Vec<u8>> {
        self.eat(b'"')?;
        let mut out = Vec::new();
        loop {
            let from = self.i;
            while !matches!(self.peek()?, b'"' | b'\\' | 0..=0x1f) {
                self.i += 1;
            }
            out.extend_from_slice(self.s.get(from..self.i)?);
            match self.peek()? {
                b'"' => {
                    self.i += 1;
                    return Some(out);
                }
                b'\\' => {
                    self.i += 1;
                    self.escape(&mut out)?;
                }
                _ => return None,
            }
        }
    }

    fn escape(&mut self, out: &mut Vec<u8>) -> Option<()> {
        let b = self.peek()?;
        self.i += 1;
        out.push(match b {
            b'"' | b'\\' | b'/' => b,
            b'b' => 0x08,
            b'f' => 0x0c,
            b'n' => b'\n',
            b'r' => b'\r',
            b't' => b'\t',
            b'u' => {
                let hex = self.s.get(self.i..self.i + 4)?;
                let unit = hex.iter().try_fold(0u16, |n, b| {
                    Some(n << 4 | (*b as char).to_digit(16)? as u16)
                })?;
                self.i += 4;
                push_unit(out, unit);
                return Some(());
            }
            _ => return None,
        });
        Some(())
    }
}

/// The number an object key is, when it is an array index: a whole number below 2^32 - 1 with no leading zero.
fn array_index(key: &[u8]) -> Option<u32> {
    let plain = match key {
        [b'0'] => true,
        [b'1'..=b'9', rest @ ..] => rest.len() < 10 && rest.iter().all(u8::is_ascii_digit),
        _ => false,
    };
    if !plain {
        return None;
    }
    let n: u32 = std::str::from_utf8(key).ok()?.parse().ok()?;
    (n != u32::MAX).then_some(n)
}

/// An object's members as they are read. Past a few, a map finds the key that is there already.
#[derive(Default)]
struct Members {
    list: Vec<(Key, Value)>,
    places: HashMap<Vec<u8>, usize>,
    indices: bool,
}

const FEW: usize = 32;

impl Members {
    fn put(&mut self, key: Vec<u8>, value: Value) {
        let at = if self.list.len() < FEW {
            self.list.iter().position(|(k, _)| **k == *key)
        } else {
            if self.places.is_empty() {
                let places = self.list.iter().enumerate();
                self.places = places.map(|(i, (k, _))| (k.to_vec(), i)).collect();
            }
            self.places.get(&key).copied()
        };
        if let Some(member) = at.and_then(|i| self.list.get_mut(i)) {
            member.1 = value;
            return;
        }
        self.indices |= array_index(&key).is_some();
        if self.list.len() >= FEW {
            self.places.insert(key.clone(), self.list.len());
        }
        self.list.push((Cow::Owned(key), value));
    }

    /// The members in the order JavaScript lists them: the array indices ascending, then the rest as they came.
    fn in_order(mut self) -> Vec<(Key, Value)> {
        if self.indices {
            self.list
                .sort_by_key(|(k, _)| array_index(k).map_or(u64::MAX, u64::from));
        }
        self.list.shrink_to_fit();
        self.list
    }
}

/// `JSON.stringify(value)`.
pub fn write(out: &mut Vec<u8>, value: &Value) {
    match value {
        Value::Null => out.extend_from_slice(b"null"),
        Value::Bool(b) => out.extend_from_slice(if *b { b"true" } else { b"false" }),
        Value::Number(n) => push_number(out, *n),
        Value::Text(s) => write_text(out, s),
        Value::List(items) => write_list(out, items, write),
        Value::Object(members) => write_object(out, members.iter().map(|(k, v)| (&**k, v)), write),
    }
}

/// A list, each item written by `item`.
pub fn write_list<T>(
    out: &mut Vec<u8>,
    items: impl IntoIterator<Item = T>,
    item: impl Fn(&mut Vec<u8>, T),
) {
    out.push(b'[');
    for (i, x) in items.into_iter().enumerate() {
        if i > 0 {
            out.push(b',');
        }
        item(out, x);
    }
    out.push(b']');
}

/// An object, each member's value written by `value`.
pub fn write_object<'k, T>(
    out: &mut Vec<u8>,
    members: impl IntoIterator<Item = (&'k [u8], T)>,
    value: impl Fn(&mut Vec<u8>, T),
) {
    out.push(b'{');
    for (i, (k, v)) in members.into_iter().enumerate() {
        if i > 0 {
            out.push(b',');
        }
        write_text(out, k);
        out.push(b':');
        value(out, v);
    }
    out.push(b'}');
}

/// A string as `JSON.stringify` quotes it: a lone surrogate by its escape, U+2028 as it is.
pub fn write_text(out: &mut Vec<u8>, s: &[u8]) {
    out.push(b'"');
    let mut from = 0;
    for (i, b) in s.iter().copied().enumerate() {
        let short = match b {
            b'"' | b'\\' => b,
            0x08 => b'b',
            0x09 => b't',
            0x0a => b'n',
            0x0c => b'f',
            0x0d => b'r',
            0..=0x1f => 0,
            // ED A0 and up is a surrogate: whole text never holds one.
            0xed if s.get(i + 1).is_some_and(|n| *n >= 0xa0) => 0,
            _ => continue,
        };
        out.extend_from_slice(s.get(from..i).unwrap_or_default());
        from = i + 1;
        if short != 0 {
            out.extend_from_slice(&[b'\\', short]);
        } else {
            let (c, n) = crate::text::decode(s, i);
            push_escape(out, c);
            from = i + n;
        }
    }
    out.extend_from_slice(s.get(from..).unwrap_or_default());
    out.push(b'"');
}

fn push_escape(out: &mut Vec<u8>, unit: u32) {
    out.extend_from_slice(format!("\\u{unit:04x}").as_bytes());
}

/// Python's `json.dumps(s)`: `JSON.stringify`'s text with every UTF-16 unit past ASCII as its escape.
pub fn write_text_ascii(out: &mut Vec<u8>, s: &[u8]) {
    let mut quoted = Vec::with_capacity(s.len() + 2);
    write_text(&mut quoted, s);
    for (_, c) in cps(&quoted) {
        if c < 0x80 {
            out.push(c as u8);
        } else if c < 0x10000 {
            push_escape(out, c);
        } else {
            push_escape(out, 0xd800 + ((c - 0x10000) >> 10));
            push_escape(out, 0xdc00 + ((c - 0x10000) & 0x3ff));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn round(text: &str) -> String {
        let mut out = Vec::new();
        match parse_file(text.as_bytes()) {
            Ok(v) => write(&mut out, &v),
            Err(f) => return format!("{f:?}"),
        }
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn numbers_keys_and_halves_come_back_as_javascript_writes_them() {
        for (text, back) in [
            ("[1e21,1e20,-0,1.50,1e-7,0.000001,5e-324,123456789012345680000,9007199254740993]",
             "[1e+21,100000000000000000000,0,1.5,1e-7,0.000001,5e-324,123456789012345680000,9007199254740992]"),
            (r#"{"b":1,"4294967295":1,"4294967294":2,"7":5,"07":6,"b":3,"-1":7}"#,
             r#"{"7":5,"4294967294":2,"b":3,"4294967295":1,"07":6,"-1":7}"#),
            (r#"["\ud83d\udc09","\ud83d","\udc09\ud83d","\u001f\/\u007f"]"#,
             "[\"\u{1f409}\",\"\\ud83d\",\"\\udc09\\ud83d\",\"\\u001f/\u{7f}\"]"),
            ("{\"a\":1e400,\"a\":1}", "{\"a\":1}"),
            ("[1e400]", "NumberOutOfRange"),
            ("[01]", "NotJson"),
            ("\u{feff}\u{feff}1", "NotJson"),
            ("\u{feff} 1 ", "1"),
        ] {
            assert_eq!(round(text), back, "{text}");
        }
        assert_eq!(round(&"[".repeat(201)), "TooDeep");
        assert_eq!(round(&"[".repeat(200)), "NotJson");
        let deepest = "[".repeat(200) + &"]".repeat(200);
        assert_eq!(round(&deepest), deepest);
    }

    #[test]
    fn a_repeated_key_among_many_keeps_its_place() {
        let keys: Vec<String> = (0..100).map(|i| format!("\"k{i}\":{i}")).collect();
        let text = format!("{{{},\"k7\":\"x\",\"k90\":\"y\"}}", keys.join(","));
        let want = format!("{{{}}}", keys.join(","))
            .replace("\"k7\":7,", "\"k7\":\"x\",")
            .replace("\"k90\":90", "\"k90\":\"y\"");
        assert_eq!(round(&text), want);
    }
}
