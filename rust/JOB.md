# Job: the world folder source in Rust

Repository: `OnlyWorlds/sdk`. Start from the branch `rust-folder-trial`. Everything you write goes under `rust/` there; nothing outside it changes. This is a trial: the branch is never merged, and what it measures is what a Rust copy costs and buys.

## 1. What the person holds at the end

A Rust library, `ow-folder`, that answers read requests from a world folder's files exactly as `folderFetch` of `@onlyworlds/sdk/folder` does: the same status and the same body, byte for byte. A desktop app could then serve a folder without a JavaScript engine.

The code to port: `src/folder/index.ts` (`folderFetch`, `entriesFromDirectory`), `src/folder/read.ts`, `src/folder/serve.ts`, and what they import (`src/outside-json.ts`, `src/nfc.ts` and its tables, `src/case-fold.ts`, `fold` in `src/room.ts`, the field tables in `src/v2/types.generated.ts`).

## 2. The promises, each written as a thing to break

- **P1.** The crate is `rust/ow-folder`, with `pub struct Entry { pub path: String, pub data: Vec<u8> }`, `pub struct Answer { pub status: u16, pub body: String }`, `pub struct Folder` with `Folder::new(entries: Vec<Entry>)` and `fn answer(&self, method: &str, url: &str) -> Answer`, and `pub fn entries_from_directory(path: &Path) -> io::Result<Vec<Entry>>`. `Folder` is `Send + Sync`.
- **P2.** For every case in `rust/key/answers.json` (its `folder` names `practice.folder.json` or `odd.folder.json`; `method` is GET when absent; the URL is `base` + `path`), status and body are equal, byte for byte. The odd folder holds broken JSON, bytes that are not UTF-8, repeated keys and ids, deep nesting, numbers no double holds and names in many scripts, on purpose.
- **P3.** No input makes it panic, and no `unsafe` is written: `#![forbid(unsafe_code)]`.
- **P4.** `cargo test`, `cargo clippy --all-targets -- -D warnings` and `cargo fmt --check` pass. The key is read by a test in the crate.
- **P5.** Break the port on purpose at least ten times, one place each, and report which case caught each.
- **P6.** `rust/ow-folder/examples/bench.rs` and `rust/bench.mjs` time the same work in both, a release build beside Node on the built package: reading the folder, then the key's GET requests on it, each the median of 20 runs, on the practice folder and on the practice folder copied 50 times under new ids. Report the times, the memory if you can read it, and the size of a stripped release binary that only answers one request.

## 3. What is not in it

Writes, a server, a command line past the two bench files, bindings to JavaScript or C, publishing. A change to the TypeScript. Making it faster by answering differently.

## 4. Where the builder stops and asks

Where the TypeScript's answer looks wrong, port it as it is and list it: the key decides. Where a case can't be met without breaking P3, say which and why, and go on with the rest.

## 5. The check, and what it reads red on

The owner runs `cargo test`, clippy and fmt; then a key of 8,000 requests you have not seen, made by `rust/key/make-key.mjs` with another seed; then plants faults. Any difference is red. You may make keys of your own with other seeds: `npm ci && npm run build`, then `node rust/key/make-key.mjs --seed N --count M --out rust/key --answers other.json`; it reads nothing live, since the practice folder is there. Commit none of them.

## 6. Questions a builder may not guess

- Strings in JavaScript are UTF-16. Where the TypeScript counts units, cuts at an index or compares, Rust must give what that gives, a lone surrogate included.
- Bodies are `JSON.stringify`'s output: its number format, its escapes, and its key order, in which keys that are whole numbers come first, ascending.
- A regular expression with `i` and `u` folds as JavaScript does; check yours on the long s, the dotted capital I and the sharp s.
- URLs are read by `new URL` and `URLSearchParams`: `+` is a space, a broken percent escape stays as written, a repeated parameter keeps its order.
- Dependencies: only what earns its place, each named in the report with why. The Unicode tables must be those of the TypeScript (15.1), whatever version a crate carries.

## 7. Lines a builder does not choose

Files only under `rust/`; `rust/key/` is not yours to change. A build folder is never committed.
