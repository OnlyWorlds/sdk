//! Times the folder source: reading a folder, then the key's GET requests on it, each the median of 20 runs, on the
//! practice folder and on it copied 50 times under new ids. `rust/bench.mjs` times the same work in Node.
//!
//!   cargo run --release --example bench          (from rust/ow-folder)
//!   cargo run --release --example bench 50       (the copied folder alone, so its memory is its own)

use ow_folder::{Entry, Folder};
use serde_json::Value;
use std::path::Path;
use std::time::Instant;

const RUNS: usize = 20;

fn json(name: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../key")
        .join(name);
    serde_json::from_slice(&std::fs::read(path).expect("the key")).expect("JSON")
}

fn base64(text: &str) -> Vec<u8> {
    let set = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let (mut out, mut bits, mut held) = (Vec::new(), 0usize, 0);
    for six in text
        .bytes()
        .filter_map(|b| set.iter().position(|x| *x == b))
    {
        bits = (bits << 6 | six) & 0xffff;
        held += 6;
        if held >= 8 {
            held -= 8;
            out.push((bits >> held) as u8);
        }
    }
    out
}

/// Every UUID in the bytes with its last two digits changed by `k`: a copy's ids, and its links to them.
fn renamed(bytes: &[u8], k: u8) -> Vec<u8> {
    let mut out = bytes.to_vec();
    let is_uuid = |s: &[u8]| {
        s.iter().enumerate().all(|(i, b)| match i {
            8 | 13 | 18 | 23 => *b == b'-',
            _ => matches!(b, b'0'..=b'9' | b'a'..=b'f'),
        })
    };
    let mut i = 0;
    while i + 36 <= out.len() {
        if !is_uuid(&out[i..i + 36]) {
            i += 1;
            continue;
        }
        let last = std::str::from_utf8(&out[i + 34..i + 36]).expect("ASCII");
        let new = format!("{:02x}", u8::from_str_radix(last, 16).expect("hex") ^ k);
        out[i + 34..i + 36].copy_from_slice(new.as_bytes());
        i += 36;
    }
    out
}

fn copied(entries: &[Entry], times: u8) -> Vec<Entry> {
    let mut out = entries.to_vec();
    for k in 1..times {
        for e in entries.iter().filter(|e| e.path != "world.json") {
            let path = e.path.replace(".json", &format!("-{k}.json"));
            let data = renamed(&e.data, k);
            out.push(Entry { path, data });
        }
    }
    out
}

fn median(mut ms: Vec<f64>) -> f64 {
    ms.sort_by(f64::total_cmp);
    (ms[RUNS / 2 - 1] + ms[RUNS / 2]) / 2.0
}

fn since(start: Instant) -> f64 {
    start.elapsed().as_secs_f64() * 1000.0
}

/// A line of `/proc/self/status`, in MB; 0 where there is none.
fn memory(line: &str) -> f64 {
    let status = std::fs::read_to_string("/proc/self/status").unwrap_or_default();
    let found = status.lines().find_map(|l| l.strip_prefix(line));
    let kb = found.and_then(|l| l.split_whitespace().nth(1)?.parse::<f64>().ok());
    kb.unwrap_or(0.0) / 1024.0
}

fn main() {
    let only: Option<u8> = std::env::args().nth(1).and_then(|a| a.parse().ok());
    let files = json("practice.folder.json");
    let entry = |f: &Value| Entry {
        path: f["path"].as_str().unwrap_or_default().to_owned(),
        data: base64(f["base64"].as_str().unwrap_or_default()),
    };
    let practice: Vec<Entry> = files["files"]
        .as_array()
        .expect("files")
        .iter()
        .map(entry)
        .collect();
    drop(files);
    let key = json("answers.json");
    let base = key["base"].as_str().unwrap_or_default();
    let asked = key["cases"].as_array().expect("cases").iter();
    let urls: Vec<String> = asked
        .filter(|c| c["folder"] == "practice" && c["method"].is_null())
        .map(|c| format!("{base}{}", c["path"].as_str().unwrap_or_default()))
        .collect();
    drop(key);

    println!("rust     files  read ms  {} requests ms  bytes answered  memory MB: entries, and the folder  peak", urls.len());
    for times in [1, 50] {
        if only.is_some_and(|o| o != times) {
            continue;
        }
        let entries = copied(&practice, times);
        let before = memory("VmRSS");
        let (mut reads, mut answers) = (Vec::new(), Vec::new());
        let mut held = 0.0;
        let mut bytes = 0;
        for run in 0..RUNS {
            let copy = entries.clone();
            let start = Instant::now();
            // One request makes the TypeScript read the folder, so one is counted here too.
            let folder = Folder::new(copy);
            assert_eq!(folder.answer("GET", "/health").status, 200);
            reads.push(since(start));
            if run == 0 {
                held = memory("VmRSS") - before;
            }
            let start = Instant::now();
            bytes = urls
                .iter()
                .map(|u| folder.answer("GET", u).body.len())
                .sum::<usize>();
            answers.push(since(start));
        }
        println!(
            "x{times:<6} {:>6} {:>8.2} {:>17.2} {bytes:>15} {before:>11.0} {held:>16.0} {:>17.0}",
            entries.len(),
            median(reads),
            median(answers),
            memory("VmHWM"),
        );
    }
}
