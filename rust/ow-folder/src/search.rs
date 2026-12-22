//! The search: every word of the question in an element's text, name hits first.

use crate::collate::Collation;
use crate::json::{write_list, write_object, write_text, Value};
use crate::query::{held, limit, Query};
use crate::refusal::{invalid, Refusal};
use crate::schema::{type_id, type_words, TypeId, SEARCHED};
use crate::serve::{Elements, Served};
use crate::tables::TYPES;
use crate::text::{count, cps, decode, push_number, py_squeeze, py_strip};
use crate::unicode::{is_word, is_word_folded, same, to_lower};
use crate::Answer;
use std::cmp::Ordering;

const MIN_Q: usize = 2;
const MAX_Q: usize = 200;
const LIMIT_DEFAULT: f64 = 50.0;
const LIMIT_MAX: usize = 200;
const SNIPPET: usize = 160;
const LEAD: usize = 60;
const PARAMS: [&str; 3] = ["q", "type", "limit"];

/// A word to find.
struct Word {
    /// Its code points, each as the one that stands for all it folds with.
    chars: Vec<u32>,
    /// Which bytes a text's match can begin with.
    begins: [bool; 256],
}

/// The words of a question: its lower case, cut at everything that is no letter, digit or underscore, each once.
fn words_of(q: &str) -> Vec<Word> {
    let lower = to_lower(q.as_bytes());
    let chars: Vec<u32> = cps(&lower).map(|(_, c)| c).collect();
    let mut seen: Vec<&[u32]> = Vec::new();
    for word in chars.split(|c| !is_word(*c)) {
        if !word.is_empty() && !seen.contains(&word) {
            seen.push(word);
        }
    }
    seen.into_iter().map(Word::new).collect()
}

impl Word {
    fn new(word: &[u32]) -> Word {
        let chars: Vec<u32> = word.iter().map(|c| same(*c)).collect();
        let first = chars.first().copied().unwrap_or(0);
        let mut begins = [false; 256];
        for (b, begins) in (0u32..).zip(&mut begins) {
            // An ASCII byte is its own character. Any other may lead one that folds with the first.
            *begins = b >= 0xc0 || (b < 0x80 && same(b) == first);
        }
        Word { chars, begins }
    }

    /// The byte where the text first holds the word in any case, with no letter, digit or underscore beside it.
    fn find(&self, text: &[u8]) -> Option<usize> {
        let mut from = 0;
        while let Some(rest) = text.get(from..) {
            let begins = |b: &u8| self.begins[usize::from(*b)];
            let start = from + rest.iter().position(begins)?;
            if self.ends_whole(text, start) && !ends_in_word(&text[..start]) {
                return Some(start);
            }
            from = start + 1;
        }
        None
    }

    /// Whether the word is what stands at `start`, and ends there as a word.
    fn ends_whole(&self, text: &[u8], start: usize) -> bool {
        let mut i = start;
        for want in &self.chars {
            if i >= text.len() {
                return false;
            }
            let (c, n) = decode(text, i);
            if same(c) != *want {
                return false;
            }
            i += n;
        }
        i >= text.len() || !is_word_folded(decode(text, i).0)
    }
}

/// Whether the text's last code point is a letter, a digit or an underscore.
fn ends_in_word(text: &[u8]) -> bool {
    let last = text.iter().rposition(|b| b & 0xc0 != 0x80);
    last.is_some_and(|i| is_word_folded(decode(text, i).0))
}

/// `String(value)`, or `None` where JavaScript throws: an object with a `toString` of its own, which no JSON value
/// can answer a call with.
fn string_of(value: &Value) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    match value {
        Value::Null => out.extend_from_slice(b"null"),
        Value::Bool(b) => out.extend_from_slice(b.to_string().as_bytes()),
        Value::Number(n) => push_number(&mut out, *n),
        Value::Text(s) => out.extend_from_slice(s),
        Value::List(items) => {
            for (i, x) in items.iter().enumerate() {
                if i > 0 {
                    out.push(b',');
                }
                if *x != Value::Null {
                    out.extend(string_of(x)?);
                }
            }
        }
        Value::Object(members) => {
            if members.iter().any(|(k, _)| **k == *b"toString") {
                return None;
            }
            out.extend_from_slice(b"[object Object]");
        }
    }
    Some(out)
}

struct Hit<'a> {
    /// 0 when the name alone holds every word.
    tier: u8,
    served: &'a Served,
    /// The name as text, and in lower case.
    name: Vec<u8>,
    lower: Vec<u8>,
}

/// Up to `SNIPPET` code points of a text around the code point `at`, cut at a space where it is cut.
fn snippet(text: &[u8], at: usize) -> &[u8] {
    let starts: Vec<usize> = cps(text).map(|(i, _)| i).collect();
    let total = starts.len();
    if total <= SNIPPET {
        return text;
    }
    let is_space = |i: &usize| starts.get(*i).and_then(|b| text.get(*b)) == Some(&b' ');
    let mut start = at.saturating_sub(LEAD).min(total - SNIPPET);
    let mut end = start + SNIPPET;
    if start > 0 {
        if let Some(space) = (start..at).find(is_space) {
            start = space + 1;
        }
    }
    if end < total {
        if let Some(space) = (at..end).rev().find(is_space) {
            end = space;
        }
    }
    let byte = |i: usize| starts.get(i).copied().unwrap_or(text.len());
    text.get(byte(start)..byte(end)).unwrap_or_default()
}

