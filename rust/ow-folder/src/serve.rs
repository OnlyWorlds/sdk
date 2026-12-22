//! What a read folder answers with: each element as the server serves it, the order lists walk, and an element
//! shaped by `expand` and `fields`.

use crate::json::{write, write_list, write_object, write_text, Key, Value};
use crate::read::Element;
use crate::schema::{is_extension, type_id, Kind, TypeId, OUTPUTS, SERVER_FIELDS};
use crate::tables::TYPES;
use crate::text::uuid_key;
use std::borrow::Cow;
use std::cmp::Ordering;
use std::collections::HashMap;

const SERVED_TRIMMED: &[u8] = b"x_served_trimmed";

/// One element as the server serves it to the world's owner. Its members begin with `type`, then the type's output
/// fields in their order down to the server's own.
pub struct Served {
    pub type_id: TypeId,
    pub members: Vec<(Key, Value)>,
    /// `change_seq` when it is a whole number.
    seq: Option<f64>,
    known_of: bool,
    hidden: bool,
}

/// A row's place in the walk: (change_seq, id), every row without a whole change_seq after all that have one.
pub struct Place<'a> {
    pub seq: Option<f64>,
    pub id: &'a [u8],
}

impl Place<'_> {
    pub fn compare(&self, other: &Place) -> Ordering {
        let by_seq = match (self.seq, other.seq) {
            (Some(a), Some(b)) => a.partial_cmp(&b).unwrap_or(Ordering::Equal),
            (Some(_), None) => Ordering::Less,
            (None, Some(_)) => Ordering::Greater,
            (None, None) => Ordering::Equal,
        };
        by_seq.then_with(|| self.id.cmp(other.id))
    }
}

/// Each value once, in its first place, and no null. Two lists or objects are never the same value.
fn once_each(items: Vec<Value>) -> Vec<Value> {
    let same = |a: &Value, b: &Value| match (a, b) {
        (Value::Text(a), Value::Text(b)) => a == b,
        (Value::Number(a), Value::Number(b)) => a == b,
        (Value::Bool(a), Value::Bool(b)) => a == b,
        _ => false,
    };
    let mut kept: Vec<Value> = Vec::with_capacity(items.len());
    for x in items {
        if x != Value::Null && !kept.iter().any(|k| same(k, &x)) {
            kept.push(x);
        }
    }
    kept
}

