//! The refusals, as the server's error envelope writes them.

use crate::json::{write_list, write_object, write_text, Fault, MAX_DEPTH};
use crate::read::Misnamed;
use crate::schema::{TypeId, OUTPUTS};
use crate::tables::TYPES;
use crate::Answer;

const DOC_BASE: &str = "https://docs.onlyworlds.com/api/errors/#";
const NOT_IN_A_FOLDER: &str = "not_in_a_folder";
const NOT_IN_A_FOLDER_DOC: &str =
    "https://docs.onlyworlds.com/docs/development/typescript#a-world-folder-as-the-source";

pub struct Refusal {
    status: u16,
    kind: &'static str,
    code: &'static str,
    message: String,
    param: Option<String>,
    /// `?fields` named these, which this type does not have.
    unknown_fields: Option<(TypeId, Vec<String>)>,
}

/// A 422 for one parameter.
pub fn invalid(message: impl Into<String>, param: &str) -> Refusal {
    Refusal {
        status: 422,
        kind: "invalid_request",
        code: "invalid_request",
        message: message.into(),
        param: Some(param.to_owned()),
        unknown_fields: None,
    }
}

pub fn unknown_fields(type_id: TypeId, unknown: Vec<String>) -> Refusal {
    let message = match unknown.as_slice() {
        [one] => format!("Unknown field in ?fields: {one}"),
        many => format!("Unknown fields in ?fields: {}", many.join(", ")),
    };
    Refusal {
        unknown_fields: Some((type_id, unknown)),
        ..invalid(message, "fields")
    }
}

fn plain(status: u16, kind: &'static str, code: &'static str, message: String) -> Refusal {
    Refusal {
        status,
        kind,
        code,
        message,
        param: None,
        unknown_fields: None,
    }
}

pub fn not_found(message: String) -> Refusal {
    plain(404, "not_found", "not_found", message)
}

/// What only the platform can answer.
pub fn not_in_a_folder() -> Refusal {
    let message = "A world folder cannot answer this: it lives on the platform.";
    plain(501, "api_error", NOT_IN_A_FOLDER, message.to_owned())
}

fn unreadable(message: String) -> Refusal {
    plain(500, "api_error", "api_error", message)
}

pub fn misnamed(m: &Misnamed) -> Refusal {
    let Misnamed { found, wanted } = m;
    unreadable(format!(
        "This world folder holds {found} where the folder format names {wanted}, so it is not read: rename it {wanted}."
    ))
}

pub fn broken(fault: Fault) -> Refusal {
    let why = match fault {
        Fault::TooDeep => format!("it is nested more than {MAX_DEPTH} deep (too_deep)"),
        Fault::NotJson => "it is not JSON (not_json)".to_owned(),
        Fault::NumberOutOfRange => {
            "it holds a number too large to read (number_out_of_range)".to_owned()
        }
    };
    unreadable(format!(
        "This world folder's world.json cannot be read: {why}, so nothing in it can be read."
    ))
}

pub fn absent() -> Refusal {
    unreadable(
        "This world folder has no world.json that parses with an id, so nothing in it can be read."
            .to_owned(),
    )
}

fn words<'a>(out: &mut Vec<u8>, words: impl IntoIterator<Item = &'a str>) {
    write_list(out, words, |out, w| write_text(out, w.as_bytes()));
}

impl Refusal {
    pub fn answer(&self) -> Answer {
        let mut out = b"{\"error\":".to_vec();
        let doc = match self.code {
            NOT_IN_A_FOLDER => NOT_IN_A_FOLDER_DOC.to_owned(),
            code => format!("{DOC_BASE}{code}"),
        };
        let members = [
            ("type", Some(self.kind)),
            ("code", Some(self.code)),
            ("message", Some(&*self.message)),
            ("param", self.param.as_deref()),
            ("doc_url", Some(&*doc)),
        ];
        write_object(
            &mut out,
            members.map(|(k, v)| (k.as_bytes(), v)),
            |out, v| match v {
                Some(s) => write_text(out, s.as_bytes()),
                None => out.extend_from_slice(b"null"),
            },
        );
        if let Some((type_id, unknown)) = &self.unknown_fields {
            out.pop();
            out.extend_from_slice(b",\"unknown_fields\":");
            words(&mut out, unknown.iter().map(String::as_str));
            out.extend_from_slice(b",\"types_with_field\":");
            let holders = |field: &str| -> Vec<&'static str> {
                let has = |(_, o): &(_, &Vec<&str>)| o.contains(&field);
                let held = TYPES.iter().zip(OUTPUTS.iter()).filter(has);
                held.map(|(t, _)| t.name).collect()
            };
            let held = unknown.iter().map(|f| (f.as_bytes(), holders(f)));
            write_object(&mut out, held.filter(|(_, h)| !h.is_empty()), words);
            out.extend_from_slice(b",\"allowed_fields\":");
            words(&mut out, OUTPUTS[*type_id].iter().copied());
            out.push(b'}');
        }
        out.push(b'}');
        Answer::new(self.status, out)
    }
}
