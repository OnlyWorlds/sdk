//! Requests the key has none of, each answer written down from the TypeScript under Node 22.

use ow_folder::{Entry, Folder};

const ID: &str = "00000000-0000-4000-8000-00000000000";

fn folder(elements: &[String]) -> Folder {
    let entry = |path: String, text: &str| Entry {
        path,
        data: text.as_bytes().to_vec(),
    };
    let mut entries = vec![entry("world.json".into(), r#"{"id":"w"}"#)];
    for (i, e) in elements.iter().enumerate() {
        let text = format!(r#"{{"id":"{ID}{i}",{e}}}"#);
        entries.push(entry(format!("elements/character/{i}.json"), &text));
    }
    Folder::new(entries)
}

fn named(names: &[&str]) -> Folder {
    folder(
        &names
            .iter()
            .map(|n| format!(r#""name":"{n}""#))
            .collect::<Vec<_>>(),
    )
}

/// The elements an answer holds, as the last digit of each one's id.
fn ids(folder: &Folder, path: &str) -> String {
    let answer = folder.answer("GET", path);
    assert_eq!(answer.status, 200, "{path}: {}", answer.body);
    let before = format!("\"id\":\"{ID}");
    let ids = answer.body.split(&before).skip(1);
    ids.filter_map(|s| s.chars().next()).collect()
}

#[test]
fn a_search_folds_and_sorts_as_javascript_does() {
    let f = named(&[
        "me\u{17f}\u{17f}age",
        "MESSAGE x",
        "\u{130}x",
        "ix",
        "\u{39f}\u{394}\u{39f}\u{3a3}",
        "STRASSE",
        "stra\u{1e9e}e",
    ]);
    assert_eq!(ids(&f, "/search?q=message"), "01");
    // The dotted capital I lowers to an i and a mark: two words, `i` and `x`, that `İx` does not hold.
    assert_eq!(ids(&f, "/search?q=%C4%B0x"), "");
    assert_eq!(ids(&f, "/search?q=%C4%B1x"), "");
    // The sharp s is its capital and never two letters; the final sigma is any sigma.
    assert_eq!(ids(&f, "/search?q=stra%C3%9Fe"), "6");
    assert_eq!(ids(&f, "/search?q=%CE%BF%CE%B4%CE%BF%CF%83"), "4");
    let han = named(&[
        "\u{4e91} a1",
        "\u{3400} a1",
        "\u{5344} a1",
        "\\ud800 a1",
        "\\ue000 a1",
        "Ada a1",
        "ada a1",
    ]);
    assert_eq!(ids(&han, "/search?q=a1"), "6521034");
}

#[test]
fn a_lone_surrogate_is_kept_and_escaped() {
    let f = named(&["\\ud83d", "\\ud83d\\udc09", "\\udc09\\ud83d"]);
    let body = f.answer("GET", "/character?fields=name&limit=1").body;
    assert_eq!(
        body,
        r#"{"data":[{"name":"\ud83d"}],"has_more":true,"next_cursor":"eyJzIjogbnVsbCwgImkiOiAiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAwIn0="}"#
    );
    assert_eq!(ids(&f, "/character?name__icontains=%F0%9F%90%89"), "1");
}

#[test]
fn where_the_typescript_throws_the_status_is_0() {
    let f = folder(&[
        r#""name":{"toString":1},"story":"mine","description":"mine""#.into(),
        r#""name":"mine""#.into(),
        r#""name":"b","description":"mine""#.into(),
    ]);
    for url in ["http://", "http://h:99999/", "/search?q=mine"] {
        let answer = f.answer("GET", url);
        assert_eq!((answer.status, answer.body.as_str()), (0, ""), "{url}");
    }
}

#[test]
fn a_very_deep_cursor_is_read() {
    let f = named(&["a", "b"]);
    let deep = 100_000;
    for (closed, status) in [(deep, 200), (deep - 1, 422)] {
        let text = format!(
            r#"{{"s":null,"i":"{ID}0","z":{}{}}}"#,
            "[".repeat(deep),
            "]".repeat(closed)
        );
        assert_eq!(
            f.answer(
                "GET",
                &format!("/character?cursor={}", base64(text.as_bytes()))
            )
            .status,
            status
        );
    }
}

fn base64(bytes: &[u8]) -> String {
    let set = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::new();
    for three in bytes.chunks(3) {
        let at = |i: usize| usize::from(three.get(i).copied().unwrap_or(0));
        let bits = at(0) << 16 | at(1) << 8 | at(2);
        for k in 0..4 {
            out.push(if k > three.len() {
                '='
            } else {
                set[bits >> (18 - 6 * k) & 63] as char
            });
        }
    }
    out
}

/// Files and requests of noise: whatever they are, there is an answer and no panic.
#[test]
fn noise_does_not_panic() {
    let mut state = 7u64;
    let mut next = move |n: usize| {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        (state >> 11) as usize % n
    };
    let bits: [&[u8]; 30] = [
        b"{",
        b"}",
        b"[",
        b"]",
        b"\"",
        b"\\",
        b"\\u",
        b"d83d",
        b":",
        b",",
        b"\"id\"",
        b"\"name\"",
        b"-",
        b"1e999",
        b"0.1",
        b"\xff",
        b"\xed\xa0\x80",
        b"\xef\xbb\xbf",
        b"null",
        b"/",
        b"%",
        b"%f",
        b"?",
        b"&",
        b"=",
        b"search?q=ab",
        b"character",
        b"cursor=",
        b"fields=",
        b"\0",
    ];
    for _ in 0..3000 {
        let mut noise = |most: usize| -> Vec<u8> {
            (0..next(most))
                .flat_map(|_| bits[next(bits.len())].to_vec())
                .collect()
        };
        let mut file = br#"{"id":"a","name":"ab","x":"#.to_vec();
        file.extend(noise(12));
        file.push(b'}');
        let entries = vec![
            Entry {
                path: "world.json".into(),
                data: b"{\"id\":\"w\"}".to_vec(),
            },
            Entry {
                path: "elements/character/a.json".into(),
                data: file,
            },
            Entry {
                path: "elements/pin/b.json".into(),
                data: noise(20),
            },
            Entry {
                path: String::from_utf8_lossy(&noise(8)).into_owned(),
                data: noise(9),
            },
        ];
        let folder = Folder::new(entries);
        for start in [
            "/",
            "/character/?",
            "/search?q=ab&",
            "",
            "http://h/api/v2/pin/",
        ] {
            folder.answer(
                "GET",
                &format!("{start}{}", String::from_utf8_lossy(&noise(12))),
            );
        }
    }
}

#[test]
fn the_worlds_now_is_time_current_unless_it_is_null() {
    for (held, now) in [
        (r#""time_current":3,"time_range_current":7"#, "3"),
        (r#""time_current":null,"time_range_current":7"#, "7"),
        (r#""time_current":null"#, "null"),
    ] {
        let folder = Folder::new(vec![Entry {
            path: "world.json".into(),
            data: format!(r#"{{"id":"w",{held}}}"#).into_bytes(),
        }]);
        let body = folder.answer("GET", "/world").body;
        let start = format!(r#"{{"id":"w","time_range_current":{now},"counts":"#);
        assert!(body.starts_with(&start), "{held}: {body}");
    }
}
