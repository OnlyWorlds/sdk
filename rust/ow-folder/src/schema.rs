//! The 22 types: their fields by kind, and the lists the answers are made from.

use crate::tables::TYPES;
use std::sync::LazyLock;

/// A type, as its place in the standard's order.
pub type TypeId = usize;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Text,
    Int,
    Single,
    Multi,
}

pub struct FieldDef {
    pub name: &'static str,
    pub kind: Kind,
    /// The type a link's ids are of.
    pub target: TypeId,
}

/// A link of any type: its name, and the two columns that hold it.
pub struct Generic {
    pub name: &'static str,
    pub type_col: &'static str,
    pub id_col: &'static str,
}

pub struct TypeDef {
    pub name: &'static str,
    pub fields: &'static [FieldDef],
    pub generic: &'static [Generic],
}

impl TypeDef {
    pub fn of(&self, kind: Kind) -> impl Iterator<Item = &'static FieldDef> {
        self.fields.iter().filter(move |f| f.kind == kind)
    }
}

/// The fields the server keeps for itself: served when the file holds them, never made up.
pub const SERVER_FIELDS: [&str; 8] = [
    "created_at",
    "updated_at",
    "change_seq",
    "created_by",
    "changed_by",
    "changed_via",
    "changed_client",
    "doors",
];

/// Each type's output fields: the id, the text, the numbers, the links, the generic columns, the server's own.
pub static OUTPUTS: LazyLock<Vec<Vec<&'static str>>> = LazyLock::new(|| {
    let of = |t: &TypeDef| {
        let kinds = [Kind::Text, Kind::Int, Kind::Single, Kind::Multi];
        let fields = kinds.into_iter().flat_map(|k| t.of(k)).map(|f| f.name);
        let columns = t.generic.iter().flat_map(|g| [g.type_col, g.id_col]);
        std::iter::once("id")
            .chain(fields)
            .chain(columns)
            .chain(SERVER_FIELDS)
            .collect()
    };
    TYPES.iter().map(of).collect()
});

/// Each type's searched fields, the name and then every text that is not a short label, each with its place among a
/// served element's members (after `type` and `id`, the text fields in their order).
pub static SEARCHED: LazyLock<Vec<Vec<(usize, &'static str)>>> = LazyLock::new(|| {
    let of = |t: &TypeDef| {
        let texts = || (2..).zip(t.of(Kind::Text).map(|f| f.name));
        let labels = ["name", "supertype", "subtype", "image_url"];
        let name = texts().filter(|(_, n)| *n == "name");
        name.chain(texts().filter(|(_, n)| !labels.contains(n)))
            .collect()
    };
    TYPES.iter().map(of).collect()
});

pub fn type_id(word: &[u8]) -> Option<TypeId> {
    TYPES.iter().position(|t| t.name.as_bytes() == word)
}

/// The type words joined, for the refusals that list them.
pub fn type_words() -> String {
    TYPES.each_ref().map(|t| t.name).join(", ")
}

/// A tool's own field.
pub fn is_extension(key: &[u8]) -> bool {
    [&b"atlas_"[..], b"shadow_", b"x_"]
        .iter()
        .any(|p| key.starts_with(p))
}
