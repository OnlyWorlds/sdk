//! The world's own answer.

use crate::json::{write, write_object, Key, Value};
use crate::schema::is_extension;
use crate::serve::Elements;
use crate::tables::TYPES;
use crate::Answer;

/// The world body's keys in the server's order; each served when `world.json` holds it.
const KEYS: [&str; 22] = [
    "id",
    "name",
    "description",
    "image_url",
    "time_format_names",
    "time_format_equivalents",
    "time_basic_unit",
    "time_range_min",
    "time_range_max",
    "time_range_current",
    "length_unit",
    "mass_unit",
    "distance_unit",
    "public_read",
    "agent_narrator_rule",
    "agent_writes_proposed",
    "owner_character",
    "slug",
    "public_page",
    "origin",
    "created_at",
    "updated_at",
];

pub fn world_answer(world: &[(Key, Value)], elements: &Elements) -> Answer {
    let own = |name: &str| {
        let member = world.iter().find(|(k, _)| **k == *name.as_bytes())?;
        Some(&member.1)
    };
    let mut members: Vec<(&[u8], &Value)> = Vec::new();
    for key in KEYS {
        let value = match key {
            // On disk the now is `time_current`; a body from the wire says `time_range_current`. One that is not
            // null wins, and a null one counts as absent.
            "time_range_current" => own("time_current")
                .filter(|v| **v != Value::Null)
                .or_else(|| own(key))
                .or_else(|| own("time_current")),
            _ => own(key),
        };
        if let Some(v) = value {
            members.push((key.as_bytes(), v));
        }
    }
    for (k, v) in world.iter().filter(|(k, _)| is_extension(k)) {
        members.push((k, v));
    }
    let mut counts: Vec<(&[u8], Value)> = TYPES
        .iter()
        .enumerate()
        .map(|(t, def)| {
            let n = elements.of_type(t).len();
            (def.name.as_bytes(), Value::Number(n as f64))
        })
        .collect();
    counts.sort_by_key(|(name, _)| *name);
    let total: usize = (0..TYPES.len()).map(|t| elements.of_type(t).len()).sum();

    let mut out = Vec::new();
    write_object(&mut out, members, write);
    // The id is always there, so the counts follow a comma.
    out.pop();
    out.extend_from_slice(format!(",\"counts\":{{\"total\":{total},\"types\":").as_bytes());
    write_object(&mut out, counts.iter().map(|(k, v)| (*k, v)), write);
    out.extend_from_slice(b"}}");
    Answer::new(200, out)
}
