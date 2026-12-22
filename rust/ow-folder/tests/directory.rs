//! `entries_from_directory` on a folder whose names are odd on purpose, against what the TypeScript's
//! `entriesFromDirectory` takes from the same one.

use ow_folder::{entries_from_directory, Folder};
use std::fs;
use std::path::PathBuf;

struct Temp(PathBuf);

impl Temp {
    fn new(name: &str, files: &[&str]) -> Temp {
        let at = std::env::temp_dir().join(format!("ow-folder-{name}-{}", std::process::id()));
        for file in files {
            let path = at.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, file).unwrap();
        }
        Temp(at)
    }

    fn paths(&self) -> Vec<String> {
        let entries = entries_from_directory(&self.0).unwrap();
        assert!(entries.iter().all(|e| e.data == e.path.as_bytes()));
        entries.into_iter().map(|e| e.path).collect()
    }
}

impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn it_takes_what_the_typescript_takes() {
    let temp = Temp::new(
        "odd",
        &[
            "world.json",
            "World.JSON",
            "notes.txt",
            ".world.json",
            "elements/character/\u{1f409}.json",
            "elements/character/\u{ffee}.json",
            "elements/character/b.JSON",
            "elements/character/.c.json",
            "elements/character/d.json.tmp",
            "elements/character/deep/e.json",
            "elements/dragon/f.json",
            "elements/g.json",
            "elements/.h/i.json",
            "\u{17f}patial/zone/j.json",
            "other/character/k.json",
        ],
    );
    #[cfg(unix)]
    std::os::unix::fs::symlink(temp.0.join("world.json"), temp.0.join("elements/link.json"))
        .unwrap();
    assert_eq!(
        temp.paths(),
        [
            "World.JSON",
            "elements/character/\u{ffee}.json",
            "elements/character/\u{1f409}.json",
            "elements/dragon/f.json",
            "world.json",
            "\u{17f}patial/zone/j.json",
        ]
    );
}

#[test]
fn a_fixed_name_in_another_case_is_said() {
    let temp = Temp::new("case", &["world.json", "Elements/character/a.json"]);
    let folder = Folder::new(entries_from_directory(&temp.0).unwrap());
    let answer = folder.answer("GET", "/world");
    assert_eq!(answer.status, 500);
    assert!(answer
        .body
        .contains("holds Elements/ where the folder format names elements/"));
}

#[test]
fn no_folder_is_an_error() {
    assert!(entries_from_directory("".as_ref()).is_err());
    assert!(entries_from_directory("/no/such/folder".as_ref()).is_err());
}
