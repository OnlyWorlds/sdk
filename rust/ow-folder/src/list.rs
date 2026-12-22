//! A type's list and one element.

use crate::json::{parse_members, write_list, write_text_ascii, Value};
use crate::query::{expand, fields, held, limit, parts, Query};
use crate::refusal::{invalid, not_found, Refusal};
use crate::schema::{Kind, TypeId};
use crate::serve::{Elements, Place, Served};
use crate::tables::TYPES;
use crate::text::{fold, push_number, py_int, py_repr, py_strip, uuid_key, uuid_text};
use crate::unicode::upper_each;
use crate::Answer;
use std::cmp::Ordering;
use std::collections::HashSet;

const RESERVED: [&str; 4] = ["limit", "cursor", "expand", "fields"];
const FILTERS: [&str; 6] = [
    "name",
    "name__icontains",
    "supertype",
    "subtype",
    "ids",
    "created_by",
];
const LIMIT_DEFAULT: f64 = 100.0;
const LIMIT_MAX: usize = 1000;
const IDS_MAX: usize = 200;

/// The links a list filters by, each with the member that holds its id.
fn link_filters(type_id: TypeId) -> impl Iterator<Item = (&'static str, &'static str)> {
    let def = &TYPES[type_id];
    let single = def.of(Kind::Single).map(|f| (f.name, f.name));
    single.chain(def.generic.iter().map(|g| (g.name, g.id_col)))
}

fn has_characters(type_id: TypeId) -> bool {
    TYPES[type_id]
        .of(Kind::Multi)
        .any(|f| f.name == "characters")
}

/// A link filter's value: `None` for an empty one (the rows with no link), else the id.
fn link_value(raw: &str, name: &str) -> Result<Option<u128>, Refusal> {
    let value = py_strip(raw);
    if value.is_empty() {
        return Ok(None);
    }
    match uuid_key(value.as_bytes()) {
        Some(key) => Ok(Some(key)),
        None => Err(invalid(format!("{name} must be a UUID."), name)),
    }
}

fn key_of(value: &Value) -> Option<u128> {
    uuid_key(value.as_text()?)
}

fn ids_of(raw: &str) -> Result<HashSet<u128>, Refusal> {
    let parts = parts(raw);
    let refuse = |why: String| Err(invalid(why, "ids"));
    if parts.is_empty() {
        return refuse("ids must be a comma-separated list of ids.".to_owned());
    }
    if parts.len() > IDS_MAX {
        let got = parts.len();
        return refuse(format!("ids takes at most {IDS_MAX} ids (got {got})."));
    }
    let mut ids = HashSet::new();
    for p in parts {
        let Some(key) = uuid_key(p.as_bytes()) else {
            return refuse(format!(
                "ids must be a comma-separated list of ids; {} is not one.",
                py_repr(p)
            ));
        };
        ids.insert(key);
    }
    Ok(ids)
}

fn check_keys(type_id: TypeId, q: &Query) -> Result<(), Refusal> {
    let mut filters = FILTERS.to_vec();
    if has_characters(type_id) {
        filters.push("characters");
    }
    filters.extend(link_filters(type_id).map(|(name, _)| name));
    for key in q.keys() {
        if key == "ordering" {
            return Err(invalid(
                "ordering is not supported: lists come in change order (the order the cursor walks). Sort the results on your side.",
                "ordering",
            ));
        }
        if !RESERVED.contains(&key) && !filters.contains(&key) {
            let filters = filters.join(", ");
            return Err(invalid(
                format!("Unknown filter '{key}'. Filters: {filters}."),
                key,
            ));
        }
    }
    Ok(())
}

/// The rows the query's filters keep, checked and applied in the server's order.
fn filter(rows: &mut Vec<&Served>, type_id: TypeId, q: &Query) -> Result<(), Refusal> {
    if let Some(name) = q.get("name") {
        rows.retain(|r| r.text("name") == Some(name.as_bytes()));
    }
    let contains = q.get("name__icontains").unwrap_or_default();
    if !contains.is_empty() {
        let needle = upper_each(contains.as_bytes());
        let holds = |name: &[u8]| holds_bytes(&upper_each(name), &needle);
        rows.retain(|r| r.text("name").is_some_and(holds));
    }
    for field in ["supertype", "subtype"] {
        if let Some(raw) = q.get(field) {
            let want = fold(raw.as_bytes());
            rows.retain(|r| r.text(field).is_some_and(|v| fold(v) == want));
        }
    }
    if let Some(raw) = q.get("characters").filter(|_| has_characters(type_id)) {
        let want = link_value(raw, "characters")?;
        rows.retain(|r| match (r.value("characters"), want) {
            (Value::List(items), None) => items.is_empty(),
            (Value::List(items), want) => items.iter().any(|v| key_of(v) == want),
            _ => false,
        });
    }
    for (name, column) in link_filters(type_id) {
        if let Some(raw) = q.get(name) {
            match link_value(raw, name)? {
                None => rows.retain(|r| r.value(column).is_unset()),
                want => rows.retain(|r| key_of(r.value(column)) == want),
            }
        }
    }
    if let Some(raw) = q.get("ids") {
        let ids = ids_of(raw)?;
        rows.retain(|r| uuid_key(r.id()).is_some_and(|key| ids.contains(&key)));
    }
    if let Some(raw) = q.get("created_by") {
        let value = py_strip(raw);
        if value == "owner" {
            rows.retain(|r| *r.value("created_by") == Value::Null);
        } else {
            let member = uuid_key(value.as_bytes());
            if member.is_none() {
                return Err(invalid(
                    "created_by must be a membership id (as GET /members lists them) or owner.",
                    "created_by",
                ));
            }
            rows.retain(|r| key_of(r.value("created_by")) == member);
        }
    }
    Ok(())
}

