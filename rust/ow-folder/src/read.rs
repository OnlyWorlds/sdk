//! A world folder read as the Folder Format reads one: which files count, in what order, and what each became.

use crate::json::{parse_file, Fault, Key, Value};
use crate::schema::{type_id, TypeId};
use crate::unicode::{nfc, simple_case_fold};
use crate::Entry;
use std::collections::HashSet;

/// A file served as an element: its type, its id as written, and what the file holds.
pub struct Element {
    pub type_id: TypeId,
    pub id: Vec<u8>,
    pub body: Vec<(Key, Value)>,
}

/// A fixed name held only in another case, beside the name the format wants.
pub struct Misnamed {
    pub found: String,
    pub wanted: String,
}

pub enum World {
    /// `world.json`'s members, without the link and key a folder may hold.
    Read(Vec<(Key, Value)>),
    Misnamed(Misnamed),
    /// The text cannot be read.
    Broken(Fault),
    /// There is none that parses with an id.
    Absent,
}

/// Whether the name ends in `.json`, `.tmp` or the like in any case (an ASCII matter: no other letter folds to one).
fn ends_folded(name: &str, end: &str) -> bool {
    let from = name.len().checked_sub(end.len());
    let tail = from.and_then(|at| name.as_bytes().get(at..));
    tail.is_some_and(|t| t.eq_ignore_ascii_case(end.as_bytes()))
}

/// A browser's or an editor's swap file. (Atlas's bookkeeping under `.atlas/` is passed over with every dot name.)
pub fn is_transient(path: &str) -> bool {
    ends_folded(path, ".crswap") || ends_folded(path, ".tmp")
}

/// A name as the format compares names: NFC, then simple case folding.
pub fn fold_name(name: &str) -> Vec<u8> {
    simple_case_fold(nfc(name).as_bytes())
}

fn misnamed_fixed_name(paths: &[(String, bool)]) -> Option<Misnamed> {
    // Each first part once, in the order they came, and whether anything sits under it.
    let mut firsts: Vec<(&str, bool)> = Vec::new();
    let mut seen = HashSet::new();
    let folders: HashSet<&str> = paths.iter().filter(|p| p.1).map(|p| p.0.as_str()).collect();
    for (first, _) in paths {
        if seen.insert(first.as_str()) {
            firsts.push((first, folders.contains(first.as_str())));
        }
    }
    for (name, is_folder) in [("world.json", false), ("elements", true), ("spatial", true)] {
        if firsts.contains(&(name, is_folder)) {
            continue;
        }
        let other = firsts.iter().find(|(first, folder)| {
            *folder == is_folder && *first != name && fold_name(first) == name.as_bytes()
        });
        if let Some((first, _)) = other {
            let end = if is_folder { "/" } else { "" };
            return Some(Misnamed {
                found: format!("{first}{end}"),
                wanted: format!("{name}{end}"),
            });
        }
    }
    None
}

/// The type folder a path's first two parts name, and whether it is the older layout's.
fn type_folder(top: &str, dir: &str) -> Option<(bool, TypeId)> {
    let id = type_id(dir.as_bytes())?;
    match top {
        "elements" => Some((false, id)),
        "spatial" if ["map", "pin", "zone", "marker"].contains(&dir) => Some((true, id)),
        _ => None,
    }
}

fn text_of<'a>(body: &'a [(Key, Value)], key: &[u8]) -> Option<&'a [u8]> {
    body.iter().find(|(k, _)| **k == *key)?.1.as_text()
}

fn id_of(body: &[(Key, Value)]) -> Option<Vec<u8>> {
    text_of(body, b"id")
        .filter(|id| !id.is_empty())
        .map(<[u8]>::to_vec)
}

/// Read the entries once: the world, and the elements in the order they are kept.
pub fn read_folder(entries: Vec<Entry>) -> (World, Vec<Element>) {
    let mut world = None;
    let mut fault = None;
    let mut found = Vec::new();
    let mut firsts = Vec::with_capacity(entries.len());
    for entry in entries {
        let segments: Vec<&str> = entry.path.split('/').collect();
        let first = segments.first().copied().unwrap_or_default();
        firsts.push((first.to_owned(), segments.len() > 1));
        if segments.iter().any(|s| s.starts_with('.')) || is_transient(&entry.path) {
            continue;
        }
        if entry.path == "world.json" {
            match parse_file(&entry.data) {
                Err(why) => fault = Some(why),
                Ok(Value::Object(mut body)) if id_of(&body).is_some() => {
                    body.retain(|(k, _)| **k != *b"api");
                    world = Some(body);
                }
                Ok(_) => {}
            }
            continue;
        }
        let [top, dir, name] = segments[..] else {
            continue;
        };
        // An extension in another spelling (`.JSON`) is not read.
        if !name.ends_with(".json") {
            continue;
        }
        if let Some((legacy, dir)) = type_folder(top, dir) {
            found.push((legacy, dir, entry));
        }
    }
    if let Some(misnamed) = misnamed_fixed_name(&firsts) {
        return (World::Misnamed(misnamed), Vec::new());
    }
    let world = match (world, fault) {
        (Some(body), _) => World::Read(body),
        (None, Some(fault)) => World::Broken(fault),
        (None, None) => World::Absent,
    };
    // `elements/` before `spatial/`, then by path in code point order, which UTF-8's byte order is.
    found.sort_by(|a, b| (a.0, &a.2.path).cmp(&(b.0, &b.2.path)));

    let mut elements = Vec::with_capacity(found.len());
    let mut seen = HashSet::new();
    for (_, dir, entry) in found {
        let Ok(Value::Object(body)) = parse_file(&entry.data) else {
            continue;
        };
        let Some(id) = id_of(&body) else {
            continue;
        };
        // The same id is the id written the same: another spelling is another element.
        if !seen.insert(id.clone()) {
            continue;
        }
        let type_id = text_of(&body, b"type").and_then(type_id).unwrap_or(dir);
        elements.push(Element { type_id, id, body });
    }
    (world, elements)
}
