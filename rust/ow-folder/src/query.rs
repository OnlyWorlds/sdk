//! A request's query, and the parameters more than one route reads.

use crate::refusal::{invalid, unknown_fields, Refusal};
use crate::schema::{is_extension, Kind, TypeId, OUTPUTS};
use crate::tables::TYPES;
use crate::text::{py_int, py_strip};
use url::Url;

/// A query as the server's routes read it: the last value of a key counts, the keys keep their first order.
pub struct Query(Vec<(String, String)>);

impl Query {
    pub fn of(url: &Url) -> Query {
        Query(url.query_pairs().into_owned().collect())
    }

    pub fn has(&self, key: &str) -> bool {
        self.get(key).is_some()
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        let last = self.0.iter().rev().find(|(k, _)| k == key)?;
        Some(&last.1)
    }

    pub fn keys(&self) -> impl Iterator<Item = &str> {
        self.0.iter().map(|(k, _)| k.as_str())
    }
}

/// A comma-separated value's parts, trimmed, the empty ones left out.
pub fn parts(raw: &str) -> Vec<&str> {
    raw.split(',')
        .map(py_strip)
        .filter(|p| !p.is_empty())
        .collect()
}

/// The links `expand` names, each one the type has.
pub fn expand(type_id: TypeId, q: &Query) -> Result<Vec<String>, Refusal> {
    let def = &TYPES[type_id];
    let links = |n: &str| {
        let link = |k| k == Kind::Single || k == Kind::Multi;
        def.fields.iter().any(|f| f.name == n && link(f.kind))
            || def
                .generic
                .iter()
                .any(|g| [g.name, g.type_col, g.id_col].contains(&n))
    };
    let names = parts(q.get("expand").unwrap_or_default());
    if let Some(n) = names.iter().find(|n| !links(n)) {
        return Err(invalid(
            format!("Cannot expand non-link field: {n}"),
            "expand",
        ));
    }
    Ok(names.into_iter().map(str::to_owned).collect())
}

/// The fields `fields` names, or `None` when it is absent or empty: all of them.
pub fn fields(type_id: TypeId, q: &Query) -> Result<Option<Vec<String>>, Refusal> {
    let raw = q.get("fields").unwrap_or_default();
    if raw.is_empty() {
        return Ok(None);
    }
    let names: Vec<String> = parts(raw).into_iter().map(str::to_owned).collect();
    let mut unknown: Vec<String> = Vec::new();
    for n in &names {
        let known = OUTPUTS[type_id].contains(&n.as_str()) || is_extension(n.as_bytes());
        if !known && !unknown.contains(n) {
            unknown.push(n.clone());
        }
    }
    if unknown.is_empty() {
        Ok(Some(names))
    } else {
        Err(unknown_fields(type_id, unknown))
    }
}

pub fn limit(raw: &str) -> Result<f64, Refusal> {
    py_int(raw).ok_or_else(|| invalid("limit must be an integer.", "limit"))
}

/// A limit held between 1 and `most`.
pub fn held(limit: f64, most: usize) -> usize {
    limit.clamp(1.0, most as f64) as usize
}
