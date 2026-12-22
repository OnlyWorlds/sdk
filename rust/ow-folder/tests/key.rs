//! The answer key: every request in it, status and body byte for byte. `OW_FOLDER_KEY` names another answers file;
//! the folders are read from the directory it is in, or from the repository's `rust/key`.

use ow_folder::{Entry, Folder};
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

fn base64(text: &str) -> Vec<u8> {
    let mut out = Vec::new();
    let (mut bits, mut held) = (0u32, 0);
    for b in text.bytes().filter(|b| *b != b'=') {
        let six = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => panic!("not base 64: {b}"),
        };
        bits = bits << 6 | u32::from(six);
        held += 6;
        if held >= 8 {
            held -= 8;
            out.push((bits >> held) as u8);
        }
    }
    out
}

fn json(path: &Path) -> Value {
    let text = std::fs::read(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_slice(&text).unwrap()
}

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().unwrap()
}

fn folder(name: &str, dirs: &[&Path]) -> Folder {
    let file = format!("{name}.folder.json");
    let paths = dirs.iter().map(|d| d.join(&file));
    let path = paths.clone().find(|p| p.exists()).expect("the folder");
    let files = json(&path);
    let entry = |f: &Value| Entry {
        path: text(f, "path").to_owned(),
        data: base64(text(f, "base64")),
    };
    Folder::new(
        files["files"]
            .as_array()
            .unwrap()
            .iter()
            .map(entry)
            .collect(),
    )
}

#[test]
fn every_case_of_the_key_is_equal() {
    let own = Path::new(env!("CARGO_MANIFEST_DIR")).join("../key");
    let answers =
        std::env::var_os("OW_FOLDER_KEY").map_or_else(|| own.join("answers.json"), PathBuf::from);
    let beside = answers.parent().unwrap_or(Path::new("."));
    let key = json(&answers);
    let mut folders = HashMap::new();
    let mut different = Vec::new();
    let cases = key["cases"].as_array().unwrap();
    for (i, case) in cases.iter().enumerate() {
        let name = text(case, "folder");
        let folder = folders
            .entry(name)
            .or_insert_with(|| folder(name, &[beside, &own]));
        let method = case["method"].as_str().unwrap_or("GET");
        let path = text(case, "path");
        let got = folder.answer(method, &format!("{}{path}", text(&key, "base")));
        let (status, body) = (case["status"].as_u64().unwrap(), text(case, "body"));
        if u64::from(got.status) != status || got.body != body {
            let at = got
                .body
                .bytes()
                .zip(body.bytes())
                .take_while(|(a, b)| a == b);
            let from = at.count().saturating_sub(40);
            let near = |s: &str| {
                let part = s.as_bytes().iter().skip(from).take(120).copied();
                String::from_utf8_lossy(&part.collect::<Vec<u8>>()).into_owned()
            };
            different.push(format!(
                "case {i}, {name}: {method} {path}\n  want {status} …{}\n  got  {} …{}",
                near(body),
                got.status,
                near(&got.body)
            ));
        }
    }
    let equal = cases.len() - different.len();
    println!("{equal} of {} cases equal", cases.len());
    assert!(!cases.is_empty());
    assert!(
        different.is_empty(),
        "{equal} of {} cases equal; the first that differ:\n{}",
        cases.len(),
        different[..different.len().min(20)].join("\n")
    );
}

#[test]
fn a_folder_is_shared_between_threads() {
    fn shared<T: Send + Sync>() {}
    shared::<Folder>();
}