impl Served {
    pub fn new(element: Element) -> Served {
        let Element {
            type_id,
            id,
            mut body,
        } = element;
        let def = &TYPES[type_id];
        let outputs = &OUTPUTS[type_id];
        // Each field is read once, so its value moves out and leaves a null.
        let take = |body: &mut Vec<(Key, Value)>, name: &str| {
            let member = body.iter_mut().find(|(k, _)| **k == *name.as_bytes())?;
            Some(std::mem::replace(&mut member.1, Value::Null))
        };
        // A link as the file writes it: its bare name, or the older `<name>_id`.
        let link = |body: &mut Vec<(Key, Value)>, name: &str| {
            let bare = take(body, name);
            if bare.as_ref().is_some_and(|v| !v.is_unset()) {
                return bare;
            }
            let suffixed = format!("{name}_id");
            if outputs.contains(&&*suffixed) {
                return bare;
            }
            take(body, &suffixed).or(bare)
        };
        let or_empty = |v: Option<Value>| match v {
            None | Some(Value::Null) => Value::Text(Vec::new()),
            Some(v) => v,
        };
        let or_null = |v: Option<Value>| v.filter(|v| !v.is_unset()).unwrap_or(Value::Null);

        let mut members: Vec<(Key, Value)> = Vec::with_capacity(outputs.len() + 2);
        let mut put = |name: &'static str, v: Value| {
            members.push((Cow::Borrowed(name.as_bytes()), v));
        };
        put("type", Value::Text(def.name.as_bytes().to_vec()));
        put("id", Value::Text(id));
        for f in def.of(Kind::Text) {
            put(f.name, or_empty(take(&mut body, f.name)));
        }
        for f in def.of(Kind::Int) {
            put(f.name, take(&mut body, f.name).unwrap_or(Value::Null));
        }
        for f in def.of(Kind::Single) {
            put(f.name, or_null(link(&mut body, f.name)));
        }
        for f in def.of(Kind::Multi) {
            put(
                f.name,
                match link(&mut body, f.name) {
                    None | Some(Value::Null) => Value::List(Vec::new()),
                    Some(Value::List(items)) => Value::List(once_each(items)),
                    Some(other) => other,
                },
            );
        }
        for g in def.generic {
            put(g.type_col, or_empty(take(&mut body, g.type_col)));
            put(g.id_col, or_null(take(&mut body, g.id_col)));
        }
        for name in SERVER_FIELDS {
            if let Some(v) = take(&mut body, name) {
                put(name, v);
            }
        }
        let is_true = |name: &[u8]| {
            body.iter()
                .any(|(k, v)| **k == *name && *v == Value::Bool(true))
        };
        let (known_of, hidden) = (is_true(b"known_of"), is_true(b"hidden"));
        members.extend(body.into_iter().filter(|(k, _)| is_extension(k)));
        for (name, holds) in [("known_of", known_of), ("hidden", hidden)] {
            if holds {
                members.push((Cow::Borrowed(name.as_bytes()), Value::Bool(true)));
            }
        }
        members.shrink_to_fit();
        let mut served = Served {
            type_id,
            members,
            seq: None,
            known_of,
            hidden,
        };
        served.seq = match served.get("change_seq") {
            Some(Value::Number(n)) if n.fract() == 0.0 => Some(*n),
            _ => None,
        };
        served
    }

    pub fn get(&self, name: &str) -> Option<&Value> {
        let member = self.members.iter().find(|(k, _)| **k == *name.as_bytes())?;
        Some(&member.1)
    }

    /// A field every element of the type has, or null.
    pub fn value(&self, name: &str) -> &Value {
        self.get(name).unwrap_or(&Value::Null)
    }

    pub fn text(&self, name: &str) -> Option<&[u8]> {
        self.get(name)?.as_text()
    }

    /// The text of the member at a place `SEARCHED` gives.
    pub fn text_at(&self, place: usize) -> Option<&[u8]> {
        self.members.get(place)?.1.as_text()
    }

    pub fn id(&self) -> &[u8] {
        self.text("id").unwrap_or_default()
    }

    pub fn is_known_of(&self) -> bool {
        self.known_of
    }

    pub fn place(&self) -> Place<'_> {
        Place {
            seq: self.seq,
            id: self.id(),
        }
    }
}