fn holds_bytes(text: &[u8], part: &[u8]) -> bool {
    text.windows(part.len()).any(|w| w == part)
}

const BASE64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// The cursor after a place: its JSON in URL-safe base 64, padded.
fn encode_cursor(place: &Place) -> Vec<u8> {
    let mut raw = b"{\"s\": ".to_vec();
    match place.seq {
        Some(n) => push_number(&mut raw, n),
        None => raw.extend_from_slice(b"null"),
    }
    raw.extend_from_slice(b", \"i\": ");
    write_text_ascii(&mut raw, place.id);
    raw.push(b'}');
    let mut out = Vec::with_capacity(raw.len() / 3 * 4 + 4);
    for three in raw.chunks(3) {
        let bits = three.iter().fold(0, |n, b| n << 8 | usize::from(*b)) << (8 * (3 - three.len()));
        for k in 0..4 {
            out.push(if k > three.len() {
                b'='
            } else {
                BASE64[bits >> (18 - 6 * k) & 63]
            });
        }
    }
    out
}

/// Base 64 in either alphabet, padded; bits left over at the end are dropped.
fn decode_base64(text: &str) -> Option<Vec<u8>> {
    let body = text
        .strip_suffix("==")
        .or_else(|| text.strip_suffix('='))
        .unwrap_or(text);
    if !text.len().is_multiple_of(4) {
        return None;
    }
    let mut out = Vec::with_capacity(body.len() / 4 * 3 + 3);
    let mut bits = 0u32;
    let mut held = 0;
    for b in body.bytes() {
        let b = match b {
            b'+' => b'-',
            b'/' => b'_',
            b => b,
        };
        let six = BASE64.iter().position(|x| *x == b)?;
        bits = bits << 6 | six as u32;
        held += 6;
        if held >= 8 {
            held -= 8;
            out.push((bits >> held) as u8);
            bits &= (1 << held) - 1;
        }
    }
    Some(out)
}

/// A cursor's place: its `s` and `i`, or `None` when it is no cursor.
fn decode_cursor(cursor: &str) -> Option<(Option<f64>, Vec<u8>)> {
    let mut members = parse_members(&decode_base64(cursor)?)?;
    let mut take = |name: &[u8]| {
        let member = members.iter_mut().find(|(k, _)| **k == *name)?;
        Some(std::mem::replace(&mut member.1, Value::Null))
    };
    let seq = match take(b"s")? {
        Value::Null => None,
        Value::Number(n) if n.is_finite() => Some(n.trunc()),
        Value::Text(s) => Some(py_int(std::str::from_utf8(&s).ok()?)?),
        _ => return None,
    };
    match take(b"i")? {
        Value::Text(id) => Some((seq, id)),
        _ => None,
    }
}

pub fn list_answer(elements: &Elements, type_id: TypeId, q: &Query) -> Result<Answer, Refusal> {
    check_keys(type_id, q)?;
    let mut rows = elements.walk(type_id);
    filter(&mut rows, type_id, q)?;
    let expand = expand(type_id, q)?;
    let fields = fields(type_id, q)?;
    let limit = held(q.get("limit").map_or(Ok(LIMIT_DEFAULT), limit)?, LIMIT_MAX);
    let mut rest = rows.as_slice();
    if let Some(cursor) = q.get("cursor").filter(|c| !c.is_empty()) {
        let (seq, id) =
            decode_cursor(cursor).ok_or_else(|| invalid("Invalid cursor.", "cursor"))?;
        let after = Place { seq, id: &id };
        let from = rest.partition_point(|r| r.place().compare(&after) != Ordering::Greater);
        rest = rest.get(from..).unwrap_or_default();
    }
    let has_more = rest.len() > limit;
    let page = &rest[..limit.min(rest.len())];

    let mut out = b"{\"data\":".to_vec();
    write_list(&mut out, page, |out, r| {
        elements.write_shaped(out, r, &expand, fields.as_deref())
    });
    let next = page.last().filter(|_| has_more);
    out.extend_from_slice(b",\"has_more\":");
    out.extend_from_slice(if has_more { b"true" } else { b"false" });
    out.extend_from_slice(b",\"next_cursor\":");
    match next {
        Some(last) => {
            out.push(b'"');
            out.extend(encode_cursor(&last.place()));
            out.push(b'"');
        }
        None => out.extend_from_slice(b"null"),
    }
    out.push(b'}');
    Ok(Answer::new(200, out))
}

pub fn get_answer(
    elements: &Elements,
    type_id: TypeId,
    raw_id: &str,
    q: &Query,
) -> Result<Answer, Refusal> {
    let key = uuid_key(raw_id.as_bytes()).ok_or_else(|| invalid("id must be a UUID.", "id"))?;
    let served = elements.find(type_id, key).ok_or_else(|| {
        let (word, id) = (TYPES[type_id].name, uuid_text(key));
        not_found(format!("{word} '{id}' not found."))
    })?;
    let expand = expand(type_id, q)?;
    let fields = fields(type_id, q)?;
    let mut out = Vec::new();
    elements.write_shaped(&mut out, served, &expand, fields.as_deref());
    Ok(Answer::new(200, out))
}