/// The first field that holds every word, else the first that holds any, and the snippet around its first match.
fn locate(served: &Served, words: &[Word]) -> (&'static str, Vec<u8>) {
    let mut best: Option<(&'static str, Vec<u8>, usize)> = None;
    for (at, field) in &SEARCHED[served.type_id] {
        let text = py_squeeze(served.text_at(*at).unwrap_or_default());
        let found: Vec<usize> = words.iter().filter_map(|w| w.find(&text)).collect();
        let Some(first) = found.iter().min() else {
            continue;
        };
        let at = count(&text[..*first]);
        if found.len() == words.len() {
            best = Some((field, text, at));
            break;
        }
        if best.is_none() {
            best = Some((field, text, at));
        }
    }
    let (field, text, at) = best.unwrap_or_else(|| {
        let name = served.text("name").unwrap_or_default();
        ("name", py_squeeze(name), 0)
    });
    (field, snippet(&text, at).to_vec())
}

fn write_row(out: &mut Vec<u8>, served: &Served, words: &[Word]) {
    let (field, snippet) = locate(served, words);
    let own = |name: &str| served.value(name).clone();
    let word = |s: &[u8]| Value::Text(s.to_vec());
    let mut row = vec![
        ("type", own("type")),
        ("id", own("id")),
        ("name", own("name")),
        ("supertype", own("supertype")),
        ("subtype", own("subtype")),
        ("field", word(field.as_bytes())),
        ("snippet", word(&snippet)),
    ];
    if served.is_known_of() {
        row.push(("known_of", Value::Bool(true)));
    }
    let row = row.iter().map(|(k, v)| (k.as_bytes(), v));
    write_object(out, row, crate::json::write);
}

fn hits<'a>(elements: &'a Elements, words: &[Word], only: Option<TypeId>) -> Vec<Hit<'a>> {
    let mut hits = Vec::new();
    for t in (0..TYPES.len()).filter(|t| only.is_none_or(|o| o == *t)) {
        for served in elements.of_type(t) {
            let texts: Vec<&[u8]> = SEARCHED[t]
                .iter()
                .filter_map(|(at, _)| served.text_at(*at))
                .collect();
            if !words
                .iter()
                .all(|w| texts.iter().any(|s| w.find(s).is_some()))
            {
                continue;
            }
            let named = |s: &[u8]| words.iter().all(|w| w.find(s).is_some());
            hits.push(Hit {
                tier: u8::from(!served.text("name").is_some_and(named)),
                served,
                name: Vec::new(),
                lower: Vec::new(),
            });
        }
    }
    hits
}

/// The answer, a refusal, or `None` where the TypeScript throws while it sorts (see `string_of`).
pub fn search_answer(
    elements: &Elements,
    collation: &Collation,
    q: &Query,
) -> Result<Option<Answer>, Refusal> {
    if let Some(key) = q.keys().find(|k| !PARAMS.contains(k)) {
        let known = PARAMS.join(", ");
        return Err(invalid(
            format!("Unknown query parameter '{key}'. Parameters: {known}."),
            key,
        ));
    }
    let text = py_strip(q.get("q").unwrap_or_default());
    if text.is_empty() {
        return Err(invalid(
            format!("q is required: {MIN_Q} to {MAX_Q} characters."),
            "q",
        ));
    }
    let length = text.chars().count();
    if !(MIN_Q..=MAX_Q).contains(&length) {
        return Err(invalid(
            format!("q must be {MIN_Q} to {MAX_Q} characters (it has {length})."),
            "q",
        ));
    }
    let words = words_of(text);
    if words.is_empty() {
        return Err(invalid(
            "q must hold at least one word (letters or digits).",
            "q",
        ));
    }
    let only = match q.get("type").filter(|t| !t.is_empty()) {
        None => None,
        Some(word) => Some(type_id(word.as_bytes()).ok_or_else(|| {
            let types = type_words();
            invalid(format!("Unknown type '{word}'. Types: {types}."), "type")
        })?),
    };
    let asked = q.get("limit").map_or(Ok(LIMIT_DEFAULT), limit)?;
    if !asked.is_finite() {
        return Err(invalid("limit must be an integer.", "limit"));
    }
    let limit = held(asked, LIMIT_MAX);

    let mut hits = hits(elements, &words, only);
    // Name hits first, then the type's place. Hits come type by type, so a stable sort by tier gives both.
    hits.sort_by_key(|h| h.tier);
    let group = |h: &Hit| (h.tier, h.served.type_id);
    for peers in hits.chunk_by_mut(|a, b| group(a) == group(b)) {
        if peers.len() < 2 {
            continue;
        }
        for hit in peers.iter_mut() {
            let Some(name) = string_of(hit.served.value("name")) else {
                return Ok(None);
            };
            hit.lower = to_lower(&name);
            hit.name = name;
        }
        peers.sort_by(|a, b| -> Ordering {
            collation
                .compare(&a.lower, &b.lower)
                .then_with(|| collation.compare(&a.name, &b.name))
                .then_with(|| a.name.cmp(&b.name))
                .then_with(|| a.served.id().cmp(b.served.id()))
        });
    }

    let page = &hits[..limit.min(hits.len())];
    let mut out = b"{\"query\":".to_vec();
    write_text(&mut out, text.as_bytes());
    out.extend_from_slice(b",\"results\":");
    write_list(&mut out, page, |out, h| write_row(out, h.served, &words));
    let truncated = hits.len() > limit;
    out.extend_from_slice(
        format!(",\"count\":{},\"truncated\":{truncated}}}", page.len()).as_bytes(),
    );
    Ok(Some(Answer::new(200, out)))
}