/// A member's value in a shaped element.
enum Slot<'a> {
    Own(&'a Value),
    Null,
    True,
    Word(&'a [u8]),
    Stub(&'a Served),
    Stubs(Vec<&'a Served>),
    Names(Vec<&'a [u8]>),
}

impl Slot<'_> {
    fn write(self, out: &mut Vec<u8>) {
        match self {
            Slot::Own(v) => write(out, v),
            Slot::Null => write(out, &Value::Null),
            Slot::True => write(out, &Value::Bool(true)),
            Slot::Word(w) => write_text(out, w),
            Slot::Stub(s) => write_stub(out, s),
            Slot::Stubs(s) => write_list(out, s, write_stub),
            Slot::Names(n) => write_list(out, n, write_text),
        }
    }
}

/// What an expanded link carries.
fn write_stub(out: &mut Vec<u8>, served: &Served) {
    let fields = ["id", "name", "supertype", "subtype", "image_url"];
    write_object(out, fields.map(|f| (f.as_bytes(), served.value(f))), write);
}

/// The world's elements, in the order they were read, found by type and id.
pub struct Elements {
    all: Vec<Served>,
    by_type: Vec<Vec<usize>>,
    walks: Vec<Vec<usize>>,
    by_key: HashMap<(TypeId, u128), usize>,
}

impl Elements {
    pub fn new(elements: Vec<Element>) -> Elements {
        let all: Vec<Served> = elements.into_iter().map(Served::new).collect();
        let mut by_type = vec![Vec::new(); TYPES.len()];
        let mut by_key = HashMap::new();
        for (i, served) in all.iter().enumerate() {
            by_type[served.type_id].push(i);
            // Two spellings of one UUID are two elements, both listed; by id, the first read answers.
            if let Some(key) = uuid_key(served.id()) {
                by_key.entry((served.type_id, key)).or_insert(i);
            }
        }
        let mut walks = by_type.clone();
        for walk in &mut walks {
            walk.sort_by(|a, b| all[*a].place().compare(&all[*b].place()));
        }
        Elements {
            all,
            by_type,
            walks,
            by_key,
        }
    }

    /// A type's elements in the order they were read.
    pub fn of_type(&self, type_id: TypeId) -> impl ExactSizeIterator<Item = &Served> {
        self.by_type[type_id].iter().map(|i| &self.all[*i])
    }

    /// A type's elements in the order a list walks them.
    pub fn walk(&self, type_id: TypeId) -> Vec<&Served> {
        self.walks[type_id].iter().map(|i| &self.all[*i]).collect()
    }

    pub fn find(&self, type_id: TypeId, key: u128) -> Option<&Served> {
        self.by_key.get(&(type_id, key)).map(|i| &self.all[*i])
    }

    fn linked(&self, type_id: TypeId, value: &Value) -> Option<&Served> {
        self.find(type_id, uuid_key(value.as_text()?)?)
    }

    /// Write one element, its links in `expand` as stubs, then only the `fields` asked, with the marks it keeps
    /// whatever was asked.
    pub fn write_shaped(
        &self,
        out: &mut Vec<u8>,
        served: &Served,
        expand: &[String],
        fields: Option<&[String]>,
    ) {
        if expand.is_empty() && fields.is_none() {
            let members = served.members.iter().map(|(k, v)| (&**k, v));
            write_object(out, members, write);
            return;
        }
        let mut shaped: Vec<(&[u8], Slot)> = served
            .members
            .iter()
            .map(|(k, v)| (&**k, Slot::Own(v)))
            .collect();
        self.expand(&mut shaped, served, expand);
        if let Some(fields) = fields {
            narrow(&mut shaped, served, fields);
        }
        write_object(out, shaped, |out, slot| slot.write(out));
    }

    fn expand<'a>(
        &'a self,
        shaped: &mut [(&'a [u8], Slot<'a>)],
        served: &'a Served,
        expand: &[String],
    ) {
        let asked = |name: &str| expand.iter().any(|e| e == name);
        let mut set = |name: &str, slot: Slot<'a>| {
            if let Some(member) = shaped.iter_mut().find(|(k, _)| *k == name.as_bytes()) {
                member.1 = slot;
            }
        };
        let def = &TYPES[served.type_id];
        for f in def.fields.iter().filter(|f| asked(f.name)) {
            let value = served.value(f.name);
            match f.kind {
                Kind::Single => {
                    let to = self.linked(f.target, value);
                    set(f.name, to.map_or(Slot::Null, Slot::Stub));
                }
                Kind::Multi => {
                    let items = match value {
                        Value::List(items) => items.as_slice(),
                        _ => &[],
                    };
                    let to = items.iter().filter_map(|v| self.linked(f.target, v));
                    set(f.name, Slot::Stubs(to.collect()));
                }
                Kind::Text | Kind::Int => {}
            }
        }
        for g in def.generic.iter().filter(|g| asked(g.name)) {
            let word = served.text(g.type_col).unwrap_or_default();
            let to = type_id(word).and_then(|t| self.linked(t, served.value(g.id_col)));
            set(g.type_col, to.map_or(Slot::Null, |_| Slot::Word(word)));
            set(g.id_col, to.map_or(Slot::Null, Slot::Stub));
        }
    }
}

fn narrow<'a>(shaped: &mut Vec<(&'a [u8], Slot<'a>)>, served: &'a Served, fields: &[String]) {
    shaped.retain(|(k, _)| fields.iter().any(|f| f.as_bytes() == *k));
    if served.known_of {
        shaped.push((b"known_of", Slot::True));
    }
    if let Some(Value::List(trimmed)) = served.get("x_served_trimmed") {
        let kept = |name: &[u8]| shaped.iter().any(|(k, _)| *k == name);
        let named: Vec<&[u8]> = trimmed
            .iter()
            .filter_map(Value::as_text)
            .filter(|f| kept(f) || (*f == b"notes" && kept(b"x_lens")))
            .collect();
        let at = shaped.iter().position(|(k, _)| *k == SERVED_TRIMMED);
        match (at, named.is_empty()) {
            (Some(i), true) => {
                shaped.remove(i);
            }
            (Some(i), false) => shaped[i].1 = Slot::Names(named),
            (None, true) => {}
            (None, false) => shaped.push((SERVED_TRIMMED, Slot::Names(named))),
        }
    }
    if served.hidden {
        shaped.push((b"hidden", Slot::True));
    }
}
