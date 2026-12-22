//! A world folder as a source of the OnlyWorlds API's read answers: the port of `@onlyworlds/sdk/folder`'s
//! `folderFetch`. The same files and the same request give the same status and the same body, byte for byte.
//!
//! ```no_run
//! let entries = ow_folder::entries_from_directory(std::path::Path::new("./my-world"))?;
//! let folder = ow_folder::Folder::new(entries);
//! let page = folder.answer("GET", "https://www.onlyworlds.com/api/v2/character/?limit=10");
//! assert_eq!(page.status, 200);
//! # Ok::<(), std::io::Error>(())
//! ```
#![forbid(unsafe_code)]

mod collate;
mod json;
mod list;
mod query;
mod read;
mod refusal;
mod schema;
mod search;
mod serve;
#[rustfmt::skip]
mod tables;
mod text;
mod unicode;
mod world;

use collate::Collation;
use query::Query;
use refusal::{absent, broken, misnamed, not_in_a_folder, Refusal};
use serve::Elements;
use std::io;
use std::path::Path;
use url::Url;

/// One file of a world folder: its path, relative to the folder and `/`-separated, and its bytes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub path: String,
    pub data: Vec<u8>,
}

/// What a request is answered with. The body is JSON.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Answer {
    /// The HTTP status, or 0 with an empty body where `folderFetch` gives no answer and throws: a URL that is none.
    pub status: u16,
    pub body: String,
}

impl Answer {
    fn new(status: u16, body: Vec<u8>) -> Answer {
        // Every body is written as whole UTF-8, a lone surrogate by its escape.
        let body = String::from_utf8(body)
            .unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned());
        Answer { status, body }
    }

    fn none() -> Answer {
        Answer::new(0, Vec::new())
    }
}

/// A world folder, read once: it answers from that snapshot. When the folder changes, make a new one.
pub struct Folder {
    world: Result<Answer, Refusal>,
    elements: Elements,
    collation: Collation,
}

/// The path a request names, as the platform's routes read it: after `/api/v2` when the URL holds it, with no
/// slash at either end.
fn route_of(url: &Url) -> Vec<String> {
    const API: &str = "/api/v2";
    let mut path = url.path();
    if let Some((_, after)) = path.split_once("/api/v2/") {
        path = &path[path.len() - after.len() - 1..];
    } else if path.ends_with(API) {
        path = "/";
    }
    let parts: Vec<&str> = path.split('/').collect();
    let last = parts.len() - 1;
    let named = parts
        .iter()
        .enumerate()
        .filter(|(i, s)| !s.is_empty() || (*i != 0 && *i != last));
    named.map(|(_, s)| decode_component(s)).collect()
}

/// `decodeURIComponent`, and the text as it is where that throws.
fn decode_component(s: &str) -> String {
    let mut out = Vec::with_capacity(s.len());
    let mut bytes = s.bytes();
    while let Some(b) = bytes.next() {
        if b != b'%' {
            out.push(b);
            continue;
        }
        let mut hex = || (bytes.next()? as char).to_digit(16);
        let (Some(high), Some(low)) = (hex(), hex()) else {
            return s.to_owned();
        };
        out.push((high << 4 | low) as u8);
    }
    String::from_utf8(out).unwrap_or_else(|_| s.to_owned())
}

impl Folder {
    /// Read a folder's files. A file that cannot be read as an element is passed over; a folder with no world that
    /// can be read answers every route with a 500 that says why.
    pub fn new(entries: Vec<Entry>) -> Folder {
        let (world, elements) = read::read_folder(entries);
        let elements = Elements::new(elements);
        let world = match world {
            read::World::Read(body) => Ok(world::world_answer(&body, &elements)),
            read::World::Misnamed(names) => Err(misnamed(&names)),
            read::World::Broken(fault) => Err(broken(fault)),
            read::World::Absent => Err(absent()),
        };
        Folder {
            world,
            elements,
            collation: Collation::new(),
        }
    }

    /// Answer a request: a read from the folder, and anything else, every write first, with a 501.
    pub fn answer(&self, method: &str, url: &str) -> Answer {
        if !method.eq_ignore_ascii_case("GET") {
            return not_in_a_folder().answer();
        }
        let base = Url::parse("http://folder.invalid/").ok();
        let Ok(url) = Url::options().base_url(base.as_ref()).parse(url) else {
            return Answer::none();
        };
        match self.read(&url) {
            Ok(Some(answer)) => answer,
            Ok(None) => Answer::none(),
            Err(refusal) => refusal.answer(),
        }
    }

    fn read(&self, url: &Url) -> Result<Option<Answer>, Refusal> {
        enum Route<'a> {
            Health,
            World,
            Search,
            List(usize),
            One(usize, &'a str),
        }
        let route = route_of(url);
        let type_id = |s: &str| schema::type_id(s.as_bytes()).ok_or_else(not_in_a_folder);
        let route = match route.as_slice() {
            [one] => match one.as_str() {
                "health" => Route::Health,
                "world" => Route::World,
                "search" => Route::Search,
                word => Route::List(type_id(word)?),
            },
            [word, id] => Route::One(type_id(word)?, id),
            _ => return Err(not_in_a_folder()),
        };
        let world = match &self.world {
            Ok(world) => world,
            Err(refusal) => return Ok(Some(refusal.answer())),
        };
        if let Route::Health = route {
            return Ok(Some(Answer::new(200, b"{\"status\":\"ok\"}".to_vec())));
        }
        let q = Query::of(url);
        // `as` names a reader and `world` a world on the platform: a folder is one world, seen by its holder.
        if q.has("as") || q.has("world") {
            return Err(not_in_a_folder());
        }
        match route {
            Route::Health | Route::World => Ok(Some(world.clone())),
            Route::Search => search::search_answer(&self.elements, &self.collation, &q),
            Route::List(t) => list::list_answer(&self.elements, t, &q).map(Some),
            Route::One(t, id) => list::get_answer(&self.elements, t, id, &q).map(Some),
        }
    }
}

/// The files of the world folder at `path` that a `Folder` reads (`world.json`, `elements/` and the older
/// `spatial/`), in code point order. Dot-prefixed names and swap files are never read, and links are not followed.
/// A top-level name the format fixes that is written in another case is collected as written, so the folder's
/// answers say so.
pub fn entries_from_directory(path: &Path) -> io::Result<Vec<Entry>> {
    if path.as_os_str().is_empty() {
        let why = "entries_from_directory takes the path of a world folder";
        return Err(io::Error::new(io::ErrorKind::InvalidInput, why));
    }
    let mut out = Vec::new();
    walk(path, "", 0, &mut out)?;
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(out)
}

fn walk(dir: &Path, prefix: &str, depth: u8, out: &mut Vec<Entry>) -> io::Result<()> {
    for found in std::fs::read_dir(dir)? {
        let found = found?;
        // A name that is not Unicode is read by its replacement, as Node reads it: such a file is not found.
        let name = found.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let path = format!("{prefix}{name}");
        let kind = found.file_type()?;
        let top = |wanted: &[&str]| {
            let folded = read::fold_name(&name);
            wanted.iter().any(|w| w.as_bytes() == folded)
        };
        if kind.is_dir() {
            if depth == 1 || (depth == 0 && top(&["elements", "spatial"])) {
                walk(&dir.join(&name), &format!("{path}/"), depth + 1, out)?;
            }
            continue;
        }
        let counts = match depth {
            0 => top(&["world.json"]),
            2 => name.ends_with(".json"),
            _ => false,
        };
        if kind.is_file() && counts && !read::is_transient(&path) {
            let data = std::fs::read(dir.join(&name))?;
            out.push(Entry { path, data });
        }
    }
    Ok(())
}
