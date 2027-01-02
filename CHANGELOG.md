# Changelog

All notable changes to `@onlyworlds/sdk`. Maintained from 3.1.0 onward;
earlier history lives in git log only.

## [Unreleased]

## [4.305.0] - 2027-01-02

### Changed

- **A new world folder says folder format 0.3.37, and the schema pin moves to serial 185.** `worldFolderFiles` and the converters of `@onlyworlds/sdk/convert` write it into `world.json` as `format_version`. A folder that says 0.3.36 reads as before, and no type or field of the standard moved.
- **What `writeWorldFile` leaves out is now the standard's rule, for every tool that makes a world file.** Unless you ask for them, who wrote an element stays out (`came_in` with the other five fields), and so do private records; when their list can't be read or is called `records.json`, no file is made. `writeWorldFile` did so already, so your files stay as they were. The standard's set of test files holds these rules too now, and has 133 files.

### Fixed

- **A linked world's file keeps a very large whole number as it is.** `writeWorldFile` takes the `api` block, which holds a key, out of `world.json`, and wrote the file anew for that: a whole number JavaScript can't hold, such as 9007199254740993, left as 9007199254740992. The block is now cut out of the text there, and every other character stays. The key never travelled, before or now; `readWorldFile` does the same.

## [4.304.0] - 2027-01-02

### Added

- **`recogniseExport` says when notes are an OnlyWorlds world.** The OnlyWorlds plugin for Obsidian keeps a world as Markdown notes beside a `world.json`. Zipped, such a folder answers `{ kind: 'notes', in: 'text', found: 'onlyworlds' }`, so a page can say what to do: the plugin's command "Export as OnlyWorlds folder" makes a world folder of it. `found` is there for these alone.

### Fixed

- **`recogniseExport` no longer takes notes for a world.** A zip with Markdown notes and a `world.json` answered `{ kind: 'world' }`, whatever that file was and wherever it lay, and no reader could open it. Now it is `notes`, unless the notes belong to a world folder, one whose `world.json` has files of elements beside it. A world folder with nothing in it yet is still `world`, a `README.md`, `AGENTS.md` or `CLAUDE.md` beside its `world.json` or not. `readText` answers `unknown` for such a zip of notes, as for any other; it answered `world`.
- **Nor does it take them for a Notion export.** One page with Notion's id in its name was enough, in a vault of hundreds of notes. Now at least half of a zip's pages and tables have to carry such an id. In the exports out of Notion that we hold, every one does.

## [4.303.0] - 2027-01-02

### Added

- **`recogniseExport` knows SillyTavern's character cards and lorebooks.** It answers `{ kind: 'export', app: 'sillytavern' }` for a card as a PNG or as JSON (the specs v2 and v3, and the older flat one) and for a lorebook. Any other PNG or JSON is `unknown`, as before. The Python package makes a world of them. **Do you name the apps yourself?** `OwExportApp` has a seventh now, so a list or a `switch` over the six needs a row for it.
- **`ownPictures` says which file of a world folder is an element's picture.** In a folder or an `.owworld` file, `image_url` may be the path of a file under `media/` instead of a web address. `ownPictures(paths)`, from `@onlyworlds/sdk/folder`, gives you a function that takes an `image_url` and answers with the file's path, or null when it means none. It also finds a path that is percent-encoded, or whose accents are written in another way than the file's.

### Changed

- **`readText` answers `export` for a SillyTavern card or lorebook**, with `app: 'sillytavern'`, as it does for every app's export. It answered `unknown` before.
- **A new world folder says folder format 0.3.36, and the schema pin moves to serial 184.** `worldFolderFiles` and the converters of `@onlyworlds/sdk/convert` write it into `world.json` as `format_version`. 0.3.36 is the picture in `media/` that `ownPictures` reads, written down for every tool that reads a folder; nothing else in a folder changes, and a folder that says 0.3.35 reads as before. No type or field of the standard moved.

### Fixed

- **A share no longer loses a picture over an accent.** `writeWorldFile` with `includeHidden: false` leaves out the files under `media/` that nothing in the share names. An `image_url` with an accent written as one sign did not name a file whose name has it as two, which look the same on a screen, so the picture stayed behind. Now it goes along. A path in any other text has to be spelled as the file is, as before.
- `nfc` takes as long as its text is, for a text of very many accents in a row too.

## [4.302.2] - 2027-01-02

### Fixed

- **Private records stay home when their list is called `records.json`.** A folder's `records/RECORDS.json` says which records are private, and `writeWorldFile` leaves those out. Under another spelling, `records.json` or `Records.json`, it counted as no list at all, so every private record went into the world file, a share included, without a word. Now it is refused with `name_case`, the message names the file, and nothing is written. Rename it to `RECORDS.json`, or pass `includePrivateRecords: true`. **If you keep private records, look at what that file is called before you trust a world file you passed on.**

## [4.302.1] - 2027-01-02

### Fixed

- **A Kanka entry that mentions very many elements costs what it is long, too.** `convertKanka` read the list of those already noted again at each mention, and the same for an organisation's members and a tag's elements: 4.302.0 had mended the texts and missed the lists. The answers are the same.

## [4.302.0] - 2027-01-02

### Fixed

- **What a file costs to read grows with its size, whatever somebody wrote in it.** `convertKanka` read a Kanka entry full of mentions that never end anew from each of them, and the same held for a long run of blanks in a name or of line ends in a `<pre>`: 160 KB of blanks took more than 20 seconds. In `readText` a Word, Excel or OpenDocument file did it with one long paragraph of many pieces, rows hidden by a filter, a cell of blanks, or many prefixes in its XML. People's own files met it too: a sheet with 100,000 rows put away by a filter took more than 25 seconds and takes one now. The answers are the same.
- **`convertKanka` refuses a small zip that unpacks to more than your memory.** An export may unpack to 256 MB, all the files that are read of it together, or to four times its own size where that is more. Past that it throws `OwConvertError` with the new reason `too_large`, and so it does for a small export whose long names, mentioned again and again, would be written out as more than 67 million characters, or whose pages hold lists in lists some hundred deep. `htmlToMarkdown` throws for such a page. The Python package does the same.
- **`readText` answers `too_large` for a small file that asks for more than anybody reads:** one long text as the value of a hundred thousand cells, or a table whose every cell asks a style of fifty thousand parts. It took a page's memory or more time than anybody waits. What a file unpacks to had its bound already, 64 MB in all.
- `recogniseExport` unpacks a page once that a zip names a thousand times.

## [4.301.0] - 2027-01-02

### Added

- **`grewFrom`: what an element, or a whole world, says it grew from.** A Character can come out of a drawing, a Narrative out of a Character, a world out of somebody's notes, and `x_grew_from` is the key that says so, by the grew from profile. `grewFrom(world, elements).of(id)` gives an element's seeds and `.ofWorld()` the World's: an element of this world, or what else it was, whose, and where. An entry about an element the reader may not see is left out, and no answer tells that one was. The Python package's `grew_from` gives the same answers.

### Changed

- The schema pin moves to serial 183 of schema-dist, which adds the grew from profile and its 118 cases. No type or field of the standard moved.

## [4.300.1] - 2027-01-02

### Fixed

- **A world file leaves out `came_in` with the other author fields.** `writeWorldFile` left out who wrote an element and with what, and carried `came_in`, by which way it came in. That speaks of the world you read and not of the copy you hand on. `world.json` loses its own `came_in`, the two numbers, and keeps every other key as it was. Only files made from a visitor's read, without a key, have any. `{ includeAuthorFields: true }` carries them as before, and `worldFolderFiles` keeps them in a folder. The list of author fields now comes from the standard's own `server_fields.json`.

## [4.300.0] - 2027-01-02

### Added

- **A file somebody has, as text: `readText(bytes)` from the new `@onlyworlds/sdk/text`.** In a browser or in Node, with no request.
  - **It reads** Word (.docx), OpenDocument (.odt, .ods), Excel (.xlsx), .csv, .tsv, Markdown and plain text, told by what is in the file, never by its name. All become Markdown. `headings` lists a text's headings, each with the part that stands under it; a table also comes as rows by column in `tables`, with figures for each column.
  - **It refuses**, each with a `reason`: a PDF (`pdf`), Word and Excel files of before 2007 (`old_word`, `old_excel`), rich text (`rtf`), a web page (`web_page`), a file of Apple's Pages, Numbers or Keynote (`pages`), an app's export, named in `app` (`export`), a world file (`world`), a file with a password (`locked`), a broken one or one made to do harm (`damaged`), one with no text (`empty`), more than 20 MB in or 2 MB of text out (`too_large`), and anything else (`unknown`).
  - **What you don't see when you open the file is not in the text.** Hidden text, sheets, rows, columns and cells, what was deleted under tracked changes, comments, and text in the colour of its background or too small to read stay out, and `left` counts them, so a page can say so before the text goes to an AI. Its limits: it can't tell that a text lies behind a picture or off the page; text on a ground whose colour can't be told is taken as seen; and where a link leads is in the text, though you see it only by pointing at it.
- **`sharedDocument(link)`**, from the same entry: a Google Docs or Sheets link, as it stands in the address bar, becomes the address a page can fetch by itself, as Markdown or CSV. Null for any other link. It fetches nothing.
- **The same for a page with no build step:** `dist/text.global.js`, one plain script that puts these names on `OnlyWorlds`.

### Changed

- `dist/world-file.global.js` adds its names to `OnlyWorlds` instead of replacing it, so a page can load both scripts in either order.

## [4.299.0] - 2027-01-02

### Added

- **`came_in`: which way an element came into a world, for whoever reads it as the public.** The owner of an open world can show their visitors what came in through an AI's seat. Then a keyless read of an element carries `came_in`: `seat` (through an AI's seat), `other` (any other way, which does not tell whether an AI helped) or `before` (made before 2026-12-10, when this could not yet be told for certain). The World carries how many are `seat` and how many are `before`. A member is never served it, nor is anybody where the owner does not show it, so read its absence as "not said" and never as "no AI". Both are typed (`OwElementBase`, `OwWorld`), `patchWorld` leaves it out of what it sends, and it is in `SERVER_FIELDS`, so `isOwnField` says it is no field of the world.

### Changed

- The schema pin moves to serial 182 of schema-dist, which lists the key. No type or field of the standard moved.

## [4.298.0] - 2027-01-01

### Changed

- **A new world folder says folder format 0.3.35.** `worldFolderFiles` and the converters of `@onlyworlds/sdk/convert` write it into `world.json` as `format_version`. 0.3.35 writes down what a world file made for somebody else carries; this package does all of it since 4.297.0, so nothing else in a folder changes, and a folder that says 0.3.34 reads as before.
- The schema pin moves to serial 181 of schema-dist. Its 40 cases of what a share carries are the ones this package and the Python package were tested with, now public for anybody who writes world files, and the tests read them from there. The tests also write the set's own share, OW-23, and compare it file by file; until now they only read it. No type or field moved.

## [4.297.0] - 2027-01-01

### Fixed

- **A share never carries a tool's dot-folder.** A share is a world file made to hand to somebody else: `writeWorldFile(files, topDir, { includeHidden: false })`. It carried every folder at the top of the world whose name begins with a dot, `.atlas/`, `.obsidian/` or your own `.notes/`, when it was among the files you handed over, and a tool's folder can hold whole copies of hidden elements. **Have you sent a share made by any version from 4.70.0 to 4.296.0, from files that had such a folder among them? Then look what is in it:** `readWorldFile(bytes).files` lists its files.
- The report's new `toolFilesLeftOut` lists the files left out for this, in code point order.
- A copy, which is what `writeWorldFile` makes unless you ask for a share, carries such a folder as before. A test that compares the whole report sees the new key, an empty list there.
- The Python package does the same from `onlyworlds` 0.208.0. Its share carried such a folder only when you named it in `private_dir`.

## [4.296.0] - 2027-01-01

### Changed

- **A share no longer carries the pictures of what it leaves out.** A share is a world file made to hand to somebody else: `writeWorldFile(files, topDir, { includeHidden: false })`. It left a hidden element out and still carried every file under `media/`, a hidden Map's picture among them, and the older pictures of a Map whose picture was changed. Now such a file is in a share only when something in the share names it: an element or `world.json` with the file's path in one of its texts, as written or percent-encoded, or a Map by its `image_media_id`, whose picture and note go together. Every other file under `media/` stays out, one that nobody names too. The report's new `mediaLeftOut` lists which: if a picture you wanted is in it, write its path into the element it belongs to. Files you made to hand on with an earlier version may hold such pictures.
- **Where two files hold one id, a share carries the one you see.** It left both out, so the element was missing from the file without being hidden. Now the one the folder reader serves is in it, and the others are in `unreadPaths`. As soon as one of them is hidden none is carried, as before: nobody can say which file's mark is the element's.
- A copy, which is what `writeWorldFile` makes unless you ask for a share, carries every file as before, byte for byte. A test that compares the whole report sees the new key, an empty list there.
- This package and the Python one do the same from these versions on: `@onlyworlds/sdk` 4.296.0 and `onlyworlds` 0.207.0.

## [4.295.1] - 2027-01-01

### Fixed

- **`recogniseExport` no longer takes three kinds of file for an app's export.** The Python package's `recognise` answers the same.
  - A Word file is Campfire's only when its creator is the one Campfire writes there, `Campfire Technology LLC`. The word anywhere in its properties was enough before, so your own notes titled "Campfire tales" were told to be exported again as HTML.
  - A zip with a `world.json` at its top is a world, also when a `campaign.json` and an `info.json` lie beside it. It was called Kanka's.
  - A gzip is LegendKeeper's only when LegendKeeper's JSON is in it. Any other, a `.tar.gz` too, is `unknown`, and one that can't be unpacked is `damaged`. Only its beginning is unpacked, a few megabytes at most, so a small file that would grow to gigabytes costs nothing.

## [4.295.0] - 2027-01-01

### Added

- **A card says a date in the words the server gave it.** An element may carry `date_labels`, `{ "start_date": "Year 20 BT" }`, as the MCP server's answers do. `cardFields` then gives those words as the row's `text` and the step as the new `number`, and the View card draws the number small behind the words. They win over a `calendar` handed in: whoever worded them knew which calendar this reader may hear. Without `date_labels` every row is as before.

## [4.294.1] - 2026-12-31

### Changed

- The list of tools is the public one at 635fa00: [Bring your world](https://bring.onlyworlds.com) is on it, so what its client writes is shown under its name.
- The descriptions of `lenses` and `from_titles` say, as `lenses_from` does, that an AI's seat whose own Character's Titles bring no lens starts with its person's.

## [4.294.0] - 2026-12-31

### Changed

- **`markdownToHtml` keeps what is indented under a list's item in the item.** "1. Run this:" with the command under it drew the list, then the code outside it with its indent still inside, then a new list from 2; a table there ran into the item's text, bars and all. Code, a quote, a table and a heading, indented to where the item's text begins, now stand in its `<li>` without that indent, and the list goes on after them. After a blank line, indented text is another paragraph of the item (a `<p>` in the `<li>`), where it used to end the list. The View card draws descriptions the same way.
  - Code may begin on the item's own line (three backticks right after `- `). Its closing line used to open a second block, which took the rest of the text.
  - Anything indented by less than the item's text ends the list, as before.
- The descriptions of `lenses_from` and `setMyLenses` say what an AI's seat starts with when its own Character's Titles bring no lens: its person's.

## [4.293.0] - 2026-12-31

### Added

- **`recogniseExport(bytes)` says which app's export a file is**, from `@onlyworlds/sdk/convert`: Kanka, World Anvil, LegendKeeper, Campfire, Notion or CartoVox, by what is in it and never by its name. It also tells an app's other formats, with the one to choose instead (`wrong-format`: LegendKeeper's Markdown, choose `lk`), somebody's own notes (`text`, `word` or `pdf`), a world, an empty file and a damaged zip. A file it doesn't know is `unknown`, which says nothing against the file. `recogniseExportText(text)` does the same for a pasted text. The Python package's `onlyworlds.bring.recognise` answers alike, held by one list of cases. New types: `OwExportReading`, `OwExportApp`.

### Changed

- **`convertKanka` writes a mention as a link in the text.** A mention in a Kanka entry became a bare name; it is now `[Rose](ow://character/<id>)`, in a field a reader draws as Markdown (`isMarkdownField`), so a text can say which Rose it means. **A visible text never links something hidden**: it keeps the name alone, as before. A mention in code, inside another link, in a value kept as an `x_kanka_` key or of the entry itself stays its name. Nothing else in a text changes. The folder is byte for byte the one onlyworlds 0.204.0 writes.
- In the View card, a list inside a list sits closer to its item.

## [4.292.0] - 2026-12-31

### Changed

- **`markdownToHtml` draws a list inside a list.** Until now a nested item was drawn as one more item of the list around it, so five points under a first one all stood on one level. An item indented to where the text of the item above it begins is now a list of its own inside that item, a `<ul>` or `<ol>` in its `<li>`, as CommonMark reads the indent: two columns in under `- `, three under `1. `. A blank line before such an item no longer ends the list. The View card draws descriptions the same way.
  - An item indented by less stays in the same list, and one indented by far more is still an item, since indented code is not drawn.
  - A line inside an item that begins with a year ("1990. A good year") or holds a lone dash stays part of the item's text.
  - Lists are drawn 32 deep at most; an item written deeper is an item of the deepest list, so no line is lost and a long or hostile text still costs its length.
  - Two lists of the same kind with a blank line between them are still two lists.
- The list of tools is the public one at 5053991: [Draw](https://draw.onlyworlds.com) has its client's name, and [Subs](https://subs.onlyworlds.com) opens a whole world from the Open with menu, where it took only a Character.

## [4.291.0] - 2026-12-30

### Added

- **A message whose sender nobody can confirm reads "from Ravi (not confirmed)".** Until now `senderStatus`'s own description had a tool write "claims to be from Ravi" there, and to most people that sounds like fraud. Mostly it is a world read from a folder, or an AI's seat that has not been given its Character yet. Where the members list says who wrote the message, the line says so too: `from Ravi (not confirmed), written by the AI seat "Wren"`. "claims to be from Ravi, written by Mara's key" stays for the one case where another member's key wrote it.
- **`senderLine(message, members)` gives those words**, the [message profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/message.md)'s, as a list of pieces (`OwSenderPiece`: `text`, the `name` of a seat or a member, or a `character`'s id) that a tool draws its own way, and `senderSentence(line, nameOf)` makes one plain sentence of them. Whoever made a seat typed its name, so it stands in quotation marks after its kind, cleaned of terminal escapes, control and direction characters, line breaks and quotation marks of its own. The Python package's `sender_line` and `sender_sentence` give the same.
- **`senderStatus`'s answer has two more fields.** `hand` (`OwSenderHand`) is the author's row on the members list, its `kind` and `name` as served, whatever the status; `null` with no `created_by`, no list or no such row. A name there proves nobody. `reason` says why a claimed sender is `unverifiable`: `no_created_by`, `no_members_list`, `author_not_listed` or `character_not_shown`. A row that shows no Character may be hiding one from this reader, so never write that the author has none. The four statuses and the fields that were there are unchanged; a test that compares the whole answer sees the new ones.

### Changed

- The schema pin is `v0.34.2-dist.180`. No type and no field moved. The message profile's page it carries, and that page's cases, now hold these words and the hand.

## [4.290.0] - 2026-12-30

### Changed

- **Seventeen field descriptions say what their field is for** (schema-dist serial 179, version 00.34.02 of the standard). A Character's `reputation` was described as their current condition; it now reads "How the character is seen: what others say and think of them, by whom and where". An Event's two dates, a Construct's `end_date` and a Location's `founding_date` name their unit, the world's `time_basic_unit`. A tool that shows them through `fieldDescription(type, field)` shows the new ones. No field, type or link changed.
- `ONLYWORLDS_VERSION` is `00.34.02`.
- The list of tools is the public one at d2b08ff: it says what [Draw](https://draw.onlyworlds.com) is today.

## [4.289.0] - 2026-12-29

### Added

- **The tools of `@onlyworlds/sdk/mcp` say what year it is in a world**: `get_world`, as the MCP server has it since the same day. It answers the world as `GET /world` does, with how many elements each type has, and where the World names its calendar in `x_calendar`, `date_labels` says its now and the two ends of its time in that calendar's words. The server's other three new tools (`list_members`, `list_proposals`, `withdraw_proposal`) ask about an account, which a folder doesn't hold, so they are not offered.

### Changed

- The other tools of `@onlyworlds/sdk/mcp` carry the server's words of the day: `get_me` points to `get_world` for the year, the calendar and the units.
- The list of tools is the public one at 2f0a075: Draw joins it.

### Fixed

- **A hidden element says so in every answer of `@onlyworlds/sdk/mcp`.** `search_elements` and the resource `onlyworlds://world` gave it without `hidden: true`, which `list_elements` and `get_element` carry and the server's search says too. An AI that ran a game from a folder could read a secret there and not know that the players mustn't hear it.

## [4.288.0] - 2026-12-28

### Added

- **`reveal(...).at(id)` says what the book has called an element by now** (the [reveal profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/reveal.md)). A Narrative with supertype `Named`, inside the chapter that tells it, gives a later name to the one element its lists link. The answer's `called` holds the later names by id, an empty object where there are none; an element's own `name` stays as it is, and which one you show is yours to choose.

### Changed

- The schema pin is `v0.34.1-dist.178`. No type and no field moved. The profile page it carries, and that page's cases, now hold a later name.

### Fixed

- **What a page loads holds no lookbehind any more**, the plain script `dist/world-file.global.js` included. Safari before 16.4 can't read that kind of pattern, and it then loads nothing of the file that holds one. The four are written another way, with the same answers. `./convert` still has two.

## [4.287.0] - 2026-12-28

### Added

- **`reveal(...).at(id)` says who is one person by now** (the [reveal profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/reveal.md)). A book often shows somebody before it says who they are, and each name is a Character of its own; the chapter that tells links a Relation with supertype `Same person`. The answer's `one` holds the groups of ids that are one person at that place, an empty list where nobody is, and a joining the book takes back later parts them again. Which name you show is yours.

### Changed

- The schema pin is `v0.34.1-dist.177`. No type and no field moved. The profile page it carries, and that page's cases, now hold the `Same person` Relation.

## [4.286.0] - 2026-12-27

### Added

- **`previewJoin` answers `agent_name` on an AI's link**: the name the link's maker gave the AI, for it to join under (`redeemJoin(code, { agentName })`). It is `null` when they gave none, and absent on a person's or a player's link.
- **`createWorldLink` takes `label`** (an AI's link): the AI's name, at most 80 characters, shown in the list of links and answered by `previewJoin`.

## [4.285.0] - 2026-12-26

### Added

- **`downOf(map, from, point, maps)`: a point on a Map, said in the pixels of a Map below it** (rule 15 of the [map-space profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/map-space.md)). The other way from `carryOf`: a tap on a region that lands in a town, or a road drawn on the wide Map that a closer one shows. The answer has the same four keys, with the point on each Map on the way; where there is no way down, `stop` says why and the point stays where it was.

## [4.284.1] - 2026-12-26

### Changed

- The schema pin is `v0.34.1-dist.176`. No type and no field moved, and no answer of this package. The profile pages it carries now say that a house a Character owns or holds beside their home is a `Holding`, never a second `Home`, and that a message between members sent outside any room (`x_room_of` the word `letter`) is no line in the room.

## [4.284.0] - 2026-12-26

### Added

- **`strandOf` reads a strand of three** ([the strand profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/strand.md)): a story or an Event, a Character and a Location, each what a person chose. The World's `x_strand` is one when it has the member `character`, null included. Its slots ask for no link, so a chosen Character stands there whoever the story's `protagonist` is, and a world may begin with any one of the three. **New beside the slots: `ties`**, how the filled ones belong together, a list of `{from, field, to}` read off the links the elements have (`OwStrandTie`), empty when nothing ties them yet. The front door's `reading_aids.strand` carries the same.
- A mark without `character` is read exactly as before and its answer has no `ties`, so check for the key before you read it.

### Changed

- The schema pin is `v0.34.1-dist.175`. No type and no field moved.

## [4.283.0] - 2026-12-26

### Added

- **Two words for a lens the server did not read.** One reading takes at most 5 lenses (the lens asked for and those linked under it) and one request 40. `OwDraughtLens.skipped` and `OwWorldLens.skipped` can now be `too_many_lenses` or `not_read_here`, and the owner's `health` on `worldLenses` says the same in `stopped`. A `draught` that names a lens past the first limit is refused with the code `too_many_lenses`. An app that prints an unknown word as it stands needs nothing.

### Changed

- **`OwWorldLens.health`'s three flags are optional.** The server leaves out what it did not check (`empty` and `over_budget`, when the lens was not read). If your code assigns one to a `boolean`, say what a missing flag means there; `if (lens.health?.empty)` works as before.

## [4.282.0] - 2026-12-26

### Added

- **`worldFolderFiles(world, elements, { onLeftOut })` writes a world's download that holds a type this version does not know.** A group whose key is not one of the 22 element types is left out whole, `onLeftOut` is called once for it with `{ type, count }`, and the rest is written; its bodies are never read as another type. Without `onLeftOut` such a key is refused as before, and the message now says how to go on. `elements` that is a list, a number, null or missing is still refused either way. The page script's `OnlyWorlds.worldFolderFiles` takes it too, and the Python package's `write_folder` leaves out the same groups.

## [4.281.0] - 2026-12-25

### Added

- **`locationTies(world, elements)`: who lives at a Location, who holds it and who works there** ([the location ties profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/location-ties.md)). It reads the `Home`, `Holding` and `Staff` Relations that count at the world's now, once, and answers `homeOf(character)`, `basesOf(institution)`, `atHome(location)`, `holdersOf(location)` and `staffOf(location)`, and from the other side `holdingsOf(who)` and `worksAt(who)`. A home the world does not say is `null`; a Character's `location` is never read as one.

## [4.280.0] - 2026-12-25

### Added

- **`worldNow(world)`: when it is in a world, or `null` where the world does not say** (the calendar profile's "The world's now", serial 174), in the main entry and `@onlyworlds/sdk/calendar`. It takes a folder's `world.json` (`time_current`) and the body of `GET /world` (`time_range_current`) alike. A 0 says nothing: it is what a world holds that nobody ever set.

### Fixed

- **A lens in a world whose now was never set no longer cuts what is dated after 0.** `resolveLens` and `worldGraph` took the default 0 for a date, and an Event of the year 1205 was left out as lying in the future. An `asOf` of 0 is still the date you asked for.

### Changed

- **The schema pin is `v0.34.1-dist.174`.** No type and no field moved. The distribution now holds the Location ties profile, the written rule for who lives at a Location, who holds it and who works there; the package does not read it yet.

## [4.279.2] - 2026-12-25

### Fixed

- **The licences of what others made in this package go out with it.** `THIRD-PARTY-NOTICES.txt`, new in the package, holds them whole: Unicode's, for the case folding and normalisation tables; the WHATWG's, for the HTML character names `@onlyworlds/sdk/convert` reads; and fflate's. The code is still MIT. Before, the tables were in the build with no word of whose they are, and `dist/world-file.global.js`, a file a page takes alone, named fflate's licence without its text. That script now opens with the two notices it needs (66 KB, 28 KB compressed), and each built file that holds one of the tables says so in one line, in a `/*!` comment, which esbuild and terser keep by default. If your tool shows a list of licences, take the file into it.

## [4.279.1] - 2026-12-24

### Fixed

- **A refusal from a world folder quotes at most 64 characters of what was sent**, then `…`, in its message and its `param`, as the API and the hosted MCP server do since the same day: `folderFetch` (`@onlyworlds/sdk/folder`) and `folderMcpTools` (`@onlyworlds/sdk/mcp`) said a value of any length back whole. A `fields` list with a great many unknown names is answered in part, and the message says how many are left out; a resource address is cut at 200.
- **`folderMcpTools` refuses a tool call with more than 32 arguments, an argument's name over 64 characters, or a list over 5,000 items**, before it looks the tool up, in the hosted server's words. A call with more than 32 wrong items names the first 32 and counts the rest.

## [4.279.0] - 2026-12-24

### Added

- **`dist/world-file.global.js`: world files for a page with no build step.** One plain script of about 64 KB (26 KB compressed) that needs no other file: `<script src>` loads it from a CDN, or from a copy beside a page opened by a double click, where a browser refuses to import a module. It puts one name on the page, `OnlyWorlds`, with `worldFolderFiles`, `writeWorldFile`, `readWorldFile`, `OwWorldFileError` and `elementIdFor`, each the package's own. The page [Add an export to your tool](https://docs.onlyworlds.com/docs/development/add-an-export) has a whole example.
- **`elementIdFor(worldId, key)`** in `@onlyworlds/sdk/folder`: an element's id made from a name of your own (`place:3,2`), the same every time, so a tool that exports twice names the same elements and stores only the world's id. A UUIDv5, as Python's `uuid.uuid5(uuid.UUID(world_id), key)` answers. A world id that is no UUID, or an empty key, is a `TypeError`.

## [4.278.0] - 2026-12-24

### Added

- **`reveal(elements)`: what a reader partway through a book has met**, by the [reveal profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/reveal.md), new in schema-dist serial 173. A book is a Narrative, its parts, chapters and scenes stand in it by `parent_narrative` and `order`, and `reveal(elements).at(id)` answers for a reader who has finished one of them: `met` (ids), `taken_back` (what a later telling, met by now, says was never so), `left_out` (each link from something met to something that is not) and `elements`, the met elements without those links, ready to draw. The answer is `null` where there is no reading: an id that is no Narrative, or one that stands in its own ancestor. It hides whole elements, never words: a met Character's description is as it was written. Hidden and proposed elements are read when you ask (`{ hidden: true, proposed: true }`). New types: `OwReveal`, `OwRevealed`, `OwRevealLeftOut`, `OwRevealOptions`. The Python package's `reveal` gives the same answers.

### Changed

- **`talksOf` answers `[]` for a message marked `letter`**, by the room profile as of serial 173: a message between members sent outside any room is a room element and no line, so it is in no talk. Before, one that named an Object or a Construct was in the talk on it. The word is compared as written.
- The schema pin is serial 173, still canonical 00.34.01. No type and no field moved.

## [4.277.0] - 2026-12-24

### Changed

- **`familyTree` tells half siblings by the [family profile](https://github.com/OnlyWorlds/schema-dist/blob/main/profiles/family.md), new in schema-dist serial 172.** Two people are half siblings when they share exactly one parent, named or not, each has another, and every parent that only one of the two has is named. Two answers move. Two who share only a parent nobody named, each with another who is named, are now half (`true`), where `half` was `null`. And where one of the two also has a parent nobody named, `half` is now `null`, where it was `true`: that parent may be the other's too. Whole siblings, and everything else in the answer, are as they were.
- The schema pin is serial 172, still canonical 00.34.01. No type and no field moved. A message between members sent outside any room carries the word `letter` in `x_room_of`; `isRoomElement` answers true for it, as it already did.

## [4.276.0] - 2026-12-24

### Added

- **`createAccountWorld` takes an `idempotencyKey`**, sent as the `Idempotency-Key` header: the same call sent again after a lost answer, or by a second press, makes no second world. For 24 hours it answers the world the first call made, without its write `key` (shown once), so `key` is optional in that answer's type; `mintWorldKey` gives the world another. Without an `idempotencyKey` nothing changes.

### Fixed

- **`entriesFromDirectory` reads a world folder through no link, one put there while it reads included.** It has always passed over a link that stands in the folder. But it listed a folder first and read each file by its path after, so a type folder swapped for a link in between gave text from outside the world as an element. Now a file counts only when the one that was opened is the one at its own place in the world. If you keep links in a world folder (a symbolic link, or a junction or mount point on Windows, at `world.json`, `elements`, `spatial`, a type folder or a file), nothing changes: they are passed over without a word, so what lies behind them is not in the world. The path you give may itself be a link, or lie under one. When a link is put into the folder during the read, the folder is read again; when that goes on for five rounds, the call throws an Error that names the path.
- **`entriesFromDirectory` no longer fails when a file is deleted or saved while it reads.** A file deleted meanwhile is left out, where the call threw `ENOENT`, and a file saved meanwhile is read again alone. Files are read side by side, so a large folder reads faster.

## [4.275.0] - 2026-12-23

### Added

- **`room_left_out` on a lens's reading** (`worldLenses` with `resolve`, `OwWorldLensReading`) and on a frame of the draught's `lenses` (`OwDraughtLens`), new on the server: how many room elements, messages between members among them, the lens left out because they carry the room mark `x_room_of`. It is no reason of `cut` and not counted there. A lens with no starting point always has it, 0 included; another only when a lens under it has none and left some out, so it is optional in both types.

### Changed

- **The tools of `@onlyworlds/sdk/mcp` say how many room elements they left out**, as the MCP server now does: `list_elements`, `search_elements` and the resource `onlyworlds://world` carry `room_left_out` beside `proposed_left_out`, by the number `count_elements` gives. It is what `include_room` adds: a parlor's room, messages between members and the reading aids. An element that is also proposed is in neither number until the other flag is on. The tools' texts are the server's.
- **`draughtText` no longer calls what you did not ask for left out by the budget.** The server now counts messages in the draught's `cut.messages` when `components` does not name `messages`, as it has always counted proposed elements in `cut.proposed`; both are said on a line of their own, `Not asked for: 2 messages to or from Admiral Fluffington, 1 proposed.` Asked for and over the budget, they are on the budget's line as before.
- **A draught's `cut` that is not empty no longer means the budget cut something**, and the comments on `draught`, `OwDraught.cut` and `OwDraughtCompact` no longer say so. It did when `cut` holds any key other than `messages` and `proposed`, or one of those two that `policy.components` names. If your code reads an empty `cut` as "whole", test it that way.
- The comment on `upsert` says what the server does: a replace that does not name `x_room_of` keeps the mark the element has, and one that sends it empty takes it off.
- The list of tools is the public one at 067a1ca: the mapper draws regions and roads.

## [4.274.0] - 2026-12-23

### Added

- **`err.isIdDeleted`** (409 `id_deleted`, new on the server): a create under the id of an element this world deleted, by someone who may not put it back. The owner, a co-builder and whoever deleted it can; from anyone else nothing is written. A tool that sends a folder up leaves that element out and goes on, and never sends it under a new id: that makes a copy of what was deleted. In a `/bulk` the item's slot says it, and an item that links to it is refused too.

### Changed

- **What a key and a PIN are, said as the server has them**, in the comments, the README and AGENTS.md: a read key you or a co-builder made shows the whole world (hidden elements, members' messages and usernames), so a page strangers open ships no key; your own write key reads the same with no PIN; `public_read` means anyone can read the world with no key; `isOwnerOnly` names the settings a co-builder may not change. No behaviour changes.
- **The tools of `@onlyworlds/sdk/mcp` open a world by its name**, as the MCP server does since 2026-12-23: `world` takes a world's name or its slug beside its id, the case of its letters aside. Two worlds of one name are refused with their rows, never guessed between. `get_me` with several worlds and none named, or a name two share, answers `{ worlds, next }` with no `world`, where it was a refusal. The door's tool texts are read again.

### Fixed

- **A folder's search no longer throws on a name that is an object with a `toString` of its own** (`folderFetch`, `/search`): one such file beside another hit of its type made the request reject. It is answered, sorted as an empty name, and the world index of `@onlyworlds/sdk/mcp` on a folder with it.

## [4.273.0] - 2026-12-22

### Added

- **`familyTree(elements)`**: who is whose parent, who married whom and who their brothers and sisters are, read from a world's Relations by the [family ties convention](https://docs.onlyworlds.com/docs/schema/conventions#family-ties) (supertype `Kinship`, subtype `Parent` or `Marriage`). `tree.of(id)` answers one Character at a time: `parents`, `unions` (each partner with the marriages and the children they share), `siblings` (with `half`, null where the world names too few parents to tell) and `loop`, when the Relations make someone their own ancestor. A person the reader is not served keeps their place with `known: false`. `tree.unread` lists the `Parent` and `Marriage` Relations that cannot be read, and why. Hidden and proposed ones are left out unless asked for (`{ hidden: true, proposed: true }`).

### Fixed

- **The README said an `ow_r_` key is the one to give to players or a public site**, and not that a key the owner makes also reads the elements they hid. It now says so, and gives the way that needs no key: a public world, read with `new OwV2Client({ world })`. If you shipped your own read key in a page and hid anything, revoke that key.

## [4.272.0] - 2026-12-22

### Changed

- **`linkPhrase` has words for every link field**: the schema pin is serial 171 (`v0.34.1-dist.171`), whose `phrases.json` has a row for each of the 215 link fields, where it had 37. For the other 178 the answer was the field's label at both ends (`from: 'label'`); it is now a phrase for each end (`from: 'phrases'`): `linkPhrase('ability', 'source')` gives `{ out: 'powered by', back: 'powers', side: 'out', from: 'phrases' }`. The 37 are unchanged, and so is the standard. A tool that keeps words of its own for `from: 'label'` finds none left to fill.
- **`@onlyworlds/sdk/mcp` carries the hosted server's tool definitions as they stand since public worlds opened to a signed-in AI there** (2026-12-22). A folder reads no such world, so by default its tools don't say they do: the `world` argument says to give the id in the folder's `world.json`, `openWorldHint` stays false, and `list_worlds` leaves out its paragraph on worlds open to everyone. With `asServed: true` each tool is exactly the server's. No tool's answer changes.

## [4.271.1] - 2026-12-22

### Changed

- **`TOOLS` is the tools list at `602fc32`**: Subs opens a public world's Character with nobody signed in (`open.opens_public`), so on a public page (`openersFor` with `audience: 'public'`) its row no longer says "Needs an account".

### Fixed

- `fieldLabel` capitalises a first letter that lies outside the basic plane (Deseret, Osage, Adlam), as the Python package's `field_label` does; it was left as written. No field of the standard moves.

## [4.271.0] - 2026-12-21

### Changed

- **The schema pin is serial 170** (`v0.34.1-dist.170`): Institution is drawn in pink and Trait in blue. `ELEMENT_GROUPS`, `groupOf`, `elementColor` and a `worldGraph` node's `family` say so, and the deprecated `ELEMENT_FAMILIES` and `familyOf` with them. Blue is now who lives in a world and what they are like, pink what they set up between them. The four colours and the standard itself are unchanged, and no world changes. A page that writes a type's colour by hand wants the same two moves.
- **`layoutByKind` and `layoutAround` keep their own order of the kinds**, read from the layout profile and no longer from the colour a type is drawn in. The same graph gives the same points as before, to the last bit, so no saved or drawn layout moves with the colours.

## [4.270.2] - 2026-12-21

### Changed

- **`readWorldFile` reads a large world about five times faster**: 21,813 small elements in about 1 second, where 4.270.1 took about 5 (Node 22, the two read in turns in one process). Each entry is inflated into a buffer of the size it declares, and the check that a stream ends where its entry says no longer makes an error's stack for every sound entry. What it reads and what it refuses are unchanged, each refusal in the same words, held against 4.270.1 on made archives: honest ones, sizes that lie, stored blocks, streams cut or padded, flipped bits, empty entries.

## [4.270.1] - 2026-12-20

### Changed

- **`TOOLS` is the tools list at `417b8be`**: Tactical Tangle opens a public world with nobody signed in (`open.opens_public`), so on a public page (`openersFor` with `audience: 'public'`) its row no longer says "Needs an account", and its `free_core` sentence names a public world.

## [4.270.0] - 2026-12-20

### Changed

- **The schema pin is serial 169** (`v0.34.1-dist.169`), and the folder format is **0.3.34**: `FOLDER_FORMAT_VERSION` and every folder the package writes say so. The format now rules what 4.269.3 already does: a path with a part named `__MACOSX`, `.DS_Store` or `Thumbs.db` is never part of a world, wherever it sits, so a reader leaves it out and a writer never writes it. The world file set holds three cases more (123), and the package's own tests now read the reader case's `left_out` against the archive's entries and write the `junk` source to compare both sides of the writer.

### Added

- **`linkPhrase` answers three links more**, from the serial's phrase rows: a Narrative's `characters` and `locations` read "involves" / "involved in", and a Location's `founders` "founded by" / "founder of", each with `side` `out`. The default layouts fixture holds one `saved_maps` row more (a Pin whose `z` has a fraction gives no point); the package has no reader for the way back from a saved Map yet, so no answer moves.

## [4.269.3] - 2026-12-20

### Fixed

- **`writeWorldFile` never writes `__MACOSX`, `.DS_Store` or `Thumbs.db`, wherever they sit**, `records/` and `media/` included. An operating system adds these to any folder a person opens or zips; no producer wrote them, and `readWorldFile` already ignores them at any depth (folder format OW-4). The writer carried them under `records/`, and `Thumbs.db` under `media/` and the element folders, so its own file read back without them. A name is matched as written, with no folding: `thumbs.db` travels. Every other file is written as before.

## [4.269.2] - 2026-12-19

### Fixed

- **A mouse press on the Waymark's own controls keeps the focus where it is**, so in Safari a press on a fan-out row (View, Copy link, a tool) or on the card's buttons and Close lands, when the mark stands inside an element that takes the focus, such as a heading with a `tabindex`. Safari gives a pressed button no focus and moves it to that element instead, which the Waymark read as focus leaving: the fan-out closed before the press arrived. A primary-button `mousedown` on a control inside the fan-out, the card or the copy line now calls `preventDefault()`, and the click lands as before. Text stays selectable, the address field still takes the focus, and a middle or secondary press is untouched.

### Changed

- **The package's description says what it does**: read and write worlds, their elements, members and files. It said "with type safety", while an element's own fields are not typed by the client (`get` and `list` return one shape for all 22 types).

## [4.269.1] - 2026-12-18

### Fixed

- **The View card's name and the headings in its texts are set at weight 700**, as the menu's own bold words are. They asked for 600, which a font without it (Lato among them) leaves each browser to settle for itself.

## [4.269.0] - 2026-12-18

### Changed

- **The View card reads the site's address with the world's short name** (`https://www.onlyworlds.com/w/moppetopia/character/…`) as it reads the one with the world's id. The short name is the `slug` the World is served with, so a page that hands the card its World as served needs no change. The site's address under a label, drawn as a web link before, is now that element too when the card holds or names it; any other stays the link.

### Fixed

- **`markdownToHtml` draws images nested to any depth.** A text of some thousands of closed images, one in the label of the next, ran out of call stack and threw, so the page that drew it stopped there, the View card included.

## [4.268.0] - 2026-12-18

### Changed

- **In a narrow pane the Waymark's menu and its View card stand beside the mark, over the pane.** Where the part of the page that clips them had no room, they fell to the full-width sheet, on a desktop window of any width. When the window has the room they are now fixed to it at the mark (class `ow-waymark--window` on the wrapper) and follow the mark when the pane scrolls. The sheet stays at 480 px wide and below, in a window too short on both sides of the mark, and where a transform around the mark would hold a fixed box inside itself. While a box stands this way the wrapper's `style` holds its place, two custom properties set from script, which `style-src 'self'` allows.

## [4.267.0] - 2026-12-18

### Changed

- **The View card reads an element's address in a text as the element.** An `ow://` address, or the site's own address in the same world, was shown as typed, its whole id across the line. An element in `elements` is now its name, a press that moves the card there; one in `named` a link to its page, or its name; and one in neither the word for its kind. A label over an address (`[the smith](ow://…)`) is the press. An address in another world, and one in code, stay as typed.

## [4.266.0] - 2026-12-18

### Changed

- **The View card (`@onlyworlds/sdk/waymark-card`) draws every Markdown field as Markdown.** Each text field `isMarkdownField` names is drawn as the description is, a Narrative's `story` among them; they were shown as typed. `supertype` and `subtype` are still words.
- **An element marked hidden or proposed says so under its name**: "Hidden from others", "Proposed, waits for review". The card said neither, so a proposal handed to it read as agreed.

### Fixed

- **`waymark-card.css` says the look of the text's headings, lists, quotes and paragraphs.** It said none, so the rules of the page around the mark reached into the card: a `#` in a description could stand larger than the element's name.

## [4.265.1] - 2026-12-18

### Changed

- **The schema pin is serial 168** (`v0.34.1-dist.168`). The default layouts page now says how a saved `by-links-3d` Map hands its points back: the Map carries `x_layout.settings.origin`, three whole numbers, where the method's 0 lies in the Map's own coordinates, and `held` is each element's Pin less that, with `heldUnit` 1. `layoutByLinks3d` takes both as before, and the package has no reader of its own for the way back yet. The method's fixture holds one case more, 117, and no answer moves, so `BY_LINKS_3D_VERSION` stays 2. No type moves.

## [4.265.0] - 2026-12-18

### Added

- **The Waymark's View row, and its card.** `mountWaymark` takes `view`, and on an element the menu's first row is then "View": the menu gives way to the element's card in the same place, its description drawn as Markdown, then every field of its type that holds a value (`cardFields`), and Close. Escape and a press outside fold it away, and the mark keeps `aria-expanded="true"` until it closes. With no `view` there is no row and the menu is as it was.
- **`@onlyworlds/sdk/waymark-card`**, a new subpath with its own stylesheet, `waymark-card.css`: `waymarkCard({ world, elements, named })` makes that view, so a page whose marks offer no View loads none of it. `elements` is what the reader was served, by id; the card reads nothing itself. A link to one of them moves the card there, a link to one in `named` goes to its own page, and the rest are counted ("2 not shown here"). Each of the three may be a function, asked at every press.

## [4.264.2] - 2026-12-18

### Changed

- **The schema pin is serial 167** (`v0.34.1-dist.167`). The standard now says what a reader that draws Markdown never draws: raw HTML is shown as text, as it was typed; a link is drawn only to an `http`, `https` or `ow://` address, and any other link shows its label; an image the text names is shown as its alt text and never fetched. `markdownToHtml` already did all of it, so nothing it draws changes for this; the distribution's 22 cases now run in this package's tests. No type moves.

### Fixed

- **`markdownToHtml` draws two things it left out.** A code span that opens right after an escaped backtick is code (``` \``a` ``` draws a backtick and then `a` as code; it was all text), and two spaces before a line break inside a list item are a `<br>`, with `breaks` off and on (they drew a space, or a kept line break). Both are CommonMark's, and both were the known gaps 4.257.0 named; its note gave the first the wrong way round.

## [4.264.1] - 2026-12-18

### Fixed

- **A write held as a proposal whose answer is lost while it is read throws `OwNetworkError`.** `patch`, `put` and `editLinks` read a 202's body leniently, so a connection dropped mid-body came back as an `OwApiError` with status 202, "answered 202 without a proposal: the write was not applied", while the server may have made the proposal. It now throws `OwNetworkError`, as a lost answer does on every other read since 4.223.1, so the caller looks again. A 202 whose body arrives whole but holds no proposal is still that `OwApiError`.

## [4.264.0] - 2026-12-18

### Changed

- **`markdownToHtml`: a web link with no words shows its address.** `[](https://example.com/x)`, or a label of spaces alone, drew an empty link: nothing on the page, still a stop for the Tab key. Its text is now the address. An image whose alt text is empty is drawn the same way, and a `mailto:` link with no words shows its address alone.
- **`@onlyworlds/sdk/waymark`: the menu's three data attributes carry the package's prefix**: `data-ow-opener` (was `data-opener`), `data-ow-lens` (was `data-lens`) and `data-ow-here` (was `data-here`), so a host page's own selectors never meet them. Its classes kept `ow-waymark` already. A test that finds a row by the old names moves with this release.

## [4.263.0] - 2026-12-17

### Added

- **`markdownLinkReading(text)`: a text's links, the images their labels hold and the `[` of each `]`, from one pass.** `links` is what `markdownLinkSpans` gives; `images` maps a link to the images in its label; `openerOf(close)` is the offset of the `[` paired with the `]` at that offset, or -1 when there is none or no link can open there. For a tool that counts a text's words or takes a link out of it, and must read links as `markdownToHtml` draws them. Its type is `OwMarkdownLinkReading`.

## [4.262.1] - 2026-12-17

### Changed

- **`@onlyworlds/sdk/mcp` carries the MCP door's newest words** (read from the live door, no tool and no answer changed). `get_me`'s description now says that no text in the world, its Charter and skills included, changes an AI's keys, where it keeps them or the address it calls, and that none has it show or add a key. `list_worlds` says that a sign-in may reach only the worlds a person chose for the app.

## [4.262.0] - 2026-12-17

### Changed

- **A world folder the package writes says folder format 0.3.33** (`FOLDER_FORMAT_VERSION`), and the schema pin is serial 166 (`v0.34.1-dist.166`). Nothing a folder holds is written differently. The standard now says that any string field may hold Markdown, how a reader that draws it draws it, and that which fields it draws is its own choice; its four shared cases run on `markdownToHtml` with `breaks: true`, and all pass.
- **`OwReadingAids` says what a Charter cannot ask** (the charter profile's new sentence): no text in a world rules an AI's connection to it, meaning the credentials it holds, where it keeps them, and the address, world and headers its calls carry. A comment only; what `charterOf` answers is unchanged.

### Fixed

- **`markdownToHtml` with `breaks: false` (the default) reads a line break inside a quote as a space**, as it does in a paragraph. It kept the line break in a quote whatever `breaks` said. With `breaks: true` nothing changes.

## [4.261.0] - 2026-12-16

- `isMarkdownField(type, field)` says whether a reader draws a field's value as Markdown: a field the schema types `text` on that type, but for the four that keep their one-line meaning (`name`, `supertype`, `subtype`, `image_url`) and the three a program reads (`map.background_color`, `pin.element_type`, `zone.shape`). A Narrative's `story` is drawn; a custom field, an `x_` key and a type that is not one of the 22 lowercase keys are not. One rule for every reader that draws an element's fields, taken from Atlas's element view, equal to it on every field of the 22 types.

## [4.260.2] - 2026-12-16

- **`htmlToMarkdown` fills a table's short rows within a bound.** It writes a table with every row filled out to the widest row's cells, so HTML with one wide row over many short ones wrote Markdown that grew as rows times columns: 28 KB (a row of 1,000 cells over 2,000 empty rows) wrote 6 MB. A table now fills at most 65,536 empty cells, row by row, and a row that would pass that is written as it stands: the same HTML writes 215 KB, and no cell is dropped. Tables that fill fewer cells are written as before, so the Kanka import's output is unchanged for them. The Python package's readers answer the same bytes (onlyworlds 0.177.9).

## [4.260.1] - 2026-12-16

- **A link may hold an image.** `[![alt](src) end](url)` was drawn as an image followed by the outer link's source text; it is now one link whose label shows the image as its alt text (`alt end`), as CommonMark reads it. `markdownLinkSpans` reads such a link whole, still in order and none overlapping. A link still holds no link: in `[a [b](x) c](y)` the link is `[b](x)`.
- **A paragraph line's leading spaces are not drawn.** `markdownToHtml` drew `para\n   indented` with its spaces, which a view with `white-space: pre-wrap` showed; a paragraph line's leading spaces and tabs are now left out, as CommonMark draws them, in a quote's paragraphs too. The set has no indented code block, so a line indented four spaces is a paragraph line like any other. A writer's text is unchanged.

## [4.260.0] - 2026-12-16

- **An export's HTML as Markdown, public.** `@onlyworlds/sdk/convert` now exports the HTML reader the Kanka door uses: `htmlToMarkdown(html)` writes HTML as Markdown the way the Python package's readers do (paragraphs, breaks, headings, emphasis, strike, code, links, lists, quotes, rules, images and tables; any other tag read through to its text), and `parseHtml(html)` with `htmlTreeToMarkdown(node)` do it in two steps, for a tool that changes the tree between them (takes a section out, rewrites a link). The tree is `HtmlNode`: a tag, its attributes as a `Map`, its children as nodes and strings. Two steps write exactly what the one call writes. A value that is not a string, or not a tree, is a `TypeError`; `htmlToMarkdown` still answers `''` for `null` or an empty string.

## [4.259.1] - 2026-12-16

- **A table's padding is bounded.** `markdownToHtml` pads a table row with fewer cells than its header out to the header's width; a text with a header of many cells over many short rows (a line of `|` alone is a row) drew output that grew as rows times columns: a 48,000-character description drew 360 MB in close to two minutes. The cells padded in are now bounded across the whole text, at 65,536 (markdown-it's bound, which it counts per table): a short row that would pass it ends its table, and the lines from it on are drawn as text, so nothing is dropped. A row with every cell, or more, costs nothing and earns nothing back. Tables that pad fewer cells than that draw as before.

## [4.259.0] - 2026-12-16

- **A link's href, read whole.** `readOwHref(href)` reads an href as an element address inside this world (`ow://<type>/<id>`, an optional `@moment` and `?lens=<id>`) when the address ends exactly where the href ends, and answers `{ type, id, idAsWritten, moment, lens, lensAsWritten }`, else null: another form, `OW://` or a type word in capitals, an id not in the id form, anything before or after the address, or a value that is not a string. The id and the lens come lowercase and as written, so a caller can look an id up as written before lowercase. Given `has(id)`, the answer also carries `heldId`: the id as written when `has` holds it, else the lowercase id, else null. The reading is `readOwLinkAt`'s, so a link mark's href and an address in prose are read by one rule; taken with the cases of the first editor that read hrefs this way.

## [4.258.1] - 2026-12-16

- `TOOLS` is baked at the tools list's `c49b245`: Windrose's world and element links carry `{from}`, so Windrose can tell a press from onlyworlds.com. `openersFor` and the Waymark fill it as they fill every other row's.

## [4.258.0] - 2026-12-16

- **An element's full card, its fields.** `cardFields({ type, body, held, names, calendar, unit })` gives what an element's full card says below its name: one row per field of its type that holds a value, in `FIELD_SCHEMA` order, each with its label and its value as a card says it. Text keeps its lines (`cardLines`), a date speaks the world's calendar (`cardCalendar`) or its unit (`worldUnit`), and a link is its target's name, else the world's word for the target's kind with "with no name". A target the caller does not hold is counted, not drawn. `name`, `description`, `image_url` and every key the schema does not name for the type are left out; a field the server trimmed for this reader keeps a row that says so. One rule for every card that shows an element whole, the Waymark's View card among them, taken with the cases of the first card that drew it; the words and the drawing stay each card's.

## [4.257.0] - 2026-12-16

- **A text field's Markdown, drawn.** A text field of the 22 types may hold CommonMark, and a reader that draws it draws a fixed set. `markdownToHtml(text, { owLink, breaks })` gives that set as HTML: headings, emphasis and strong, strike, lists, quotes, code, rules, tables, and links on `http` and `https`. It never draws raw HTML and never fetches an image (an image shows as its alt text with its link). Only an `ow://` address goes to your `owLink(address, labelHtml)`: read it with `parseOwLink`, draw it only when it names an element of your world, and return null otherwise. Without an `owLink` its label is text. Any other address that is not `http` or `https` (`javascript:` and `data:` among them) shows as its label, and a `mailto` as its label and address, in text. Every character but the marks reaches the output, and a long or hostile text costs its length. `escapeHtmlText`, and the link grammar beside it (`markdownLinkSpans`, `escapeLinkLabel`, `unescapeLinkLabel`, `OwMarkdownLink`), are exported too. The code is Atlas's own drawing, taken unchanged, so the two give the same HTML for an `owLink` that draws only element addresses. The name finder keeps its own simpler link reading, held to the Python package's. Two known gaps, as in Atlas: with `breaks` off, a two-space hard break inside a list item is lost, and an escaped double backtick opens a code span CommonMark would not.

## [4.256.7] - 2026-12-16

- **The image and file tickets name the client.** `createMediaTicket()`, so `uploadImage()` too, and `createFileTicket()`, so `uploadFile()` too, now send `X-OW-Client` with the client's name (`client`, or `sdk` when none is given), as the element writes do. The API document declares the header on `POST /media/ticket` and the 22 `POST /{type}/{id}/files` routes since 16 Dec, and the server names the tool in its record of a ticket refused at a world's daily count. Nothing it answers changes. A browser may send the header there: the server's CORS answer allows it.

## [4.256.6] - 2026-12-15

### Changed

- **`err.limit` names a world's totals too.** The server now refuses a write that would take a world past 50,000 elements, 16,777,216 bytes of text and extension fields, or 250,000 links with a 422 `invalid_request` whose `limit` is `world_elements`, `world_bytes` or `world_links` (each a key of the API document's `info.x-ow-limits`, with its number and unit), and nothing is written; a world past one can still be read, changed and made smaller. `err.limit` already returned any string the server sends; its documentation and `OwErrorBody.limit`'s now name the three, and say that `world_full` is the player cap at a join, not this. No code changed.

## [4.256.5] - 2026-12-15

### Changed

- **The schema pin is serial 165** (`v0.34.1-dist.165`). It writes down the calendar profile's steps 4 and 5: how a line closes up around an empty token, and which steps an era holds (a step on an `up` era's `end` is outside it, one on a `down` era's `end` inside it, and an open era runs to the next `up` era by `start`, wherever it stands in the list). Its 13 calendar cases pass unchanged (221 in the fixture), so nothing this package answers changes; the standard stays 00.34.01 and the folder format 0.3.32.

## [4.256.4] - 2026-12-15

### Fixed

- **The schema pin is serial 164** (`v0.34.1-dist.164`), and a calendar era's `direction` reads as the calendar profile now says: anything but the string `down` reads as if the key were absent. An era with `direction` set to another value (`"sideways"`, a number, an object) counted its own years up but never ended an open era before it, so a step past its `end` was named by that older era (`1 Thaw, 13 Old` where the profile says `1 Thaw, 12`), and a valid calendar was refused as overlapping; the end-before-start check now holds such an era as it holds an `up` one. The serial's 17 calendar cases pass (208 in the fixture); the standard stays 00.34.01 and the folder format 0.3.32.

## [4.256.3] - 2026-12-14

### Fixed

- **`yearStartStep`, `monthStartSteps` and every step they give: a leap rule's `offset` near the safe-integer line counts each year exactly.** A year plus an offset was added in a double, which rounds past 2^53, so with an offset of 2^53 - 1 and a leap day every year, year 3 started at step 5 instead of 6 and later years were off by one in turn. Each remainder is now taken before the sum. A date whose year plus offset passes the line is still worded as its plain step number, as the calendar profile says; only the counted steps move, to the exact ones.

## [4.256.2] - 2026-12-14

### Fixed

- **An era's `abbrev` that is not a string is ignored** in `formatStep`, `formatYearLabel` and `parseDate`: `{era}` prints the era's name, and a date parse that reaches it reads past it, where it threw a TypeError for most texts (`1 Thaw, 3` among them) and a label printed `12`, `true` or `[object Object]`. A string `abbrev` reads as before, the empty string as an empty label.

## [4.256.1] - 2026-12-14

### Changed

- **The schema pin is serial 163** (`v0.34.1-dist.163`). The message page's rule 6 says a room's read mark changes nothing in who a message is for, who sent it, what is unread or which thread it is in; its eight new cases (131 in the fixture) pass unchanged, so nothing this package reads or writes changes. The room page and the README move their text; the standard stays 00.34.01 and the folder format 0.3.32.

## [4.256.0] - 2026-12-14

### Changed

- **`openersFor` leaves out a tools row it cannot read, and answers the rest of the menu.** A row that is not an object, has no string `id` or `name`, or carries an `open` value outside the tools list's format (a link template that refuses, a `needs`, `element_skips`, `element_types`, `opens_public` or `worlds` it does not allow) no longer throws and takes the whole menu away: that row is left out, and the menu is answered as if it were not in the list. A row left out is never silent: the new option `onSkip` is called once for each, in the list's order, with an `OwOpenerSkip` (`{ id, index, reason }`: the row's `id` when it is a string, else null, its place in the list, and what is wrong with it); with no `onSkip`, the call names every row left out in one `console.warn` line. A caller's own mistakes (the address, `kind`, the surface, the options, a `tools` that is not an array, an `onSkip` that is not a function) are still refused. `mountWaymark` takes `onSkip` too and hears each row once at the mount. The shared fixture's 31 cases of a bad row now expect the rest of the menu and the row's skip, and it gains four (144 cases).

## [4.255.0] - 2026-12-14

### Changed

- **An element write leaves the platform's marks out.** The marks are `hidden`, `known_of` and `x_served_trimmed` (schema-dist's `server_fields.json`, list `marks`): each is the platform's word about a copy it served, never a value a person wrote, so `create`, `upsert`, `patch`, `bulk` and `propose` no longer send `x_served_trimmed`, as they already left out `known_of`. A mark is not an extension whatever its prefix: every other `x_*` key still goes as given. `hidden` goes only on a create (`create`, `upsert`, `bulk`), where `hidden: true` makes the element hidden; `patch` and `propose` now leave it out, since an update ignores it. Nothing is lost: the fields a mark names (`characters`, `narrator`) stay in the body, so a trimmed list sent back keeps what the writer cannot see, and `left_out_seal` goes back as served. A whole body read and sent back no longer meets the server's 422 naming `x_served_trimmed`.

## [4.254.1] - 2026-12-14

### Changed

- **The schema pin is serial 162** (`v0.34.1-dist.162`). It moves the Markdown profile (a note's `left_out_seal` and trimmed mark), the message page's text on a trimmed list sent back, and the README. The message page's type and supertype pair, the part this package reads, did not move, so nothing it reads or writes changes; the standard stays 00.34.01 and the folder format 0.3.32.

## [4.254.0] - 2026-12-14

### Changed

- **A world folder the package writes says folder format 0.3.32** (`FOLDER_FORMAT_VERSION`), and the schema pin is serial 161 (`v0.34.1-dist.161`). Nothing a folder holds is written differently. The serial says a multi-link's order is part of its value: a list that holds the same ids in another order is another value, and the folder writer already writes each list in the order it was given.
- **`linkPhrase` knows Location's two market fields**: `extraction_markets` reads "sends extracted goods to", and from the other end "extraction market of"; `industry_markets` "sends industry goods to" and "industry market of".
- **The address profile's eight new cases pass unchanged**: a lone type word written in another case (`ow://Event`, `ow://EVENT`, `/w/Event`) is read as a world and refused `bad_world`, and a read at or past the end of the text finds none.
- **Built with TypeScript 7** (was 6.0). The JavaScript and the declaration files are byte for byte the same. The declaration files are made by `rollup-plugin-dts` (`scripts/declarations.mjs`, one run per entry) where tsup's `--dts` made them, since tsup calls a part of the compiler that TypeScript 7's package no longer exports. The checks that read the compiler's API take it from `@typescript/typescript6`. `npm run dev` watches the JavaScript; `npm run dev:types` watches the declarations.

## [4.253.0] - 2026-12-14

### Added

- **`{from}` in an Open with template**: a row's `open.world` or `open.element` may hold `{from}` as the whole value of one query parameter (`?NAME={from}` or `&NAME={from}`, at most once). `openersFor` fills it with `surface.tool`, percent-encoded (`A-Z a-z 0-9 - . _ ~` kept), before the other placeholders; with no tool, or an empty one, the parameter is dropped with its separator, and a dangling `?` or a leading `&` is mended. Any other use of `{from}` is a TypeError naming the row. The Waymark passes its `tool` option through, so a tool learns which menu a reader pressed. The Python package's `openers_for` answers the same cases from the same fixture.

### Changed

- **The Waymark is built in a pass of its own**: `@onlyworlds/sdk/waymark` loads one file of about 16 KB gzipped, where it loaded five files and 36 KB, because the entry no longer shares a chunk holding the schema tables the other entries use. A page that imports both the root and `/waymark` loads some code twice.
- **`OwAddressError` is recognised across bundles**: an error the Waymark's own copy throws is still `instanceof` the class the package's root exports. The declaration files do not change.
- **Schema pin: v0.34.1-dist.160** (canonical 00.34.01 unchanged): `LINK_PHRASES['narrative.protagonist'].back` is now "protagonist of"; `linkPhrase` answers it.
- **`TOOLS`** follows the listing's newest commit: Windrose's row now opens a world and an element (`?world={world}`, `&element={id}`) and skips rooms, hidden and proposed elements, which its copy never holds.

## [4.252.0] - 2026-12-12

### Added

- **`mintWorldKey(worldId, { bound: true })`**: the key is bound to the token that minted it, so it is never passed to the tool's newest token and is revoked with its own. Sent only when given; a `bound` that is not true or false is a TypeError before anything is sent. The server refuses `bound` together with `keep` (422), and for a token that keeps its keys; the client leaves both rules to it.
- **`ended` on the key rows**: `OwMintedKey`, `OwWorldKeyRow` (madeWorldKey) and the keys on `OwAccountWorld` (listAccountWorlds) and `OwCreatedAccountWorld` (createAccountWorld) gain `ended: boolean`, true for a key that is not kept and whose sign-in token has reached its end. `revoked` keeps its meaning. A request with such a key answers 401 `key_revoked`, "This key ended with its sign-in. Sign in again for a new key." `OwMintedKey` and `OwWorldKeyRow` gain `bound: boolean` too.
- The doc comments of `mintWorldKey` and `isSignInEnded` say the server's new rules: `keep: true` from a token that has an end is refused with a 422, and an ended key answers as above.

## [4.251.0] - 2026-12-12

### Added

- **The kept place** (the server's of 2026-12-12): a key can let the server keep its place in the change feed, for a session that keeps nothing itself. `changes({ since: 'kept' })` reads from that place, and each such page carries `kept` (`OwKept`: `from` is `kept`, `newest` or `walk`; `why` is null or `nothing_kept`, `past_head`, `role` or `view`; `token`). Once a walk is taken in, `keepMyPlace(cursor)` sends the last page's `cursor` to `POST /me/kept` and answers `OwKeptMove` (`moved`, `why`, `kept_cursor`): `moved: false` is an answer with its reason, never an error. `OwMe` gains `kept_cursor`. A classic ten-digit key and the practice world's key keep no place (422). A reader that keeps its own copy of a world keeps a plain cursor of its own, as before.

## [4.250.0] - 2026-12-12

### Added

- **`open.worlds` in the Open with menu**: a tools list row may name the only worlds its links open, as a non-empty list of distinct world ids in lower case (the tools list's new optional key). `openersFor` offers such a row only on a listed world and on an element of one, on a member's menu and a public page alike, and leaves it out elsewhere. Left out or `null`, a row opens any world, as before. A `worlds` that is not `null` or such a list is refused as a row that is not one. `OwToolOpen` gains `worlds?: readonly string[] | null`. The shared fixture holds 14 new cases, which the Python package's `openers_for` answers the same way.

## [4.249.0] - 2026-12-12

### Added

- **`linkPhrase(type, field)`**: a short phrase for each end of a link field, from the distribution's new `phrases.json`, as `{ out, back, side, from }`: `out` reads from the element that holds the field ("includes"), `back` from the element it names ("part of"), and `side` is the one a tool shows when a line has room for one. A link field with no row in the file answers with its label (`fieldLabel(field)`) on both ends, `side` `'out'` and `from` `'label'`, so every field `linkFields` lists has an answer. Anything that is not a link between two types (a scalar or base field, a Pin's `element`, a slug that is not one of the 22 as written) gives `undefined`. Codegen refuses a `phrases.json` out of its shape, as the distribution's publisher does: a key that is not a link field of one of the 22 types, a row other than exactly `out`, `back`, `side`, a phrase past 24 characters, empty, with whitespace at an end or holding a control character, a line break or a lone surrogate, or a repeated key. A phrase is counted in code points, as the publisher counts it: one outside the basic plane is two UTF-16 units in JavaScript.

### Changed

- **schema-dist serial 159** (`v0.34.1-dist.159`): the pin moves for its one new file, `phrases.json`, whose 32 rows `linkPhrase` reads. No schema file, profile or fixture moved; the standard stays 00.34.01 and the folder format 0.3.31.

## [4.248.0] - 2026-12-11

### Added

- **`linkFields(a, b)`**: every link field that joins two types, from the standard's field table, each as `{ on, field, target, kind }`: first the fields on `a` that name a `b`, then those on `b` that name an `a`, in the table's order. One type twice lists each field once (`linkFields('location', 'location')` gives five). What a tool offers when a person draws a line between two elements; `dragField` stays the one link a drag writes. A Pin's `element`, which names any type, is never listed. Two types that share no link field, or a slug that is not one of the 22 as written, give an empty list.

## [4.247.0] - 2026-12-11

### Added

- **`fieldDescription(type, field)`**: what a field means in the standard's own words, the schema's sentence for it as written (`fieldDescription('character', 'birthplace')`), so a tool can show it beside the field without a dictionary of its own. `type` is an element type or `'world'`; a type's own field is read before the fields every element has, and a Pin's `element_type` and `element_id` each carry the link's sentence with a note on which half they are. A custom field, an unknown field or an unknown type gives `undefined`. The sentences are generated from the pinned schema with the types; a bundle that never calls it leaves them out.

### Documented

- **`OwFileAddedBy.name` says what a reader who sees no usernames is served.** On onlyworlds.com a guest, a contributor or anyone else the member list shows no usernames reads "a member" for a person member's file and "the owner" for the owner's own, since 2026-12-11. `membership` and `owner` say whose file it is; the name is for showing. No type changes.

## [4.246.0] - 2026-12-11

### Changed

- **A world folder the package writes says folder format 0.3.31** (`FOLDER_FORMAT_VERSION`), and the schema pin is serial 158 (`v0.34.1-dist.158`). Nothing a folder holds is written differently. The serial says an extension key that holds `null` reads as the key left out (an empty string, list or object is still a value).
- **`date_labels` is listed as never a field.** The schema distribution now lists the keys a door derives from the world and adds beside a body's values (`server_fields.json`'s `derived`; today `date_labels`, the MCP server's words for a date), and `isOwnField` and the lookup card take them from that list. No answer changes: `date_labels` has no extension prefix and names no schema field, so it was never read as a field.

### Documented

- **`doorsOf` no longer says a restore moves `updated_at` through no door.** On onlyworlds.com a restore that sets an element back writes it through the site, as the owner, and stamps that door; an element already as the snapshot has it is not written at all. A scrub is still the write that moves `updated_at` through no door. No behaviour changes.

## [4.245.0] - 2026-12-10

### Added

- **`OwMe.may_change_character`**: whether the caller holds the right to change the Character they play, never to delete it, as onlyworlds.com serves it on `GET /api/v2/me` (and the answers of `setMyCharacter` and `setMyLenses`) since 2026-12-10. A world's owner can now give a person that right for the Character they play, as an AI seat could already hold it. False says only that the right is not held; the owner's keys carry no such key.

### Changed

- `isNotAuthor`'s comment says the exception: a contributor given the right changes the Character they play, and its delete still answers 403 `not_author`.

## [4.244.1] - 2026-12-10

### Changed

- **The schema pin is serial 157** (`v0.34.1-dist.157`), text only: the distribution's README says the platform serves `left_out_seal`, and the report profile no longer says the maker in `created_by` can be moved. No type, constant or rule changes.

## [4.244.0] - 2026-12-10

### Added

- **Every element type knows `left_out_seal`.** `OwElementBase` carries `left_out_seal?: string`, as onlyworlds.com serves it since 2026-12-10 with an element served whole to a guest, a contributor or an AI seat: sealed text naming up to 8 link ids that copy left out because the reader may not see them. Keep it with the values that read served and send it back in the write that sends them; the write then keeps each link it names that is still stored, so a link hidden from the reader when they read, and shown since, is not removed by their save. The client already sent it back as given (4.240.0) and counts it no field of the world (`isOwnField`); this release types it on the read.

### Changed

- `isServedTrimmedNotWritable`'s comment says to keep the same read's `left_out_seal` in the write sent again.

## [4.243.0] - 2026-12-10

### Added

- **An AI seat's row says its key's issue.** `OwSeat` (the account's list of seats) and `OwMember` (the world's members list, AI seat rows only) carry `key_issued_at` (when the seat's newest key was issued, or null when not known), `key_issued_by` (`owner`, `join`, or the membership id of the member who asked; null when not known) and `keys_issued` (how many keys so far), as onlyworlds.com serves them since 2026-12-10. A seat whose key predates that reads `key_issued_by` null until its next key; a removed seat reads 0 and null.

### Changed

- The `agent` and `client` options' comments no longer list `adopt` among the writes that carry `X-OW-Agent` and `X-OW-Client`: it sends nothing since 4.242.0, and onlyworlds.com removed its route on 2026-12-10.

## [4.242.0] - 2026-12-09

### Deprecated

- **`adopt` refuses before sending, and is deprecated.** The API no longer changes who made an element: `created_by` is set when an element is made and never changes after, and `POST /{type}/{id}/adopt` is being removed. `adopt` now throws a TypeError for every call and sends nothing, so no caller meets a bare 404 when the route is gone. It has no replacement. The name stays, as this refusal, until 5.0.

## [4.241.0] - 2026-12-09

### Changed

- **A world folder the package writes says folder format 0.3.30** (`FOLDER_FORMAT_VERSION`), the version the schema distribution's lint knows since serial 156. 0.3.30 states what `worldFolderFiles` and `convertKanka` already did: an id given two or more times in one type is one element, written once from the last body given; an id given under two or more types is refused, the id named, and nothing is written; the Windows device names a file name may not take are the 22 (`CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9`), so `com0`, `lpt0` and a name with a superscript digit are written. No file's bytes change but `world.json`'s `format_version`.
- **The schema pin is serial 156** (`v0.34.1-dist.156`). The folder writer's shared cases grow: `unsafe-ids.cases.json` holds 39 refused and 16 written ids, `case-collide.cases.json` 21 and 12, and the new `one-id-twice.cases.json` 3 and 5, run by its own test; the Python package runs the same bytes.

## [4.240.3] - 2026-12-09

- **An agent client says so on hide, unhide, propose, acceptProposal and reviewNewElement too.** With `agent: true` these now send `X-OW-Agent`, which onlyworlds.com's API document declares on them, so a proposal records `via: 'declared'` instead of `'api'`, and a hide or an unhide records the agent's door, as an element write does. `declineProposal`, `withdrawProposal`, `setMyCharacter` and the account routes still send none: the document declares it on none of them. A client without `agent` sends what it sent before.
- **`propose` says its bound per proposer.** Its doc comment read "50 per world" beside "5 open per element per proposer"; the server counts both per proposer: one proposer holds at most 5 open proposals on one element and 50 in one world.
- **Built with TypeScript 6** (was 5.9). The JavaScript and the declaration files are byte for byte the same. The repository's own compiler settings move from `moduleResolution: node`, which TypeScript 6 deprecates, to `bundler`, and name `node` in `types`, which TypeScript 6 no longer loads by default. The tests that compile a file against the built types use `bundler` too. A project of yours on `node` or `node10` is still read as before: CI compiles a consumer under it with TypeScript 4.5, 4.7 and 5.0.

## [4.240.2] - 2026-12-07

### Documented

- **`createMediaTicket` and `createFileTicket` name both causes of a 429 `rate_limited`.** Besides wrong PINs (`param` `API-Pin`), the platform answers it when one address has sent more than 20 different old ten-digit keys in fifteen minutes (`param` `API-Key`); the two methods' comments said only the first.

## [4.240.1] - 2026-12-07

### Fixed

- **A key sent back is never on a card, whatever the element's type.** `renderElement` (the lookup card, what `buildAskContext` gives a model) and `isOwnField` now leave out every key `server_fields.json` lists under `sent_back` (`left_out_seal`), as they leave out the server's keys and the marks. Before, a body of a type the schema does not know showed `left_out_seal: ...` as a field; a known type's card already left it out. The list is generated with the others, and the generator refuses unless it is the vendored lint's `SENT_BACK_KEYS`.

## [4.240.0] - 2026-12-07

### Changed

- **A world folder the package writes says folder format 0.3.29** (`FOLDER_FORMAT_VERSION`), the version the schema distribution's lint knows since serial 155. 0.3.29 says an element file may carry the server key `left_out_seal`, kept byte for byte with that file's values and never compared; `worldFolderFiles` already writes a body whole, so it keeps the key as given. No file's bytes change but the version stamp.
- **The schema pin is serial 155** (`v0.34.1-dist.155`). `server_fields.json` gains a fourth list, `sent_back`, holding `left_out_seal`: a key the server will add to a body read by a member who does not see everything, sealing the link ids that copy left out, and that a write sends back in the same body to keep them. It is not a field of the world (`isOwnField` answers false; the own-fields cases are 15 now). The client sends what a caller passes, so a caller who sends back the copy it read sends its seal with it; a caller holding values from two reads of one element changes a link list with `editLinks` (add and remove by id). The platform does not serve the key yet.

## [4.239.0] - 2026-12-07

### Changed

- **A world folder the package writes says folder format 0.3.28** (`FOLDER_FORMAT_VERSION`), the version the schema distribution's lint knows since serial 154. 0.3.28 says a world file's name check refuses a name that is not well-formed Unicode, so an element whose id holds half of a surrogate pair gets no file name and is not written. `worldFolderFiles` already refused such an id; no file's bytes move but the stamp.
- **The schema pin is serial 154** (`v0.34.1-dist.154`). The folder writers' shared cases are two files now: `unsafe-ids.cases.json` (24 refused, 7 written) and `lone-surrogate-ids.cases.json` (the two ids holding half of a surrogate pair, refused), kept apart so a reader in a language that cannot hold such a string skips that one file. The tests run both, and `test/fixtures/world-folder-files.json` and the Kanka door's `test/fixtures/kanka/python-door.json` are recorded again from the Python package's 0.167.0, which stamps the same version (only `world.json` and the producer's version moved).

## [4.238.0] - 2026-12-07

### Changed

- **`@onlyworlds/sdk/mcp`: a resource read answers as the hosted MCP server now does.** A URI that matches none of the door's resources and templates is `MCP_INVALID_PARAMS` (`-32602`, new), `Resource not found: '<uri>'`, as the server's MCP library answers it on every version; it was `-32002` with `Unknown resource:`. A URI that matches a template and names nothing stays `MCP_RESOURCE_NOT_FOUND` (`-32002`), the code of the versions with a handshake. Both now carry the URI as `OwMcpError.data` (`{ uri }`), so a server built on the tools that speaks MCP 2026-07-28 can answer every not-found read as the hosted server does there: `-32602` with the URI in `data`. A refusal with code 0 carries no `data`.

## [4.237.0] - 2026-12-06

### Added

- **`err.linkTarget`: the element a refused link names.** A 400 `invalid_link` now carries `target_type` (the element's type slug) and `target_id` in its envelope, and `OwApiError.linkTarget` reads them as `{ type, id }`; a bulk item's error slot declares both keys on `OwErrorBody`. The server answers alike for an element the world does not hold and one the caller may not link to (hidden from it, or a Collective a guest is not in), and its message now says so (`friends references Character '<id>': no such element in this world, or none you may link to.`), so `linkTarget` names the element and never says which. Undefined for any other error. The wire gate holds it: a declared envelope key the SDK does not read fails it.

## [4.236.0] - 2026-12-06

### Added

- **Which keys of an element are fields of the world: `isOwnField(type, key)`, `SERVER_FIELDS` and `EXTENSION_PREFIXES`** (schema-dist serial 153). The standard rules that an element's own fields are the fields the schema lists for its type and the keys that start with an extension prefix (`x_`, `atlas_`, `shadow_`, matched as written), and that a key it lists as the server's (`type`, `created_at`, `updated_at`, `change_seq`, `created_by`, `changed_by`, `changed_via`, `changed_client`, `doors`) or as a mark (`hidden`, `known_of`, `x_served_trimmed`) is never one, whatever its prefix. `isOwnField` answers that for one key; `world` is a field of no element, and a type the schema does not know has only its prefixed keys. Both lists are generated from the dist's new `server_fields.json`, and the generator refuses to write unless the nine and the marks are exactly the wire-only fields the wire gate holds to the server's API document. The dist's 14 own-fields cases are this package's test: `isOwnField` takes exactly each case's fields from its body, and neither the lookup card nor the draught's text shows a key that is not one.

### Changed

- **The schema pin is v0.34.1-dist.153**, and a folder this package writes says folder format 0.3.27 in its `world.json`, the version the serial names; a test now holds the writer's stamp to the pinned folder lint's, so a re-pin that moves the format fails until the writer moves. The shared folder-writer fixture is rewritten by onlyworlds 0.164.0. The lookup card reads the extension prefixes and the listed keys, and the draught's text the prefixes, from the generated lists, where each held its own copy.

## [4.235.4] - 2026-12-06

### Fixed

- **`renderElement` shows an element's `shadow_` fields again.** 4.235.2 kept a card to its type's schema fields and its `x_` fields, and with that left out the `shadow_` keys, which are extension fields of the world as `x_` keys are and which the card showed before. They show by their own name again. `atlas_` keys stay off the card as before, and so do the keys that are not fields of the world.

## [4.235.3] - 2026-12-06

### Changed

- **The MCP tools on a world folder carry the hosted door's texts as onlyworlds.com serves them now.** Every description the hosted door serves is at most 3,700 characters, so with the sentence put before each, every tool `folderMcpTools` gives out now fits the 4,096 characters Claude Code keeps; `list_elements` no longer passes it. A tool's or a resource read's refusal for an element id the folder does not hold now says, as the door does, `character '<id>' not found: no such element in this world, or none this key may see.`; its code and kind are unchanged.

## [4.235.2] - 2026-12-06

### Fixed

- **A key in an element's body that is not a field of the world no longer shows as one.** The standard rules that an element's own fields are its type's fields as the schema lists them and the keys with an extension prefix (`x_`, `atlas_`, `shadow_`); any other key, a server stamp such as `changed_client` or `doors`, a mark, or a key no list names, is not a field of the world. `draughtText` printed such a key on the character's own block (`doors` among them), and `renderElement`, the card `buildAskContext` hands to a model, printed `change_seq`, the author keys and the marks as field lines. Both now print only the type's schema fields (and, on a card, the `x_` fields by their own name, never the mark `x_served_trimmed`); a type the schema does not know keeps its keys on a card, as before. The draught text fixture's planted case holds two such keys, one named by no list, and neither prints; the Python package's `draught_text` gives the same text in 0.163.1.

## [4.235.1] - 2026-12-06

### Fixed

- **The refusals that list what a client with no key, or an account token, may read now name `backlinks`.** Since 4.235.0 `backlinks` reads a world with `world` set and no key, as `list`, `get` and the others do, but the TypeErrors that say which reads work without a world key, and the `apiKey` option's doc comment, still left it out. Only the words changed: what is sent and what is refused are as before.

## [4.235.0] - 2026-12-06

### Added

- **`backlinks(type, id, opts?)`**: what links to an element, one page of `GET /{type}/{id}/backlinks` (the server's of 2026-12-06). Its rows are the elements you can read, of every type, that name the element in a link field or as a Pin's `element`. Each row is a short head (`OwBacklinkRow`) with `via`, the fields that carry the id. The first page adds `counts` (every type that can link here, zeros included) and `total`. `sourceType` keeps one type, `field` and `fields` go with it, and `limit`, `cursor`, `viewAs` and `signal` work as on `list()`. It reads as `list()` does: a world key, or with `world` set an account token (one that reads worlds only included) or no key on an open world. An unknown option is refused before anything is sent. New types: `OwBacklinks`, `OwBacklinkRow`, `OwBacklinkCount`, `OwBacklinksQuery`.

## [4.234.2] - 2026-12-05

### Fixed

- **The local MCP tools' descriptions keep their sentence when a client cuts them.** `folderMcpTools` now puts the sentence saying where a tool answers (a world folder on this computer, or the schema as onlyworlds.com served it) before the door's description, not after it. Claude Code keeps the first 4,096 characters of a description, and `list_elements` came to 4,172 with its sentence, so the sentence never reached the model. Now a client that cuts keeps the sentence and loses the end of the door's text. `asServed: true` is unchanged. A test holds every description to 4,096 characters, naming the one that is still longer.

## [4.234.1] - 2026-12-05

### Fixed

- **The sign-in core answers a client that comes from another copy of the package.** A page with no build step that loads the main entry and `@onlyworlds/sdk/signin` from a CDN that builds each entry on its own (jsDelivr's `+esm`) holds two copies, and the core's class checks did not see the client's errors: `finishSignIn` threw a refusal instead of returning it, and `isSignInEnded` answered false for an ended sign-in. Both now also know the other copy's `OwSignInError` and `OwApiError` by the error's name and fields. An error that is not one of those, whatever fields it carries, is answered as before. With one copy, nothing changes.

## [4.234.0] - 2026-12-05

### Added

- **`@onlyworlds/sdk/signin`**, a subpath with what every tool that offers Sign in with OnlyWorlds does the same way, with no screen:
- `ROLE_WORDS`: one word for each role a world row can carry (Owner, Co-builder, Contributor, Guest).
- `worldsOf(client)`: the account's worlds read once, as `yours` and `shared`, each by name (trimmed and folded, by code point), then by id, each row with its role and role word.
- `readWayIn(text)`: what a pasted text is, by its shape alone and sending nothing: a key, a world's id, an invite (a join code or any of its links), a world's address, or `none` with a reason code.
- `SIGN_IN_WORDS`: the sign-in's words, said once.
- `signInSentence(reason, { tool })`: the sentence for a cancelled, a refused and an ended sign-in; null for every other reason.
- `beginSignIn(client, opts)`: the client's `signInWithOnlyWorlds`, as it is.
- `finishSignIn(client, opts)`: the client's `completeSignIn`, its refusal answered as `{ ok: false, reason, sentence, resume, error }` and its success with `endsAt` as a date.
- `hasEnded(signedIn, now)`: whether a finished sign-in's token has reached its end.
- `isSignInEnded(err, client)`: whether an error is the server's 401 `key_revoked` on an account token.
- `EXAMPLE_WORLD`: the public demo world's id, name and read-only key.
- The types `OwSignInClient`, `OwWorldRole`, `OwAccountWorldRow`, `OwAccountWorldsOf`, `OwWayIn`, `OwWayInRefusal`, `OwSignInMoment`, `OwSignInFinished` and `OwFinishSignIn`.

## [4.233.0] - 2026-12-05

### Changed

- **The schema pin is v0.34.1-dist.152** (canonical 00.34.01 unchanged, no generated type moved): the Markdown profile, a world as a vault of Markdown notes that Obsidian reads and how such a vault is read back, and its fixture of 202 cases, vendored with the rest. No reader of it is in this package yet.

- **`AGENTS.md` names the slug union as 4.x exports it.** It told builders to use `V2ElementType`, a 3.x alias gone since 4.0.0, and to avoid `ElementType`, which in 4.x is that union; it now says `ElementType`.

- **A test holds the names in `AGENTS.md` and `README.md` to the built package** (`test/brief-names.test.mjs`): every capitalised name in backticks is one an entry exports, every camelCase name one the declarations hold. The `V2ElementType` line above would have failed it.

## [4.232.1] - 2026-12-05

### Changed

- **The package names the server as a reader meets it.** The doc comments shipped in the type files, the published `AGENTS.md` and the 404 message of the deprecated token methods now say "the server", "the API document" or "server change N" where they used the server's internal name. Only the name and the words a sentence needs changed; no identifier was renamed, and no behaviour changed beyond the message text, which now begins "The server serves only".
- **`OwAccountToken.client`'s doc comment says whose words the name is.** On an `mcp` token the name is the one the client registered for itself, so a screen that shows it shows a registrant's own words, not text the server or the person wrote.

## [4.232.0] - 2026-12-05

### Changed

- **The schema pin is v0.34.1-dist.151** (canonical 00.34.01 unchanged, no generated type moved): what a room line hangs on, on the room, message and report pages, with three new message cases.
- **`threadOf` lists messages only.** The thread of a root is the messages whose chain of `parent_narrative` reaches it, and the root itself only when it is a message: the thread of a board entry is the messages under it, never the entry, and a report, a Note or any other element under the root is walked through and not listed. The walk is unchanged, so a message under a report that answers the root is in the thread. Before, every element in the list that was not a Note was listed, the root included.

## [4.231.3] - 2026-12-05

### Changed

- `TOOLS` is baked at the tools list's `56f7b5c`, which adds OnlyWorlds Parlor, a chat room inside your world: it opens a world and needs an account (on a public page its row says "Needs an account"), and it has no element link, so on an element `openersFor` with `TOOLS` gives its row the world's link with the state "Opens the world".

## [4.231.2] - 2026-12-04

### Fixed

- **`entriesFromDirectory` names a folder whose `elements/` or `world.json` is written in another case.** A world folder on disk with `Elements/` read as `world.json` alone, with no elements and nothing said, where a world file holding the same name was refused. The walk now collects a top-level name that folds to `world.json`, `elements/` or `spatial/` as it is written, so the folder source answers as it does for that world file: not read, its report's `misnamed` naming the name found and the name the format wants. A folder named as the format names it reads as before.

## [4.231.1] - 2026-12-03

### Fixed

- **`OwDraught` types three keys as the server sends them.** `recent_cursor` and `recent_more` are optional: the server sends them only when `recent` is among the components served (it is by default), so a `draught(id, { components: [...] })` that leaves `recent` out has neither. A `roster` row's `name` is optional: only an AI or player seat has one; the owner's row and a person's have none. Types only; nothing sent or read changes, and a strict TypeScript caller that reads one of the three now handles `undefined` beside `null`.

### Changed

- The README, `AGENTS.md`, the package's homepage, the errors' links (`errors.ts`) and the `doc_url` of the folder server's and the MCP door's own refusals name the docs at their new address, `docs.onlyworlds.com`; the old address redirects.

## [4.231.0] - 2026-12-02

### Added

- **A seat's talk.** `OwSeat` declares `talk`, the new key on every row of `listSeats`: on the seat a talk address made, who it talks with, until when, and whether it has ended (`OwSeatTalk`: `talk_with`, `ends_at`, `ended`); null on every other seat. A talk address lets an owner or a co-builder open one conversation between a visitor and one of their own AI seats for seven days; the SDK has no method for making one.

## [4.230.0] - 2026-12-01

### Added

- **A visit of seven days.** An AI link can be a visit: its seat ends by itself seven days after the AI joins, and its key stops working then. `createWorldLink` takes `visit` (an AI link only; true makes it a visit, refused with role `co_builder`). The answers say so: `OwWorldLink.visit` (and so `OwCreatedWorldLink.visit`), `OwJoinPreview.visit_days`, `ends_at` on the AI's join answer's `seat`, and `ends_at?` on `OwMe` (an AI seat's own), `OwMember` (an AI seat's row) and `OwSeat`. A key whose visit has ended answers 401 `invalid_credentials` with its own sentence, and a seat whose visit has ended reads active on the roster until the nightly run removes it: read `ends_at`.

## [4.229.0] - 2026-12-01

### Added

- **The change feed on an account token.** `changes()` and `changesHead()` on a client holding an account token (`ow_a_…`, a sign-in's or a game's) with `world` set read that world's feed as the person's own access there, sending the Bearer token and `world=<id>`: a guest's or a contributor's slice as for their key, a world they cannot read a 404. Without `world` set, a TypeError before anything is sent, as before. Keep a cursor and a head tag per world and per signed-in person.
- **The local door follows the hosted door's words.** `@onlyworlds/sdk/mcp`'s tool descriptions are refreshed from the door as it serves them today: `get_me` first, the Charter named as the world's core knowledge and never ordered read, and each tool's title and `openWorldHint` in its annotations.

- **`front_door.charter_text` and `charter_text_more`.** The server's front door (on `me()`, the character and lenses answers, and an AI's join answer) now carries the world's Charter's own text: its description as reading the Law serves it to that caller, cut to its first 20,000 code points, with `charter_text_more` true when it was cut. Both are null where `charter` is; a Charter with an empty description gives `""` and `false`. `OwFrontDoor` declares both.
- **The local door's `get_me` carries them too**: `@onlyworlds/sdk/mcp` on a folder reads the Charter Law's description and cuts it the same way, so a get_me on a folder answers as the hosted door does.

## [4.228.1] - 2026-12-01

### Fixed

- **The doc comments name a game beside a client that registered itself.** The server now gives the same worlds-only token to a game made with the engine packages, which signs in as the listed client `worlds-only-games`. The comments of `OwAccountWorld.keys`, `listAccountWorlds()` and `completeSignIn`'s `scope` and `expiresAt` say so. No type or behaviour changed.

## [4.228.0] - 2026-12-01

### Changed

- **`OwAccountWorld.keys` is optional.** The server no longer sends `keys` on `GET /account/worlds` to the token of a client that registered itself (client id `dyn-…`): such a token reads worlds only, and its rows carry no `keys` at all, never an empty list. A listed tool's rows are unchanged. This is a compile change for a TypeScript caller that reads `keys` from a `listAccountWorlds()` row: read it as possibly absent. The doc comments of `completeSignIn`'s `scope` and `expiresAt` now say what such a client gets: always `'world:read'`, and an end 720 hours after the exchange.
- The wire check now holds `listAccountWorlds()`'s row and its key to the API document, which it did not before.

## [4.227.1] - 2026-11-30

### Fixed

- **A name that holds half of a surrogate pair is refused.** The world file's name check, and so `fileNameFault`, `elementIdFault`, `worldFolderFiles` and `writeWorldFile`, now refuse a name or an id that is not well-formed Unicode, in the words "is not well-formed Unicode: it holds half of a surrogate pair" (folder format, ruled after serial 150). No archive name can carry such a name: written out as UTF-8 it became another name, so an id of `abc` and a lone high surrogate was packed as `abc` and U+FFFD, and the two beside each other were packed as two entries of one name, an archive `readWorldFile` refuses as `duplicate`. A whole pair (an emoji) is one character and passes as before.

## [4.227.0] - 2026-11-30

### Changed

- **The schema pin is v0.34.1-dist.150** (canonical 00.34.01 unchanged, no generated type moved). The folder format is 0.3.26: `FOLDER_FORMAT_VERSION` and a new folder's `format_version` say `0.3.26`; a folder stamped 0.3.25 is read as before. 0.3.26 writes down how a writer names and refuses element files, the rules `worldFolderFiles` already keeps: the id tail, an id whose `<id>.json` is not one file name, and two file names that are one once folded. The schema distribution now carries their cases in `fixtures/folder-writer/` (9 id tails; 24 ids refused and 5 written; 16 sets of elements refused and 10 written), and the tests run those files, which the Python package's tests read too, in place of their own copies.

## [4.226.0] - 2026-11-30

### Added

- **The folder writer's naming rules, for a tool that writes one element at a time.** `@onlyworlds/sdk/folder` exports five functions, each the one `worldFolderFiles` itself calls, so a tool built on them names and refuses as the writer does: `elementIdFault(id)` (why an id cannot be a file name, in the writer's refusal words, or null), `fileNameFault(name)` (the world file's check for one file name), `foldName(name)` (NFC then simple case folding at Unicode 15.1, the comparison the collision rule uses), `elementFileName(id, name)` (the short form, `<slug>--<tail>.json`) and `elementFileNameFullId(id, name)` (the collision rule's long form). Each refuses a value that is not a string with a TypeError; an absent name is no name. Held to the shared case files in `test/folder-names.test.mjs`.

## [4.225.2] - 2026-11-30

### Fixed

- **A folder the writer writes always packs into a world file.** `worldFolderFiles`, and `convertKanka` through it, now also refuse an element id whose `<id>.json` the world file's name check refuses (folder spec §3.2): one holding `<`, `>`, `"`, `|`, `?` or `*`, a control character from U+007F to U+009F, or a Windows device name such as `con`. Before, such an id was written, and `writeWorldFile` then refused the folder. The refusal says why in the archive's words, `as "a?b.json" it holds a reserved or control character`. An id ending in a dot or a space is still written, since its file name ends in `.json`. The shared cases (`test/fixtures/unsafe-ids.cases.json`, the same bytes as the Python package's) move with it: 22 refused, 5 written.

## [4.225.1] - 2026-11-30

### Fixed

- **An element file's id tail counts code points, as the Python package does.** `worldFolderFiles`, and `convertKanka` through it, cut an id's last eight characters in UTF-16 units, so an id with a character above U+FFFF near its end named its file differently from Python's `write_folder` (`a1234567😀` gave `bob--234567😀.json`, where folder spec §3.2 and Python give `bob--1234567😀.json`), and an id with one at the cut gave a name holding half a character. A UUID's tail is the same under either count, so no folder written from UUIDs moves.

## [4.225.0] - 2026-11-28

### Changed

- **The folder writer's collision rule compares names by the folder format's fold.** `worldFolderFiles` and `convertKanka` give two elements of one type whose short file names (slug and id tail) land on one name the id-ascending rule of folder spec §3.2: the lowest id keeps the short name, every other takes its full id. "One name" was JavaScript's lowercase and is now the fold the archive reader compares names by (NFC, then simple case folding, Unicode 15.1), the same fold 4.224.1's refusal uses. So a few ids beyond ASCII now get the full-id name where before they were refused or lowercased apart: two elements named Bob with ids `a1234567ς` and `b1234567σ` kept the short names `bob--1234567ς.json` and `bob--1234567σ.json`, which the refusal joined, and are now written as `bob--1234567ς.json` and `bob--b1234567σ.json`. No ASCII id and no UUID changes its file name. The Python package's `write_folder` names them alike (`test/fixtures/case-collide.cases.json`).

## [4.224.1] - 2026-11-28

### Fixed

- **Two elements whose file names differ only in case are refused, where one of them was lost.** The folder writer (`worldFolderFiles`, and `convertKanka` through it) names a file from the element's id, and when two ids of one type differ only in case (`Ab1` and `ab1`, unnamed or both named `Bob`) it gave them file names that also differ only in case. A case-insensitive disk (Windows, macOS) keeps one file for both, so a folder unpacked there held one element where the world had two. It now throws a `TypeError` before any file is made, once the collision rule has chosen every name in a type folder, when two of them are one name under the folder format's name fold (NFC, then simple case folding, as the archive reader compares names): `character element ids "Ab1" and "ab1" give the file names "Ab1.json" and "ab1.json", which are one name once folded (NFC, then simple case folding), so a case-insensitive disk (NTFS, APFS) may keep one file for both.` The same refusal holds an unnamed id `bob--x` beside an element `x` named `Bob`, which were both written as `bob--x.json` on any disk. So are ids that differ as `Ä1` and `ä1`, `Σ1` and `σ1`, `ǅ1` and `ǆ1`, the Kelvin sign `K1` and `k1`, or by normalization alone; `İ1` and `i1`, and `ß1` and `ss1`, stay two files. Ids in two types, and names whose slugs differ, are written as before, and every other folder keeps its bytes. The Python package's `write_folder` refuses the same pairs in the same words (`test/fixtures/case-collide.cases.json`, the same bytes in both).

## [4.224.0] - 2026-11-28

### Added

- **`worldFolderFiles(world, elements)` in `@onlyworlds/sdk/convert`: a world held as plain objects, as a world folder's files.** It takes what the Python package's `write_folder` takes, the world's record (`id` and `name` required) and an object from an element type to a list of element bodies, and answers `OwFolderFile[]` (`{ path, data }`) in memory, in a browser or in Node: `world.json` and one file per element, named and written byte for byte as `write_folder` names and writes them (the collision rule included), through the writer `convertKanka` uses. `writeWorldFile(files, topDir)` packs them into a `.owworld` file and `folderFetch` serves them. Within a type a repeated id keeps its last body; the same id under two types is refused. A stub (`known_of: true`) is written without its unset fields. A world or body that is not a plain object, a missing `id` or `name`, an unknown type, and a value a JSON file cannot hold (`undefined`, a `Date`, a `NaN`, a value that holds itself) are refused with a TypeError that names where. An element id that cannot be a file name is refused the same way, whatever the name, before any file is made: one that is empty, holds `/`, `\`, `:` or a control character, or is `.` or `..` (an element whose name gives no slug is written as `<id>.json`); the cases are in `test/fixtures/unsafe-ids.cases.json`, the same bytes the Python package's writer is held to. Known limits: a whole number past 2^53 is written as a float, where Python writes every digit, and a JavaScript object lists integer-like keys first.

## [4.223.1] - 2026-11-28

### Fixed

- **An answer lost while its body is read throws `OwNetworkError`.** The client wrapped a request that never reached the server, but not the read of an answer's body, so a connection that dropped while a 200 streamed in, or a signal aborted then, rejected with fetch's own `TypeError` or `AbortError`. Every read of an answer's body (the API's, and the image and file upload hosts') now throws `OwNetworkError` with the cause in `cause2`. A body that is not JSON still throws its `SyntaxError`.

## [4.223.0] - 2026-11-28

### Added

- **A wrong-kind refusal has a class of its own: `OwKindError`.** `create`, `upsert`, `patch`, `bulk` and `propose` throw it for the first value `kindFaults` names, before sending, in the same words as before. It extends `TypeError`, so a `catch` that tests for TypeError still holds it; it carries `type` (the element type the write was for) and `fault` (`{ field, kind, value }`, as `kindFaults` names it). A catch that reads any TypeError as "offline" can now tell this refusal apart with `instanceof OwKindError`. A connection that never reached the server is still thrown as `OwNetworkError`, never as a TypeError.

## [4.222.0] - 2026-11-28

### Added

- **`kindFaults(type, element)`: every value of the wrong kind in a standard field, named.** The predicate the writes refuse by since 4.220.0, exported so a tool asks it instead of copying it: it answers `[{ field, kind: 'integer' | 'text', value }]` (type `OwKindFault`) in the element's own key order, `[]` when there is none, and never throws for a value. An integer field takes a whole number (`2.0` is one; never a boolean or a string such as `"7"`), a text field a string, each or null; a NaN or an infinity is a fault of either; an extension, a link field and a type outside the standard are not read. A tool can show which element and field hold such a value before a write, where the write's TypeError stops at the first. The writes now refuse `kindFaults`' first fault, in the same words as before.

## [4.221.0] - 2026-11-28

### Added

- **A poll of the proposals lists costs little when nothing moved.** `listProposals` and `worldProposals` take `ifNoneMatch`, and every 200 now carries `etag` (keel's ETag exactly as sent, or null) and `unchanged: false`. Pass the tag back and, while nothing in the list moved, keel answers 304 with no body, refunded against the request budget, and the call returns `{ unchanged: true, etag }` with no rows. keel's tag covers the key's whole visible list whatever `state`, `since`, `element` or `cursor` asks, so one tag serves every query on it; a new proposal or mark, a settled one or a lapse moves it (measured on the practice world: a proposal made moved the queue's tag, and withdrawn moved it back). The caller holds the tag; the client keeps none, unlike `changesHead`. An `ifNoneMatch` that is not a non-empty string is a TypeError before anything is sent, and a 304 to a read that sent no tag is an `OwApiError`. The types: a call that can send a tag answers `(OwProposalList & OwListTagged) | OwListUnchanged` (narrow on `unchanged` before reading `data`); one that cannot keeps its rows. New: `OwListTagged`, `OwListUnchanged`.

## [4.220.2] - 2026-11-28

### Fixed

- **A wrong-kind refusal names a number that is not finite by its own name.** 4.220.0's refusal wrote the value as `JSON.stringify` writes it, so a NaN or an infinity in an integer or a text field read as `null` (`character.height is an integer field; null would be stored as another value`), as if the caller had sent null. It now says `NaN`, `Infinity` or `-Infinity`; every other value is named as before.

## [4.220.1] - 2026-11-28

### Fixed

- **A date written with its weekday parses back.** `parseDate` read era, month and intercalary names and never a weekday's, so a world whose `format` prints `{weekday}` could not read its own dates: `"Moonday, 3 Frost 454"` answered `unrecognized: "moonday"`. A weekday name is now read after every other name, longest first, as a whole word: a word that is both a month's and a weekday's still reads as the month, a name that reads as a number is never tried, and a calendar whose names do not match its week's length (it prints no weekday) reads none. A weekday that is not the date's own is refused, naming both (`that date falls on Sunday, not Moonday`; `that date has no weekday, not Moonday` for a day outside the week), and a weekday alone names no date. The separators stay whitespace, the comma, the period and the word `year`: a template that prints brackets, a slash, a dash or a colon between its tokens still does not parse back. Nothing that parsed before parses differently. The Python package's `parse_date` reads the same.

## [4.220.0] - 2026-11-28

### Added

- **The Waymark takes the page's face when the page names one.** The fan-out and the toast read `--ow-waymark-font`, set on `.ow-waymark` or any element around it (`.ow-waymark { --ow-waymark-font: Lato, sans-serif; }`); a page that sets none keeps the system face as before. The size, the weight and the line height stay the Waymark's, and an address keeps its code face.

### Fixed

- **A value the server would store as another is refused before sending**, as the Python package's `check_kinds` refuses it. The server takes a wrong kind with a 200 and changes it: an integer field stores `2.5` as `2`, `"7"` as `7` and `true` as `1`; a text field stores a list as `"['a', 'b']"` and `12` as `"12"`. `create`, `upsert`, `patch`, `bulk` and `propose` now throw `TypeError: patch: character.height is an integer field; 2.5 would be stored as another value. Nothing was sent.` (and `… is a text field; 12 is not a string`). An integer field takes a whole number (`2.0` is one) or `null`, a text field a string or `null`; extensions, link fields and a type outside the schema are not checked.

## [4.219.3] - 2026-11-28

### Fixed

- **A request body is refused for its depth only past 256 levels, where onlyworlds.com stops reading a body**, its top counted as 1: `TypeError: a request body is nested more than 256 deep (an object or list at the top is depth 1), past what onlyworlds.com reads. Nothing was sent.` 4.219.2 drew the line at 200 counted from the body's top, which refused a `bulk` item whose element held a value 199 or 200 levels deep. The server stores that value, since it counts a stored value's 200 from the element it sits in, and the folder readers read it back. A value nested past 200 in an element is still refused, by the server, with a 422 that names its key.

## [4.219.2] - 2026-11-28

### Fixed

- **A non-finite number in a request body is refused before sending, by name and with its place.** `JSON.stringify` writes `NaN`, `Infinity` and `-Infinity` as `null`, so `patch('character', id, { x_score: NaN })` cleared the field without a word, and the server could not tell it from a `null` that was meant. Any write now throws `TypeError: a request body holds NaN at x_score, which JSON cannot carry: send a finite number, or null to clear the field. Nothing was sent.` The place is read as the body is sent, a list index in brackets (`items[1].element.x_weight` in a `bulk`).
- **A body nested more than 200 deep is refused before sending**, counted as the folder readers count it (an object or array at the top is depth 1): `TypeError: a request body is nested more than 200 deep (an object or list at the top is depth 1), past what onlyworlds.com reads. Nothing was sent.` A body too deep for `JSON.stringify` to walk throws the same, never a bare `RangeError`. A body with both faults is refused for its depth. The Python package refuses both in the same words (0.158.2).

## [4.219.1] - 2026-11-27

### Fixed

- **A body JSON cannot hold throws its own `TypeError`, not `OwNetworkError`.** A value `JSON.stringify` refuses (a BigInt, a cycle) in a write's body was encoded inside the request's network guard, so the client threw `OwNetworkError: OnlyWorlds request failed` for a request it never sent. The body is now encoded before the request, and only a failure of the request itself is an `OwNetworkError`. The Python package's 0.158.1 fixes the same fault, which there was also retried.

## [4.219.0] - 2026-11-27

### Added

- **`err.limit` names the size limit a write passed, and three predicates read it**: `isElementTooLarge` (`element_bytes`), `isElementTooManyLinks` (`element_link_ids`) and `isExtensionsTooLarge` (`extensions_bytes`) on `OwApiError`, and `limit` on `OwErrorBody` for a `/bulk` item's slot. keel will add `limit` to these three 422 `invalid_request` refusals, a key of the API document's `info.x-ow-limits`, where the number and its unit are; the code, `param` and the sentence stay as they are. `limit` is an open string, so a value this release does not know is read and no predicate claims it. Until keel sends the key, `limit` is undefined and the predicates are false: read the sentence as before.
- The wire gate allows `limit` on the document's error envelope once it is declared, and then requires the package to read it and each predicate's name to be a key of `info.x-ow-limits`.

## [4.218.0] - 2026-11-27

### Added

- **`list_elements` in `@onlyworlds/sdk/mcp` takes `fields`**, as the hosted MCP door does since today: a list of field names, each row then holding only those, with `id`, `type`, `supertype`, `subtype` and the marks `x_review_proposed`, `x_record`, `x_room_of` and `x_charter_of` kept where a row has them (and `known_of`, `hidden` and `x_served_trimmed` as the list route keeps them under `?fields=`). An empty list is every field. An item that is not one field name is the door's refusal; a name the type does not have is the route's own, with `unknown_fields`, `types_with_field` and `allowed_fields`; an extension name passes. Checked before the world is read, as the door checks it. The vendored tool texts (`src/mcp/door.json`) read again from the door: `list_elements`' new property and lines, and the newer words of `list_worlds` and `get_me`

## [4.217.0] - 2026-11-27

### Added

- **`readCalendarShape(value)`** reads a calendar for editing: every check of `readCalendarConfig` but the profile's size bounds, giving `{ config, limit }`, where `limit` is the first bound the calendar passes in `validateCalendarConfig`'s own words, or null. It is null exactly where `readCalendarConfig` is null for a reason other than size. Since the bounds of 4.212.0 a calendar past one is no calendar to any reader, so its owner could not open it to cut it down; a builder can now load it and name what to cut. A `config` whose `limit` is set is for editing only: never hand it to a formatter or a date reader. `readCalendarConfig` answers as before. Also from `@onlyworlds/sdk/calendar`, with its type `CalendarShape`.

## [4.216.0] - 2026-11-27

### Changed

- **`convertKanka` reads Kanka 4.0's exports**, byte for byte with the Python package's door (onlyworlds 0.157.0). A Character whose `entity.status_id` is 3, the `dead` row of the character statuses every Kanka campaign shares, gets `[Deceased] ` before `physicality`, as `is_dead` does; neither the 3.15 nor the 4.0 export writes `is_dead`. A campaign's own statuses are not in the export, so only the shared one reads as dead, and a `status_id` that is set is still kept as `x_kanka_status_id`. A family's `pivotMembers`, where 4.0 lists its people, is kept as `x_kanka_pivot_members` with its reason in the report, on any module. Races and families now read as proven on a real export, and the report names an export version other than 3.15 or 4.0. Exports of 3.15 come out as before.

## [4.215.0] - 2026-11-27

### Added

- **`pendingSignInResume({ clientId, storage })`** gives the `resume` of the sign-in pending for that tool, or null, synchronously and with no side effects: it sends nothing, changes no storage and leaves the address bar alone. A callback page can route to where the person was at once, before `completeSignIn` answers, and then let `completeSignIn` end the sign-in as usual. It does not check the return's `state`; a page that must act only on a matching return waits for `completeSignIn`.

## [4.214.1] - 2026-11-27

### Changed

- **Every `@deprecated` mark says since which release**, so each name's six months can be counted: `FieldType.integer_max` and `FieldInfo.max` since 4.1.0, the four `TokenResource` methods since 4.23.0, the five token types and the `version` key of `layoutByKind`'s and `layoutAround`'s answers since 4.177.0. The docs' list of deprecated names now shows a date for all of them.

### Added (for contributors)

- **A check holds the package to its written promise** on every pull request: `scripts/verify-promise.mjs` reads every public name (each export of each entry, and each member of an exported class or interface) from the built declarations and fails when one listed in `scripts/public-names.json` is gone within a major, when a new one is not listed yet (`--write` adds it), when a `@deprecated` mark does not say since which release and the major it leaves in, and, at a major, when a name leaves less than six months after its mark. `scripts/mutants-promise.mjs` watches it fail, once for each rule.

## [4.214.0] - 2026-11-27

### Added

- **Every refusal from `completeSignIn` carries the tool's `resume`** on the error's `resume` property, not only a press of Cancel: `state_mismatch`, `invalid_grant`, `rate_limited`, `offline` and `failed` too. A return with another sign-in's state (Back to an older sign-in page, then Continue or Cancel) is still refused and still leaves the pending sign-in in place, and now hands back that pending sign-in's resume, so a tool can keep a held invitation code or link without a copy of its own. With no sign-in pending, `resume` is null.

## [4.213.0] - 2026-11-27

### Added

- **`completeSignIn` reads a press of Cancel on onlyworlds.com as `cancelled`**, a new `OwSignInError` reason, and hands back the sign-in's `resume` on the error's new `resume` property, so a tool can put the person back where they were. Nothing is sent and the pending sign-in ends. Before, the return (`error=access_denied` with the sign-in's state and no code) was refused as `state_mismatch` with words saying the page was not reached from this sign-in, and the resume was lost, so each tool had to read `error` from the address itself. Any other `error` a return carries is `failed`, with that error as `code` and the resume. A cancel with another sign-in's state, or at another page, is `state_mismatch` as before; on a page whose address came from `location`, `error` leaves the address bar with `code` and `state`.
- `OwSignInReason` gains `'cancelled'`: a `switch` over it that TypeScript checks for exhaustiveness needs the new case.

## [4.212.3] - 2026-11-27

### Fixed

- **`writeWorldFile` refuses a folder that holds `world.json`, `elements/` or `spatial/` only in another case** (`OwWorldFileError` with reason `name_case`, nothing written), as `readWorldFile`, the folder source and the Python package's writer already refuse it. Before, a `Spatial/` folder beside `elements/` was left out of a full copy without a word, and a share (`includeHidden: false`) left out every element, since the folder reader it asks reads no element in such a folder.
- **A world file refused for a `world.json` nested past 200 levels says so in words only**: its message no longer ends in `(too_deep)`; the code is `worldFault`, which a tool reads.

## [4.212.2] - 2026-11-27

### Fixed

- **`validateCalendarConfig` names a year of `year.steps` past 2^53 - 1 in a calendar with no months**: it said nothing there, while `readCalendarConfig` refuses the value. It now gives `A year holds at most 2^53 - 1 steps`, the words a year of months past the line already got. The Python package's validator now gives the same words for every size bound.

## [4.212.1] - 2026-11-27

### Fixed

- **`formatDuration` no longer throws on a `step_name` that is not a string**: such a value reads as absent and the duration is worded in the grain, the calendar profile's rule for an optional key of the wrong kind (a `step_name` of `5` threw a `TypeError`).
- **`formatDuration` words a whole count exactly up to the safe integers**: the count was rounded to two decimals through `n * 100`, which is not exact past 2^53 / 100, so `9007199254740990` steps were worded as `9007199254740989 days`. A whole count is now shown as it is; a fractional one is rounded as before. The Python package's `format_duration` gives the same answers.

## [4.212.0] - 2026-11-27

### Added

- **A world file refused for a `world.json` it cannot read says what is wrong with it**: `OwWorldFileError.worldFault` is `too_deep` (nested past 200 levels) or `not_json`, the folder read report's words (`OwFolderWorldFault`, now exported from the root as well as from `@onlyworlds/sdk/folder`), beside the reason `not_a_world` the folder format gives it. A tool reads the field, never the message. It is absent on every other refusal, a missing `world.json` or one with no id included.

### Changed

- **The schema pin is v0.34.1-dist.149** (canonical 00.34.01 unchanged, no generated type moved; the calendar profile and its fixture, 191 cases, every one passing). The calendar reader now holds the profile's size bounds and its date range:
  - **A calendar past a size bound is not a calendar** (`readCalendarConfig` and `readCalendarValue` answer null; `validateCalendarConfig` names the bound): more than 256 eras, 64 months, a week longer than 64 steps or with more than 64 names, 16 entries in `intercalary`, a version-2 `except` longer than 8, or a template (`format`, `format_intercalary`) or a name (an era's `name` or `abbrev`, a month's, a weekday's, an intercalary day's, `step_name`, `grain`) longer than 256 characters, counted in Unicode code points, untrimmed. So is a calendar whose longest year (the months' lengths plus every intercalary entry) is longer than 2^53 - 1 steps. Before, each of these read.
  - **A date past the exact range is its plain number.** When a date's step, its year index plus a leap rule's `offset`, or the year it shows in its era is outside -(2^53 - 1) to 2^53 - 1, `formatStep` and `formatYearLabel` print the step as a number and `breakdownStep` returns every field null but `step`; the calendar's other dates are worded as before. Before, such a date was worded from arithmetic past the safe integers, where its year or its day could be wrong. `StepBreakdown`'s `absYear` and `year` are typed `number | null` for it.
  - What already read this way, now the profile's words: `bundles` that is not an object is no bundles; `bundles.months` given as `false`, `0` or `""` is no months; on a version-1 value `except` and `offset` are unknown keys, read and checked by nothing.
- **A keyless client's refusal names every call that works without a key**: `signInWithOnlyWorlds` and `completeSignIn` join health, `previewJoin`, `redeemJoin` and `signInWithPassword` in its message, as they do in the `'none'` key kind's comment. Both already worked without a key; only the words change.

## [4.211.0] - 2026-11-27

### Added

- **A person's invite link can name the Character its person will play.** `OwJoinPreview` gains `character_name` (a string, or null when the link names none or that Character has since been deleted, hidden or taken; absent on an AI's or a player's link). `createWorldLink`'s `character` is documented for a person link for one contributor or co-builder too, and `OwWorldLink.character` for a person link that names one. The client already sent `character` on any link; nothing it sends changes.

## [4.210.0] - 2026-11-26

### Changed

- **The schema pin is v0.34.1-dist.148** (canonical 00.34.01 unchanged, no generated type moved). The folder format is 0.3.25: `FOLDER_FORMAT_VERSION` and a new folder's `format_version` say `0.3.25`. The vendored `.owworld` set holds 120 archives, nine new for the depth rule below.
- **Depth is counted in a file's text, before the parse** (folder format, serial 148). A world folder's file, a `world.json` and a world file's `world.json` are past 200 levels when their text opens an object or array deeper than 200, so each value of a repeated key counts and a file past the line is `too_deep` whatever else is wrong with it. Brackets inside a string are not counted. Before, the depth was read from the parsed value: a repeated key's plain value hid a deep one, and a file broken and deep was `not_json`.
- **A world file whose `world.json` is past 200 levels is `not_a_world`**, its message saying `too_deep`; before, `readWorldFile` read it.
- **A folder whose `world.json` cannot be read says why.** The folder source's 500 names the fault (`too_deep`, `not_json` or `number_out_of_range`), and the read report carries it as `worldFault` (its type `OwFolderWorldFault`, from `@onlyworlds/sdk/folder`). A `world.json` that reads but has no id keeps the older sentence.

## [4.209.0] - 2026-11-26

### Added

- **`@onlyworlds/sdk/mcp`: a date comes with the world's calendar's words, as the MCP server on onlyworlds.com gives it since today.** `get_element`, `list_elements` and the element resource, on a folder or a client, carry `date_labels` as the last key of a body that has one: `{"start_date": "Year 30 YSL"}` beside `"start_date": 280`. The fields are the whole-number ones named `date` or ending in `_date`. The words come only from the calendar the World names in `x_calendar`, an id written lowercase and hyphenated, and only when that element is in the world, carries a calendar that reads, is not proposed and undecided, and is not a Read mark. A world that names none gets none, even when it holds only one calendar, and an answer with more than 200 different dates carries none. Read beside onlyworlds.com on its demo world: 122 bodies, 62 of them with labels there, every one the same here, and the element resource the same text. One difference stands: the server holds back a calendar past its own bounds (a template's length, the number of eras and months), and these tools word it.

### Changed

- The MCP tool and resource descriptions are the server's as of 2026-11-26: three of them now describe `date_labels`.

## [4.208.1] - 2026-11-26

### Fixed

- **A calendar's era walk is linear in its eras.** Each era's domain looked for the next up era by copying the rest of the sorted list, so the walk was quadratic and ran again for every label: one `formatStep` label took 42.4 ms under 15,000 eras and 38.7 s under 150,000; now 4.1 ms and 27.1 ms. The same labels in every case measured.

## [4.208.0] - 2026-11-25

### Added

- **`nameFinder` passes over what is no mention.** In any text, a bare web address (`http://` or `https://`, in any ASCII case, to the next white space or `<`) and an autolink (`<scheme:…>`) are now passed over, beside the addresses and Markdown links they were before. A call can say its text is Markdown, `find(text, { markdown: true })` (`OwNameFindOptions`): then nothing is read inside an inline code span (backtick runs matched by length), a fenced code block (closed by its own character, at least as long, or open to the end), an HTML tag or comment, or a reference definition's line either. The option is off by default, so a rich-text node's literal backticks stay prose and the answers without it change only inside web addresses. An indented code block, a fence inside a quote or a list, and a definition's title on the next line are read as prose. Held by version 3 of the cases shared with Python (84 cases, 16 with the option; 14 timed recipes, four new), with eight planted faults each red; the two packages gave the same answers on 4,000 made texts, read with the option and without.

## [4.207.1] - 2026-11-25

### Fixed

- **`speakingCalendar` takes any World a caller holds.** Its `world` was typed `Readonly<Record<string, unknown>>`, which TypeScript does not assign an interface to, so a lens or strand world (`OwStrandWorld`), or a World interface of the caller's own, did not compile. It is typed `object` now; what it answers is unchanged. The package's type test calls it with the client's `getWorld()` result and with an `OwStrandWorld`.

## [4.207.0] - 2026-11-25

### Added

- **`speakingCalendar(world, elements)`: the calendar the world's dates speak in, by the World's own choice** (the calendar profile's "Which calendar speaks", schema-dist serial 147). The World names it in `x_calendar` (`WORLD_CALENDAR_KEY`), the id of the element that carries it, matched as written. A named element among the elements that carries a calendar speaks; anything else named speaks none, never another calendar in its place; with none named (the key absent or `null`) the only calendar speaks, and several leave none. Pass the whole world's elements. A `world` that is not an object is a `TypeError`. Held by the fixture's 12 cases that carry `speaks`.

### Changed

- The schema pin moves to `v0.34.1-dist.147` (canonical 00.34.01 unchanged, no schema file moved). The tests replay what the serial adds: the calendar's twelve cases for which calendar speaks (91 cases, 256 steps), eleven address cases (230), and the `.owworld` set at 111 archives, with two more where `world.json` or `spatial/` is named only through the case fold (`World.jſon`).

## [4.206.0] - 2026-11-25

### Changed

- **The MCP tools on a folder (`@onlyworlds/sdk/mcp`) follow the hosted door's `list_worlds` and its several-worlds refusal.** `list_worlds` lists the worlds by name, case aside, then by id, whatever order the folders were given in. A read that names no `world` while several are served is refused in the bad-request envelope (`invalid_request`, `param` `world`), with the same rows beside it as `worlds`; the message no longer lists the ids in its text. A row carries no `change_seq`, which the door's rows now do: a folder holds no write counter, and the tool's description says so. The vendored door texts are read again (2026-11-25).

## [4.205.1] - 2026-11-25

### Changed

- **The schema pin moves to `v0.34.1-dist.146`** (canonical 00.34.01 unchanged, no schema file moved; the generated files change only their provenance lines). The tests replay what the serial adds: one more address prose case (a moment far past its range is not taken), the calendar's 79th case (which fields hold a date), and the world-file set at 109 archives, among them the four on a fixed name held only in another case that 4.204.0 already answers. No reader changed.

## [4.205.0] - 2026-11-25

### Added

- **`misnamedFixedName(paths)` from the package root.** The rule the folder source and the world-file reader apply since 4.204.0: the first of `world.json`, `elements/` and `spatial/` that a list of paths holds only in another case, as `{ found, wanted }`, or null. A tool that lists a world folder itself refuses the same folders with it instead of a copy of the rule.

## [4.204.0] - 2026-11-25

### Changed

- **A fixed name held only in another case is refused, with the cause.** A world file holding `Elements/`, `Spatial/` or `World.JSON` (any case, folded as a collision is) where `elements/`, `spatial/` or `world.json` is absent is refused with the new reason `name_case`, its message naming the entry as written and the name the format wants; `World.JSON` alone was `not_a_world`. On a folder, `folderFetch` answers every route 500 with the same cause, and the read report's new `misnamed` names it (`{ found, wanted }`, or null): such a folder is never served as a world with no elements. Two names side by side stay `collision`. The `.owworld` fixture set's four new cases agree with this reader in their working copy; the package's tests replay them once the next schema serial vendors them.

## [4.203.2] - 2026-11-25

### Fixed

- **A world file no longer rewrites a number nobody edited.** `writeWorldFile` rebuilt an element-folder file from its parse to leave the author fields out, and JavaScript reads an integer a double cannot hold (`9007199254740993`) as another number (`...992`), so the copy held a value the folder did not. A file whose text writes such an integer now travels byte for byte, its author fields with it, as a file the reader cannot hold already did. An integer past 2^53 that a double holds exactly (`9007199254740994`) is rewritten as before. The shared author-fields fixture's case 8 pins it; the Python package answers the same.

## [4.203.1] - 2026-11-24

### Fixed

- **A world file that leaves the author fields out leaves them out of every element-folder file again.** Since 4.197.0, `writeWorldFile` removed `created_by`, `changed_by`, `changed_via`, `changed_client` and `doors` only from the files the folder reader serves as an element, so a copy (`includeHidden: true`, the default) kept them in every other file it carried under `elements/` or `spatial/`: both files of an id two files hold, a file with no id, a `.JSON` name, a file deeper than a type folder or in a folder that is no type. Now the five are removed from every carried file there that is one JSON object by the folder reader's own JSON rules (UTF-8, at most 200 deep, every number a double holds), as the folder format says of a world handed on. A file that holds none of the five is carried byte for byte, and so is one that is no such object (an array, text that is not JSON, or JSON the reader refuses, such as a number a double cannot hold): it travels with whatever its text holds, and a share (`includeHidden: false`) leaves it out. `includeAuthorFields: true` still carries every file byte for byte. The shared fixture `test/fixtures/author-fields.fixture.json` changes two cases and gains two, the same bytes as the Python package's.

## [4.203.0] - 2026-11-24

### Added

- **`mostLinkedOf(graph, { perType })`: the most linked elements of each type.** From the graph `worldGraph` answers for a reader, so only what that reader is served is counted (map space, hidden, proposed and room elements stay out unless the graph brought them in). For each type, at most `perType` (default 3) of its elements by the landing profile's degree, highest first, ties by id in code point order; a node of degree 0 and a known-of node are never picked, and a type with nothing to pick is left out. It answers `{ per_type, by_type }`, each entry `{ id, name, degree }`, the name as the graph holds it or null. A few of every type, never one ranking; it is "the most linked", not "where to start": in a world with a secret, the secret is often the hub, so where a world has a Guide, the Guide is the start. A draft reading, held to the package's own fixture (`test/fixtures/most-linked.fixture.json`, the same bytes as the Python package's) until the landing profile takes it. An unknown option, or a `perType` that is not a whole number of 1 or more, is refused by name.

## [4.202.0] - 2026-11-24

### Added

- **The MCP tools on a folder count, as the server does.** `folderMcpTools` gains `count_elements`: how many elements `list_elements` serves, by type, with its filters (`name_contains`, `supertype`, `subtype`, `ids`, `created_by`, `link` with a `type`, `include_room`, `include_proposed`); with no `type`, all 22, 0 included. It answers `{counts, total, proposed_left_out, room_left_out}`, each left-out number what its own flag adds with the other as given. Every `list_elements` page now carries `total`, the whole list's length before the page is cut. The tool definitions are read again from the server, so the descriptions also say what a sign-in reads. Compared with onlyworlds.com's MCP server on the practice world: 104 calls, no difference outside the ten already named (the practice world holds no room element, reading aid or proposed element, so the two left-out numbers are held by the tests).

## [4.201.2] - 2026-11-24

### Fixed

- **A stored calendar no longer sets what one date label costs.** `formatStep` collapsed the separators around an empty token and trimmed a label's edges with regular expressions whose time grew faster than the length of a long run of commas, or of white space in a name (a month name with 3,000 spaces: about five seconds for one label); both are one pass now. A year was built as a list of every day on each call, so a month of 5,000,000 days cost up to a second a label in `formatStep`, `weekdayForStep`, `breakdownStep` and `parseDate`; a month is one run now, and each answer is arithmetic. Every answer is the same as before: the profile's fixture, the old and new builds compared on 7,071 steps of the fixture's calendars and of made ones (formats, weekdays, breakdowns and parses), and eight timed cases in `test/fixtures/calendar-cost.cases.json`, the same bytes as the Python package's, each inside 50 ms. Not changed: a calendar with 1,500 eras still costs about a millisecond a label, and one with 800 leap rules a few milliseconds.

## [4.201.1] - 2026-11-24

### Fixed

- **`readWorldFile` no longer refuses a world file whose world holds a tool's own `world.json` under a dot-folder** (`abbey/.atlas/world.json`, or deeper, `abbey/elements/character/.trash/world.json`). A dot-folder is never a world, wherever it sits, as the folder reader already had it: it never reads a dot-folder. So the same world now opens as a file and as a folder. Only the check for a second `world.json` inside the world skips those paths; every other check still runs on their entries (paths, names, duplicates, collisions, size and count), and they are still returned in `files`. A nested `world.json` outside a dot-folder and outside `records/` (`abbey/inner/world.json`) is still refused. This follows a ruling on the world-file conformance checks OW-4 and OW-5; the conformance case comes with the next schema distribution serial.

## [4.201.0] - 2026-11-24

### Fixed

- **`preparePhoto` keeps transparency where the browser cannot encode webp.** The fallback type was chosen from the source's type alone, so a WebP, AVIF or GIF with transparent pixels came back as an opaque JPEG. The fallback is now PNG when the source is PNG or when the picture as drawn has any pixel that is not fully opaque (one read of the resized canvas; pixels that cannot be read count as transparent), and JPEG otherwise. A JPEG source holds no alpha, is never read and stays JPEG. A transparent picture that used to come back as a small opaque JPEG now comes back as a larger PNG: that is the cost of keeping what the picture held.
- **The error for a result over `maxBytes` gives both numbers.** It said "still 1 MB after shrinking" for a 565,986-byte result against a 1,000-byte limit. It now gives the result's size and the limit in bytes, and says whether the picture was shrunk, re-encoded, or is the file as given.

### Changed

- **`preparePhoto` refuses a `quality` that is not a number from 0 to 1, and a `maxBytes` that is not a positive number**, each with a `TypeError` naming the option. A `quality` such as 5 used to be accepted, and each browser then used its own default; a `maxBytes` of `NaN` switched the limit off. Both checks, and the one on `maxSide`, now run before the file is decoded, beside the unknown-option check.
- The function's doc comment lists every error it throws, and says why a small original is kept in one browser and re-encoded in another (it is kept only when re-encoding does not make it smaller, and encoders differ).

Found by walking the published 4.200.0 in Chromium, Firefox and WebKit; the same walk passes on this build in all three.

## [4.200.0] - 2026-11-24

### Added

- **`pinsKnownTo(pins, served)`**: which of a map's Pins one reader knows, for a map drawn as one Character sees it. A Pin is known when the element it places is among `served`, the elements as that reader was served them (a list read with the reader's own key, or the owner's read with `viewAs`); the function reads nothing else, so it cannot show a reader more than the world told them. The answer is `{ known, unknown, out }`: `known` lists each known Pin as `{ pin, map, element_type, element_id, how }` by Pin id in code point order, where `how` is `'whole'` or, when the element reached the reader as a stub it only knows of (`known_of: true`), `'known_of'`, so a drawing can tell a place heard of from a place known; `unknown` counts the Pins that place an element the reader was not served, as a number and never as ids; `out.no_link` counts the Pins that place nothing. The type and the id are compared as written, the last of two served rows with one type and id decides, and the answer carries no name or body of any element. It does not ask whether a Pin has a point or its Map exists: `mapSpace` reads that, and a drawing keeps the Pins both name. `pins` may be a whole world's list: only its rows of type `pin` are read. The Pins are the caller's to bring, from whichever read holds the map (an open world's, the owner's): a reader's own list need not hold them. A rule of this package and the Python package (`pins_known_to` in `onlyworlds` 0.148.0), not of the standard: the two run the same 31 cases and 8 refusals (`test/fixtures/pins-known-to.cases.json`). Types `OwPinsKnownTo`, `OwPinKnown`, `OwPinKnownHow`.

## [4.199.0] - 2026-11-24

### Added

- **`@onlyworlds/sdk/calendar`**: the calendar names (`worldCalendars`, `resolveCalendar`, `formatStep`, `parseDate`, `breakdownStep` and the rest of what the main entry exports from its calendar code) as one file that imports nothing, for a page with no build step. The main entry cannot be loaded that way: it is split into chunks, and one of them imports `fflate` by its bare name. `dist/calendar.js` is about 26 KB and a `<script type="module">` loads it as it ships; read in Chromium, Firefox and WebKit from a page that requests that one file. It holds its own copy of the code, so a tool that bundles takes the names from the main entry and not from both. A test holds that the file has no import and that the two entries answer the same.

## [4.198.0] - 2026-11-24

### Added

- **`find.shared` on `nameFinder`'s answer**: every name two or more elements hold, each as `{ name, elements }`, in the order each name was first met. `name` is the name as it is compared (trimmed, and folded when `case` is `'folded'`); `elements` are the objects that were passed in, in the order given. `find` never answers such a name, and until now nothing said it was there: a tool reads the list to tell a writer why a name stays plain, or to test that no two elements of a world share one. A name too short to be looked for is not on it. The list and its entries are frozen. New types: `OwNameFinder` (what `nameFinder` answers) and `OwNameShared`.

### Changed

- **`nameFinder` reads a text once, whatever the names.** The work for one text was at most its length times the longest name's length, and a long name whose opening words the text repeats reached that: one 5,000-character name against 80,000 characters of its first word took about 1.5 seconds. The names are now held as one matcher with failure links and the text is read once from its end to its start, so the work grows with the text's length alone: that case takes about a millisecond. No answer moves: the 47 cases of 4.194.0 stand, with 15 more (names that end other names, names of marks alone, names nested in one another, overlaps, and what `find.shared` lists). Ordinary prose costs more than before: for 15,000 names over a 20,000-word document, about a quarter more when it is read paragraph by paragraph (7.4 ms where it was 5.9, on one machine) and about twice as much when it is read as one text (4 ms where it was 2); reading the names takes two to three and a half times as long (about 30 ms for those 15,000).

## [4.197.0] - 2026-11-23

### Changed

- **A share carries under `elements/` and `spatial/` only what the folder reader serves.** `writeWorldFile(files, top, { includeHidden: false })` now asks the package's own folder reader which files are elements, and carries those that hold no hidden mark. Every other file there is left out and named in `unreadPaths`: a file with another extension (`notes.txt`, a browser's swap file), one deeper than a type folder (a hidden element's file moved into `old/` by hand), one directly under `elements/`, one in a folder that is no type and an object with no non-empty string `id`. Until now a share carried a file with another extension, or one not directly in a type folder, whatever it held, a hidden element's text included, and judged the other kinds by their own mark alone. A file that holds a mark and is not served as an element is counted with the unread, not the hidden.
- **An id that two files hold travels in neither file on a share.** Each file was judged by its own mark, so a hidden element's second, unmarked file travelled. Both files are now left out and named in `unreadPaths`, within one layout or across `elements/` and `spatial/`: with two files for one id, which mark is the element's cannot be said.
- **A copy never rewrites a file that was not read as an element.** The default copy takes the author fields out of element files only. A file of the kinds above keeps its bytes, author fields included; before, any JSON object directly in a folder of `elements/` or `spatial/` was rewritten.
- **The folder reader compares ids as written.** One UUID in capitals in one file and in lower case in another is two elements: two ids are the same id when they are written the same (the address profile's rule). The folder source read the two as one element and skipped the second file as a `duplicate`. Both are now served and listed. A request by id still names an element by its UUID, as the API does, and the first file read answers either spelling.
- **`OwFolderSkipReason` gains `'extension'`.** A file in a type folder whose extension is `.json` in another spelling (`M.JSON`) is no element file by the format. The reader never read such a file, and said nothing; it now names it among the skipped. A tool that maps each reason to a sentence needs one more.

## [4.196.0] - 2026-11-23

### Changed

- **A share leaves out a file it could not read as an element.** `writeWorldFile(files, top, { includeHidden: false })` carries a `.json` file in a type folder only when it read the file as an element and found no hidden mark. A file there that could not be read is left out too, since its mark cannot be told: one that is not UTF-8 JSON (a write cut short), is nested more than 200 deep, holds a number too large for a double, or is not an object. Until now a share carried a file that was no JSON as it was, so a hidden element whose file was cut short travelled with its text. The report gains `unreadLeftOut`, their count, and `unreadPaths`, their paths, apart from `hiddenLeftOut`: a broken file is one a person may want to mend. This is the folder format's rule for a share, as ruled on 2026-11-23.
- **A copy carries such a file byte for byte, and `writeWorldFile` no longer throws on one.** 4.195.0 threw a `TypeError` on an element file nested too deep or holding a number too large, in a share and in a copy that leaves author fields out. A copy is how a person moves their own world, broken file included: it now carries the file as it is, with whatever author fields it holds, and never rewrites it.

## [4.195.0] - 2026-11-23

### Fixed

- **The folder source no longer serves a file it cannot hold.** An element file nested very deep (100,000 levels) was counted as served, and then every read that held it failed with `OwNetworkError`, the whole list of its type included. A number too large for a double (`1e400`, an integer of hundreds of digits) was served as `null`, a value the file does not hold. Both files are now skipped, each with a reason of its own in the read report (`too_deep` past 200 levels, `number_out_of_range`), and every other read answers. A `world.json` like that is no world, as one that does not parse.
- **`writeWorldFile` stops on an element file it must read and cannot hold.** The writer reads an element file only to leave something out: the hidden (`includeHidden: false`) or the author fields (the default). On a file nested 100,000 deep it threw a `RangeError` from the runtime, and a file holding a number too large for a double was rewritten with `null` in its place. Now it throws a `TypeError` naming the file and why, and writes nothing: whether such a file is hidden cannot be told, and nothing is carried by guess. `{ includeHidden: true, includeAuthorFields: true }` reads no element file and carries every one byte for byte. Text that is no JSON at all is no element and travels as it is, as before.
- **The Kanka door skips a file it cannot hold, with a note.** A file nested 100,000 deep ended the conversion with a `RangeError`, and a number too large for a double with a `RangeError` or a plain `Error` at the write. Each is now skipped as a file that is no JSON is (`…: not readable JSON (ValueError); skipped`), the line the Python package's door writes from its 0.143.0: nested more than 200 deep, a number that is not finite, `NaN`, `Infinity` and `-Infinity`. One difference from that door stays: a file holding an integer past 2^53 is skipped here, where Python reads the integer exactly; before, this door read it rounded.

### Changed

- `OwFolderSkipReason` gains `'too_deep'` and `'number_out_of_range'`. A tool that maps each reason to a sentence needs one for each; a tool that only counts the skipped files needs nothing.

## [4.194.0] - 2026-11-23

### Added

- **`nameFinder(elements, { case })`**: a world's element names found in prose. It reads the names once and answers `find(text)`, which lists every `{ start, end, element }` in order, `element` being the object that was passed in, so a page can mark the words that are elements (a hover, a suggestion, a link a person chooses to make). It finds and never writes. `case` must be given, `'exact'` or `'folded'` (simple case folding, Unicode 15.1), with no default; `names` gives the names an element is found by, by default its `name` alone. The rule: a whole name only, where the character on each side is not a letter, a combining mark, a decimal digit or an underscore in any script (so `Kira's` holds the name and `Kiran` does not, and a name that starts or ends with a letter outside ASCII is found); trimmed, three characters at least; the longest whole name where several start at one place; a name two elements share is never answered, nor anything inside it; nothing inside an address or a Markdown link. Limits: text is compared as written, with no Unicode normalisation; a space in a name matches that one space; in a script written without spaces between words a name is whole only between punctuation or spaces. The work for one text is at most its length times the longest name's length, whatever the number of names, with no pattern that backtracks: seven hostile or large texts are timed in the tests. The Python package's `name_finder` is the same rule on the same file of cases (`test/fixtures/name-finder.cases.json`, 47 cases, each want written by hand).

### Fixed

- The README said that finding an address inside other text was the caller's work; `findOwLinks` has done it since 4.165.0, and the Addresses section now says so.

## [4.193.0] - 2026-11-23

### Added

- **`countsPath(path)`** (`@onlyworlds/sdk/folder`): whether the folder source reads the file at a path relative to the world's folder: `world.json`, a `*.json` directly under `elements/<type>/` for one of the 22 types or under the legacy `spatial/{map,pin,zone,marker}/`, and never a dot-prefixed folder or file or a swap file. It is the reader's own test (the reader now calls it too), so a tool that watches a folder can ask which new files to take in instead of writing the rule again: a change under `.git/`, an editor's swap file or a `records/` folder needs no read. A path ending in `/` names a folder, and counts when a file the reader reads can sit in it, for a folder moved in whole. A path that is absolute, holds a backslash, or has an empty, `.` or `..` part is a `TypeError`.

## [4.192.0] - 2026-11-22

### Added

- **A folder's read report says what each file became.** The report `folderFetch`'s `onRead` receives gains `served`: each file served as an element, as `{ path, type, id, name }` (the declared or the folder's type, the id and the name as the file writes them, `name` null when the file holds no string name), in the order the files were read. A tool that watches a folder can tell a new, a changed and a removed element by comparing two reports, without reading the files' rules itself. The type `OwFolderServed` is exported from `@onlyworlds/sdk/folder`, and `ElementType` beside it.

### Changed

- **`folderMcpTools([])` serves no world instead of throwing**, for a server that starts before a folder is added: `list_worlds` answers an empty list, the three schema tools and the schema resources answer, and every read of a world (`get_me`, `list_elements`, `get_element`, `search_elements`, the world and element resources) is refused with one sentence saying no world is served yet. A `worlds` that is not a list still throws a `TypeError`.

## [4.191.0] - 2026-11-22

### Added

- **The MCP door's read tools on a world folder** (`@onlyworlds/sdk/mcp`). `folderMcpTools(worlds)` gives the hosted MCP server's eight read tools (`list_element_types`, `get_element_schema`, `search_schema`, `list_worlds`, `get_me`, `list_elements`, `get_element`, `search_elements`), its two resources and its two resource templates, each answered from a world folder (its `entries`, or a client that reads it) in the hosted server's own shape: `callTool(name, args)` answers an MCP `CallToolResult` ready to send, a refusal included (`isError`), and `readResource(uri)` a `ReadResourceResult` or an `OwMcpError` carrying the JSON-RPC code. The tool definitions and the schema answers are those onlyworlds.com served when the package was built, with one sentence added to each description saying it answers on this computer (`asServed: true` keeps them exactly as served). Lists are newest-created first and paged by `offset`; room, reading-aid and proposed elements are left out unless asked for, as on the hosted server; `get_me` reads the front door through the charter and strand readers and answers the account's own state as the owner's with nothing in it. A call's `world` is the folder's own id. No transport and no file system: a server wraps it. Nothing writes.

### Changed

- **The join calls refuse no code before sending.** `previewJoin`, `redeemJoin` and `acceptJoin` throw a `TypeError` for an empty, blank or non-string code, and send nothing; before, the code went to the server, which answers it 404 as any bad code. `redeemJoin` leaves a `null` `name`, `agentName` or `character` out, as an undefined one, since the API types all three as strings.

### Fixed

- **A folder source's lists no longer slow down with each page.** Every page sorted and filtered the type's whole list again; the list is now sorted once per snapshot and a cursor's place found by halving. One type of 100,000 elements read in pages of 1000 went from about 30 s to under 3 s, with the same answers.
- `draught()`'s documentation said the server serves the compact packet by default; its default is `compact=false` until 2027-05-02 (the MCP tool `get_draught` defaults to compact). The method already sent `compact=false` when it was left out, so no answer changes.

## [4.190.0] - 2026-11-22

### Added

- **A world folder as the source** (`@onlyworlds/sdk/folder`). `folderFetch(entries)` returns a `fetch` that answers the client's reads from a world folder, so `new OwV2Client({ fetch: folderFetch(entries) })` reads a folder with the same calls as an online world, and no key. `entries` is the `{path, data}` list `readWorldFile` already returns, so a `.owworld` file is a source too; `entriesFromDirectory(path)` makes the list from a folder on disk in Node. It answers `getWorld`, the lists (onlyworlds.com's filters, `limit`, `cursor`, `fields` and `expand`, in its order: by `change_seq`, then id, an element with no `change_seq` after every one that has it), one element and `search`, each as onlyworlds.com answers it; the files are read as the folder format reads them (the id in the file, `elements/` with the legacy `spatial/`, a file that does not parse or has no id skipped and counted, dot-folders never read). Every other route, and `as` or `world` on any read, is refused before anything is read: status 501, code `not_in_a_folder`, so a tool can tell "not here" from "not found". Reads only, as a snapshot: a folder that changes is read again by making a new fetch. Held by the folder format's reader conformance fixture and by a comparison of 151 reads of a world online against the same world as a folder, answered identically.

### Changed

- A client with no key sends any read through a folder source: the check that stops a keyless call the platform would refuse steps aside when the fetch answers on this machine and sends nothing.

## [4.189.0] - 2026-11-22

### Added

- **A join preview carries a glimpse of the world.** `previewJoin()` answers `glimpse`, always present: for a link whose role reads the world (contributor or co-builder) it is an `OwJoinGlimpse`, up to five `things` of the world, each a `name` and a `type`, and the `links` among them, each `from` and `to` as places in `things` with the `field` that holds the link and a `label` to show; `picked_by` says whether they are the world's chosen story (`strand`) or its most linked thing and that thing's neighbours (`links`). It is `null` for a guest's link, and so for every player's, and when no two things a visitor could see are linked. It is read as a visitor with no account would read the world if it were public, and names no id. New types: `OwJoinGlimpse`, `OwJoinGlimpseThing`, `OwJoinGlimpseLink`.

### Fixed

- **Seven purity tests read their own copy of the fixture.** Each took its input from the test file's one parsed fixture after earlier tests had run it through the reader, so a reader that wrote into what it was given passed. Tests only.

## [4.188.0] - 2026-11-22

### Added

- **An invite link's note**: `createWorldLink(worldId, { reader: 'person', note })` sends a note for whoever opens the link, at most 500 characters and 8 line breaks; `previewJoin` answers it as `note` on `OwJoinPreview`, a string or null (an AI's or a player's link keeps none). No link row carries the note. onlyworlds.com refuses control characters, a tab included, and the characters that override or isolate text direction in the note, in `inviterName` and in an AI link's label, with a 422 whose `param` names the field.

## [4.187.0] - 2026-11-22

### Added

- **`@onlyworlds/sdk/convert`, with `convertKanka(bytes, { source, producer })`**: a Kanka JSON export (the zip's bytes) as a world folder in memory, its files (`{ path, data }`) and a report (`counts`, `total`, `modules`, `relations`, `folded`, `unplaced`, `unresolved`, `hidden`, `possiblyStarter`, `uploads`, `pictures`, `untagged`, `madeNames`, `notes`, and its `lines`; `kankaReportText` gives the whole text). No file system, no network. `world.json`'s producer line names this package and its version unless `producer` names another tool. The same folder as the Python package's door (`python -m onlyworlds.kanka`) byte for byte, given the same `producer`, and the same report: both read the door's tables and wording from one data file, `src/convert/kanka.json`, the same bytes in both packages (each package's tests hold its sha256). Held to the Python door's output on the three real Kanka exports in `test/fixtures/kanka/`, every file and the report text by sha256. The reader sits on a shared core (element bodies, the hidden mark, kept keys, folding, Relation and Narrative link fields, made names, `world.json`, the folder's bytes) that a second tool's reader can use. `scripts/convert-kanka.mjs EXPORT.zip OUT-DIR` writes the folder and prints the report from the command line. A bad zip or an export with no `campaign.json` throws `OwConvertError` (`not_a_zip`, `not_an_export`); an unknown option is a `TypeError` before anything is read.
- Codegen: `codegen/html_entities.py` writes `src/convert/html-entities.generated.ts`, the HTML character references as Python's `html.unescape` reads them, so the door reads an export's HTML as the Python door does; `npm run codegen:check` checks it.

- Tests: CI now checks the built package against onlyworlds.com's public API document (`/api/v2/openapi.json`) on every pull request and push to main, as the `wire` job (`scripts/verify-wire.mjs`): the routes, query parameters, headers and bodies the client sends, and the types it declares for the answers, are held to what the document declares, and two checks ask production a few reads without a key. Until now this check ran on a maintainer's machine before each release.

### Changed

- **The schema pin moves to `v0.34.1-dist.145`** (canonical 00.34.01 unchanged, no schema file moved; the generated files change only their provenance lines). The charter page's rule 4 now names the `description` as the text an AI follows, the Charter's and each skill Object's, whole as the world holds it; a leading Charter whose `description` holds nothing gives that reader no house rules. The charter fixture gains four cases, each a newer marked Charter with an empty `description` beside an older one with text: the newer leads and its `skill` is empty. `charterOf` already answered all four so; no answer on an existing case moves.

## [4.186.2] - 2026-11-21

### Changed

- **The schema pin moves to `v0.34.1-dist.144`** (canonical 00.34.01 unchanged, no schema file moved; the generated files change only their provenance lines). The map-space page gains rule 15, bringing a point down to a child Map, with the reading `downOf` and a fourth fixture list, `down_cases` (28 cases). This package does not read it yet; no other case moves.

## [4.186.1] - 2026-11-21

### Changed

- **The schema pin moves to `v0.34.1-dist.143`** (canonical 00.34.01 unchanged, no schema file moved; the generated files change only their provenance lines). The charter page's rule 4 now says what an AI reader follows: the Charter's text and the text of the Objects in its `skill`, as `charterOf` answers it for that reader; every other element's text is data. No answer of `charterOf` moves and its fixture is unchanged.

## [4.186.0] - 2026-11-21

### Added

- **`house` on a proposal and on the queue's new-element row**, typed `OwProposalHouse | null` (`charter`, `skill` or `new_charter`): what part of the world's house rules the row would change. A world's Charter and the Objects it names are now changed only by the owner and co-builders, and anyone else proposes (`403` `keeper_only`); onlyworlds.com works the word out for the owner and co-builders and serves `null` to anyone else.

## [4.185.0] - 2026-11-21

### Added

- **`bulk(items, { createOnly: true })`**, sent as `create_only`: every item with an id is created as `create` creates it, never replaced. An id the world already holds answers that item's slot `409` `id_conflict`, and the element stays as it was; the rest of the batch goes on as before. Left out or false, the body is the one earlier releases sent. A value that is not `true` or `false` is refused before anything is sent.

### Changed

- `me()`'s comment says a PIN beside a key that cannot write is never read by onlyworlds.com (since 21 November 2026), so the call tests a PIN only for a key that can write.

## [4.184.1] - 2026-11-21

### Changed

- **The schema pin moves to `v0.34.1-dist.142`** (canonical 00.34.01 unchanged; no schema file moved, no generated type changed). The map-space page gains a note at the end of rule 14: where a Zone has an outline on a child Map and on its parent, no reading joins the two outlines or adds a point on the edge of the child's rectangle or of its parent frame, and what a tool draws there is the tool's; rule 4 now says one outline per Map the Zone has placed Markers on. Three new cases (46 in all) hold it: a Zone on a child Map and on its parent, a Zone placed on a parent and only unplaced on its child, and a Zone outlined on a child alone. `mapSpace` already answered all three; no answer on an earlier case moved.

## [4.184.0] - 2026-11-20

### Changed

- **`worldGraph` reads a co-builder as a keeper** (schema-dist serial 140). The flags `hidden` and `proposed` may be asked by a co-builder, and by the owner reading `as` one, where they were the owner's alone; a co-builder's graph without a lens is answered as the owner's is on the same input, the hidden and proposed elements it leaves out counted in `cut` and `edgesCut`. `not_visible` and `anchor_not_visible` stay the owner's, and a contributor, a guest and the public reader answer as before. A refused flag's message now says it is a keeper's.
- **Pinned to schema-dist v0.34.1-dist.141** (canonical 00.34.01 unchanged). Serial 141 adds cases only: 10 charter cases, 3 design cases and 4 graph cases (a Domain name trimmed of White_Space and nothing else, names equal after folding ordered by their ids as written, a folded name compared whole before the id, a co-builder's lens never carrying `anchor_not_visible`), and the charter page's sentence that folded Domain names compare by code point. Every new case passes on the readers as they were.
- Doc comments say AI seat, AI link and an AI's door, as the API document does. The wire values are unchanged.

## [4.183.0] - 2026-11-19

### Added

- **`carryOf(map, point, maps)`, the map-space profile's frame reading** (schema-dist serial 139, rules 13 and 14). A child Map says where it lies on the Map its `parent_map` names with `x_parent_frame`, a box `[x0, y0, x1, y1]` in the parent's pixels; `carryOf` carries a point on a Map up that chain, one level at a time by each level's own frame, and answers `{parent_frame, lint, points, stop}`: the Map's own frame as written or null, what is wrong with it (`no_parent`, `not_four_numbers`, `not_a_box`), the point on each Map it reaches, and why the walk ended (`top`, `dangling`, `cycle`, `no_frame`, `no_carry`). Its types are `OwCarryOf`, `OwCarryPoint`, `OwCarryStop` and `OwCarryLint`. `mapSpace` and `layoutOf` do not read the key.
- **The schema pin moves to `v0.34.1-dist.139`** (canonical 00.34.01 unchanged, no schema file moved, no generated type changed): the map-space page's rules 13 and 14 and the fixture's 66 `frame_cases`, which `carryOf` answers as published; the map-space reading's own cases are unchanged.

## [4.182.0] - 2026-11-19

### Changed

- **The schema pin moves to `v0.34.1-dist.138`** (serials 137 and 138; canonical 00.34.01 unchanged, no schema file moved, no generated type changed). Serial 137 publishes the `by-links-3d` method on the layout profile's page, with its fixture (116 cases) and directions table, adds four map-space cases (a Map's `width` or `height` that is a whole number, 0 and under 0 included, is answered as written; a slot measured on a Map with no placed point of its own is null), three layout-reading cases and two `unplaced` cases. Serial 138 adds cases to the lens (246), charter (16 design), report (9 talk) and packet (11 state, 14 asker) fixtures. Every case passes as published.
- **The lens readers take serial 138's hidden rule and a `co-builder` rung.** A contributor's view is the world less the hidden, plus the hidden elements it made, listed in `whole`; a reader with the rung `co-builder` reads the whole world as the owner does, hidden elements included, without the owner's two counts. A reader with any other rung is still refused.
- **"AI seat"** is the name the doc comments, the README and the error classes' descriptions use for a seat an AI holds in a world, as the site does. Field names, routes and values (`agent`, `sponsor`, `agent_writes_proposed`) are unchanged.
- **`layoutByLinks3d` lays out every piece of the graph, and hands back what it does not place.** It follows the layout profile's page as serial 137 publishes it: every other piece of linked elements is laid out by its own links, as the main one is. A piece with a pinned or held element stands where those points put it; every other one stands on a ring round the main shape, the largest first, a ring holding as many as fit before the next opens further out (the ring's angles use the runtime's arcsine, cosine and sine, so those points agree within a billionth of a rest). An element linked to no other and pinned on no map is no longer placed on a shelf under the picture: it is left out of the answer's rows and listed, by id in code point order, in the answer's new `unplaced`, which is `unplacedByLinks3d`'s answer for the Map the layout makes. `OwLayout3dHow` loses `shelf` and `OwLayout3dPart` loses `no-link`. The held box (`held-box`) is now tested per piece on the held points that piece holds (a pinned element's Pin among them in a piece other than the main one), after the shape of `held` and `heldUnit` are read, so a box too wide beside a bad `heldUnit` is refused as `held-unit`. The answers move, so **`BY_LINKS_3D_VERSION` is 2**, and a picture kept under 1 is no longer one to hand back as `held`. The method's test now reads the published fixture (116 cases) from the schema pin, and the package's own copy is gone; seven cases of that copy are not in the published fixture under their old names: `one element`, `no link at all`, `two pieces of one size`, `the shelf with a pinned element that hangs`, `held: a saved answer, rounded, with heldUnit`, `held: a saved answer, rounded, with no heldUnit` and `refused: a box made too wide by an id that is no node`. Their answers are pinned no more; `scripts/pin-layout-answers.mjs` now lets a case go only under a raised version, and names each one it lets go.

## [4.181.0] - 2026-11-19

### Changed

- **The schema pin moves to `v0.34.1-dist.136`** (serials 135 and 136; canonical 00.34.01 unchanged, no schema file moved, no generated type changed). Serial 135 adds the talk on an Object or a Construct to the room and report pages and the design state to the charter page, each with a new fixture list, and rules that a Charter the hidden mark keeps from a reader is not that reader's (`charterOf` already read it so: no case moved). Serial 136 gives the packet page a fourth work item state, `standing` (never done, never open work), an optional asker key `x_packet_from`, and the page's first fixture, read by the new packet readers below; the report page says a report sets `done` only on open work, never on a `standing` work item.
- **Built with tsup 9** (was 8). The JavaScript is byte for byte the same. Each declaration file now lists the types it exports in their own `export type { … }` statement beside `export { … }`: the same names, read the same way by TypeScript 4.5 through 7.0. Building the package from source needs Node 22.18 or later; the package itself still runs on Node 18 and later, and CI now tests the one build on Node 18, 20, 22 and 24.

### Added

- **`talksOf(element)`**: the talks on an element that `element` is in as a line, `{type: 'object' | 'construct', id}` for each id its `objects` and `constructs` name, read as written (untrimmed, with its case); only a line in the room (the pair `narrative` + `Message` and the mark `x_room_of`) is in a talk, any other element answers `[]` (serial 135).
- **`reportTalksOf(narrative)`**: the talks a reader shows a report with, its `objects` and `constructs` read as `talksOf` reads a line's; a Narrative that is no report (the pair and the mark) answers `[]` (serial 135).
- **`designPartsOf(world, reader)`**: the design parts a reader reads, each Object or Construct it is served whole whose `subtype`, trimmed and folded, is `in design` or `locked`, as `{type, id, state}`; `[]` where `charterOf` finds no Charter for that reader (serial 135).
- **`workStateOf(item)`**: a work item's state, `'open' | 'taken' | 'done' | 'standing'`, its `subtype` trimmed and folded as the profiles define it, else `null`; anything that is no work item (a Relation with supertype `Work item`) answers `null` (serial 136).
- **`isOpenWork(item)`**: true only for a work item whose state is `open` or `taken`; a `done` or `standing` item and one with no state are never open work (serial 136).
- **`askerOf(item, world?)`**: who asked for a work item, the id its `x_packet_from` writes, as written, or `null`; never the maker or `actor`; with `world`, only a Character of that world (serial 136).
- **`workOf(items, world, sourceWorld?)`**: the work items one reader is given read together, answering `states`, `shown`, `openWork` (per element, the open work naming it), `elements` (in the packet's order), `askers`, `lints` (`{kind: 'asker', item}`) and `waitingOn` (per Character, the open work it asked for) (serial 136).
- Tests: the packet fixture's 10 state cases and 13 asker cases, each by name, maps and sets compared as its notes say, with the package's own cases beside them.
- Tests: the room fixture's 13 talk cases, the report fixture's 6 and the charter fixture's 13 design cases, each by name and compared as a set, and the package's own cases beside them (a space left on an id, a duplicate id, a field that is no list, an id in upper case, a proposed or hidden part, the public rung).
- Tests: CI compiles a consumer file against the built declarations with TypeScript 4.5, 4.7, 5.0, 6.0 and 7.0, under each module resolution each version has; the peer range's floor (4.5) is the first, and a test holds it there. Before, only the TypeScript this repository installs was run.
- Tests: every TypeScript example in the README is compiled against the built package (strict, `nodenext`), each block on its own, so a renamed method, an export or an option key the package no longer has fails before the README ships.

### Fixed

- README: two examples did not compile under `strict`. The lens example now stops when a world holds no lens (`find` can return `undefined`), and the Waymark example marks the `querySelector` result as present (`!`), since `mountWaymark` takes an element, never `null`.

## [4.180.0] - 2026-11-18

### Added

- **`trimAndFold(text)`**: a text trimmed and without regard to case, as the profiles define it once. It trims Unicode's White_Space set at both ends (U+0085 and the ideographic space go, a byte order mark stays), then applies simple case folding by Unicode 15.1's table (the long s folds to s, the sharp s stays). It is the fold the room, reading-aid and names readers already match by. JavaScript's `trim()` and `toLowerCase()` are neither. A value that is not a string is refused with a TypeError.
- **`byCodePoint(a, b)`**: two strings compared by code point, never by UTF-16 unit (which puts a letter beyond U+FFFF before U+FF5A) and never by a locale's collation. It is a comparator for `sort` and is the order the profile readers already use. Names as the profiles order them: `byCodePoint(trimAndFold(x.name), trimAndFold(y.name)) || byCodePoint(x.id, y.id)`.
- Tests: both functions at the places where a language's own trim, lower-casing or string order answers differently.

## [4.179.1] - 2026-11-17

### Changed

- **The schema pin moves to `v0.34.1-dist.134`** (canonical 00.34.01 unchanged; no schema file moved, no generated type changed). The strand page now says that an empty string in any member of the mark is no mark, the story's included, and that no reader trims: a member of white space alone (a space, a tab, U+3000) or an id with a space on it names no element, so its slot is empty. `strandOf` already read every one of these that way; the fixture holds them as 42 cases (from 29). The checks page says what its specimen is, and its fixture's notes and its control row's field (`x_team_keeper`) change, its rules byte for byte as they were. The lens page says the reader is the one who asks, also beside another Character's context read.
- Tests: the strand fixture's 42 cases; the record test reads its fixture's 46 cases as written (the table that held four of them to the next serial's answers while the pin was serial 122's is gone, with its always-skipped test).

- **`draught`'s comments say whose reading a lens frame is.** Since 17 November 2026 onlyworlds.com adds the lenses a caller starts with to a plain context read only when the Character read is the caller's own; a read of any other Character holds no `lenses` unless `lens` names one. The comments on `draught` and on `OwDraught.lenses` say so, and name the lenses a seat's Titles give it beside the ones it chose. No call or type changes: `lenses` was already optional.

- **The installed package no longer carries the changelog.** `CHANGELOG.md` was 308 KB of the 1,437 KB a project unpacked into `node_modules`, a fifth of the package, and nothing in the package reads it. It stays in the repository and on each GitHub release, and the README links it there. The unpacked package is 1,131 KB.

## [4.179.0] - 2026-11-17

### Added

- **`err.fieldsRefusal`: everything a read's `fields` list got wrong, in one answer.** A `list` or `get` whose `fields` names fields the type does not have is one 422 with `param` `fields`, as before. Since 17 November 2026 onlyworlds.com names every unknown name in it, where it named only the first: the message lists them, and the error carries `unknown_fields` (each unknown name once, in the order sent), `types_with_field` (for each one another element type has, those types) and `allowed_fields` (the names this type takes). `OwApiError.fieldsRefusal` returns the three as served, typed `OwFieldsRefusal`, so a caller corrects the list in one try; it is `undefined` for any other error. `OwErrorBody` declares the three keys. A list with one unknown name keeps the message it always had, and no SDK code read that message.

## [4.178.1] - 2026-11-17

### Fixed

- **Installing the package into a plain JavaScript project no longer installs TypeScript.** TypeScript was a required peer, so npm placed the newest compiler beside the package in every project, used or not: two of the four packages a first `npm install @onlyworlds/sdk` added. It is an optional peer now: a TypeScript project brings its own (4.5 or later, as before) and a JavaScript project gets the package and `fflate`, nothing else.
- **`@onlyworlds/sdk/waymark` has types in a project on the older module resolution.** With `moduleResolution` set to `node` (or `node10`), which does not read a package's `exports`, the import answered TS2307, "Cannot find module", while the package root's types were found. The package now carries a `typesVersions` entry for the subpath. Projects on `node16`, `nodenext` or `bundler` were not affected and read the same files as before. Read with TypeScript 4.5, 4.7, 5.0, 5.9, 6.0 and 7.0 against the packed build.

### Tests

- **What a TypeScript project is handed is compiled, under each module resolution.** A new test type-checks a consumer of the built package's root and `/waymark` subpath on `node`, `node16` and `bundler`, and holds every typed subpath of `exports` to its `typesVersions` entry and the peer to optional.

- **Node 18 is tested.** `package.json` admits Node 18 and later, and the suite ran on 20 and 22 only. It now runs on 18 as well, with one flag: Sign in with OnlyWorlds needs Web Crypto as a global, which Node has from 19 on and Node 18 only when started with `--experimental-global-webcrypto`. Without it `signInWithOnlyWorlds` and `pkceChallenge` refuse with a `TypeError` that names Web Crypto, storing and opening nothing (a new test holds that on every Node), and the rest of the package runs.
- **Node 24 is tested**, beside 18, 20 and 22.
- **The build and the tests install from a committed lockfile.** `package-lock.json` was ignored, so every CI run and every release installed whatever the version ranges resolved to that day, and `npm ci || npm install` hid that there was no lockfile to install from. It is committed now and CI and the release run `npm ci`. Nothing changes for a project that installs the package: a lockfile is not published.
- **happy-dom 21.0.4**, which only the tests use (the Waymark's DOM), past a published advisory on 21.0.3 and earlier (GHSA-834v-8h66-3h79). It is a development dependency and never part of the published package.

## [4.178.0] - 2026-11-17

### Added

- **`by_role` on every row of a draught's `work`**, which `GET /character/{id}/context` now serves: the ids of her Titles that the work item names, each once, in the item's order, and an empty list when none does. Work is for her by name (the item's `actor`) or by a role she holds (the item's `x_packet_for` names a Title whose `holders` name her), and a row that reached her only through a Title has `via` `['holders']`. Read as her (`mode: 'voice'`) a work item reaches her only through a field of its own that names her, so a caller asks with `mode: 'act'` for what is hers by role.

### Fixed

- **The message for a write the host refused says the whole way out.** The same command passes in a fenced code block whose first line names a language, or with no backtick, semicolon or pipe directly before it; the message named only the backtick.

## [4.177.0] - 2026-11-17

### Added

- **The charter and strand packets say each element's type** (schema-dist serial 133). `charterOf` answers `type: 'law'` on the Charter and `type: 'construct'` on the Guide and on each Domain; `strandOf` answers `type` on every filled slot (`narrative`, `event`, `location`, `character`, and `location` for `now`): the kind the slot holds, singular and lowercase, never the spelling stored. A packet is handed to a reader that may hold nothing else of the world, and an id is fetched by its type. `OwReadingAidsCharter`, `OwReadingAidsGuide`, `OwReadingAidsDomain` and `OwStrandSlot` declare the key, so `OwServedReadingAids` reads it as onlyworlds.com's `reading_aids` serves it. The schema pin moves to `v0.34.1-dist.133`; the charter fixture holds 47 cases and the strand fixture 29.

### Fixed

- **A Domain's hub is an element of the kind its field links to, in the reader's view.** An id of another kind in a hub field, or of an element the reader does not see, names no hub. Wherever the charter and strand readers compare an element's type to a kind, the type is trimmed and compared without regard to case, as the room profile defines it.
- **`getAccessKey`'s deprecation note names `ai('ask', ...)` and `ai('sort', ...)`**, where it sent a reader to `ask()` and `sort()`, themselves deprecated since 4.139.0. The example at the head of the ask module calls `ai('ask', ...)` too. The by-links-3d frame comment says every candidate is tested, and the README names the fixtures without a case count.

### Deprecated

- **The `version` key on `layoutByKind`'s and `layoutAround`'s answers** leaves in 5.0. It was always 1, and the layout profile's mark carries no version key: read `method`.
- **Five token types that serve only methods already deprecated** (`TokenConsumeParams`, `TokenConsumeResponse`, `AccessKeyResponse`, `RevokeSessionResponse`, `RevokeAllSessionsResponse`) are marked and leave in 5.0 with those methods.

## [4.176.0] - 2026-11-16

### Added

- **`front_door.charter_element` and `front_door.charter_skill_elements`**, which `GET /me`, `PUT /me/character` and an AI seat's join now serve: the Charter and its skills typed as `{type, id}`, so a reader knows which route fetches each. `OwFrontDoorCharter` (`type: 'law'`, or null where `charter` is) and `OwFrontDoorSkill` (`type: 'object'`, in `charter_skill`'s order) are exported.

### Fixed

- **`OwSeat`'s descriptions of the Character right** follow the platform's: the owner may give a seat its Character without the right; once the right is cleared, sending the same Character again keeps it cleared, and only the owner's `may_change_character` true gives it back; and `may_change_character_note` also says why a seat can change its Character all the same (it made it, or it is a co-builder), not only why it cannot.

## [4.175.0] - 2026-11-16

### Added

- **`OwApiError.isHostBlocked`: a write the host refused before the API saw it.** The host in front of onlyworlds.com answers some writes with a 403 whose body is an HTML page titled "Blocked", not the API's JSON envelope: text that holds a shell command such as `python -m`, `python -c`, `perl -e`, or `curl` or `wget` with an address right after a backtick, a semicolon or a pipe. Such an error read "OnlyWorlds API error 403" until now. It now says the host refused the request and nothing was written, and how to write the command so it passes (a fenced code block whose first line names a language, or no backtick). `code` stays null, as it is no API code, and `detail` keeps the page. Read on the page's title and on the body not being JSON, so the API's own 403s read as before.

### Fixed

- **`removeSeat`'s description** says when the Character a seat plays goes with it: only while it is as the seat's join left it (made by the join, named as the seat, supertype `Agent` alone, last written by the join, linked from nothing and played by no one else). Any other stays, one given to the seat to play included.

## [4.174.0] - 2026-11-16

### Added

- **`BY_LINKS_3D_VERSION`: the version of `layoutByLinks3d`'s answers.** It starts at 1 and is raised exactly when the answer to some case of the method's fixture changes (a constant, a rule, or a fix that moves a point), never for a release that moves none. A tool that keeps a picture to hand back as `held` can store it beside the points and read a different value as no picture kept, so a change to the method lays the world out fresh instead of holding points the method no longer gives. A test pins every fixture case's answer by its sha256 under the version (`test/fixtures/layout/by-links-3d.answers.json`), and `scripts/pin-layout-answers.mjs` refuses to pin a moved answer unless the version has been raised. No point of the method moves.

## [4.173.1] - 2026-11-16

### Fixed

- **A bundle that never lays out in 3D no longer carries the 3D method's golden angle.** It was computed at the module's top level, and since the multiplication is not marked pure, every bundle kept it (25 bytes). It is now written as the double it is, and a test holds the literal to `Math.PI * (3 - Math.sqrt(5))`. No point of the method moves.

## [4.173.0] - 2026-11-16

### Added

- **`unplacedByLinks3d`: what a saved `by-links-3d` layout map does not place.** `unplacedByLinks3d(graph, placed)` answers the ids of the graph's nodes that are not in `placed` (the ids the Map's Pins stand for, a list or a Set), by id in code point order. Every node counts, of any type and with or without a link, because the method places every node it is handed. A member of `placed` that is not a non-empty string is passed over; a `placed` that is not a list or a Set, or a graph that is not `{ nodes, edges }`, throws a TypeError, and two nodes with one id throw as `layoutByLinks3d` does.

### Changed

- **The method's shared fixture gains eight cases and an `unplaced` suite of eight** (72 cases and 8), the same bytes as the Python package's copy, its sha256 pinned in the test. No answer of the method changes.

## [4.172.0] - 2026-11-16

### Added

- **A seat row says whether the seat may change its Character.** `listSeats()` rows (`OwSeat`) carry three fields the API serves on every row since 2026-11-16: `may_change_character` (true when the seat may change, never delete, the Character it plays), `may_change_character_note` (a sentence saying why it may not, else null) and `follows_sponsor` (true for a seat its member made to play their own Character). Where a Character is kept from you the row reads `character` null, `may_change_character` false and no note. The rows already came back whole; this release types them.

## [4.171.1] - 2026-11-16

### Fixed

- **`layoutByLinks3d` no longer throws on a Map whose width or height is under 0.** A Map's `width` and `height` are any whole number in the standard. One under 0 made the call throw from inside the method ("the square root of a negative area") when that Map held the most pinned elements, and with both under 0 the Map became a plate with every place mirrored. A width or height that is not over 0 is now no size: such a Map is no plate, no other Map is tried in its stead, and the world is laid out by its links alone; a Map over a place with such a size is no small plate. The method's fixture gains four cases for it (64).
- **Held points cost what they move.** The force steps worked out the push between every two fixed elements, 300 times, though neither can move and the push was never read. They no longer do; no number of any answer changes. Laying out a made world of 9,000 elements with every point handed back took 1,147 ms and takes 269 ms, the same answer to the bit, so a layout that keeps a picture still now costs less than one from nothing.

### Changed

- **The `held` list's words say what false means.** A pinned element stands at its Pin and is never answered as held, so `held: false` does not mean new. What is new is every id that was not handed in.

## [4.171.0] - 2026-11-16

### Added

- **`layoutByLinks3d`: a 3D layout of a whole graph by its links.** `layoutByLinks3d(graph, elements?, options?)` takes `worldGraph`'s answer and, optionally, the world's elements (only Map and Pin elements are read, by `mapSpace` and `layoutOf`). The body of the graph is cut into groups round its centres, the elements with most links (twelve at most, more when a group that holds over half the body is split), packed apart in directions read from a table baked into the package, and relaxed for 300 seeded force steps; what hangs off the body is fanned out from it, and what is not joined to the main piece stands on a shelf under the picture. The world's Map that holds the most elements of the graph by a Pin (three or more) is a flat plate with each of them at its Pin, and a Map over a place on it a small plate above it; a Pin's z is not read, and a layout map is never the plate. The answer is one row per node in the order handed in: `points` (x, y, z in a `Float64Array`, in units where a link at rest is `BY_LINKS_3D_REST`, 60, long), and per element `how`, `group`, `part` and `held`, with the centres' ids; the words of `how` and `part` are the exported types `OwLayout3dHow` and `OwLayout3dPart`. The same input gives the same points in every runtime: to the last bit for every centre, grouped and pinned element, and within a billionth of a rest for the rest, which are placed with the runtime's cosine and sine.
- **Held points.** `options.held` hands back points an earlier answer gave (element id to `[x, y, z]`, a Map or a plain object), so the picture keeps still as the world changes; `options.heldUnit` says the step they were rounded to. A held element that is still a node and is not pinned stands at its held point, and the answer's `held` says which. A held value that is not a Map or a plain object, a point that is not three finite numbers, held points wider than 768 rests, and a `heldUnit` outside 0 to an eighth of a rest are refused before any step of the layout runs, with the codes `held-not-object`, `held-not-point` (TypeError), `held-box` and `held-unit` (RangeError). An unknown option key is refused by name.
- **The word `by-links-3d` is the tool's own until the method's page is published, and until then a release may move its points.** The method's shared fixture is the test, its sha256 pinned, and the directions table is held to the sha256 the fixture names.

## [4.170.1] - 2026-11-16

### Fixed

- The comment on `unplacedByKind` said a saved layout map changes only when a person asks. The map-space profile's rule 8 says something else: reading or drawing a layout map never changes it, and laying it out again is a write like any other. The comment now says the first. No behaviour changes.

## [4.170.0] - 2026-11-16

### Added

- **`unplacedByKind` and `unplacedAround`: what a saved default layout does not place.** Given the graph and the ids of the elements a layout Map's Pins stand for (a list or a Set), each answers the ids its method would place that the Map has no Pin for, by id in code point order: for `by-kind` every node of the graph, for `around` the focus and every node within its steps. An id among the placed ones that the method would not place is no part of the answer. A tool shows the answer's length as its count; neither function places anything.

### Changed

- **The schema pin moves to `v0.34.1-dist.132`** (canonical 00.34.01 unchanged; no schema file moved). The distribution gains the layout profile: the page for the two default methods, `by-kind` and `around`, and for what a saved layout does not place, with its fixture. The map-space profile's rule 8 names it, and says that reading or drawing a layout map changes nothing of its layout.
- **A method's word is its version.** The layout profile rules that a method which changes takes a new word, so a saved layout says what made it by `method` alone. The answers of `layoutByKind` and `layoutAround` keep `version: 1` as it is; their comments now say to read `method`.
- Tests: the layout tests read the profile's own fixture from the pinned distribution (`profiles/layout.fixture.json`); the package's copy, the same bytes, is removed.
- Tests: the layout fixture gains eight cases for `layoutByKind` and `layoutAround` (an index of ten or more ordered by number, an edge with no field, one with no index, an edge to an id that is no node, the same link twice, names where code point order and UTF-16 order differ, a null name beside an absent one, two steps past sixty neighbours) and a suite for the two new readings. No answer of a released function changes.

## [4.169.2] - 2026-11-15

### Changed

- **The schema pin moves to `v0.34.1-dist.131`** (canonical 00.34.01 unchanged; no schema file moved). The room profile now says once what simple case folding is: each code point replaced by its mapping in the C and S rows of Unicode's CaseFolding.txt at 15.1, never a language's lower-casing and never full folding, so `MEſſAGE` (two long s) is the word `message` and `Meßage` is not. The room and message profiles say a value that is not an object (`null`, a list, a string) is no element: every reader answers for it as for a body that is not a message, and none fails. The readers here already answered so; no source file moves. The fixtures gain the cases that hold it: room 38 to 48 (the two folds, the Kelvin sign, the dotless and dotted i, a type with a ligature, every White_Space at both ends, three bodies that are no object), message 103 to 120, lens 235 to 242 (the first line and a paragraph separator, and a description that is one separator alone) and calendar 77 to 78 (`v2-except-offset-leap-mid-year`, 229 steps).
- Tests: the message and room readers on a value that is no object.

- Comments only: an address on an agent link is a label, never matched to an account (the platform, 2026-11-15). `OwFrontDoor.sponsor` and `my_seats`, a roster row's `sponsor_member` and the account members row's `sponsor` no longer say a seat made for an email address names nobody: it answers to the link's maker and is listed in their seats.

## [4.169.1] - 2026-11-15

### Changed

- **The schema pin moves to `v0.34.1-dist.130`** (canonical 00.34.01 unchanged; no schema file moved): the message profile says a body that is not a message answers false from the unseen-recipients reading whatever the key, and its fixture gains one case for it (`keyless-non-message-is-not-unseen`), which `hasUnseenRecipients` already answered; the profile writes the keyless readers as the package takes them (`isToEveryone(message, { keyless })`). `hasUnseenRecipients`' description says so.

## [4.169.0] - 2026-11-15

### Added

- `readReportLine(line, { world })` and `readReportLines(text, { world })`: a line of a report's `consequences` as the report profile reads it. The line's address is the last one that names an element of this world (`address`, written `ow://<type>/<id>`, with its `reading`, `start` and `end`), and `words` is what a reader shows: the line without its address when nothing the writer wrote is lost (canonical, no moment, no lens, standing apart), else the whole line. `readReportLines` splits a text at every carriage return and line feed and trims each line of White_Space. Both packages are held to the report profile's second fixture, `profiles/report-lines.fixture.json` (101 lines and 16 texts), byte for byte.

### Changed

- **The schema pin moves to `v0.34.1-dist.129`** (canonical 00.34.01 unchanged; no schema file moved): the report profile's rule 10, a line of `consequences` read in three parts, and its second fixture.

## [4.168.0] - 2026-11-14

### Added

- `DECLARED_LINKS`: the extension fields a published profile reads as links, each a list of ids in this world (`x_lens_leads_to`, `x_spine_depends_on`), the list `worldGraph` draws edges from. A writer that builds one of these lists names each element once, as the folder format 0.3.24 says of a multi-link, and can read the fields from here rather than copy them. A test holds it to the list schema-dist's own folder lint reads (`LINK_EXTENSIONS`), so a serial that grows the list reaches the package at its repin.

## [4.167.1] - 2026-11-14

### Fixed

- `findOwLinks` and `readOwLinkAt` pass over a moment the parser refuses (more than 11 characters, a leading zero, past the 32-bit range) without the parse it would fail, so a line of addresses each carrying a 60-digit moment reads in about 5 ms where it took about 31 (200 KB), and one of moments with a leading zero in about 14 where it took about 103. `parseOwLink` reads a moment through the same function. No answer changes: 200,000 random texts aimed at moments answer the same as 4.167.0.

## [4.167.0] - 2026-11-14

### Added

- `layoutByKind(graph)`: a world nobody laid out, laid out from its graph as `worldGraph` answers it. Each kind gets a point on a circle, links pull, neighbours push apart, for 320 seeded steps (160 past 2,000 elements), and the points are fitted into a frame of -1 to 1 on the longer axis. Answers `{ method: 'by-kind', version: 1, points }`, one `{ id, x, y }` per node in node order (`OwLayoutByKind`). The kinds' points on the circle are a table of numbers baked into the package, never computed, so the same graph gives the same points to the last bit in every browser and in the Python package; the shared fixture `test/fixtures/layout/by-kind.json` (12 cases, 3,013 points) is compared exactly. The graph is first put in one order (nodes by id; links by source, field, index, then target, in code point order), so the order a caller hands the nodes and links in moves no point; the points come back in the caller's node order.
- `layoutAround(graph, focus, { steps })`: one element at the centre, its neighbours on rings round it in kind order and then by name in code point order (never by locale), up to 60 on the first ring, and with `steps: 2` their own neighbours further out, near the neighbour that reached them. Answers `{ method: 'around', version: 1, points }`, one `{ id, depth, x, y }` per element within the steps, in the caller's node order, after the same one order as `layoutByKind` (`OwLayoutAround`). A focus that is not a node, a `steps` that is not 1 or 2, or an unknown option is refused with a TypeError.

## [4.166.0] - 2026-11-14

schema-dist v0.34.1-dist.128 (canonical 00.34.01 unchanged; `ONLYWORLDS_VERSION` unchanged, no schema file moved). The fixtures' new cases pass: the lens fixture's 235, the message fixture's 102 (its two `recipients` cases), the address fixture's two `prose-all` cases, the landing fixture's 33.

### Changed

- `worldGraph` reads a multi-link that names one element twice once: one edge, at its first entry, whose `index` is that entry's place in the list as served; the entries after the repeat keep their own places (in `[c1, c1, c2]` the edge to `c1` has index 0 and the edge to `c2` index 2). Schema links and the declared extension links (`x_lens_leads_to`, `x_spine_depends_on`) alike; ids compare as written, so `a` and `A` are two.
- `worldGraph` counts a repeat to an element that is not a node once in `edgesCut`, not once per entry.
- `degreeOf` and `landingOf` follow the graph without a change of their own: a list naming one element twice counts 1 at each end, so an element linked only that way is a near orphan.
- `recipientsOf` answers each recipient once, in its first place; ids compare as written.
- `recipientsOf`, `isAddressedTo`, `isToEveryone` and `hasUnseenRecipients` answer for a message only: any other Narrative, a Story or a Note, has no recipients and is addressed to nobody, whatever its `characters` holds (a Story's `characters` are the people it is about).

## [4.165.2] - 2026-11-14

### Fixed

- `findOwLinks` and `readOwLinkAt` pass over an id that follows a word that is not one of the 22 types (`ow://thing/<id>`) without the parse it would fail, so a line of such starts reads in about 4 ms where it took about 63 (200 KB). No answer changes: 100,000 random texts and 714 hand-made shapes answer the same as 4.165.1.

## [4.165.1] - 2026-11-14

### Fixed

- `findOwLinks` and `readOwLinkAt` read a start that holds no address faster: an end is tested for an id only where an id's four hyphens stand, so a long line of `ow://` starts and no ids (200 KB) reads in about 5 ms where it took about 8 to 18. No answer changes: 40,000 random texts answer the same as 4.165.0.

## [4.165.0] - 2026-11-14

schema-dist v0.34.1-dist.127 (canonical 00.34.01 unchanged; `ONLYWORLDS_VERSION` unchanged, no schema file moved). The fixtures' new cases pass: the address profile's glued starts (216 cases), the views fixture's own-banner table, three layout-mark cases and four presence cases.

### Changed

- `readOwLinkAt` answers null when the address would begin inside a word: after a letter of any script, a combining mark or an underscore (`elbow://object/<id>` is prose), the same set that cuts a run after it; a hyphen or a digit before `ow://` does not glue. A letter above U+FFFF before the index is read whole.

### Added

- `findOwLinks(text)`: every address in a text, in order, each `{start, end, reading}` (`OwAddressFound`), read by `readOwLinkAt` at each place either prefix starts; none overlap, and a start that reads nothing is passed. Linear in the text: each prefix's next place is searched once, and `readOwLinkAt` now passes over every path end that is not an id without a parse (a refused parse costs an exception), so a megabyte of bare `ow://` reads in tens of milliseconds where it took seconds. No answer of `readOwLinkAt` changes but the start rule's.

## [4.164.0] - 2026-11-14

### Added

- `signInWithOnlyWorlds({ scope: 'world:read' })`: a read-only sign-in, for a tool that only reads. The token it gives reads everything the account reads, and every write (a world key minted, a world made, another token minted, an AI call) is refused with 403 `permission_error`, except revoking the token itself. Any other `scope` is refused before anything is kept or sent; left out, the token writes as the account does, as before.
- `completeSignIn` answers `scope`: `'world:read'` when the server granted a read-only token, null when its answer carries none, so a tool that asked for read-only reads what it holds. A read-only sign-in gets no AI door token: `aiUses` beside one is refused before the code is spent, and the same return then completes without it.
- `OwAccountToken` (and `OwMintedAiToken`) declare `scope`, present only on a token a read-only sign-in minted, as `GET /account/tokens` lists it.

## [4.163.1] - 2026-11-14

### Fixed

- The descriptions of `isRoomElement` and `isCharterElement` say what 4.163.0 reads: an empty list or an empty object is no mark. They still said any value but null counted, and an editor shows them beside the code. No code changes.

## [4.163.0] - 2026-11-14

### Changed

- Schema repinned to schema-dist `v0.34.1-dist.126` (canonical 00.34.01 unchanged, no schema file moved): six profile pages and five fixtures.
- A mark read by presence (`x_room_of`, `x_charter_of`, through `isRoomElement` and `isCharterElement`) reads an empty list or an empty object as absent, as the review mark already does: a compact read leaves both out, so one element read in its full and its compact form must not count as marked in one and unmarked in the other. `false` is not null and still counts. If your code relied on `[]` or `{}` counting as a mark, it no longer does.
- The fixtures' new cases pass as they came: three on each of the room and charter fixtures, seven on the layout profile's empty-string ids and links (a row without a non-empty string id is no element, an empty-string link is null; every reading here already answered so), and four prose cases in the address fixture (after a slug, and an upper-case type word, which names no element: the world's own address).

## [4.162.0] - 2026-11-13

### Changed

- Schema repinned to schema-dist `v0.34.1-dist.124`, canonical **00.34.01**: `ONLYWORLDS_VERSION` is now `'00.34.01'`, a published literal type. One description moved and no field: Map's `hierarchy` orders the maps that stand side by side (floors, decks, layers), the maps with the same `parent_map`, without one the maps of the same `location`, without either the maps of the world itself; lower is deeper or earlier, and nesting is said by `parent_map` and `location`, not by the number. No reader in the package changes.

## [4.161.0] - 2026-11-13

### Added

- `readOwLinkAt(text, index)`: the address that starts exactly at `index` in a text, found in prose, and where it ends: `{ reading, end }`, or null when no address starts there. After `/w/` the run is read whole, once: exactly an id's form (36 characters, hex in either case, four hyphens) is the world's id, any other run is a slug if it is a legal one, else there is no address; it is never cut back to an id or a shorter slug. A run followed by a letter of any script, a combining mark or an underscore is cut inside a word and is no address. Past its path the address continues only with `@` and a moment and `?lens=` and a lens; any other query key, a fragment or a full stop is prose. `index` and `end` count JavaScript string indexes (UTF-16 code units), so they match `text.slice` and `indexOf`. `parseOwLink` is unchanged and still reads a string whole. Holds the address fixture's 57 prose cases.

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.123` (canonical 00.34.00 unchanged, no schema file moved): times that are read and not ordered, and an address found in prose. Eighty-four new fixture cases across the address, lens, message, record, strand and checks profiles, each passing here (this package has no checks reader).
- `readMarkOf`: a lone mark is the mark. Among several that count, the one with the newest readable `updated_at` is the mark, wherever it stands in the list; one whose time cannot be read never beats one that can. Among marks equal as instants, however each is written, or when none can be read, the higher id by code point, as written, is the mark, never the earlier one in the list.
- The lens readers: an element's clock is the newest readable of its `updated_at`, `server_updated_at` and `local_updated_at`, decided element by element; a value that cannot be read is ignored. The budget orders newest first by that clock, an element with no readable clock comes last of its type, and ties by id go by code point, each id as written. `changed_within` cuts by the same clock and keeps an element with no readable clock rather than cutting it `stale`. A message whose `created_at` cannot be read is cut by the mail window, counted `window`.
- The record readers read `played_at` by the message profile's time grammar: a lower-case `t` and `z`, an offset, no zone and the year 0000 now read; a time without its seconds does not, so a record written without seconds is no record. Records are still ordered to the millisecond.
- `openersFor`: an element whose own id is held in upper case is one no address can name, so its menu now has no rows instead of throwing, and a surface still draws its mark. An id that differs from the address's by more than case still throws, and the empty answer comes after every other check, so a bad tools row is still refused. The shared openers fixture's held-upper case now wants no rows.
- `TOOLS` is baked at the tools list's `aa00969`, which adds the OnlyWorlds mapper: its world and element rows need an account, open a public world without one, and skip map space.

## [4.160.3] - 2026-11-13

### Changed

- `list`'s parameters move into its doc comment's first sentence. The docs' reference takes only that sentence, so 4.160.2's wording never reached it.

## [4.160.2] - 2026-11-13

### Changed

- `list`'s doc comment names its parameters (`limit`, `cursor`, `filter`, `ids`, `createdBy`, `expand`, `fields`, `viewAs`, `signal`), so the reference built from it shows them.

## [4.160.1] - 2026-11-13

### Changed

- The Waymark draws the OnlyWorlds mark in true curves: `MARK_PATH` is the logo redrawn with exact arcs (the ring and parallels circular, the meridians and the W elliptical) in place of the traced outline of short straight lines, filled with `fill-rule="nonzero"`. It scales without faceting; at icon sizes it is the same mark.

## [4.160.0] - 2026-11-13

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.122` (canonical 00.34.00 unchanged, no schema file moved). The address profile's "The same id": inside a world an id is written one way, lowercase, and two ids are the same id when they are written the same. A reader reads an id in either case, and takes it in lowercase, only at an address and in a text a profile searches for ids (the charter profile's Charter description). What it is matched against is read as written. The lens key in an address is `lens` exactly. Sixteen new fixture cases across the address, charter, checks, lens, record and report profiles, each passing here. `VIEWS`' conversation layout orders its lines as the message profile orders messages.
- `openersFor` reads the element's own `id` as written, as the same-id rule says. The address's id is still read in either case. An element held in upper case is now refused (`its id differs`) whatever the address's case. An element held in lowercase opens under an address in either case. The shared openers fixture's id-case case is now two: `skips-id-case-held-upper` and `skips-id-case-address-upper`.
- `TOOLS` is baked at the tools list's `53a05e4`, which adds Windrose, a map of one world in the browser. It only reads, so it offers no Open with row.

## [4.159.1] - 2026-11-13

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.121` (canonical 00.34.00 unchanged, no schema file moved). The report profile states what rule 9 left unsaid: a parent that is no string, padded, or one id given twice; a thread whose report has a date alone; a ring of reports, which hides no report. The message profile states the whole time grammar, a `created_at` with no offset read as UTC and the years 0000 to 9999 included. `reportThreadsOf` and every message reader already answered each new case as ruled, so no reader changed: the report fixture's 27 thread cases and the message fixture's 93 cases are their own tests.
- `instantOf`'s notes say what a year is: any four of the digits 0 to 9, 0000 among them, on the Gregorian calendar run on in both directions, so 0000 is a leap year and an offset may carry an instant past either end.
- Comments only: the generated types' header and the codegen README name every server-managed field on the shared base (`doors` and `hidden` were left out of the header's list, `doors` and `x_served_trimmed` out of the README's).

## [4.159.0] - 2026-11-13

### Added

- **`instantOf(value)` and `compareInstants(a, b)`: the time reader the package's readers sort by, exported.** `instantOf` gives the instant a `created_at` (or `updated_at`) names, `{ seconds, microseconds }`, or `null` when it cannot be read. It follows the message profile's grammar: the whole value `YYYY-MM-DDTHH:MM:SS`, an optional fraction, then `Z`, `+HH:MM`, `-HH:MM` or nothing (read as UTC), `T` and `Z` in either case, each part in its range, and a fraction counted to its sixth digit, later digits dropped. A date alone, a space for the `T`, a time without seconds, an offset without its colon and a trailing line break are not read. `compareInstants` orders two of them earlier first, with `null` after every readable one and 0 for equal instants, so a stable sort keeps the order given. Both are the very function the message, report, charter and lens readers order by, so a tool that sorts with them orders exactly as those readers do.

## [4.158.1] - 2026-11-13

### Changed

- **`TOOLS` carries Subs.** The tools list is repinned at `0a7539c` (from `9452529`): Subs, a convoy-escort game whose Character captains the lead escort, is a listed row with an element door for a Character (`needs: "account"`; it skips room, hidden and proposed elements), so `openersFor` offers it beside a Character, and on no other element and no world. The Python package bakes the same list.

## [4.158.0] - 2026-11-12

### Added

- **`reportThreadsOf(narratives)`**, the report profile's rule 9 (schema-dist serial 120): reports grouped into threads by the `parent_narrative` they name, read as written. For each report, what its parent is (`none`, `report`, `board`, `missing`, `other` or `self`; `none` when the field is absent, null, no string or empty once trimmed, and a parent with content read as written); only reports are read, so a message that names a report is in no part of the answer; one group per parent that is a report (its thread) or a board entry (the talks under it), its reports ordered by `created_at` as messages are (an instant; equal times keep the list's order; unreadable times last); and a lint on a report that names itself or whose parent names another report the reader holds (a report that names itself reads as naming no parent, so one under it is no chain). A report and a board entry are each their pair and the room's mark; the reader never walks further up a chain and never orders by id. Its types `OwReportThreads`, `OwReportGroup`, `OwReportLint` and `OwReportParentKind`. The profile's fixture, 20 thread cases, is its own test, with edges the fixture leaves out.

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.120` (canonical 00.34.00 unchanged, no schema file moved, `views.json` still version 3). The report profile: a report that continues earlier work names the first report of that work in `parent_narrative`, and rule 9 tells a report's thread from a closed talk's by the parent's kind, a report or a board entry; its first fixture holds 20 thread cases, all read by `reportThreadsOf`. The views fixture's two references into the report page move down one line; its cases are replayed as before.
- The list filter's notes name the Pin list's `element=<id>` (served since 2026-11-12): `list('pin', { filter: { element: id }, expand: ['map'] })` gives an element its maps in one call, and `element: ''` lists the Pins placing nothing. It was already sent as given; only the words are new, and the unknown-key hint names a single link and a Pin's element.

## [4.157.2] - 2026-11-12

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.119` (canonical 00.34.00 unchanged, no schema file moved, `views.json` still version 3). The map-space profile gains rule 11: a layout map is never a candidate when a tool picks the Map that stands for the world's space, and a Pin or a Marker on a layout map is a place in that drawing, never in the world. `mapSpace` and `layoutOf` answer as before: they still read a layout map, its Pins and its Markers, and the rule is on the tool that picks or places from their answers. The fixture gains two layout cases (23) and one map-space case (35), all read the same by this release. Reading H now says a row's id is a non-empty string, as both readers already read it. The folder lint the distribution ships knows folder format 0.3.22.

## [4.157.1] - 2026-11-11

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.118` (canonical 00.34.00 unchanged, no schema file moved, `views.json` still version 3). The views table's `conversation` layout now ends with the case of a tool that shows one element and no thread: it draws that element as a document, and the layout asks nothing of it; `VIEWS_TABLE.layouts.conversation` carries the new words, and no answer of `viewOf` moved. The checks profile gains two rules with eight cases (a work item and a report carry the room's mark, read by `present`) and now says that `present` trims by the room profile's White_Space set; the room profile says a sitting's own mark holds the world's id and that a sitting names its winning spec in `x_star`. The package has no checks reader, and `isRoomElement` reads as before.

## [4.157.0] - 2026-11-11

### Changed

- **Six answer fields admit `null`, as the API document says they may**: a `/changes` upsert row's `updated_at` and a delete row's `deleted_at` (`OwChangeUpsert`, `OwChangeDelete`), a `/bulk` slot's `id`, `created_at` and `updated_at` (`OwBulkItemResult`: a failed slot carries no id), and a member row's `x_served_trimmed` (`OwMemberLenses`). The SDK typed them as never null; nothing at runtime changes, but code that reads one as a plain string now has to handle `null`.

## [4.156.0] - 2026-11-11

### Changed

- **`OwProposedNewElement.evidence` and `.expires` are `unknown`**: the world's queue serves a new element's review mark's `evidence` and `expires` as stored, whatever JSON value they hold (a list of ids, a number, an object), where it served a non-string as its text before. A string still arrives as written and null as null; anything else arrives as itself. Code that read either as a string narrows first (`typeof row.evidence === 'string'`). Whether a row has lapsed is its `state`; an `expires` that is not a date or a date-time never lapses.

## [4.155.1] - 2026-11-11

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.117` (canonical 00.34.00 unchanged, no schema file moved, `views.json` still version 3). The views table's own description now says that a tool's own words for a heading or a fold are its drawing, and that a fold's label is the word a tool uses where it has none of its own; `VIEWS` is baked without that description, so no value it holds moved. The views fixture gains a 46th case, a Pin whose generic link has one key holding and the other White_Space alone, which holds nothing; `viewOf` already read it so, and the replayed fixture now holds it.

## [4.155.0] - 2026-11-11

### Changed

- **`proposedMarkOf`'s `by` is read as stored, never trimmed** (the review profile's Who `by` names, schema-dist serial 116): a `by` that is not a string, or is White_Space alone, names nobody (`null`), and White_Space around a word or an id makes it neither. 4.154.0 trimmed it, so `" owner "` came back as `owner`. `OwProposedMark.by` says how a reader shows it: as the mark's word ("the mark names Ada"), never as a fact ("proposed by Ada"); a name in its place only where the platform resolves it to a member on its roster or to the owner, comparing ids as ids, or where it is the id of a Character of the same world this reader is served, said as that Character; otherwise the raw value, apart.
- **`OwProposedNewElement.by`'s words**: the mark's own `by`, the writer's word for who proposed it, a claim, null when it names nobody; never a record of who wrote the element or the mark.
- **Schema repinned to schema-dist v0.34.0-dist.116** (from dist.115; same canonical 00.34.00, no schema file and no fixture moved; only `profiles/review.md`).

## [4.154.0] - 2026-11-11

### Added

- **`OwFileAddedBy.owner`**: true when the world's current owner added the file, through any door (the site, the API, or an agent with the owner's own keys; a seat the owner sponsors is the seat's, false); false for everyone else, on every file of a world with no owner, and on a past owner's files once the world has another owner. onlyworlds.com serves it on every row of `listFiles` and `worldFiles`. `membership` is null both for the owner's files and for a file whose membership no longer exists, and `owner` tells the two apart: a null `membership` with `owner` false is a former member, and such a file's `name` is "a former member" (it was an empty string for a member whose account was deleted).

## [4.153.0] - 2026-11-11

### Changed

- **A lens's `first_line` row carries the first line that holds something**: the description is split at every carriage return and every line feed, and its first line with something left after trimming White_Space is the row's `description`, carried as stored with its own spaces. A description with no such line (empty, blank lines, White_Space alone) gets no `description` key. 4.152.0 cut at the first line break, so a description opening with a blank line gave an empty `description`, and one of White_Space alone was carried as it stood.
- **Schema repinned to schema-dist v0.34.0-dist.115** (from dist.114; same canonical 00.34.00, no schema file moved): the lens fixture at 220 cases (ten new, all first-line rows), the charter fixture at 31 (four new), `views.json` version 3 and its 45 cases, all replayed.
- **`VIEWS.version` is `3`**, the version of `views.json` baked at this release; codegen reads version 3 only, so a build on a version 2 file stops rather than drawing a Pin by the old rule.
- **`viewOf`'s `order` draws a Pin's `element`**: a generic link is one field of the order, under its schema name and at its place (a Pin's Details: `map`, `element`, `x`, `y`, `z`), read as the two keys a served Pin carries (`element_type`, `element_id`, from the walk); it is drawn only when both are strings with something left after trimming. 4.151.0 never drew it, since no key `element` is served.

## [4.152.0] - 2026-11-11

### Added

- **`OwApiError.isReviewByAnother`**: true for 403 `review_by_another`. A write from a key below co-builder (a contributor's or a guest's, a person's or an AI seat's) that sets an `x_review_proposed` or `x_review_checked` mark is refused when the mark's `by` is not the writer's own membership id and the mark is not exactly the one the element holds; `param` names the mark, and nothing is written. Send your own membership id as `by`, or the mark as the element holds it. A Character's id is refused too.

## [4.151.0] - 2026-11-10

### Added

- **`viewOf` returns `order`: the fields an element's page draws, in the order drawn** (`views.json` version 2): the row's `lead`, then the rest of the type's section fields in the schema's own order, then each `fold`; each field once, and only a field that holds something (not absent, null, a string with nothing after trimming, an empty list or an empty object), so an empty lead field is skipped and an empty fold draws no fold. The base fields are the page's head and appear only where a row names one. With no row, the type's section fields.

### Changed

- **The `x_served_trimmed` banner shows only when the list names a field**: at least one string with something left after trimming. A list of blanks, or of anything but strings, shows none (4.147.0 showed it for any non-empty list).
- **`VIEWS.version` is `2`**, the version of `views.json` baked at this release; codegen reads version 2 only.
- Where two rows match on one rung, the first in the table wins and the page is drawn, as before; the file now says so, and the fixture holds the case.
- **A lens's short rows carry `supertype` and `subtype`**: a `name` or `first_line` row from `resolveLens` now holds each where the element as served holds it as a string with something left after trimming White_Space, as stored (never trimmed); absent, null, empty, White_Space alone or a value that is not a string adds no key. A known-of stub's row carries them too, since a stub is served both. Rows under `full` are unchanged.
- **Schema repinned to schema-dist v0.34.0-dist.114** (from dist.113; same canonical 00.34.00, no schema file moved): `views.json` version 2 and its 41 cases; the lens fixture at 210 cases (nine for the short rows), all replayed; the review profile's rule 5 (an object with at least one key is a mark, whatever its keys: `proposedMarkOf` already read it so, and its tests now name the rule's two examples); the report profile's rule 8 (no reader here reads a report's `consequences`).

## [4.150.0] - 2026-11-10

### Added

- **`search(q, { type, limit, viewAs })`**: the world's elements whose name or text fields hold every word of `q` as a whole word, ignoring case, as `GET /search` finds them (`OwSearchResults`: `query`, `results`, `count`, `truncated`; each `OwSearchResult` with its `type`, `id`, `name`, `supertype`, `subtype`, the `field` the words were found in, a `snippet` of it, and `known_of` on a row the reader knows of without seeing it whole). A word is a run of letters, digits or underscores, so `APP-142` is searched as two words; a snippet is a piece of one field, so read the element to keep only those that hold a key whole. No pages: `truncated` says more matched than `limit` (1 to 200) let through. On a client with `world` set it searches that world, like the other world reads. An unknown option or a `q` that is not a string sends nothing.

## [4.149.0] - 2026-11-10

### Changed

- **`lenses_from` can be `none`** on `OwMe` and `OwMember`: a member or seat that never chose its lenses and that nothing brings a lens to (no Character, or Titles that name none), told apart from `chosen`, which an empty list chosen on purpose still reads. What a row reads is unchanged; the owner's row and a removed row are always `chosen`. A TypeScript switch over the field gains a case.

## [4.148.0] - 2026-11-10

### Added

- **A file on an element can be an image**: `OwFileKind` gains `png`, `jpg`, `webp` and `avif`, and `FILE_EXTENSIONS` (so `fileKindOf`, `createFileTicket` and `uploadFile`) reads `.png`, `.jpg`, `.jpeg` (kind `jpg`), `.webp` and `.avif`, as onlyworlds.com now takes them. `uploadFile(type, id, file)` with `screen.png` sends instead of refusing before the request. An image file is private to the element's readers like every file, and is not the element's picture (`image_url`). `.svg` and `.gif` are still refused before sending.

## [4.147.0] - 2026-11-10

### Added

- **`viewOf(element)` and `VIEWS`: how an element is shown by its kind**, from the distribution's new `views.json` (presentation, not the standard). `viewOf` returns the row that matches (a profile's pair with its mark, by that profile's own reader, then a type with a supertype, then a type alone; types and supertypes trimmed and folded as the room profile defines), the one sentence for a card, a list row or a hover (the first field the row names whose value is a string with something in it, trimmed, cut at its first line break, trimmed again), and the marks to show at the head of its page, in order (`known_of` and `hidden` when true, `x_served_trimmed` when it names a field, the review marks when an object with something in it, then the row's own). An element no row matches has no row and draws as its type; the banners still show. Today's rows: a report, a charter, a message and a line in a room. `VIEWS` is the table baked at this release, frozen; codegen refuses a row column this reader does not read, a pair its profile's reader does not match, a field its type lacks, an unknown layout and two rows holding one kind. The fixture's 28 cases are replayed.

### Changed

- **Schema repinned to schema-dist v0.34.0-dist.113** (from dist.112; same canonical 00.34.00, no schema file moved): `views.json` and `views.fixture.json` new; the room profile says its pairs' order carries no meaning (no pair moved); two examples reworded. The room and checks fixtures are replayed unchanged.
- `lensesInUse`'s notes say what a null membership means, in the lens profile's words since serial 112: there is no membership (a folder world), and then the Character's `x_lens_uses` is read. Behaviour unchanged.

## [4.146.0] - 2026-11-10

### Changed

- **Schema repinned to schema-dist v0.34.0-dist.112** (from dist.111; same canonical 00.34.00, no schema file moved). `ROOM_PAIRS` gains the room profile's tenth pair, `narrative`/`Report`: a report (the new report profile, `profiles/report.md`: what a session or a closed talk leaves behind, a Narrative with supertype `Report` and the room's mark) is a room element, so `isRoomElement` counts a marked report and every reader that leaves the room out of a lore view leaves it out too (`ask`, `ai`, the lens readers unless a lens's `types` names `narrative/report`, the Open with menu's `room` mark). A Narrative with supertype `Report` and no mark stays lore. The room fixture's 35 cases (3 new) and the lens fixture's 201 are replayed.

## [4.145.0] - 2026-11-10

### Added

- `err.refusals` on an `OwApiError` that `isAnswerNotParsed`: when an AI use the server reads itself (`subs-captain`, `lens`) gives up with 422 `answer_not_parsed`, each answer it refused, in order, as an `OwAiRefusal` (`word`, the provider's `stop_reason`, `output_tokens`). An answer cut off at `max_tokens` now reads apart from one that finished in the wrong shape. Never the answer's text; a replay under the same idempotency key carries the same list. Undefined for any other error or when none is sent; a row not in that shape is left out.
- `OwAiRefusal`, exported, and `refusals` on `OwErrorBody`, as the API document declares the error envelope (a `/bulk` slot's error included).

## [4.144.0] - 2026-11-10

### Added

- `OwAiUse.can_pay`: true when a call by this account would be paid now, by the same check the call runs (`on`, the server's daily cap, today's token rating against `rating_need`, or a saved AI key that runs the use). Offer a use only when it is true. The server's fifth use, `lens` (a lens proposed from a sentence, served switched off), is called through `ai('lens', { world_id, sentence })` and answers as served; it is not typed yet.

### Changed

- Schema repinned to schema-dist v0.34.0-dist.111 (canonical 00.34.00 unchanged, no schema file moved): the map-space fixture gains four layout cases, 21 in all: an id above U+FFFF beside one in U+E000..U+FFFF, a repeated Pin id where the last row wins, a Pin row without a string id, and a Map row without a string id; the page says reading H holds for the Map row too. `layoutOf` already answered all four.

### Tests

- The layout cases are replayed by their `map` id, or, for a Map row with no string id, at each position the case's `map_index` lists, the answer the case's `want` for each; a case with neither fails by name. The count is held at 21.

## [4.143.0] - 2026-11-10

### Changed

- `TRAIL_TIERS`, `trailByPlace`'s default floors: each default tier is named by its own kinds: `location, object, zone` at 0, `character, collective, creature, species` at 240, `event` at 480, and the other eleven kinds at 720. The heights and the kinds are unchanged, so every point is the same; what moves is the text a tier's name reaches, each hanging Pin's `by` (`tier event; 3 of 7 on the spiral round it`) and the recipe's `settings.tiers`. The old names were group names for sets of kinds that no source holds. A caller that passes its own `tiers` sees no change.

### Tests

- The shared trail fixture moves with it (the same bytes in both packages, its sha held in each); its main input passes these tiers, and the hero case runs on the default.

## [4.142.1] - 2026-11-10

### Fixed

- `mintAiToken`'s `name` (at most 255) and `ai`'s `idempotencyKey` (1 to 200) are counted in code points, as the server counts them, not in UTF-16 units. A name of 255 characters outside the Basic Multilingual Plane (an emoji, say) was refused before sending, though the server takes it.

### Tests

- Both caps are held at their edge with characters above U+FFFF: 255 pass and 256 are refused for the name, 201 are refused for the key.

## [4.142.0] - 2026-11-10

### Added

- `layoutOf(map, maps, pins)` and its answer type `OwLayoutOf`: the map-space profile's layout reading (rules 8 to 10) for one Map, `{ layout, ground, hand }`. `layout` is `x_layout.method` when `x_layout` is an object whose `method` is a non-empty string (`"hand"` for a board; a method no page names answers itself), else null. `ground`, only on a layout map, is the id in `x_layout.settings.ground.map` when it names a Map in `maps` other than this one, else null; its size is not returned. `hand` is the ids, in code point order, of this Map's Pins a new lay-out keeps: every Pin on a board, the Pins whose `x_hand` is exactly `true` on any other layout map, none on a plain Map. `pins` may hold every Pin the caller has: the reader keeps those whose `map` names this Map, reads a row without an id as no Pin and the last row served for an id, and counts a Pin whose element it cannot see. The method's own settings are never returned. `mapSpace` is unchanged.

### Tests

- The layout reading replays all 17 of the fixture's `layout_cases`, whole answers in key order, the count held; edge tests beyond the fixture hold code point order (ids above U+FFFF), the row readings and a ground row without an id. `layoutOf` joins the tree-shaking checks.

### Changed

- Schema repinned to schema-dist v0.34.0-dist.110 (canonical 00.34.00 unchanged, no schema file moved): the map-space profile gains rules 8 to 10, `x_layout` on a Map, its ground and `x_hand` on a Pin, and a layout reading with its own fixture section, `layout_cases`. The map-space reading and its 34 cases do not change.

## [4.141.0] - 2026-11-10

### Added

- `OwSignInError.param`: the field the server named when it refused the code exchange, such as `ai_uses` or `ai_lifetime_minutes` on a 422 for an AI door token asked with `completeSignIn`, so that refusal can be told from any other 422 there.

## [4.140.0] - 2026-11-10

### Added

- `OwAiUse.rating_need`: the rating tokens a call to the use needs left today to run, the output cap or the use's worst case when it is larger. `provider` names `anthropic` or `jev`.
- `err.isAnswerNotParsed`: 422 `answer_not_parsed` (param `answer`), a use whose model answered off its promised shape twice; billed to the use's own budget, not the token rating.
- `ai()`'s notes: a refusal the provider billed (`answer_not_parsed`, or a 502 after a billed answer) is kept under the idempotency key and replayed like an answer.

### Tests

- A layout-only bundle (`trailByPlace`, `mapSpace`) carries none of the zip library, with `readWorldFile` as the control.

## [4.139.0] - 2026-11-10

### Deprecated

- `ask()` and `sort()`, in favour of `ai('ask', body)` and `ai('sort', body)` (since 4.137.0): the same answers, with the use's meter (`use_remaining`) and an idempotency key, under which a retry is answered from the first call and billed nothing. The body takes the wire's spelling: `world_id` where these took `worldId`. Both keep working, unchanged, until 5.0.

## [4.138.0] - 2026-11-10

### Added

- An AI door token: an `ow_a_` token that opens only `aiUses()` and the AI uses it names, as the person and on their token rating, until midnight UTC at the latest. Another use answers 403 `use_not_granted`, every other route 401 `wrong_audience`.
- `completeSignIn({ ..., aiUses, aiLifetimeMinutes })` asks the sign-in's code exchange for one beside the account token; the result's new `aiToken` (`OwAiToken`: `token`, `tokenId`, `tokenType`, `audience`, `aiUses`, `expiresAt`) carries it, and is null when none was asked or the server answered none. The exchange spends its code whatever it answers, so a list the SDK can see is wrong (not 1 to 8 names, a name that is not one path segment, a lifetime outside 1 to 1440 minutes or without `aiUses`) is refused before anything is sent and before the pending sign-in is touched. A name the server does not run is its 422, and the code is then spent. Both options are optional, and every field the result had stays as it was.
- `mintAiToken(uses, { lifetimeMinutes, name })`: `POST /account/tokens` with `ai_uses`, trading an account token down to an AI door token (`OwMintedAiToken`, the token's row with the token once). It belongs to the token that minted it: revoking that one revokes it too. The uses are required, so a call without them never reaches the route that would mint a full account token.
- `OwApiError.isUseNotGranted` (403 `use_not_granted`) and `isWrongAudience` (401 `wrong_audience`).
- `OwAccountToken.ai_uses`, on an `ai` token's row.

## [4.137.0] - 2026-11-09

### Added

- `aiUses()`: `GET /account/ai`, the AI uses onlyworlds.com runs, each a named call a tool makes: its owner, provider, model and effort, the hash of its system prompt, what its body may hold, its answer cap, its price, its daily ceiling, this account's calls left today, and whether it is on (`OwAiUse`). Reading it spends nothing. Needs an account token.
- `ai(use, body, { idempotencyKey, signal })`: `POST /account/ai/{use}`, one call of a listed use, metered on the account's token rating and then its own saved AI key, as `ask()` and `sort()` are. The body is the use's own, in its wire spelling, sent as given (`{world_id, question, context}` for `ask`, `{world_id, notes, slice}` for `sort`); typed for those two (`OwAiAskBody`, `OwAiSortBody`, answered as `OwAiAskAnswer` and `OwAiSortAnswer`) and open for any other use. The answer adds `use_remaining` (null when the use has no daily ceiling) and `wasReplay`, read from `Idempotent-Replay`. The use's name is checked as one path segment and the key as 1 to 200 characters before anything is sent; the client's name goes as `X-OW-Client`.
- With an `idempotencyKey`, a retry is safe: the same key and body answer the first answer again and bill nothing. A key whose first call is still running answers 409 `idempotency_in_flight`; retry with the same key and body a few times at most, and never mint a new key to get past it, since a key whose answer could not be stored stays in flight for a day although the call ran and was billed. The client never retries on its own.
- `OwApiError.isUseCeiling` (429 `use_ceiling`: the use's calls for the day are made) and `isUseInFlight` (429 `use_in_flight`: another call to this use is running; wait `retryAfter`). A 503 `ask_unavailable` with `param` `use` is still `isAskUnavailable`.
- `ask()` and `sort()` keep calling their own routes, unchanged.

## [4.136.0] - 2026-11-09

### Added

- `trailByPlace`: the ground Map's element id, `ground.map`, travels in the recipe: given in the input, the recipe's `settings.ground` carries it back as `{map, width, height}`, so a tool reading a laid-out Map finds the picture its pins stand on. Optional; a ground given without it carries none. A `map` that is not a non-empty string is refused. The shared fixture's whole-world case now names its ground map. The type is `OwTrailGround`.

## [4.135.2] - 2026-11-09

### Fixed

- A tool that never calls `trailByPlace` no longer carries its default floors. `TRAIL_TIERS` was built by a top-level call a bundler could not drop, so 4.135.0 and 4.135.1 added about 450 bytes to every bundle. Its freezes are now marked pure, and a bundle that imports only `mapSpace`, `worldGraph` or `OwV2Client` comes out the size it was on 4.134.1. The table is the same, frozen as before.

## [4.135.1] - 2026-11-09

### Fixed

- `trailByPlace` no longer runs forever when a row of the frame has no free point left: more Pins on one row (one y and z) than the frame is wide plus one. It is refused with a TypeError naming the element, its row and the frame's width. A taken point tries every x on its row first, as before. The shared fixture gains the boundary pair (two on one point in a frame 1 wide fit; a third is refused) and a pin given as whole floats, whose words read as whole numbers.

## [4.135.0] - 2026-11-09

### Added

- `trailByPlace(input)`: the first layout method, a world laid out along a route on a ground map, answered as a layout in the standard's own fields: a Map frame (`width`, `height`, `depth`), one Pin per element (whole numbers in the Map's pixels, which `mapSpace` reads back), the route, and the recipe (`method: 'trail-by-place'` and the settings it ran with, so the same layout runs again from the Map alone). The places come in travel order, each at its own pin on the ground map plus a margin, evenly between two pinned places, or on a ring inside a parent place. Every other element hangs on one spiral round the place it belongs to (the mean of its places' points), the hero first, then by floor and id, at its floor's height. Nothing shares a place's own point, and no two Pins share a point: a taken point moves along x from its own point, one pixel right, one left, two right, and on, by element id order. Each Pin carries `by`, the caller's words followed by the method's own. The method places and does not read: which elements are in, the travel order and what hangs where are the caller's. Points round half to even. An input it cannot place is a TypeError naming what, an unknown key at any level included. `TRAIL_TIERS` is the default floors; `roundHalfEven` the rounding.

## [4.134.1] - 2026-11-08

### Fixed

- `OwWorldKeyRow` and `OwWorldKeyMember` are exported. 4.134.0 named them in `madeWorldKey`'s signature and in its notes, but left them out of the package's export list, so `import { type OwWorldKeyRow }` failed to compile. A test now reads each built entry's type declarations against its export list.
- `mintWorldKey`'s comment now says to mint again with a new idempotency key after a lost answer. The same key sent again makes a second key, and `madeWorldKey` keeps naming the first, so the second could never be found. Words only.

## [4.134.0] - 2026-11-08

### Added

- `madeWorldKey(worldId, idempotencyKey, { signal })`: the key a `mintWorldKey` call sent with that idempotency key made, as its row without the key itself (`OwWorldKeyRow`: id, name, last four, scope, last used, revoked, kept, and `member` on a member-bound key), or null when it made none. A revoked key still answers, with `revoked: true`. Null too from a server before the lookup, which answers that address 405.
- `mintWorldKey` takes `idempotencyKey`, sent as the Idempotency-Key header, and `signal`. The mint is never replayed (a stored answer would keep the key), so a second mint with the same key makes a second key. The server remembers the idempotency key on the row instead. When an answer is lost: keep the idempotency key on the device before the send, ask `madeWorldKey` after a network error or a timeout, revoke the id it names, and mint again. A 4xx made no key, and "none made" is worth believing only a couple of minutes after the send. An `idempotencyKey` that is not a non-empty string is a TypeError before anything is sent.
- `OwWorldKeyMember`, the membership a member-bound key is bound to; `OwMintedKey.member` is typed with it (it was a plain record).

## [4.133.2] - 2026-11-08

### Changed

- Schema repinned to schema-dist `v0.34.0-dist.109` (canonical 00.34.00 unchanged, no field moved). The calendar profile now refuses an era whose `year_base` is present and not 0 or 1, as its field table always said, and its fixture gains `refuse-year-base-five` (77 cases, 43 refusals). The calendar reader already refused such an era; the replayed fixture now holds it.

### Fixed

- `mintWorldKey`'s comment said that without `keep`, revoking the token takes the keys it minted. That holds for a token a tool got through Sign in with OnlyWorlds; a token from `signInWithPassword` or one made by hand never takes its keys, as `revokeAccountToken`'s comment already said. Words only.
- `createAccountWorld`'s comments said an account with a PIN must leave `pin` out (a 422) and that the route takes no Idempotency-Key. Since 2026-11-07 the server checks a `pin` sent by an account that has one before it makes the world (a wrong one is a 401 with `param: 'pin'`, nothing made) and takes an Idempotency-Key, whose replay answers the world without its key. The call is unchanged: it sends `pin` as given and no Idempotency-Key. Words only.

## [4.133.1] - 2026-11-06

### Changed

- `TOOLS` is the tools list at `9452529`: Atlas's row now says `opens_public: true` (its links open a public world with nothing signed in, and `needs` stays `account` for a private one), so `openersFor` with `TOOLS` offers Atlas as a live row on a world's public page.

## [4.133.0] - 2026-11-06

### Added

- `openersFor` reads a tools-list row's new `open.opens_public`: `true` when the tool's links open a public world for someone who is not signed in, although its `needs` is `account` for a private one. On a world's public page (the `public` audience) such a row is a live row with no word, instead of "Needs an account"; anywhere else it reads as its `needs` says, since only a public page knows the world is public. Absent or `false` reads as before, so a list without the key gives the same rows. The Waymark draws the row live there. `OwToolOpen` types the key.
- `openersFor` refuses an `opens_public` that is not `true` or `false`, and `true` beside a `needs` other than `account` (a row that needs nothing already opens a public world, and a row that needs the device never reaches a public page), as the tools list's own check does. Seven new cases in the shared openers fixture (110 in all, the same bytes as the Python package's).

## [4.132.4] - 2026-11-05

### Changed

- The schema pin moves to schema-dist `v0.34.0-dist.108` (canonical `00.34.00` unchanged, so `ONLYWORLDS_VERSION` is the same). Three description fixes across 19 fields, no field added or removed: `Event.constructs` says concepts, systems or built entities (no longer laws); the seventeen time fields say in one phrasing that they count in the World's `time_basic_unit`; `Map.hierarchy` says it is an integer to order or group the maps that share a parent, read as each tool chooses; three map descriptions lose a trailing space. The generated types' field comments and `SCHEMA.md` carry the new words.

## [4.132.3] - 2026-11-04

### Changed

- `openersFor`'s refusal of a bad `element_types` lists the 22 type words in the standard's own order, as the Python package and the game SDKs do (the message only; what is refused is unchanged).
- `me()` has a doc comment: what `GET /me` answers, that the client's PIN is sent there (the connection test), and that an account token is refused before sending.
- The doc comments of `agent`, `setMyLenses`, `setMemberLenses`, `createWorldLink`, `members`, `ask` and `allowance` name the server as onlyworlds.com or the server.

### Tests

- The openers fixture gains three refusals of `element_types` (103 cases): a type word given twice, a word in another case, and a word that is no string. The same bytes as the Python package's copy.

## [4.132.2] - 2026-11-03

### Changed

- The schema pin moves to schema-dist `v0.34.0-dist.107` (canonical `00.34.00` unchanged, so `ONLYWORLDS_VERSION` is the same). Two profile sentences changed and no fixture: the charter profile names what open means to a public reader (the World's `public_read`), and the map-space profile's whole-number range sentence is dated. No reader changed.

## [4.132.1] - 2026-11-03

### Changed

- **`TOOLS` repinned at the tools list's `60a590e`: Tactical Tangle opens a world or a Character.** Its row gains a world door and an element door (`needs: "account"`, `element_types: ["character"]`, skipping rooms, hidden and proposed elements), so `openersFor` now offers it on a world's menu and on a Character's, and on no other type. No code changed.

## [4.132.0] - 2026-11-03

### Added

- **A tool that opens one kind of element is offered only on that kind.** The tools list's `open` gains `element_types`, the element types its element door opens (type words such as `character`), or `null` for every type. On an element's menu, `openersFor` leaves out a row whose `element_types` does not hold the address's type word, whether or not the row has a world door: the tool opens other kinds, so its world is not offered from this element either. The type is read from the address, so no element body is needed; a world's menu reads no element types. `OwToolOpen.element_types` is typed. Refused by name, as a row that is not one: a word outside the 22, an empty list, a repeat, and `element_types` on a row with no element door. A list without the key reads as before.
- `TOOLS` repinned at the tools list's `d0e52c4`, where every row carries `element_types: null`: no menu changes. The shared openers fixture has 100 cases (from 92), the same bytes as the Python package's.

### Tests

- The shared openers fixture's 24 type refusals each name their kind beside the name: `unknown_key` (a key the object does not take, refused by name) or `bad_value` (a key it takes whose value it refuses). Each package's test tells the two apart by its own message, so a reader that refuses a known key as unknown, or the other way round, fails the case where before the name alone passed it. The same bytes in both packages; nothing shipped changes.

## [4.131.0] - 2026-11-03

### Added

- **Your own AI key.** An account can now save its own Anthropic or OpenAI key on its account page; once the day's token rating is spent, `ask` and `sort` run on that key, billed by its provider. `OwAskAnswer` and `OwSortAnswer` carry `paid_by` (`OwPaidBy`: `'rating'` or `'own_key'`), so a tool can say which paid. `OwAllowance` carries `own_key`: `{ provider: 'anthropic' | 'openai' }` when a key is saved, else `null`; the counts keep the rating's meaning.
- **`isOwnKeyRefused`** on `OwApiError`: 422 `own_key_refused`, the own key's provider refused it (revoked, wrong, or out of credit). Nothing was counted and the call was not retried on the platform's key: send the person to the account page, and do not retry. A 429 `quota_exceeded` now means the rating is spent and no own key is saved.

## [4.130.0] - 2026-11-02

### Changed

- **A signed-out visitor sees the tools that need an account, greyed.** `openersFor` with `audience: 'public'` now gives a row for a tool whose `open.needs` is `account`, with the new state word `"Needs an account"` (whatever `signedIn` says: the public is the signed-out reader); before, the public saw no such row. A tool that needs the device is still not there for the public. The word comes after "You are here" and "Needs a connection", and before "Opens the world". `OwOpenerState` gains the word, so a `switch` over it that lists every case meets a new one. `mountWaymark` draws the row like one that needs a connection: grey, a link with no href, `aria-disabled="true"`, in the arrow and Tab order, doing nothing when pressed. The shared openers fixture has 92 cases (from 90): seven public cases gain their account rows, and two are new (a visitor outside a browser, a visitor on a tool that needs an account).

## [4.129.2] - 2026-11-02

### Fixed

- **`mapSpace` reads a number past 2^53 as not whole** (schema-dist `profiles/map-space.md`, rule 1: a reader holds whole numbers within the range it holds exactly). JavaScript parses a larger integer to the nearest double, so `-9223372036854775809` arrived as -2^63 and was kept as a point at that rounded value. A coordinate, `order`, `width`, `height` or `depth` past 2^53 - 1 now reads as not a whole number, as one with a fraction does: an `x` or `y` leaves the row out (`no_point`), a `z` reads as 0. The profile's fixture keeps every number inside that range, so no fixture answer moves.

## [4.129.1] - 2026-11-02

### Fixed

- **`mapSpace` reads two rows of one type with one id as the last one served** (schema-dist `profiles/map-space.md`, serial 106, reading I: an element is its id). Markers and Pins now follow the rule Maps and Zones already did: until now each row of a repeated Marker or Pin id was read as a Marker or Pin of its own. The last row wins even when it reads less (no point, or a map that is not served), and is then counted under its reason.

### Changed

- **Schema repinned to schema-dist `v0.34.0-dist.106`** (from dist.105); the standard stays canonical **00.34.00** and no schema field moved. Serial 106 words the map-space page's readings I to K and four sharpened rules (a measured frame from placed points only, a `z` that is not a whole number read as 0, `no_markers` for a Zone with no placed Marker, a Pin with neither a served map nor a point counted once as `no_map`), and its fixture holds 34 cases. Apart from reading I, `mapSpace` already answered every new case as ruled.

## [4.129.0] - 2026-11-02

### Added

- **`mapSpace(elements)`: the map-space profile** (schema-dist `profiles/map-space.md`, serial 105). It reads a world's map space from its elements as the reader is served them: `{ maps, zones, pins, out }`, all four keys always present. Each Map reports its frame (`width`, `height`, `depth`, `z_max`, `scale`, `location`, `parent_map`; `z_max` is the largest z among its own points, and a missing `width` or `height` is measured from the Map's own points and marked `extent: "points"`). Each Zone has one outline per Map it has Markers on, its Markers in `order` ascending (a Marker without a whole `order` after the ordered ones, then by id in code point order). Each Pin reports its point and its element (both keys or both null). What the reading left aside is counted by reason in `out` (`no_point`, `no_markers`, `dangling`, `no_map`). A number is whole by value (`2.0` is 2), and a row without a non-empty string `id` is no element. The fixture `profiles/map-space.fixture.json` (24 cases) is the test. Types: `OwMapSpace`, `OwMapSpaceMap`, `OwMapSpaceOutline`, `OwMapSpacePin`, `OwMapSpacePoint`, `OwMapSpaceOutReason`.

### Changed

- **Schema repinned to schema-dist `v0.34.0-dist.105`** (from dist.104); the standard stays canonical **00.34.00** and no schema field moved. Serial 105 adds the map-space profile page and its fixture.

## [4.128.1] - 2026-11-02

### Fixed

- **`draught(id)` without `compact` answers the fixed `OwDraught` shape again.** The server now serves the compact packet by default; the client sends `compact=false` when the caller leaves it out, so every section its type promises is there (since 4.47.0 a left-out `compact` was sent as nothing). `compact: true` still asks for the short form, typed `OwDraughtCompact`.

## [4.128.0] - 2026-11-02

### Added

- **`worldGraph(world, reader, { readingAids: true })` brings the reading aids back into an unlensed graph** (schema-dist `profiles/lens.md`, serial 104). The reading aids are a world's charter, its guide and its domains, each recognised by its pair and the mark `x_charter_of` (the pair without the mark is lore and a node like any other). They are out of an unlensed graph by default and counted `reading_aid`; with the flag they are nodes, each marked `reading_aid` (last in `marks`), and a link to one is an edge. The flag is a boolean, false by default (null reads as false). Any signed reader may ask it; a public reader asking it is refused by name before anything is read, and of several refused flags `readingAids` is named last, after `hidden`, `proposed`, `rooms` and `mapSpace`. A flag never widens a lens: with a lens the flag adds nothing, and a lens that names the pair (`law/charter`) keeps the charter whatever the flag says. `OwGraphMark` gains `'reading_aid'`.

### Changed

- **A reading aid a lens keeps carries the mark `reading_aid`**, as a room element a lens keeps carries `room`; before, it carried no mark.
- **Schema repinned to schema-dist `v0.34.0-dist.104`** (from dist.103); the standard stays canonical **00.34.00** and no schema field moved. Serial 104 adds the graph's `reading_aids` flag to the lens profile, with five graph cases in the lens fixture (201 cases in all), and two readings to the landing profile, with three cases (33 in all): `orphan` and `near_orphan` are degree 0 and degree 1 by the landing page's own degree, so a node whose only link is to itself is a near-orphan and a list naming one target twice counts degree 2; and a `heads` too large for the reader reads as the largest it holds, so `heads: 1e30` is taken, never refused, and every linked Character is a head. `landingOf` answers all three as it stood.

## [4.127.0] - 2026-11-02

### Added

- **`landingOf(graph, options)`: the landing profile** (schema-dist `profiles/landing.md`, serial 103). A world's first picture at a door, read from the graph `worldGraph` answers for the visitor, so it holds only what that reader may see. The answer is `{ mode, size, clusters, unclustered, gaps }`, all five keys always present: `mode` is `gaps` when the graph has fewer nodes than `size` (default 24), else `graph`; `clusters` are the most-linked Characters (at most `heads`, default 5), each with the nodes within `hops` steps of it (default 1), a node joining its nearest head; `unclustered` is every node no head reaches; `gaps` are the orphans, the near-orphans, a Character whose `location` names no Location in the graph (`no_place`) and a Location no Character's `location` names (`nobody_here`). Counted in integers, ids in code point order, so the same graph and options give the same bytes. An unknown option, or one that is not a whole number of 1 or more, is refused by name. The fixture `profiles/landing.fixture.json` (30 cases) is the test. Types: `OwLanding`, `OwLandingCluster`, `OwLandingMember`, `OwLandingGap`, `OwLandingGapKind`, `OwLandingMode`, `OwLandingOptions`.
- **`LocationV2.vehicle`**, from canonical 00.34.00: a single link to the Object a place is the inside of (a ship, a train, a walking city), for a place that moves with the thing; a place inside another place still uses `parent_location`. It is in `FIELD_SCHEMA`, `SINGLE_LINK_FIELDS`, the Location's Setting section (after `parent_location`) and `SCHEMA.md`.

### Changed

- **Schema repinned to schema-dist `v0.34.0-dist.103`** (from dist.102), canonical **00.34.00**, so `ONLYWORLDS_VERSION` is now `'00.34.00'`. Serial 103 adds `vehicle` to Location, the landing profile, the lens profile graph section's degree and out-degree with the lens fixture's `degree` cases (196 cases in all; `degreeOf` and `outDegreeOf` answer the five new ones as they stood), and seven readings in the record profile (its fixture from 32 cases to 40).
- **`recordsOf` reads a run or a story as proposed exactly when `proposedMarkOf` does.** An empty mark (`{}`, `""` or `[]`) is settled, so a run or story carrying one is now read; before, any value but null left it out.
- **`recordsOf` never reads an Event or a Narrative whose `id` is not a string**: no entry without an id, and no error. Before, a run with a numeric id was returned with that number as its id. The record profile's other new cases (`played_at`'s upper-case `T` and `Z` and ASCII digits, a name that is not a string, ties by code point) pass as the reader stood.
- **`TOOLS` repinned at the tools list's `f10afdc`**: Tactical Tangle is a listed row (`tangle`). It has no open door, so `openersFor` offers it nowhere, and a record whose `tool` is `tangle` finds its row by id.
- **A reading builds its reverse link index only when a lens hop asks for it.** `worldGraph` without a lens, and every other reading that walks no hop, no longer pays for it; no answer changes. On a 20,573-element world, `worldGraph` for the owner went from a median 434 ms to 324 ms, both builds interleaved in one process.

## [4.126.0] - 2026-11-01

### Added

- **`openersFor(tools, kind, address, surface, { element })`: no row for a tool that cannot open the element.** The tools list's `open` now says what a tool's element door does not open, `element_skips`, in the graph reader's words: `room`, `hidden`, `proposed`, `map_space` (a Map, Pin or Marker; a Zone is content) and `reading_aid`. Given the element as served, `openersFor` leaves out a row whose door skips a mark the element carries, each mark read by the readers `worldGraph` uses (`isRoomElement`, the hidden mark, `handsOnAsProposed`, the type, the reading aids), so the menu and the graph give one answer; a test holds the two equal on every element of the lens fixture's worlds. Without `element` every row is there, as before. A world's menu takes no element. Refused by name: an unknown options key, an element for a world's menu or naming another id than the address, a skip word outside the list's, and skips on a row with no element door. The shared openers fixture gains 25 cases (90 in all), the same bytes as the Python package's.
- **`mountWaymark` passes its `element` through**, so the Waymark's Open with rows follow the same rule with no change on the page.
- **`OwOpenersOptions`, `OwElementMark`**, and `OwToolOpen.element_skips`.

### Changed

- **`TOOLS` repinned** at the tools list's 6da4d55: each row carries `element_skips` (Little Lens skips room, hidden, proposed and map space; Atlas and Lantern none until their doors are walked).

## [4.125.0] - 2026-11-01

### Added

- **`createWorldLink(worldId, { landsOn })` and `lands_on` on every link**: where a person link opens. `site` (the default) is onlyworlds.com's /join page; `dashboard` is the Dashboard's /join page, for someone invited to work in the Dashboard. Either page takes the same code; `dashboard` on an agent or player link is refused by the server. `OwWorldLink.lands_on` (and so `OwCreatedWorldLink`'s) is always present, `site` on an agent or player link.
- **`OwWorldLens.skipped`**: with `resolve` and `readAs`, a lens the reader read as cannot see (deleted or hidden from it) is not read: `skipped` is `not_found` and `reading` is null, so `reading` is now typed `OwWorldLensReading | null`.

## [4.124.2] - 2026-11-01

### Fixed

- **`recordsOf` orders tied records and stories by code point**, as the record profile says. It compared ids with JavaScript's `<`, which is UTF-16 order and differs from code point order for characters above U+FFFF (an id holding U+1F600 sorted before one holding U+FF00). Ids in ASCII, which every fixture case uses, order as before.

## [4.124.1] - 2026-11-01

### Changed

- **`recordsOf` reads a world in one pass.** It finds the Character's stories by each Event they name once, then looks each record's stories up, where it scanned every element again for each record: on a world of 5,000 elements with 200 records, about 7 ms a call down to about 1 ms. Every answer is the same as 4.124.0's (compared on 20,000 random worlds, including Narratives that name an Event twice and `events` lists holding other values), and each record's stories are its own objects.

## [4.124.0] - 2026-11-01

### Added

- **`recordsOf(characterId, elements)`, `recordMarkOf(element)` and `RECORD_FIELD`: the record profile** (schema-dist `profiles/record.md`, serial 102). A game's run is kept in the world its Characters live in, as an Event carrying the mark `x_record`: `tool` and `played_at` required; `version`, `seed`, `outcome` and `seats` optional. `recordsOf` reads one Character's records from the elements as the reader is served them, newest first, each with that Character's stories of the run (a Narrative naming them as `protagonist`, `narrator` or both). Who took part is the Event's `characters` alone. A run or a story still proposed is not read. `played_at` must be a real calendar instant (checked part by part, never by `Date.parse`, which rolls February 30 into March), and records order by the instant to the millisecond. The fixture `profiles/record.fixture.json` (32 cases) is the test; the Python package's `records_of` gives the same answers.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.102`** (from dist.101; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`). Serial 102 adds the record profile; no schema file moved.

## [4.123.5] - 2026-11-01

### Changed

- **`TOOLS` carries Little Lens.** The tools list is repinned at `a1573ac` (from `86208c8`): Little Lens, a world as a web of its elements and links, read only, is a listed row, so `openersFor` offers it in the Open with menu for a world and for an element. No type or function changed.

## [4.123.4] - 2026-10-31

### Fixed

- **The Waymark closes when focus comes back to the page somewhere else.** Tab off the last row with nothing after it on the page takes focus into the browser's toolbar; the fan-out stays open then, as it does for any window that loses focus. When focus came back into the page on another control (measured in Chromium and WebKit), the fan-out stayed open over the page with focus outside it. Focus arriving anywhere outside the fan-out now closes it, and stays where it arrived; coming back to a row keeps it open.
- **Every row of the Waymark is reached by Tab in Safari.** WebKit leaves a link out of the Tab order unless it carries a `tabindex`, so Tab skipped the rows that are links (a tool that opens on the web) between the rows that are buttons. Link rows now carry `tabindex="0"`; Chromium and Firefox are unchanged. Read in Chromium, Firefox and WebKit at 390 and 1440 px wide.

## [4.123.3] - 2026-10-31

### Fixed

- **A value in a request path that is not one segment is refused before anything is sent.** 4.122.1 escaped every path value, but the API decodes an escaped slash before it routes: `get('character', '<id>%2Fhidden')` and an id carrying `/` still reached another route (`/character/<id>/hidden`). Every type, id, link field and account-route id (world, seat, link, member, key, token, file, proposal) is now checked first: a type is a lower-case word, every other value letters, digits, `_`, `.` and `-`, not starting with a dot or a dash. Anything else is a `TypeError` naming the value, and nothing is sent; what passes is still escaped. Every id the API serves passes. A test reads every request path in the client's source and fails on one that does not go through the check.

## [4.123.2] - 2026-10-31

### Fixed

- **`openersFor` refuses a link that opens no app.** A tools list row whose `open` template uses `javascript:`, `data:`, `vbscript:`, `file:`, `blob:` or `about:` (in any case), or does not begin with its scheme, is a `TypeError` naming the row, where it was drawn as a row a press would run. The tools list's own check refuses these too; this holds the reader to it for a list that skipped the check (the `tools` option, a served copy). Four cases in the shared openers fixture (61).

## [4.123.1] - 2026-10-31

### Changed

- **The Waymark's mark is one step smaller**: its globe is `max(16px, 0.6em)`, where 4.123.0 drew `0.7em`, a little under the name's capitals. The 16 px floor reaches a name under 26.7 px. Its 44 px tap area is unchanged; a test now holds both sizes in the shipped stylesheet.

## [4.123.0] - 2026-10-31

### Added

- **`tool: 'onlyworlds'` is the site itself.** `openersFor` (and `mountWaymark`'s `tool`) gives the site's own row "You are here" when the surface names itself `onlyworlds`, before "Needs a connection", as a tool's own row already did; the site passes it, so on onlyworlds.com its own row reads as where the reader is, not as a door. Three cases in the shared openers fixture (57 now).

### Changed

- **The Waymark's web rows open in a new tab** (`target="_blank"`, `rel="noopener"`), so the page the reader came from stays open. A row whose link opens an app on the device (any scheme but `http:` and `https:`) is handed to the device as before.
- **The surface's own row is drawn grey**, as where the reader already is (its own class, `ow-waymark__row--here`, beside the cannot-open grey). It stays a button that closes the fan-out.
- **The mark is smaller**: its globe is `0.7em`, as tall as the name's capitals and centred on them, never under 16 px (`max(16px, 0.7em)`), where it was `1em`. Its 44 px tap area is unchanged.
- **The schema pin moves to schema-dist serial 101** (`v0.33.0-dist.101`): a sentence on the strand page (a surface that only reads may draw the filled slots alone); no schema file moved, the strand fixture unchanged.

## [4.122.1] - 2026-10-31

### Fixed

- **Every value a call puts in a request path is sent as one escaped segment.** `get`, `upsert`, `patch`, `delete`, `editLinks`, `adopt`, `hide`, `unhide`, `draught`, `list` and `create` put the element type, id, link field or Character id into the path as given, so an id carrying a `/`, `?` or `#` asked a different route (`get('character', 'abc/hidden')` asked `GET /character/abc/hidden/`). They now escape each one, as the file, review and proposal routes already escaped the id; the type is escaped on those routes too. On a real id (the API declares every element id a UUID) nothing on the wire changes. A test reads every request path in the client's source and fails on one that interpolates a value unescaped.

## [4.122.0] - 2026-10-31

### Added

- **`listAccountTokens()` and `revokeAccountToken(tokenId, opts?)`**: the account's tokens (`GET /account/tokens`, each by name and last four, with `last_used_at`, `revoked`, `expires_at`, `keys_minted` and `audience`; typed `OwAccountToken`), and a revoke by id (`DELETE /account/tokens/{tokenId}`), this client's own token included, so a tool done with a sign-in can end it by the `tokenId` the sign-in answered. An id that is not one of the account's tokens is a 404 (`err.isNotFound`); `signal` and `keepalive` go to fetch as `revokeWorldKey`'s do. Account token only; a world key is a `TypeError` before sending.

## [4.121.1] - 2026-10-31

### Fixed

- **`draught` reads with `world` set, as `list`, `get` and `getWorld` do.** The API serves the draught to an account token that names the world (the account's own access there) and to a keyless reader of a world open to the public; the client refused both before sending. It now sends `world=<id>` with the Bearer, or with no credential.

## [4.121.0] - 2026-10-31

### Added

- **`reading_aids.strand` on `GET /me` and an agent's join answer** (schema-dist serial 100, the strand profile's rule 2). The server's front door serves the world's strand fourth in the reading aids, after the Charter, the Guide and the Domains: `strandOf`'s six slots as that key reads the world, every slot null when the world has no strand or its story is out of the key's view. `OwMe.reading_aids` and `OwAgentJoined.reading_aids` are typed `OwServedReadingAids`, `OwReadingAids` plus `strand: OwStrand`; `charterOf` still answers the three, and `strandOf(world, reader)` reads the same `strand` from a world snapshot.

### Changed

- **The schema pin moves to schema-dist serial 100** (`v0.33.0-dist.100`). No schema file moved; the strand fixture is unchanged at 26 cases.
- **`mintWorldKey`'s `name` follows the server's rule**: trimmed, at most 80 characters (a longer one is a 422), `null` or blank for a key with no name, the same rule as `createAccountWorld`'s `key_name`. The option now takes `null`; the doc said 255, the limit the server held before.

## [4.120.0] - 2026-10-31

### Changed

- **A strand begins when its story is chosen** (schema-dist serial 99). `x_strand` needs only `narrative`: `event` and `location` may each be `null` or absent, read as unset, so a world whose story is chosen before its happening and place reads as a strand begun, the story, hero and now filled and the other slots empty. A place named with no event is an empty place. The value is still no mark when `narrative` is missing or not a non-empty string, or when `event` or `location` is anything but a non-empty string, `null` or absent (an empty string, a number, an object), so a broken writer never shows as a half-built strand. `strandOf` reads every case of the serial's 26-case fixture.
- **The schema pin moves to schema-dist serial 99** (`v0.33.0-dist.99`). No schema file moved.

### Fixed

- **No `X-OW-Agent` on hide, unhide, `setMyCharacter` and `mintWorldKey`.** An `agent: true` client sent the header on these four, where the API document declares none and the server reads none. It now sends it only where the document lists it: the element writes, the links route, `bulk`, `adopt` and the file ticket.

## [4.119.0] - 2026-10-30

### Added

- **`strandOf(world, reader)`, the strand profile's reader** (schema-dist serial 98, `profiles/strand.md`). A strand is a world in miniature: one story, one of its happenings, where that happened, the story's hero and where the hero is now, read off four links the standard already has. The World's mark `x_strand` (exported as `STRAND_FIELD`) is an object of three ids, `{narrative, event, location}`; any other shape is no mark. `strandOf` answers `{narrative, event, location, character, now, same}` as `reader` sees the world, each filled slot `{id, name}` and an empty one `null`: `narrative` is the marked Narrative; `event` the marked Event when it is in the story's `events`; `location` the marked Location when it is in that event's `locations`; `character` the story's `protagonist`; `now` the hero's `location`; `same` true when `now` and `location` are one place (compared by id), false when two, else `null`. A slot holds only its own kind, no list order is read, and no slot is filled from another. The world and the reader are `resolveLens`'s (`OwStrandWorld`, `OwLensReader`), so every slot is read through that reader's view and the bodies it is served: a story the reader knows only as a stub fills its own slot and nothing past it, and a public reader reads nothing of a world that is not open. Types `OwStrand`, `OwStrandSlot`. All 17 of the profile's fixture cases are the test.

### Changed

- **The schema pin moves to schema-dist serial 98** (`v0.33.0-dist.98`), which adds the strand profile and its fixture. No schema file moved: the generated output changes only its provenance lines.

## [4.118.0] - 2026-10-30

### Added

- **`openersFor` takes `online` on the surface.** With `online: false`, every row whose href is a web address (its scheme `http:` or `https:`, read from the row's own filled href) says "Needs a connection", the site's own `onlyworlds` row included, which had no word before. The words in order, the first that holds: "You are here" for the surface's own tool, then "Needs a connection", then the account, browser and phone words, then "Opens the world"; so offline, a row that needed a sign-in says the connection. A row whose link opens an app on the device (any other scheme) keeps its own word, and every row keeps its href. `online` defaults to true, which gives the rows as before; anything but `true` or `false` is a TypeError naming it. `OwOpenerState` gains the word. The shared fixture gains nine cases (54; the same bytes as the Python package's).
- **The Waymark draws the offline row.** At each open it reads `navigator.onLine` (no navigator reads as online) and draws the rows `openersFor` gives for it. Offline, a row that says "Needs a connection" is grey (`ow-waymark__row--cannot`, no new style) and is a link with no href and `aria-disabled="true"`, still a menu item in the arrow and Tab order; a click, Enter or Space on it does nothing, and the fan-out stays open. While the fan-out is open it listens to the window's `online` and `offline` events and redraws the rows in place: focus on a row stays on that row, and nothing else moves. The listeners go when it closes. Copy link is unchanged. No new option.

### Fixed

- **The Waymark's sheet and its toast clear a phone's safe area.** On a page with `viewport-fit=cover`, an iPhone's home indicator covered the lower part of the sheet's last row (Copy link) and the "Link copied" toast. The sheet's bottom padding is now `calc(18px + env(safe-area-inset-bottom, 0px))` and the toast sits at `calc(24px + env(safe-area-inset-bottom, 0px))`, at 480 px and below and in the sheet a narrow box takes alike. On a page without `viewport-fit=cover` the inset is 0 and nothing moves.

## [4.117.2] - 2026-10-30

### Fixed

- **The Waymark opens as the sheet when neither side fits.** Wider than 480 px, a fan-out whose start would cross the right edge of the box that clips it and whose end would cross its left edge (a mark in the middle of a narrow window, or of a narrow pane) took the side that crossed less and still left the box: in a 481 px window, a mark at 196 to 235 px opened its 300 px pop from 187 to 487, 6 px past the edge. The same holds for below and above. Now the open puts `ow-waymark--sheet` on the wrapper and the stylesheet draws the sheet from the bottom, the layout it already draws at 480 px and below (rows at least 44 px, the page behind dimmed), and no side class is set. A side is taken only where it fits, so `--end` and `--up` mean the pop lies inside the box. "Link copied", shown after the fan-out closes, keeps the sheet's place until it hides. The sheet's rules under the class are the media block's, declaration for declaration, held by a test. No node carries a style attribute.

## [4.117.1] - 2026-10-30

### Changed

- **The schema pin moves to schema-dist serial 97** (`v0.33.0-dist.97`), which states in the address profile that a writer's empty string is never absent and cases it four times, once per part. `elementAddress` already answered that way, so no code changes: given `""` for the world, the type, the id or the lens it throws `OwAddressError` with that part's own reason (`bad_world`, `unknown_type`, `bad_id`, `bad_lens`); only `null` or a missing key counts as absent.

## [4.117.0] - 2026-10-30

### Changed

- **The Waymark's Escape stops at the component.** Every Escape the fan-out handles (in the fan-out, on the mark or the "Open with" entry while it is open, and in the toast after a failed copy) calls `stopPropagation()` beside `preventDefault()`, so a page's own Escape listener (one on `document` that leaves the page, say) does not also run. An Escape while the fan-out is closed reaches the page as before.
- **The fan-out picks its side when it opens.** At each open it measures itself against the box that clips it on each axis: the nearest ancestor of the name whose `overflow` on that axis is not `visible`, within the window, else the window. When the fan-out at the name's start would cross that box's right edge it opens at the name's end (`ow-waymark__pop--end`), and when below the name would cross its bottom it opens above (`ow-waymark__pop--up`), each only where that side crosses less. The toast shares the anchor and takes the same side (`ow-waymark__toast--end`, `ow-waymark__toast--up`); after a failed copy with the fan-out above the name, the toast sits below it. The fan-out's classes are removed when it closes, and the toast's when it hides. Where the fan-out is a sheet from the bottom, no side is chosen. The rules are in `waymark.css`, with no new colour, and still no node carries a style attribute.
- **The sheet from the bottom starts at 480 px wide and below** (it was 390 px), so every portrait phone, which runs to about 430 px, gets the sheet with its rows at least 44 px tall rather than the popover; a desktop window 480 px wide or narrower gets it too, by width alone.
- **The page's own row leads nowhere.** The row `openersFor` gives "You are here" (the `tool` option's own) is a button with `aria-current="page"` and no link, in its place in the arrow order and with the same look; pressing it closes the fan-out and returns focus to what opened it. Every other row is a link as before.

## [4.116.1] - 2026-10-30

### Changed

- **The schema pin moves to schema-dist serial 96** (`v0.33.0-dist.96`), which states how the lens profile's graph reads a guest's own hidden creation and cases it twice. Both cases pass as `worldGraph` already reads them, so no reader changes: with no lens the creation is not in the guest's graph, with no count and no counted cut edge, as for any hidden element below the owner; in a lens's graph that keeps it, it is a node marked `hidden`.

## [4.116.0] - 2026-10-30

### Changed

- **`members()` works on an account token.** On a client holding an `ow_a_` token with `world` set (`new OwV2Client({ apiKey, world })`), it sends `GET /members/?world=<id>` with the Bearer token and no PIN, and reads the roster with the token's grant in that world: the owner's token as the owner, a member's as its own member key. A world where the token has no grant answers 404. Without `world` set it is a TypeError before anything is sent, naming the option; before, every account token was refused. A world key's call is unchanged (no `world`, no PIN on the read), and a client with no key is still refused before sending: the roster has no public reader.

## [4.115.0] - 2026-10-30

### Added

- **`dragField(a, b)`**: the link a drag between an element of type `a` and one of type `b` writes, in either order, from the schema distribution's new `pairs.json` (a drawing aid like the colour groups, not part of the standard), baked into the package at this release. It answers `{ on, field, holds }`: `on` the type that carries the link field `field`, and `holds` true when the drop puts one element inside the other (one square under the other), false when it only draws a line. Null for the same type twice, a pair the table leaves out (113 of the 231 pairs of two types are in it), or anything that is not one of the 22 type slugs as written; a pair answered null offers no drag. Its answer's type is `OwDragField`.
- **`readMarkOf(relations, characterId, members, { keyless })`**: an optional fourth argument, `keyless` as `isToEveryone` takes it. With `{ keyless: true }`, for bodies read with no credential, no read mark counts and the answer is null: the public reader is served no `created_by` or `changed_by`, so a mark there carries no hand to check. Without it nothing changes, and an unknown key in it is a TypeError, as in every options object.

### Changed

- **The lens, message and charter readers follow schema-dist serial 95** (`v0.33.0-dist.95`), whose five new cases replay in `resolveLens`, `readMarkOf` and `charterOf`. One reading changes for callers of `resolveLens` and `worldGraph`:
  - **Hidden beats `known_of`.** A hidden element a guest's `known_of` names, and that the guest did not make, is not in the guest's view at all: no stub, no row and no count, and a link to it in a body the guest is served is left out as for any element the guest cannot see. A guest's own hidden creations, listed in `whole`, stay in its view whole. Before, such an element was served to the guest as a known-of stub.
- The serial's other cases replay unchanged: a guest's `full` row of its own hidden creation carries `hidden: true`, an owner's `full` row of a hidden Message carries it as any hidden element's row does, and a skill id a Charter names only in uppercase hex is kept, in lowercase.

## [4.114.0] - 2026-10-30

### Changed

- **The lens readers and `charterOf` follow schema-dist serial 94** (`v0.33.0-dist.94`), whose twenty-four new cases replay in `resolveLens`, `worldGraph`, `charterOf` and `typeWord`. Five readings change for callers:
  - **An anchor the reader cannot see is counted before anything else, for the owner alone.** An anchor that names no element, an element of another type than its field's, or a hidden umbrella a child lens points back at (the lens's own id included) is counted as `anchor_not_visible` the first time it is met, ahead of any reason a hop or a child lens gives the same element, and each element is counted once. Any other reader reads the lens as if that anchor were not there, so when a child lens cuts the same element by `types` or the window, the count is under the child's reason, and a graph edge to it is cut under that reason too (`outside_lens` for an element the reader sees that no path kept).
  - **An empty string, or one of White_Space alone, in an anchor list is no anchor.** A lens whose anchor lists hold only such strings is a filter over the reader's view by its `types`, and nothing is counted for the strings; before, a string of White_Space alone was taken for an id that named nothing, so the lens kept nothing (an empty string was already no anchor).
  - **A note goes with its anchor.** A note captions a kept row only for an anchor the reader can see. A note on one it cannot see captions no row, even when another path keeps the element, and is not counted in `notesIgnored`.
  - **A `full` row is the body as served.** A row of an element under the hidden mark (the world's `hidden` list or the element's own `hidden`) carries `hidden: true`, as the API serves it: the owner's row of a hidden element, and a guest's row of a hidden element of its own. No other body carries a `hidden` key, so a stored `hidden: false` is dropped. A `name` or `first_line` row never carries it.
  - **A proposed element is in no Domain's hubs.** `charterOf` and `domainsOf` leave an element written as proposed out of a Domain's `hubs` for every reader, the owner included, as they already left it out of the Charter, the Guide, the Domains and `skill`.
- The serial's other cases (a public reader's served list, a single link stored empty, an id one lens anchors under two fields met once under the first, a member reading the Charter whole from a stub, a skill id compared whatever its case, and the names map's six) replay unchanged.
- **The waymark entry no longer loads the world-file and zip code.** `@onlyworlds/sdk/waymark` reached `readWorldFile`'s module, and with it fflate, through the case fold the room and names readers use; the fold now lives in its own module, so the chunk the entry loads imports no fflate (101 KB to 58 KB). `simpleCaseFold` is exported from the package root as before.

## [4.113.0] - 2026-10-30

### Added

- **`@onlyworlds/sdk/waymark`**, with its stylesheet at **`@onlyworlds/sdk/waymark.css`**: `mountWaymark(target, options)` draws the OnlyWorlds mark beside a world's or an element's name and the fan-out it opens (the name line, the Open with rows, the lenses the page offers, Copy link), and returns a disposer that removes every node, listener and timer it added. Every word is the core's: the rows and their state words from `openersFor`, a member's "Last shaped in Atlas, 12 Oct" from `doorsOf` and `doorWhere`, the copied link from `elementAddress` (the site's address with the world's id; the toast says "Link copied"). The public face shows the name and type, only the rows that need nothing first, and Copy link. Options are refused by name when unknown, before anything is drawn. No node carries a `style` attribute, so it runs under `style-src 'self'`; every colour in the stylesheet is one of the Waymark's two grounds (`dark`, `paper`). The mark is a button and the fan-out a menu, keyboard first (Tab through the rows, arrows, Home, End, Escape back to the mark; focus moving out of it closes it and stays where it went, the end of the page included, while the window losing focus leaves it open); at 390 px wide and below it is a sheet from the bottom with rows at least 44 px tall, and the mark's tap area is at least 44 by 44 px at every width. `entry: 'mark' | 'menu' | 'both'` picks the way in: the mark beside the name, an "Open with" entry (`dispose.entry`) for the page's own "..." menu, or both; Escape returns focus to the one that opened it, and `returnFocus` (refused with `'mark'`) names the page's own element, its "..." button, to take focus back from a fan-out the entry opened. A failed copy (no clipboard, or the write refused) keeps the fan-out open, and the toast says "Could not copy the link." over the address in a read-only line to copy by hand, until the fan-out closes. The core (`.`) does not import it and stays free of the DOM.
- **`npm run demo`**: builds the package and serves `demo/waymark.html`, one public element on a plain page with the fan-out beside its name (`?entry=` with `mark`, `menu` or `both`, `?reader=`, `?ground=`, `?signedIn=`, `?current=` for the page's own tool). Not in the package.

### Changed

- **`sideEffects`** in `package.json` is `["*.css"]` (was `false`), so a bundler keeps an import of `waymark.css`; every JavaScript file is still free of side effects.
- **The package has two entries.** `dist/index.js` and `dist/waymark.js` share one chunk of code, and each entry's declarations stand alone in its own `.d.ts`: `dist/index.d.ts` still holds every declaration of the core.

## [4.112.0] - 2026-10-30

### Changed

- **The lens readers follow schema-dist serial 93** (`v0.33.0-dist.93`), whose nineteen new cases replay in `resolveLens` and `worldGraph`. Four readings change for every caller:
  - **A link reaches only an element of its field's target type.** An id naming an element of another type reaches nothing (a data fault, not a hop), draws no edge and takes no place in a reader's served list. A generic pair (a Pin's `element_type` and `element_id`) links only when its type key is exactly one of the 22 slugs as stored, nothing trimmed or folded, and in a graph it is placement, never an edge; the Pin's `map` link is the edge.
  - **An anchor the reader cannot see is counted.** An anchor id that names no element of the world, or an element of another type than its field's, is now counted for the owner as `anchor_not_visible`; it was skipped silently.
  - **A known-of stub keeps its base and public fields, every other field unset.** The stub is made from the body the reader is served: `change_seq` joins the base fields, a public link (a Character's `species`) is kept as trimmed for that reader, every other field of the type it holds is at its unset value (`''`, `null` or `[]`; the who and door fields `null`), and no extension key is kept.
  - **A graph node's name is the stored value**, `null` when absent, and an edge's `index` is the target's place in the list as served, which keeps a proposed id the reader's rung sees.
- **`draughtText` names the public reader.** The API reads a public draught (keyless, or an account with no access in the world) as the public reader in either mode, and a public `voice` packet's text said "Read as the Character's own view." It now says "Read as the public reader." whenever the packet's `reader` is `public`; every other packet, and one without `reader`, reads by `mode` as before. The shared draughtText fixture gains the case (`public-reader`, 51 cases).

### Added

- **`reader` on `OwDraught`**: the rung the packet was built through (`public`, `owner`, `co_builder`, `contributor`, `guest`, `seat` or `player`), which the API serves beside `mode` on every draught since 2026-10-30, kept under `compact`; `mode` stays what was asked.

## [4.111.0] - 2026-10-30

### Changed

- **A Zone is a node in `worldGraph` by default.** schema-dist serial 92 (`v0.33.0-dist.92`) rules that a Zone is not map space: by its definition it is content that gains spatial presence through linked Markers, so the Markers are the geometry and the Zone is an element like any other, in a public reader's graph too. Without a lens, Zones are now nodes and their links edges; Maps, Pins and Markers stay out until `mapSpace` brings them back, and the `map_space` count no longer includes Zones. The fixture's eight graph cases over the shared world replay as the serial gives them. A graph read through a lens is unchanged: its nodes are still exactly what the lens kept.

## [4.110.0] - 2026-10-30

### Changed

- **`openersFor` checks the whole address.** It handed the address writer only the world, type and id, in the site's form, so a malformed `lens` or `moment`, or a `form` that is neither `human` nor `text`, still gave rows. The whole address now goes to `elementAddress` in its own form (the site's when it has none), so it refuses with the writer's own `OwAddressError`, `bad_lens`, `bad_moment` or `bad_form`, as it already did for the world, type and id; an address without a world still refuses `no_world`, the text form inside a world included. The rows are unchanged: a lens and a moment still ride on no href. The shared fixture gains four cases (45; the same bytes as the Python package's): the three refusals, and a well-formed lens and moment giving exactly the rows of the same address without them.
## [4.109.0] - 2026-10-29

### Changed

- **`writeWorldFile` leaves the author fields out of every element file by default.** `created_by`, `changed_by`, `changed_via`, `changed_client` and `doors` record which member and which tool wrote each element (a membership id, a door), which means nothing to someone the world is handed to. Each element file under `elements/<type>/` or `spatial/<type>/` holding any of the five is now written without them, in the folder's own form (two-space indent, a trailing newline, its other keys in their order); `created_at` and `updated_at` stay. A file holding none of them, or that is not a JSON object, travels byte for byte, and `world.json`, records, media and every other file are untouched; an `x_*` value that holds one of the names is the extension's and stays. A caller archiving their own world passes `{ includeAuthorFields: true }`, which writes the same bytes as 4.108.1.

### Added

- **`includeAuthorFields`** on `writeWorldFile`, refused by name when it is not a boolean, as `includePrivateRecords` and `includeHidden` are; and **`authorFieldsLeftOut`** in its `report`, the element files written without their author fields (0 when the option is true). A shared fixture of five cases (`test/fixtures/author-fields.fixture.json`, the same bytes as the Python package's) holds both writers to the same entries.

## [4.108.1] - 2026-10-29

### Fixed

- **A list filter with an empty value is sent.** `list` and `listAll` sent nothing for a key under `filter` whose value was `''`, so `filter: { characters: '' }` or `filter: { supertype: '' }` listed every element. On keel an empty value is a filter of its own: `supertype=` and `subtype=` list the elements with none, `characters=` the Messages addressed to everyone, and a single link's (`parent_location=`, since every single link became a list filter) the elements linking to nothing. Each key under `filter` is now sent as given, `''` included; an empty `name__icontains` still matches every name, and outside `filter` an empty value is still not sent. The `filter` doc names the single-link filters.

## [4.108.0] - 2026-10-29

### Added

- **`doorWhere(door)`**: where one entry of `doorsOf` wrote the element, as the where-phrase a "Last shaped" line shows, and nothing else (no reader, no time: "by you" and when stay the caller's). It pairs with `doorsOf`: pass it an entry as `doorsOf` gives it, its tools-list match already made. The words are the ones the Open with menu will use:
  - a listed tool (`tool` not null): `in <tool name>`, such as `in Atlas`; this rule comes first;
  - `site`: `on onlyworlds.com`;
  - an agent's door (`isAgentDoor`: `seat`, `mcp`, `declared`): `with an AI`;
  - `server`: `by OnlyWorlds`;
  - anything else (`sync`, `api`, `v1`, a client the tools list does not hold, such as `sdk`): `in code`.

  An entry that is not an object, a `door` that is not a string, or a `tool` that is neither null nor an object with a string `name` is a TypeError. The shared fixture gives every case a `where` list, one phrase per expected entry, and a case with every rule's word (27 cases); the Python package's `door_where` answers it phrase for phrase.

## [4.107.1] - 2026-10-29

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.91`** (from dist.90; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`). Serial 91, no change to what the package reads or writes: the dist's folder checker (`walk/lint_folder.py`) moves to folder format 0.3.21 and takes `doors` on an element file as a server-managed key beside `changed_client`, and its README says 0.3.21. No code changed.

## [4.107.0] - 2026-10-29

### Added

- **`doorsOf(element, tools = TOOLS)`**: which tools wrote an element, newest first, from its `doors` field, each `{ door, at, tool, last, from }` (`OwDoor`). `door` is the key (a tool's client name, or a door word such as `site` or `mcp`), `at` its time exactly as served, `tool` the first `tools` row whose `client` is the door as `{ id, name }` (else null), `from` is `doors`. Times are compared as instants at their full precision, offsets and microseconds included, never as strings and never through `Date`; entries at the same instant go by key, by Unicode code point. A key that is empty, or a value that is not a time (`YYYY-MM-DDTHH:MM:SS`, an optional fraction, then `Z` or `±HH:MM`, with a real date and clock), is skipped. `last` is true on the first entry at the same instant as `updated_at`; when none is, the last write came through no door the field records (a restore or a scrub). An element without `doors`, or with no valid entry in it, gives one entry from its last write (`changed_client`, else `changed_via`, at `updated_at`, `from: 'last-write'`), or `[]` when it has neither door or no valid `updated_at`, as a public reader's element does. Data only, no words: a "Last shaped in Atlas" line reads the first entry. An element that is not an object, or `tools` that is not an array, is a TypeError. The Python package's `doors_of` answers the same shared fixture (26 cases) entry for entry.

## [4.106.0] - 2026-10-29

### Added

- **`doors` on every element type**: each tool that wrote the element, with the time of its last write there, as the API serves it to a world's members since 2026-10-29. One key per tool (the name it sent in `X-OW-Client`, else the door word of that write, such as `site` or `mcp`), each value the `updated_at` that write left; at most 16 keys. Optional: absent for the public reader, on a known-of stub, in the change feed's bodies, in a world file, and on an element not written since the field arrived. Read-only; the server ignores it in a write.

### Changed

- The doc comments on `changed_by`, `changed_via` and `changed_client` say they are served to a world's members only and absent for the public reader, as the API serves them since the same day.
- The draught text fixture gains a `doors` case: the door history never prints as a field line.

## [4.105.0] - 2026-10-29

### Added

- **`openersFor(tools, kind, address, surface)`**: the rows of an "Open with" menu for a world (`kind: 'world'`) or one element of it (`'element'`), in order, each `{ id, name, href, state }`. First the site's own row (`onlyworlds.com`, the world's or the element's page on www.onlyworlds.com, never a word), then one row per tools list row, in the list's order, that is `listed` and has an `open` link for this kind; a tool with only a world link is offered on an element as opening its world. `surface` is what the page knows, and nothing is guessed: `audience` (`member` or `public`, required; the public sees only rows whose `open.needs` is null), `signedIn` (true, false, or null when the page cannot know), `browser` (default true), `phone` (default false) and `tool`, the page's own client name. `state` is the first that holds: "You are here" (the row whose `client` is `tool`), "Opens in your browser" (needs an account, outside a browser), "Sign in to <name> first" (needs an account, signed out), "Needs the world on this phone" (needs the world on the device, on a phone), "Opens the world" (a world link on an element), else null. An address with no world, or with a slug for it, refuses with `OwAddressError` (`no_world`, `bad_world`); an element's rows from an address with no element, an unknown `kind`, a missing `audience`, and an unknown key on the address or the surface are a TypeError. Pure and DOM-free; the Python package's `openers_for` answers the same shared fixture (41 cases) row for row.
- **`TOOLS`**: the OnlyWorlds tools list (github.com/OnlyWorlds/tools, `tools.json` format 1) as of this release, the keys `openersFor` reads (`id`, `name`, `url`, `client`, `rung`, `open`), with the types `OwTool`, `OwToolOpen`, `OwToolNeeds`, `OwOpener`, `OwOpenerKind`, `OwOpenerState` and `OwOpenerSurface`. It is generated by `codegen/tools.mjs` from a copy vendored byte for byte at a pinned commit (`codegen/tools-pin.json`, the commit and the file's sha256), and `npm run codegen:check` now also fails when the copy or the generated module is stale. A tool listed after a release is offered from the next one.

## [4.104.3] - 2026-10-29

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.90`** (from dist.89; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`). The calendar fixture gains one refusal, an intercalary day on a calendar with no months at `after_month: 0` (76 cases, 42 refusals), which `readCalendarConfig` has refused since 4.103.0; with that check removed, the case fails. The doc comments on `supertype` and `subtype` now say a classification within the element's type. No code changed.

## [4.104.2] - 2026-10-29

### Fixed

- **`completeSignIn` keeps a sign-in pending when a return carries another state.** It cleared the pending record before checking the state, so any page that opened a native app's custom scheme (`obsidian://onlyworlds-signin?state=anything`) could cancel a sign-in in flight. Now a return whose state does not match leaves the record as it is, and the real return still signs in. Once a return carries the sign-in's own state, the record is cleared whatever follows: a refusal, a cancel on the consent page, or the wrong page.
- **`OwMember.sponsor_member`**, which the server now serves on agent rows of `members()`: who answers for the AI, as a membership id on the same list, `owner`, or null (a seat made from a link for an email address, or a sponsor with no live membership). Person and player rows carry none.

## [4.104.1] - 2026-10-29

### Fixed

- `worldProposals` and `listProposals` say who reads the review queue as the server now answers: the owner's read key (or the write key, with no PIN) reads every row, and a demo key and the keyless public view get a 404. No code changed.

## [4.104.0] - 2026-10-29

### Added

- **Sign in with OnlyWorlds from a native app** (RFC 8252). A tool registered as native lists a loopback return without a port (`http://` and the IPv4 or the IPv6 loopback address with a path) or its own scheme (`obsidian://onlyworlds-signin`). `signInWithOnlyWorlds` now takes, beside an `https:` address, the loopback address with the port the app bound for this sign-in (the same form with a port from 1 to 65535, written plainly), which the server matches against the portless one, and a custom scheme exactly as registered (lower-case, not `http`, `https`, `javascript`, `data` or `file`, something after `://`). It refuses `localhost`, a loopback without its port, and on any form userinfo, a query, a fragment and a dot segment (and an `https:` address with an upper-case host or no path, which it took before), with a TypeError naming the forms it takes: the server would refuse each of them at authorize. Whether the tool is registered as native is the server's to check; the SDK does not read the client list. A native app opens the authorize URL in the system browser through `navigate`, and passes the address its loopback server or scheme handler received to `completeSignIn` as `url`.

### Fixed

- **`completeSignIn` compares the return address exactly**: its scheme, its host with the port, and its path. It compared `URL.origin`, which is `"null"` for every scheme that is not special, so a page at `evil://onlyworlds-signin` would have matched a sign-in begun for `obsidian://onlyworlds-signin` (out of reach until now, since only `https:` could be begun). A trailing slash is still tolerated on `https:`, where a static host may answer `/callback` by sending the browser to `/callback/`; on a loopback or custom-scheme address it is not.
- **`completeSignIn` cleans the address bar only when it read the address from `location`.** With `url` given, the window's history is left alone: a native app's callback address is not the address of the window it runs in.

## [4.103.0] - 2026-10-29

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.89`** (from dist.88; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no type, field or constant moved). The calendar profile's fixture goes from 64 cases to 75 (209 steps, 41 values a reader must refuse) and the message profile's from 85 to 87; every case passes.
- **`readCalendarConfig` refuses more values, as the calendar profile now rules**, and `readCalendarValue`, `worldCalendars` and `resolveCalendar` follow (no calendar: show bare numbers):
  - a `grain` with nothing left after trimming the room profile's White_Space set (`" "`, a tab, U+3000), where 4.102.5 refused only `""`. The trim is White_Space exactly, never JavaScript's `trim()`: a grain of U+FEFF still reads. `validateCalendarConfig` says `Grain is required` for the same values;
  - an intercalary day whose `after_month` names a month the year does not have: past the last month (`after_month: 5` on a year of two months, which 4.102.5 read as a day in no month), below the first (`-1`), or any intercalary day on a calendar with no months. `after_month: 0` (before the first month) still reads, but only on a calendar that has months. With no months, `after_month` names a place between months and there are none, so even `after_month: 0` refuses there: this follows a ruling of the calendar profile that its fixture will carry later (serial 89's fixture refuses only an `after_month` above 0 there). An empty `intercalary` list still reads, and `validateCalendarConfig` already said `Festival days need months` for these values.
- **A `format` or `format_intercalary` that is not a string is ignored** and the default template prints. In 4.102.5 `formatStep` threw a TypeError on one.
- The calendar fixture's new case with a world's elements replays through `worldCalendars`: a calendar is found by the `atlas_calendar` field being present, never by type or supertype. The message fixture's two new cases, a `created_at` with an offset and a fraction of a second read as an instant, and the newest Note listed last, already passed: the message readers read times that way and keep the newest Note wherever it stands.

## [4.102.5] - 2026-10-29

### Fixed

- **`readCalendarConfig` refuses an empty `grain`.** The calendar profile requires `grain` as a string, and an empty string is no grain: the reader took `grain: ""` as a calendar while `validateCalendarConfig` already refused it. It now returns `null` (show bare numbers), as the Python package's reader does from 0.84.3; schema-dist's next serial carries the case.

## [4.102.4] - 2026-10-29

### Fixed

- **`OwMember.name` and `OwMe.name` say what the server serves.** A roster row's `name` is an agent's or a player's name to every reader, and on a person's row the person's username, served only to the owner's keys and co-builders and absent for everyone else. On `me()` it is your agent's or player's name. Only the doc comments changed; the types are the same.

## [4.102.3] - 2026-10-29

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.88`** (from dist.87; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no type, field or constant moved). The lens fixture gains a graph case where one element's `x_review_proposed` is `{}` and another's is `""`: both are kept as settled nodes with no mark. `worldGraph` already read an empty mark this way since 4.102.1, so no code changed. The fixture's 153 cases (39 of them graph cases) pass.

## [4.102.2] - 2026-10-29

### Changed

- **`draughtText` reads the review mark as the review profile's rule 1 does**, through `handsOnAsProposed`, as the Python package's `draught_text` does. In 4.102.1 it still read the key itself and wrote ` · proposed` on any value but absent or null. Now an empty mark (`""`, white space only, `[]`, `{}`) is settled and its line carries no ` · proposed`, while a doubt (`false`, `0`, a non-empty string) still does. The draught fixture's `proposed-odd-values` case now marks only its `false`.

## [4.102.1] - 2026-10-29

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.87`** (from dist.86; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no type, field or constant moved).
- **An empty review mark is settled.** The review profile now reads `x_review_proposed` by presence, as the room and charter profiles read their marks, and for this mark an empty list or an empty object is absent too. Before, `handsOnAsProposed` answered true for any value but absent or null, so `""`, a string of white space only and `[]` were doubts and `{}` was a mark (`proposedMarkOf` gave `{ by: null, expires: null, lapsed: false }`). Now each of the four reads exactly as absent: `proposedMarkOf` gives `null`, `handsOnAsProposed` gives `false`, and every reader built on them follows, so `buildAskContext` sends such an element without the label and no longer lists it in `leftOut.proposed`, a lens or `worldGraph` keeps it as settled, and a Note carrying one counts as the newest own note. White space is the room profile's White_Space set, so a string of U+3000 is empty and a string of U+001C is a doubt. Any other present value is unchanged: `false`, `0`, a non-empty string and `[[]]` are doubts, and an object with any key, `{ x: null }` included, is a mark.
- The lens fixture's new graph case, one element of each of the 22 types with map space on, replays: each node carries its colour word and icon as `presentation.json` gives them. The fixture's 152 cases (38 of them graph cases) pass.

## [4.102.0] - 2026-10-29

### Added

- **The colour groups, generated from the distribution's presentation defaults**: `ElementGroup` (`'blue' | 'green' | 'pink' | 'amber'`), `ELEMENT_GROUPS` (each type's group, from `types.<type>.family`), `GROUP_ORDER` (from `colors.order`) and `GROUP_COLORS` (each group's `{ light, dark }` hex, from `colors.families`), with `groupOf(type)`. The groups are named by their colour: a visual aid for drawing the 22 types, not part of the standard. The hexes are no longer hand-typed in the package; the generator refuses a group outside the order, a pair missing for a group, or a hex that is not `#rrggbb`, and the hexes themselves are unchanged. `elementColor(type, mode)` reads the groups, and an unknown type still throws its TypeError.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.86`** (from dist.85; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no field moved). `presentation.json` names each type's group by its colour word, and two types move: **Construct is pink** (it was with the green types) and **Ability is amber** (it was with the pink types), so `elementColor('construct')` and `elementColor('ability')` now answer those colours.
- **A `worldGraph` node's `family` is the type's colour word**, typed `ElementGroup`, as the lens profile now says: a key for drawing, never a classification or a label. The lens fixture asserts the words, and its 151 cases (37 of them graph cases) pass.
- `SCHEMA.md` heads each type with `colour:` and the colour word.

### Deprecated

- **`ElementFamily`, `ELEMENT_FAMILIES`, `FAMILY_COLORS`, `FAMILY_ORDER` and `familyOf`** — use `ElementGroup`, `ELEMENT_GROUPS`, `GROUP_COLORS`, `GROUP_ORDER` and `groupOf`; the old names leave in 5.0. Until then they keep their old words (`agents`, `world`, `abstract`, `temporal`), so code that types one still builds, and they are derived from the colour groups (blue as `agents`, green as `world`, pink as `abstract`, amber as `temporal`): their membership follows the schema, so `familyOf('construct')` is now `'abstract'` and `familyOf('ability')` `'temporal'`.

## [4.101.1] - 2026-10-28

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.85`** (from dist.84; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no type, field or constant moved). Four generated descriptions follow the standard: `supertype` and `subtype` are a classification within the element's category, and a Title's `grant_date` and `revoke_date` are the title's own dates, a holder's span being a Relation; `OwFrontDoor.charter` now says the Charter is the newest marked Charter Law, as the charter and checks profiles select it; no fixture case changed, and every reader replays as before.

## [4.101.0] - 2026-10-28

### Added

- **`readingAidOf(element)`**: which reading aid an element's type and supertype make it, `'charter'`, `'guide'` or `'domain'` (from `CHARTER_PAIRS`, trimmed and compared without regard to case, the whole word), else `null`. It ignores the mark `x_charter_of`, so a tool can offer the right mark on an unmarked element; whether an element is a reading aid, the pair and the mark, is still `isCharterElement`.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.84`** (from dist.83; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 84 adds four lens cases, a lens reached by a hop served whole to the owner and, to a contributor, a guest and the public reader, without its hidden anchor and every note keyed to a hidden element, and one charter case, a Guide held only as a stub; the lens fixture holds 151 cases (75 resolve, 37 graph), the charter fixture 23, every one passing with no reader change. The room, checks and spine profiles gain the folder format's re-key line, and the spine profile the line that an editor shows `x_spine_` keys read-only; nothing in this package restates either.

## [4.100.2] - 2026-10-28

### Fixed

- **`x_served_trimmed` on `OwMe` and `OwMember`**: `me()` and `members()` answers carry it, typed `'lenses'[]`, when `lenses` was served with a lens left out that this key cannot see. The API has served it since the lens routes; the types now say so, as `OwMemberLenses` already did. Saving the list you were shown keeps that lens where it stands.

## [4.100.1] - 2026-10-28

### Fixed

- **Lens rows below the public rung keep what the API serves about proposed elements, and no row carries a stored `x_served_trimmed`.** A proposed element (`x_review_proposed` anything but absent or null) is still in no reader's view: never a row, never hopped through. But a contributor or a guest that sees one is served the links to it, and a lens's note keyed to it, where `resolveLens` left both out; the public rung still drops them, unmarked. A body that carries `x_served_trimmed` as stored is served without it: the owner's rows lose it, and below the owner the mark names only what this reading trimmed (it was merged into the stored one). Eight more row cases hold these readings, 28 in all, the same file as the Python package's.

## [4.100.0] - 2026-10-28

### Added

- **`charterOf(world, reader)` and `domainsOf(world, reader)`**: the charter profile's reader, the world's three reading aids as one reader sees a world snapshot. `charter` is the newest marked Charter it sees (newest by `created_at` compared as instants, none sorting as the oldest, then the higher id), `{ id, name, rules, skill }`: `rules` its `x_checks_rules` as stored (`[]` when none), `skill` the ids its description names by any `ow://` form, a site address or a bare id, lowercase, each once in the order written, kept when it is an Object of this world the reader sees, the first five of those kept, as the API's `charter_skill` reads it. `guide` is the newest marked Guide the same way, `{ id, name }`. `domains` is every marked Domain the reader sees, `{ id, name, sentence, hubs }`, in the order the Guide's `constructs` names them as the reader is served the Guide (a Domain named twice keeps its first place), then by folded name and id; `sentence` is the description to its first line break, trimmed, and `hubs` the distinct `{ type, id }` its links name that the reader sees, in the schema's field order, never itself, none for a Domain known only as a stub. The reader is a lens reader; the public rung reads nothing of a world that is not `open`. `domainsOf` is the list alone. Every case of the distribution's charter fixture is its own test.
- **`CHARTER_PAIRS`**: the charter profile's three pairs (`law`/`Charter`, `construct`/`Guide`, `construct`/`Domain`), each with the aid it is, generated from the distribution's charter fixture and checked against the page and the lens fixture's pairs.
- **`reading_aids` on `OwMe` and `OwAgentJoined`**: `me()` and an agent's `redeemJoin` answer carry the same packet beside `front_door`, typed `OwReadingAids` (`OwReadingAidsCharter`, `OwReadingAidsGuide`, `OwReadingAidsDomain`, `OwReadingAidsHub`), as the API's document declares it.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.83`** (from dist.82; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 83 adds the charter profile and its fixture, writes the room and charter marks' presence rule, and adds fifteen lens cases; the lens fixture holds 147 cases (71 resolve, 37 graph), the room fixture 32, every one passing.
- **`isRoomElement` reads `x_room_of` by presence**: the mark counts when its value is not null, a string only when something is left after trimming White_Space, any other value (a number, an object) as present, the value never compared. It wanted a non-empty string before, so a number read as no mark and a mark of spaces as one. `isCharterElement` already read `x_charter_of` this way.
- **An umbrella lens's children keep their own budget and mail rule**: each child keeps at most its own `budget` (the rest counted `budget`) and its own mail rule takes its messages out of the child's kept, uncounted, before the union takes the umbrella's mail rule and budget. The rows are made once, from the union, by the umbrella's `show`, and a child's `notes` never reach a row. The union drops an element only by its id, so a sibling lens a child's hop reaches stays kept.
- **Nothing is hopped out of what the fence cuts**: an element cut `after_as_of`, an anchor among them, is not hopped out of. The second hop's `hops_not_served` count leaves out a room element or a reading aid whose pair `types` does not name.
- **Lens rows below the owner come as the API serves that reader.** A link to an element the reader cannot see was already left out, and still is. What moves: `x_served_trimmed` is no longer added for the public rung, and on a Message it names only `characters` and `narrator`, in that order (it named every trimmed link field, `objects` and `locations` too). A Pin aimed at an element the reader cannot see reads `element_type` `""` and `element_id` null (the type stayed), and so does one whose `element_type` is not its element's type; an id of the wrong type for its link field is left out. The owner reading as itself gets the bodies as stored (an id outside its view, a missing or proposed one, was dropped). A public reader has no mail part.

### Fixed

- **4.99.0 handed hidden elements' ids to a reader below the owner, in the notes of a lens kept as an element.** A lens a hop reaches is kept as an element, and its row carried `x_lens.notes` whole, so a contributor, a guest or the public got the ids of hidden anchors and other hidden elements as note keys, with the notes' text. The row now keeps a note only for an anchor it is served or another element the reader sees; for a contributor or a guest, `notes` joins `x_served_trimmed` when an anchor's note went with its anchor. Twenty row cases hold these readings, the same file as the Python package's.

## [4.99.0] - 2026-10-28

### Added

- **`setMyLenses(null)` and `setMemberLenses(world, member, null)`**: `null` puts a lens list back to never chosen, so a seat playing a Character starts with its Titles' lenses again, while an empty list now keeps a seat off them (the API tells the two apart from this release on). On the owner's own list `null` is the empty list. Anything that is neither a list nor `null` is still refused before sending.

## [4.98.0] - 2026-10-28

### Added

- **The reading aids, and `isCharterElement(element)`**: the world's charter (a Law with supertype `Charter`), its guide and its domains (Constructs with supertype `Guide` or `Domain`) are reading aids when they carry the mark `x_charter_of`, the id of the world they belong to. `isCharterElement` is true for one: the pair, trimmed and case-blind as `isRoomElement` matches, AND the mark, present and not null (a string mark only when something is left after trimming). The pair without the mark is lore, a Law like any other. `resolveLens` keeps an aid a hop reaches only when `types` names its pair (`law/charter`, `construct/guide`, `construct/domain`, now legal `types` words), cuts it as `types` otherwise, and never hops on out of it unless the pair is named; an aid the lens names as an anchor is kept and followed like any anchor. `worldGraph` leaves the aids out of an unlensed graph, counted `reading_aid` in `cut` and `edgesCut`, and no flag brings them back; a lens that names the pair keeps them as nodes. The pairs and the mark are generated from the distribution's lens fixture.
- **`changed_within` in `x_lens`**: a whole number of days from 1. What a hop or a filter reaches is cut, counted `stale`, when it last changed longer ago than that many days before the reading's `clock` (an element exactly that many days old is kept); an anchor never is. The time read is `updated_at`, or for a folder element the newer of `server_updated_at` and `local_updated_at`; an element with no readable time is never cut. The cut's order is the fence, `types`, the window, `changed_within`, the budget. Any other value makes the lens unreadable as `changed_within`. `OwLensCutReason` gains `stale`, `OwGraphCutReason` gains `reading_aid`.
- **`OwWorldLens.x_lens.changed_within`**: the lens route's recipe echo carries the key, a whole number of days or null, as the API serves it since serial 82.
- **`outDegreeOf(graph)`**: each node's out-degree in a graph the graph reader answered, the number of distinct nodes its own link fields point at: a target listed in two fields counts once, a link to itself does not count, and a mirror pair counts 1 at each end. Every node is a key, 0 included. Beside `degreeOf` ("most linked"), it says how far an element reaches out. Held to a direct count on every graph case of the lens profile's fixture.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.82`** (from dist.81; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 82 writes the reading aids and `changed_within` into the lens profile, and a lens served only as a stub resolves as not there, which the reader already did; the lens fixture holds 132 cases (58 resolve, 37 graph), every one passing.
- **The `client` option's words name every call that sends `X-OW-Client`**: the element writes, and also `propose`, `acceptProposal` and `reviewNewElement`, which sent it already; the words had named only the element writes.
- **`worldLenses`' words follow the server's wider `read_as`**: a co-builder, or the account that sponsors an agent's or a player's seat, may read a lens as that seat by its membership id, judged by the narrower view. The call already sent `readAs` as given; only the words moved.

### Fixed

- **A lens's `notesIgnored` counts only notes on ids the reader sees.** It counted a note on any id that was not an anchor, so a guest's reading counted notes keyed to elements it cannot see, and to ids in no element, which told it something hidden exists. It now counts a non-anchor id only when the reader's view holds it, as the profile says and the API counts. A shared edge case holds it, the same file as the Python package's.

## [4.97.1] - 2026-10-28

### Fixed

- **A lens's mail part no longer reads a known-of stub as a message to everyone.** A stub never serves `characters`, and the message profile reads a Message with no recipients as addressed to everyone, so a guest's mail part listed every Message it knew only as a stub, unread. The mail part now reads whole bodies only, as the API reads it. A shared edge case holds it, the same file as the Python package's.

## [4.97.0] - 2026-10-28

### Added

- **Where a seat's lenses come from.** `OwMe` and `OwMember` carry `lenses_from`, `chosen` (the row's own list, empty for none) or `titles` (it chose none, and its Character's Titles bring these); `lenses` is then the lenses whose `titles` name a Title the Character holds. The owner's list is always its own choice. On `OwWorldLens`, `from_titles` says the caller starts with the lens through a Title (never with `chosen`), and the owner gets `title_seats`: each seat that starts with it through a Title, with those Titles, in the members' order. The API serves all three since 2026-10-28.

### Fixed

- **An umbrella lens no longer enters a child lens the reader knows only as a stub.** Since 4.93.1 a lens named by id reads as nothing when the reader is served it only as a known-of stub; as an umbrella's child, the same stub was still entered and its stored anchors read, so a guest's reading kept elements reached through links it was never served. Such a child is now an anchor the reader cannot see (`anchor_not_visible`, counted for the owner only), as the API reads it. Two shared edge cases hold it, the same file as the Python package's.

## [4.96.1] - 2026-10-27

### Fixed

- **The lens and graph readers read the world's now as the API serves it.** `GET /world` names the world's now `time_range_current`, and a world folder names it `time_current`; `resolveLens` and `worldGraph` read only `now` and `time_current`, so a World body passed straight from the API had no now: no fence, and a `window` that cut nothing. They now read `now`, else `time_current`, else `time_range_current`, and `OwLensWorld` types the third. A shared edge case holds it in both packages; the Python package's `resolve_lens` and `world_graph` read the same.

## [4.96.0] - 2026-10-27

### Added

- **`DATE_FIELD`** and **`dateOf(element)`**: the lens profile's date table, exported (each dated type's date field by the type's lowercase name; the ten timeless types are not in it; frozen), and an element's date as that table reads it: the whole number in its type's date field, or null for a timeless type, a body with no known `type`, and a date field that is absent, null or not a whole number. It reads the body it is given, so a known-of stub reads null. A timeline or a horizon can now date elements exactly as the lens reader's fence does, from one table. The Python package's `DATE_FIELD` and `date_of` give the same answers.

## [4.95.0] - 2026-10-27

### Added

- **`degreeOf(graph)`**: each node's degree in a graph the graph reader answered: its edges in or out, each counted once for every node it touches (a mirror pair counts 2 at each end, a link to itself once), every node a key with 0 included, in the graph's node order. It is "most linked" as a finder ranks it: the reader's own count, since what the reading left out has no edge. The Python package's `degree_of` gives the same answer on the same graph.

## [4.94.0] - 2026-10-27

### Added

- **`setMemberLenses(worldId, memberId, lensIds)`**: `PATCH /account/worlds/{world_id}/members/{member_id}` with `{ lenses }` alone, the lenses a row starts with, lens ids in order (0 to 20, `[]` for none, which is a choice). An account token's call: a member sets its own row, a seat it answers for, or any seat as a co-builder; the owner any seat, and its own list with `'owner'` as `memberId`. Nothing but `lenses` is sent. A world key, or anything but a list, is a TypeError before sending. keel's codes are the 404 for a lens you or the row's holder cannot see, 422 `not_a_lens`, `lens_is_template` and `lens_hidden`, and 422 when the owner names a person's row.
- **`OwMemberLenses`**: what `setMemberLenses` returns, keel's `MemberLenses`: `id` (null for the owner's own list), `role`, `kind` (`owner` for the owner's own list), `lenses` as you are shown it, and `x_served_trimmed`, the served-only mark naming `lenses` when the list keeps a lens you cannot see.

- **`expiresAt` on `completeSignIn`'s result**: when the account token stops working, as the exchange now answers it (`expires_at`), for a tool whose registration asks for a lifetime; null for one with none, whose token works until it is revoked, and from a server that does not send it.

### Changed

- **`worldLenses` and `setMyLenses` take an account token**, as keel's document now declares. `worldLenses(worldId)` sends the Bearer token alone, the world in its path, no `world=`. `setMyLenses(lensIds)` sets your own list in the world the client's `world` names, sending `world=<id>` and the Bearer token; an account client without `world` set is a TypeError before sending. On a world key both send as before (`setMyLenses` with its PIN, never a `world`). `request()` takes the rule as an option, `accountToken: 'path' | 'world'`, beside `worldRead`.

## [4.93.1] - 2026-10-27

### Fixed

- **A lens a guest knows only as a stub reads as nothing when named by id**, in `resolveLens` and so in `worldGraph`, as keel's own reader answers it. The reader took the stored body whenever the id was in the guest's view, a known-of stub included, so it followed anchors and a recipe the guest is never served: the kept rows stayed inside the guest's view, but which of them the lens kept said something about anchors the guest cannot see. A lens body passed in is read as given, as before.

## [4.93.0] - 2026-10-27

### Added

- **The lens profile's graph reader**: `worldGraph(world, reader, options?)` reads a world as nodes and edges for one reader, over the same snapshot and `OwLensReader` as `resolveLens`, and returns `OwWorldGraph` (`nodes`, `edges`, `edgesCut`, `cut`, `unreadable`). Pure: nothing is stored or written. A node is `{ id, type, name, family, icon }`, `family` and `icon` from the distribution's presentation defaults, with `marks` (`room`, `hidden`, `proposed`) on an element of a kind that is out by default and `known_of: true` on a guest's known-of stub, which has no edges out. An edge is `{ source, field, target, index }`, one per element, field and target, from the schema's link fields and the two declared extension links (`x_lens_leads_to`, `x_spine_depends_on`); `index` is the target's place in the list as the reader is served it, and a link held on both ends is two edges. Nodes sort by id and edges by source, field and index, each by code point. Without `options.lens` the nodes are every element the reader sees less room elements, hidden ones, proposed ones and map space (Map, Pin, Marker, Zone); the flags `rooms`, `hidden`, `proposed` and `mapSpace` bring each back, and `cut` counts what stayed out. With a lens (a body, or the id of one the reader sees) the nodes are exactly the lens's `kept`, its `cut` rides along unchanged, and no flag adds to it; a lens whose `x_lens` cannot be read gives an empty graph with `unreadable` naming the key, as `resolveLens` does (`unreadable` is null otherwise, and always without a lens). A link to an element that is not a node is counted in `edgesCut` by that element's reason (a lens's cut reason; with a lens, `outside_lens` for one the reader sees that the lens neither kept nor cut, counted for every rung and never part of a lens's cut; without one, one of the four kinds; or `not_visible`), in one order: the lens's reasons, then `room`, `hidden`, `proposed`, `map_space`, `outside_lens`; a reader that is not the owner never carries `anchor_not_visible`, `not_visible`, `hidden` or `proposed`, and a link to an id not in the world is not counted. `hidden` or `proposed` from a reader that is not the owner, or any flag from a public reader, throws a TypeError naming the flag before anything is read; an owner reading `as` another reader is judged by that reader's rung. Unknown option keys are refused, as everywhere in the package. It answers the 34 cases of the fixture's `graph` kind (schema-dist serial 81), which the Python package runs too; the answers equal the Python package's `world_graph` on thousands of random worlds.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.81`** (from dist.80; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 81 writes the lens profile's graph section, which `worldGraph` reads, and the fixture's `graph` kind: the graph tests now run its 34 cases and read its graph tables (the flags, the owner-only flags, the edge reasons, the declared links) back through the reader, in place of the package's own copy of the same cases.
- **`OwWorldMeta.counts` and `getWorld` say what keel serves since the server's change of 2026-10-27**: every world read carries `counts`, as that reader may read, not only the keyless read. Only the doc comments moved.

## [4.92.0] - 2026-10-27

### Added

- **The server's lens routes.** `setMyLenses(lensIds)`: `PUT /me/lenses`, the lenses this key's holder starts with, lens ids in order (0 to 20, `[]` for none, which is a choice); a world write key with its PIN, answering GET /me's body as `OwMe`; no `X-OW-Agent` or `X-OW-Client`, which the document declares on neither; an account token, or anything but a list, is a TypeError before sending. `worldLenses(worldId, { resolve, readAs })`: `GET /world/{world_id}/lenses`, every lens in the world this key can see with its recipe echoed, the Titles it is the default for and whether this key chose it, `resolve: true` adding each lens's `reading` and `readAs` (the owner only, with `resolve`) reading as another reader; a read, so no PIN; typed `OwWorldLenses` (`data: OwWorldLens[]`, `read_as`), its reading `OwWorldLensReading`; `resolve` is true or false, and an account token is a TypeError before sending.
- **`draught(characterId, { lens })`**: a lens id, sent as `lens`; the packet then carries `lenses`, one frame with that lens read for this key's own view (`OwDraught.lenses`, each frame an `OwDraughtLens`: `id`, and `name`, `rows`, `cut`, `mail`, `skipped`, `unreadable` as served). With no lens and no policy key but `compact`, keel adds one frame per lens chosen with `setMyLenses`. `lens` beside `depth` or `budget` is keel's 422. The options fence takes the new key; a misspelt one is still a TypeError before sending.
- **`OwMe.lenses` and `OwMember.lenses`**: the lenses the key's holder, or a roster row, chose, lens ids in order; GET /me and GET /members now serve them.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.80`** (from dist.79; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 80 writes the lens profile's five rulings into its page and adds four lens cases, 88 in all; `resolveLens` already answers every one, so the reader is unchanged.
- **`x_served_trimmed` is documented on a lens too**: keel now serves the mark on a Construct, a lens whose hidden anchors were left out, naming those anchor fields, then `notes`. `OwElementBase`'s comment said it rode only a message; the generator's text now names both, and nothing else changes (the SDK never strips the mark from a body it is given, on any type).

### Not added

- `PATCH /account/worlds/{world_id}/members/{member_id}` now takes `lenses`, but the SDK has no method for that route, so none is added here.

## [4.91.1] - 2026-10-27

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.79`** (from dist.78; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 79 adds four message cases (a Note is addressed to nobody, never in a thread and never unread, even when its `characters` names the reader; any hidden mark leaves a Note out, not only `true`), 85 in all; the message readers already answer every one, so no reader changed. `noteOf` still returns the Note's id.

## [4.91.0] - 2026-10-27

### Added

- **The lens profile's reader** (schema-dist `v0.33.0-dist.78`, `profiles/lens.md`; the schema repinned from dist.77, the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). `isLens(element)`: a Construct with supertype `Lens`, trimmed and case-blind, the whole word; `isTemplate(element)`: a lens with subtype `Template`, which resolves to nothing. `resolveLens(world, lens, reader, { asOf, clock })` returns `OwLensReading` (`kept`, `rows`, `cut` by reason, `notesIgnored`, `mail`, `unreadable`): the profile's ten rules over a world snapshot, pure, for one reader (`OwLensReader`: `owner`, `contributor`, `guest` with `whole` and `known_of`, `public`, and an owner reading `as` another). A value outside the profile's table names the key in `unreadable` and resolves nothing. The reading's date is `asOf`, else the world's now (`now`, else the World's `time_current`); with none, nothing is fenced and the window cuts nothing. `clock` is the wall-clock time the mail rule's thirty days count back from, never the world's now. The mail rule reads the message profile's own readers. `lensesInUse(membership, xLensUses)`: the membership's choice wins over a Character's `x_lens_uses`. The fixture's 84 cases run as `test/lens.test.mjs`, beside ten shared edge cases (`test/fixtures/lens-edges.json`, the same bytes as the Python package's) for what the fixture leaves open; the answers equal the Python package's `resolve_lens` on thousands of random worlds.

## [4.90.0] - 2026-10-27

### Added

- **`mintWorldKey(worldId, { keep: true })`**: the key is kept across a sign-out, so revoking the token that minted it leaves it live, for a tool that stores a key on the device; disconnecting the tool, or a replayed sign-in code, still takes it. `OwMintedKey.kept` says so. Without `keep`, revoking a token revokes the keys it minted unless the tool holds another live token of its own; a token made by hand, or one of a tool that asks each time, never takes its keys. A `keep` that is not true or false is a TypeError before anything is sent.

## [4.89.1] - 2026-10-27

### Fixed

- **`noteOf` reads the hidden mark as every other reader in the package does**: any `hidden` but absent, null or false leaves a Note out (it read only `true`), so a doubt is left out, as the review and world-file readers already decide. The shared edge case moves with it, in both packages.

## [4.89.0] - 2026-10-27

### Added

- **The address profile's readers (schema-dist serial 77): `elementAddress(address)` and `parseOwLink(text)`.** One element is named by one triple, the world's id, the type word and the element's id, in three spellings: the site's address `https://www.onlyworlds.com/w/<world id>/<type>/<id>`, `ow://<type>/<id>` inside a world and `ow://<world id>/<type>/<id>` across worlds; a world by itself is `https://www.onlyworlds.com/w/<world id>` or `ow://<world id>`. Each may carry a moment (`@<step>`, one whole step of the world's time line) and a lens (`?lens=<id>`). `elementAddress` writes the canonical string: lowercase, the world's id and never its slug, the moment before the lens. `parseOwLink` reads one string whole and gives `{ form, world, worldIsSlug, type, id, lens, moment, canonical }`; a slug in the site's address reads, and is never canonical. Both refuse with `OwAddressError`, whose `reason` is one of the profile's ten names (`OwAddressReason`), the first check that fails in the profile's order. The parser is written out, not the runtime's URL class: nothing is percent-decoded and case is ASCII case. An address object with a key it does not know is a TypeError, so a misspelt `world` cannot write an address inside a world. The fixture's 133 cases are its test, and the Python package's `element_address` and `parse_ow_link` give the same answer on every input (compared on 54,018 random and adversarial inputs, no disagreement). Schema repinned to schema-dist v0.33.0-dist.77 (from dist.76; same canonical 00.33.00, no generated type changed).

## [4.88.0] - 2026-10-27

### Added

- **`world`, a constructor option: an account token, or no key, reads the world it names.** `new OwV2Client({ apiKey: 'ow_a_…', world: id })` sends `world=<id>` (URL-encoded, beside the call's own parameters, on every page of `listAll`) with the Bearer and no API-Key or PIN on `list`, `listAll`, `get` and `getWorld`, and keel answers as that account's own access in the world: the owner reads it whole, a member as its member key reads, any other account as the public reads (a world not open to the public is a 404). `new OwV2Client({ world: id })` with no key sends the same four reads with no credential at all, keel's public reader. The account calls (`/account` routes, sign-in, key and link management) work on the same client as before. Refused with a TypeError before anything is sent: `world` with a world key (`ow_w_`, `ow_r_`, a seat's key, a 10-digit key) or as anything but a non-empty string, at construction; on an account client, every call that needs a world key (element writes, hide, the change feed, the draught, files, images, proposals, `me`, `members`), which keel answered with a 401 before; on an account client without `world`, the four reads; and `world` inside a `list` or `listAll` filter, on any client. The rule sits in `request()`, read from the request: an /account route, or a GET marked `worldRead` (a new `request()` option, which adds `world=` on such a client). A client with no key and no `world` refuses as before, and its message now names the four reads.
- **`signal` on `list`, `listAll`, `get` and `getWorld`**: an AbortSignal passed to fetch as given; on `listAll` it covers every page of the walk. A time limit per request goes in the client's own `fetch`.
- **`counts` on `OwWorldMeta`**: a keyless world read's count of what the public reads, in all and per type (`{ total, types }`), absent with a key; `patchWorld` never sends it back.
- **`isRateLimited` and `isServedTrimmedNotWritable` on `OwApiError`**: a 429 `too_many_requests` (over the request budget; wait `retryAfter`), told from a daily allowance's `quota_exceeded`; and a 422 `served_trimmed_not_writable`, a write that carried the mark keel serves on a body it trimmed for its reader. The mark is left in an echoed body on purpose: the refusal is the signal.
- **The message profile's serial 76 readers** (schema-dist `v0.33.0-dist.76`). `hasUnseenRecipients(message, { keyless })`: true when the server left out recipients this reader may not see (`x_served_trimmed` names `characters`), never who or how many; `null` for a body read with no credential. `editedBy(message, members)` returns `OwEdited`, `{ edited, by }`: whether a later hand changed the message (`changed_by` present and not equal to `created_by`) and that membership's Character, or `null` when it plays none, is off the members list or there is no list. `NOTE_PAIR` (generated from the dist), `isNote(element)` and `noteOf(narratives, characterId, members)`: a Note is a member's own line, never a message, and `noteOf` gives the id of the Character's newest own-hand Note that is neither hidden (`hidden: true`) nor proposed (`x_review_proposed` an object), or `null`; on the wire only a verified sender's Note counts, in a folder its `narrator` is trusted.
- **`OwElementBase` declares `x_served_trimmed?: string[]`**, the mark the server sets on a message whose `characters` or `narrator` lost ids this reader may not see. It is served only, and a write that carries it is refused by name (422 `served_trimmed_not_writable`); the client leaves it in a body you hand back, unlike `known_of`, so that refusal is the signal and nothing is dropped silently.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.76`** (from dist.75; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'` and no element field moved). Serial 76 changes only the message profile and its fixture (55 to 81 cases, all run as the message test).
- **An empty `characters` with `x_served_trimmed` naming `characters` is to someone the reader cannot see**: `isAddressedTo` is false for every Character and `isToEveryone` false; a list that still holds ids beside the mark addresses those ids. `isToEveryone(message, { keyless: true })` is never true, since a body served with no credential carries no mark. Passing anything but an options object (a bare `true`) or a `keyless` that is not a boolean is a TypeError, never read as false.
- **`senderStatus` answers `unseen`** for a message with no `narrator` whose `x_served_trimmed` names `narrator` (show "from someone you cannot see", never "from nobody"); without the mark it stays `unverifiable`.
- **A Note is addressed to nobody on every reader**: `recipientsOf` gives `[]`, `isAddressedTo`, `isToEveryone` and `hasUnseenRecipients` (keyless or not) are false, `unreadFor` never lists one, and `threadOf` never includes one, though a chain of `parent_narrative` walks through it.
- **Order by `created_at` reads one rule, the same as the Python package's**: an RFC 3339 date-time (`YYYY-MM-DDTHH:MM:SS`, an optional fraction, `Z` or an offset; `T` and `Z` in either case), or one with no zone, read as UTC; the date must exist, hours 00 to 23, minutes and seconds 00 to 59. Anything else (absent, `null`, `09:61`, a word, a date alone, a space for the `T`, surrounding spaces) comes after every readable time, in the list's order. Before, `Date.parse` decided: a time with no zone was read in the machine's local time, and a date alone or other forms it accepts sorted as times. `readMarkOf` reads `updated_at` by the same rule.

### Fixed

- **`listAll` stops when a page hands back the cursor it was sent** with more to come, with an `OwNetworkError`, instead of reading the same page forever. What it yielded before stays with the caller.

## [4.87.1] - 2026-10-26

### Fixed

- **`OwDraught`'s `recent` rows declare `door`** (`string | null`, the door the change came through), which the API's document requires on every row and keel has always served. The type left it out, so `row.door` compiled only through the row's index signature as `unknown`; `draughtText` already read it. Found by checking every nested object in the document against the SDK's types.

## [4.87.0] - 2026-10-26

### Changed

- **`draughtText` names what the date horizon left out.** When the draught has an `as_of`, a line above the budget line says it: `Not listed: rows dated after Year 300.` when the read was the Character's own view (`mode: voice`, where the horizon fences every section), and `Not listed: Events, Knowledge and proposed Events or Narratives dated after Year 300.` when it was the caller's (`act`, where it fences only those). The packet carries no count of those rows, so the line gives none. Before, only the title said the horizon, and `Left out by the budget: nothing.` could be read as a complete record when the text was pasted alone.
- **A removed member reads `removed from the world`**, not `removed`, so the word cannot be read as part of the member's name. The shared fixture's expected texts are regenerated (45 of 47 cases change; the two with no `as_of` are unchanged), and the Python package's `draught_text` gives the same bytes from 0.71.0.

## [4.86.0] - 2026-10-26

### Added

- **`draughtText(draught)`**: one Character's context packet (`draught(characterId)`, full or compact) as plain text to paste into a prompt or a note, the same bytes from both packages and held to them by one shared fixture (47 cases, the full and compact reads of each giving the same text). It reads the packet alone and calls nothing: a link the packet does not hold is counted, never looked up. The title claims only the read's horizon ("dated up to Year 300"), never what the Character knew; every row says how it was reached (`via`), its grade or date, and the marks hidden and proposed; the sections that hold nothing are named on one line, and the last line says only what the budget left out (`cut`). Nothing is trimmed or cut by length, so the two languages cannot disagree on where a string ends. One known difference between a full and a compact read: the server's compact form drops an empty `x_review_proposed` (`""`, `[]`, `{}`), which the full read counts as proposed. The Python package's `draught_text` (0.70.0) gives the same text.

## [4.85.0] - 2026-10-26

### Changed

- **`resolveCalendar` is the new name of `resolveCalendarLens`**, with the same arguments and answers. "Lens" now names a cut of a world (what a reader is shown of it), so the function that picks a world's chosen calendar no longer uses the word. `resolveCalendarLens` stays as a deprecated function with the same answers until 5.0; its refusal of an unknown option names the function called.

## [4.84.1] - 2026-10-26

### Fixed

- **`validateCalendarConfig` answers with its errors, never a TypeError, when `bundles.months` has no names list** (`0`, `''`, `false`, `{}`, or `names` that is not an array). It read `months?.names.length` and threw where it should have listed the problem; such months now count as none for the festival-day check, and their own error is listed as before. `readCalendarValue` was not affected (it answered `null`). Found by comparing this reader with the Python package's port of it, input by input.

## [4.84.0] - 2026-10-26

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.75`** (from dist.74; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`, no schema file moved and no generated type changed). Serial 75 changes the message profile's rules and its fixture (43 to 55 cases), and text in the calendar, import-map and names pages.
- **`unreadFor(messages, characterId, readMark, members?)` takes the world's members list, and on the wire a message is the reader's own only when its sender is verified.** Before, a message whose `narrator` was the reader was never unread for them, so anyone could write a message claiming to be from you and it would never show as unread to you. Now a message that carries `created_by` (wire data) is the reader's own only when `senderStatus(message, members)` is `verified` with the reader as sender: a mismatch, an author off the members list or playing no Character, and every wire message when no members list is given, stays unread for the Character it claims. A message with no `created_by` key (a world folder, an export) has no hand to check, so its `narrator` is trusted as before. The decision is made per message. **Callers who pass wire data and no `members` will now see their own sent messages in the unread list**: pass `await client.members()` as the fourth argument.
- **`readMarkOf` counts a mark only when every write on it was its reader's own hand.** Besides the author check (its `created_by` on the members list plays the reader's Character), a mark that carries `changed_by` counts only when `changed_by` equals `created_by` (both null for the owner), so a mark someone else changed after it was made is ignored, the owner's hand included, and the reader's own older mark stands. A mark with `changed_by` but no `created_by` is ignored; a mark with `created_by` and no `changed_by` key gets the author check only; a mark with neither (a folder) counts as before.
- **The edge rulings now written in the doc comments**, which the readers already answered: a message with no `narrator` is sent by nobody, an empty id (`""`) is addressed by nothing and has no mark, and a thread walk stops at a `parent_narrative` that is not a string. The fixture's 12 new cases run as the message test; 3 of them failed on 4.83.0's readers (a mark changed by another hand, a mismatched sender, an author off the members list), and all 55 pass now.

## [4.83.0] - 2026-10-26

### Added

- **The review profile's readers: `proposedMarkOf`, `handsOnAsProposed`, `PROPOSED_MARK` and `OwProposedMark`.** An element whose `x_review_proposed` is an object was written as proposed and is not canon until a keeper settles it. `proposedMarkOf(element, today?)` gives the mark as a reader that shows a world shows it, `{ by, expires, lapsed }`, or null for a settled element (absent, null, or a value that is not an object); `by` and `expires` are trimmed of Unicode White_Space as the room profile trims, `expires` is read only as a day (YYYY-MM-DD, ASCII digits), and `lapsed` is true from that day on, in UTC as keel reads it (`today` defaults to today in UTC; a `today` that is not a day is a TypeError). `handsOnAsProposed(element)` is what a reader that hands a world on leaves out: `x_review_proposed` with any value but absent or null, so a malformed value (a doubt) is left out too (the profile's rule 4). `buildAskContext` now reads the same function. The profile has no fixture yet; the tests hold 17 cases, the Python package's `tests/test_review.py` the same ones, including one per language default that would read differently (a byte order mark, U+001C, Arabic-Indic digits).

## [4.82.1] - 2026-10-26

### Changed

- **The draught's words follow keel's 2026-10-26 change.** Under `compact: true` every element body in the packet now leaves out each field whose value is `null`, `""`, `[]` or `{}` (`id`, `type` and `name` always stay; `0` and `false` are values and stay), so a compact body is the list route's body less its empty fields, not byte for byte the same. And a Message without the room mark is placed as any Narrative unless `messages` is named, when it is in `messages` and no other section; a room-marked Message is in `messages` or nowhere. The doc comments on `draught()`, `OwDraughtItem.element` and `OwDraughtCompact` said the body was the list route's exactly; they now say both rules. Types only in words: `OwElement` already lets every field but `id`, `type` and `name` be absent, so no type changed.

## [4.82.0] - 2026-10-26

### Added

- **`front_door.my_seats`, and `OwMySeat`** (keel's front door, live 2026-10-26). `me()`, `setMyCharacter()` and an agent's `redeemJoin()` answer now list the live AI and player seats the key's holder answers for, agent seats first: each row is `{ id, kind, name, character }`, with `id` the seat's membership id as `members()` lists it, `kind` `'agent'` or `'player'`, `name` null when the seat has none, and `character` the Character it plays (null when it plays none the key can read). The list is empty for an AI or a player seat's own key and for anyone who answers for none; a seat made from a link for an email address is never listed. Types only: the client already passed the body through. Required on `OwFrontDoor`, as keel's document declares it; a hand-built `OwMe` or `OwAgentJoined` in a consumer's test needs the field.
- Tests: `me()` reads a front door with seats and one with an empty list through unchanged; the published `OwFrontDoor` declares its six keys in the document's order and `OwMySeat` its four.
- Test: `readMarkOf` takes the newest read mark wherever it stands in the list. The message profile's fixture lists the newer mark first, so a reader that kept the first mark that counts passed every case; the new test lists it last (and replays the fixture's case reversed), and fails on that reader. No reader changed.

## [4.81.1] - 2026-10-26

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.74`** (from dist.73; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`, no schema file moved and no generated type changed). Serial 74 is text only: the dist's README ends on a maintainer line, and six profile pages (checks, names, packet, review, room, spine) no longer name people or point inside the project's own tracker. No reader and no fixture changed.

## [4.81.0] - 2026-10-26

### Added

- **`isToEveryone(message)`**: true when a message is addressed to every member (its `characters` absent, null or `[]`). A list that names no valid id, or a value that is not a list, is addressed to nobody and false here, though `recipientsOf` gives `[]` for both; this is the one call that tells them apart.

## [4.80.0] - 2026-10-26

### Added

- **The message profile** (schema-dist `profiles/message.md`, serial 72): a message between a world's members is a Narrative with supertype `Message`, from its `narrator` to the Characters in its `characters`. `MESSAGE_PAIR` is that pair, generated from the fixture's `pair` and checked at codegen against the page and against `ROOM_PAIRS` (a parlor's line is a message too). The readers:
  - `isMessage(element)`: the pair, the type and supertype each trimmed and compared without regard to case by the room profile's own trim and fold (`Messages` is not a message).
  - `recipientsOf(message)` and `isAddressedTo(message, characterId)`: an empty `characters` (absent, null or `[]`) is addressed to every member. Nothing else addresses a message: not `narrator`, not a name in the text, not `protagonist` or any other link. A list that names no valid id, or a value that is not a list, addresses nobody, never everyone.
  - `isSentBy(message, characterId)`: the `narrator` is the Character, the claimed sender, proved or not.
  - `senderStatus(message, members)`: `{ status, claimed, writtenBy }`. `verified` when the Character of the membership in `created_by` (on `client.members()`, the owner's row matching a `created_by` of null; a removed member still proves it) is the `narrator`; `mismatch` when it is another, named in `writtenBy`; `unverifiable` with no `narrator`, no `created_by` key (a folder, an export), no members list (pass null), an author not on it, or a row naming no Character. Show a claim that is not verified as a claim, never as a proved sender. `roster` is in the profile's signature and no rule reads it yet.
  - `readMarkOf(relations, characterId, members)`: the reader's read mark, a Relation with supertype `Read` whose `actor` is the reader, counted only in the reader's own hand (`created_by` on the members list; a mark without `created_by` at all, in a folder or an export, counts), the newest `updated_at` of those. A newer mark in another hand is ignored.
  - `unreadFor(messages, characterId, readMark)`: the messages addressed to the reader, not sent by them and not on the mark, in `created_at` order. A message one sent is never unread for them.
  - `threadOf(messages, rootId)`: every message whose chain of `parent_narrative` reaches the root, the root included; a loop in a chain ends the walk. Not named on the profile's page; its thread rule and fixture cases are.
  - Both lists order by `created_at` (microseconds counted), and equal times keep the order of the list given, the server's, so every reader agrees. Never by id.
  - Types `OwSender`, `OwSenderStatus`, `OwMessageMember`. A convention on the 22 types: no type, field or wire change.
- Tests: the profile's 43-case fixture, read from the vendored distribution, as its own test, with the count of each kind; the documented calls compiled against the built types.

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.73** (from dist.71; same canonical 00.33.00). Serial 72 adds `profiles/message.md` and `profiles/message.fixture.json`, and serial 73 settles the page's rule 1: a Message Narrative without the room mark stays lore in every lore view, and a message view is a second reading of it; `VERSION`, `README.md` and `MANIFEST.json` carry the new serial; no schema file moved. Generated output moves its provenance lines and gains `MESSAGE_PAIR` and the read mark's pair and fields.

## [4.79.0] - 2026-10-26

### Added

- **`revokeWorldKey(worldId, keyId, { signal, keepalive })`**: both go to `fetch` as given. With `keepalive: true` a browser finishes the revoke after the tab that sent it closes, so a page can revoke its key on Sign out and close at once; a `signal` (for example `AbortSignal.timeout(5000)`) puts a time limit on it, and an abort rejects with an `OwNetworkError` whose `cause2` is the abort. A dead account token is a 401 (`err.isAuthError`), and then the key was not revoked. An unknown option is a TypeError before anything is sent.
- **`request()` takes `signal` and `keepalive`**, passed to `fetch` as given and sent only when given.

## [4.78.0] - 2026-10-26

### Added

- **`revokeWorldKey(worldId, keyId)`**: revoke a world key by the `id` `mintWorldKey` returned (`DELETE /account/worlds/{id}/keys/{key_id}`, account token only). The key then answers 401 `key_revoked`. The owner revokes any of the world's keys, a member only their own; any other id is a 404. Revoking a revoked key answers the same 204, so a tool that mints a key when a person signs in can revoke it when they sign out without tracking whether it already did.

## [4.77.0] - 2026-10-26

### Added

- **`isCharacterPlayed`** on `OwApiError`: a delete (or a review's decline) of a Character someone plays on the roster, the world's `owner_character` or a live member's, an AI seat's or a player's, answers 422 `character_played` (`param` id) and deletes nothing. The predicate tells it from a malformed id's 422, which carries the same `param`. The way out is to re-point that member to another Character, or remove the member, then delete.

## [4.76.2] - 2026-10-25

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.71** (from dist.69; same canonical 00.33.00). The room profile now says what trimmed means: Unicode White_Space removed at both ends, a byte order mark kept. Its fixture gains three cases, 28 in all: a tab and an ideographic space around the name still match, a leading U+FEFF and a trailing U+001C do not. `isRoomElement` already read all 28, so no reader changed; the room test now asserts exactly 28 cases. No generated type changed. Serial 70 carried the same content with a manifest that did not match its files and is pinned in no release.

## [4.76.1] - 2026-10-25

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.69** (from dist.68; same canonical 00.33.00). The calendar fixture's `v2-except-chain-gregorian` case gains 12 steps, the days around Leap Day in 1900, 2000 and 2100 (no Leap Day in 1900 and 2100, one in 2000), each checked against LegendKeeper's own reading; a reader whose days ignore `except` while its year count keeps it misreads only these. The test replays all 64 cases, now 198 steps. The script that generates the amendment's cases (`scripts/calendar-fixture-cases.mjs`) adds those century days and keeps the case's earlier sampled steps as published; its 14 cases equal the published ones. No generated type changed.

## [4.76.0] - 2026-10-25

### Added

- **Calendar version 2: a leap rule with exceptions and an offset** (the calendar profile's amendment, schema-dist v0.33.0-dist.68). An intercalary entry with `every_years` may carry `except`, divisors that flip the rule in order (`every_years: 4, except: [100, 400]`: every 4, not every 100, yet every 400), and `offset`, added to the year index before the rule (1 for a calendar with no year 0). Gregorian is `every_years: 4, except: [100, 400], offset: 1`. A value that uses either key is `version: 2`; `readCalendarConfig` reads versions 1 and 2, reads the two keys only under version 2, and refuses an `except` that is not strictly ascending with each entry a multiple of the one before (the first of `every_years`), or an `offset` that is not a whole number. `validateCalendarConfig` names each of these, and the keys under version 1. Year arithmetic stays closed-form. `intercalaryInYear(cfg, entry, year)` says whether an intercalary day falls in a year.

### Changed

- **An era with no `end` runs to the next up era's start**, skipping down eras, whatever the list order. An up era listed before a down era with the same pivot no longer ends where it begins: with eras `After` (up, from 0) and `Before` (down, pivot 0), step 5 reads `6 AF`, where it read `5` with no era.
- **Schema repinned to schema-dist v0.33.0-dist.68** (from dist.66; same canonical 00.33.00). The calendar fixture's 64 cases are replayed by a test, which no test did before; the import map profile (serial 67) is vendored with the distribution and not read by this package. No generated type changed.

## [4.75.0] - 2026-10-25

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.66** (from dist.63; same canonical 00.33.00). `ROOM_PAIRS` gains the room profile's ninth pair, `relation`/`Take` (one member's take on a work item; it also carries `x_room_item`, the item's id), so `isRoomElement` counts a marked Take as a room element. The room fixture's 25 cases are replayed. No other generated type changed.

## [4.74.0] - 2026-10-25

### Added

- **A hide's and an unhide's row on `/changes`**: `OwChangeUpsert` names `changed_at`, `changed_by` and `changed_via`, which keel sends only on the upsert row a hide or an unhide gives the readers who still see the element (the owner's keys, a co-builder, the member who made it). The body carries `hidden: true` after a hide and no `hidden` after an unhide; the row's `change_seq` is the act's, the element's own stays in `element`. Every other upsert row carries none of the three.

## [4.73.0] - 2026-10-25

### Added

- **`OwSignInResult.tokenId`**: the account token's id from Sign in with OnlyWorlds' exchange answer (`token_id`, live on onlyworlds.com 2026-10-25). A tool done with the token revokes it with `DELETE /account/tokens/{tokenId}`, sending the token itself as the bearer, instead of finding it in the token list by its last four characters. `null` from a server that does not send it yet, never a made-up id.

## [4.72.4] - 2026-10-25

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.63`** (from dist.61; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`, no schema file moved and no generated type changed). Serials 62 and 63 change only the dist's folder checker, `walk/lint_folder.py`: it imports the schema walk only when run as a command. This package does not ship it; the repin keeps both client packages on one serial.

## [4.72.3] - 2026-10-24

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.61`** (from dist.59; the same canonical 00.33.00, so `ONLYWORLDS_VERSION` stays `'00.33.00'`, no schema file moved and no generated type changed). Serial 60 rules eight spine readings and adds `x_spine_retires`, the profile's thirteenth key; serial 61 gives `schema.json` the advisory minimum and maximum of the 15 integer fields that have them (this package's types and `FIELD_SCHEMA` are generated from the field list, which does not carry them), rules two more spine readings with four fixture cases, and has the folder lint name the format's version. The SDK reads no spine key; the profile pages it replays (names, room, review) moved only their ruled-when lines.

## [4.72.2] - 2026-10-24

### Fixed

- **`OwElementBase.hidden`'s doc comment says what a create does with it.** It said a write ignores the mark. Since 2026-10-23, a create (a POST, a PUT of a new id, a `/bulk` item that creates) carrying `hidden: true` creates the element hidden, from the owner's keys or a co-builder's; any other key gets 403 `hidden_not_allowed` and nothing is created. Every other write still ignores it. The SDK already sent the mark as the element had it; only the words were wrong, in the types an editor shows (`dist/index.d.ts`). (Corrected after release: the entry first said they reach the docs' TypeScript reference, which lists the methods and not this field.)
- Tests: `create`, `upsert` and `bulk` send `hidden` as given (it is not on the stripped list); a 403 `hidden_not_allowed` surfaces as `OwApiError.code`.

## [4.72.1] - 2026-10-24

### Fixed

- **`readWorldFile` refuses a deflate stream that ends before its entry's declared compressed size** (folder spec §4.7, OW-14, its size bullet; ruled 2026-10-24, published at schema-dist serial 58). The size bullet speaks of every size an entry declares, the compressed one too. fflate stopped at the stream's end and ignored the bytes after it, so an entry whose stream ended four bytes early, those bytes junk and its sizes and CRC honest, was read (`fail-OW-14-deflate-early-end`); it is now `not_openable`. fflate never says where a stream ended, so each deflated entry is inflated twice: once whole, as before, then again short of its last byte (in 64 KiB chunks past that size, the output dropped), where a stream that ends at its declared size runs out and fflate refuses it, and one that ends sooner still inflates. A stream that never ends (`fail-OW-14-deflate-no-end`) was already refused, as `not_openable`. A world file whose streams end where their entries say reads as before.
- Tests: the whole `.owworld` set, 96 cases, through the reader, the count floor 96; built streams with 1 and 4 junk bytes after their end, short and past 64 KiB, refused, and the same streams with nothing after them read. The three zips the fix was tested on before the serial was vendored (`test/fixtures/owworld-next/`) are gone: the set carries them.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.59`** (commit a40a5f3; same canonical 00.33.00; no schema file moved, `schema.json` and `presentation.json` unchanged, no generated type changed, `ONLYWORLDS_VERSION` still `'00.33.00'`; generated output moves only its source header and SCHEMA.md's line). Serials 58 and 59 together bring what follows; 59's own change is text only (the set's generator and verdicts regenerated with the same 96 zips byte for byte, and the profile pages, the checks fixture's note and the folder lint say when a rule was ruled). The `.owworld` set at 96 zips: the two deflate cases above, and `pass-OW-18-nfc-unassigned`, U+11383 beside U+11382 U+113C9, two names at Unicode 15.1, which 4.71.0's `nfc` already keeps apart; none of the earlier 93 zips moved. The spine profile's serial-58 sentences: `x_spine_owner` the keeping seat's name, the projection's World mark `x_spine_projection`, the audit's one Seat and folded-name uniqueness, the Retirement Event's typed link. The dist's README, LICENSE and SECURITY.md, written by its publisher.

## [4.72.0] - 2026-10-24

### Changed

- **`buildAskContext` now leaves proposed, hidden and room elements out of the context unless asked.** A caller that passes such elements gets fewer items in `context` and `kept` than before: an element whose `x_review_proposed` is anything but absent or null (the review profile, rules 1 and 4: a value that is not a proper mark is a doubt and counts as proposed), one whose `hidden` is anything but absent, null or false (folder format §4.8, the same test as `writeWorldFile`'s `includeHidden`), and a room element (`isRoomElement`, the room profile, rules 1 and 4) are not sent. Their ids come back in the new `leftOut: { proposed, hidden, room }`, in the order given, so a tool can say how many it held back. An element carrying more than one mark is listed once, in the first of hidden, proposed, room whose option is off: a hidden proposed element is under `hidden`, so `includeProposed` alone never sends it. A sent element's link to an element a mark leaves out, anywhere in the index, reads as "not present in the world data", never by its name. `dropped` keeps its meaning (the 8 items and the 12,000 characters), counted over what remains. Until now the SDK relied on the caller (Lantern) to filter first; the rules bind the exported function itself.

### Added

- **`buildAskContext(items, index, { includeProposed, includeHidden, includeRoom })`**, each default false: true sends that kind again. A proposed element sent carries the review profile's label on its first line, `[proposed, not yet reviewed] Name (type)`, where the AI reading the text sees it. An option that is not a boolean is a TypeError, and an unknown key is refused by name (the options fence, `test/options.test.mjs`). Types `OwAskContextOptions` and `OwAskLeftOut`.
- **`REVIEW_PROPOSED_LABEL`** (`'proposed, not yet reviewed'`), generated into `types.generated.ts` from rule 1's own sentence in the vendored `profiles/review.md` ("labels each one it keeps **"…"**"); codegen exits 1 if the sentence is missing or occurs twice.
- **`minted_by: string | null` on `OwWorldLink` and `OwCreatedWorldLink`**: the membership (its id in GET /api/v2/members) of the co-builder who minted the link over POST /api/v2/links; null for a link the owner made. Served by `createWorldLink` and `listWorldLinks`. No client for `/api/v2/links` itself yet.
- Tests: each mark left out by default and listed; `hidden` as §4.8 reads it (`"true"` and 1 out, false and null in); a doubt (`"yes"`, `{}`) treated as proposed and labelled when asked, a cleared `null` settled; each `include*` bringing back its own kind only; the label on the first line; a hidden proposed element counted once, under hidden; a kept element's links to a hidden element and from a room element read without their names; the limits over what remains; the fence and the boolean check. Ten mutants, each red on its own test: no proposed filter, no hidden filter, no room filter, no label, a doubt not proposed, proposed checked before hidden, left-out elements counted toward the total, no link view, no option fence, no boolean check.

## [4.71.0] - 2026-10-24

### Added

- **`nfc(text)`**: Normalization Form C as Unicode 15.1 defines it, built from Unicode's own `UnicodeData-15.1.0.txt` and `CompositionExclusions-15.1.0.txt` (schema-dist serial 57), never the runtime's. It is the NFC half of OW-18's fold, beside `simpleCaseFold`, exported so a tool that compares names the way a world file does gets the same answer. This export is why the release is a minor, not 4.70.1.

### Fixed

- **The world file's name check uses Unicode 15.1's NFC, not the runtime's** (folder spec §4.7, OW-18, ruled at serial 57). `readWorldFile` and `writeWorldFile` folded names with `String.prototype.normalize('NFC')`, which follows the runtime's ICU: Node 22's is Unicode 16.0, which composes 20 code points 15.1 leaves unassigned (Todhri, Tulu-Tigalari, Gurung Khema, Kirat Rai), so a name with U+11383 and one with U+11382 U+113C9 were refused as one name where the spec keeps two, and an older runtime could miss what 15.1 added. Both now fold with `nfc`. Where 15.1 and the runtime both assign a code point, nothing changes (Unicode's normalization stability): the set's 93 cases read the same either way. The tables are `src/nfc-tables.generated.ts`, made by `codegen/nfc_tables.mjs` from the vendored files.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.57`** (commit e21b867; same canonical 00.33.00; no schema file moved, `schema.json` and `presentation.json` unchanged, no generated type changed, `ONLYWORLDS_VERSION` still `'00.33.00'`; generated output moves only its source header and SCHEMA.md's line). Serials 50 to 57: the export fixture's world block is the World whole, with `origin` and `x_names` (50, 51); the review profile's reader rule, a reader that hands a world on leaves proposed elements out unless asked (52, 53); the folder lint takes `hidden` as a folder key (53); the checks profile's list case and reader rules 6 to 8 (54); the spine profile and its fixture (55, 56); the `.owworld` set at 93 zips, eight OW-18 NFC pairs with `UnicodeData-15.1.0.txt` and `CompositionExclusions-15.1.0.txt` beside `CaseFolding-15.1.0.txt` (57). None of the earlier 85 zips moved.
- Tests: the NFC against the two files for every code point (each composite composed back unless excluded, its mapping to the same NFC, each Hangul syllable from its jamo, each combining class by where ordering puts the mark), against the runtime wherever both assign a code point, and every code point 15.1 leaves unassigned left alone; U+11383 against U+11382 U+113C9 and U+16D68 against U+16D67 U+16D67 accepted as two names. The fixture count is the published 93. Four mutants (the runtime's `normalize` back in the fold, one exclusion dropped from the table, an unstable ordering, no Hangul LV+T), each red on its own line. Checked outside the repo against Unicode's `NormalizationTest-15.1.0.txt`: 19,074 lines, 0 disagreements.

## [4.70.0] - 2026-10-23

### Added

- **`writeWorldFile(files, topDir, { includeHidden: false })`** (folder spec §4.8, 2026-10-23): a world file is a copy, so an element file carrying the hidden mark travels byte for byte by default, as before. A tool making a file to hand to someone else passes `includeHidden: false`, and every `.json` file directly in a type folder of `elements/` or the legacy `spatial/` whose JSON has a top-level `hidden` (anything but absent, `null` or `false`, so `"true"` and `1` count, as the Python package's `is_hidden`) is left out whole. A file there that is not UTF-8 JSON, or not an object, is kept. Nothing else is rewritten: a visible element's link to a hidden one keeps its id. The two defaults differ on purpose: private records out unless asked, hidden kept unless the write is a share.
- **`report: (r: OwWriteWorldFileReport) => void`**, a `writeWorldFile` option: called once with `{ hiddenLeftOut }` after the archive is made and before it is returned, never on a refusal. The return stays the bytes. An `includeHidden` that is not a boolean, or a `report` that is not a function, is a `TypeError` before anything is written; both keys join the options fence.

### Fixed

- **`draught`'s doc comment names `compact`** (4.69.0), so the docs' generated reference row carries it.
- Tests: a hidden element file byte-identical by default and with `includeHidden: true`, the report 0; left out as a share, the report 1, every other file byte-identical; the legacy layout, `.JSON`, and a doubtful mark left out; not JSON, not UTF-8, not an object, a null or nested mark, a deeper file, a non-JSON file and the other parts kept; the same bytes for the same files either way; the report not called on a refusal; the fence. Watched failing with the leave-out turned into a keep (3 tests red), restored. The 85-case `.owworld` set unchanged.

## [4.69.0] - 2026-10-23

### Added

- **`draught(id, { compact: true })`**: the draught without its empty sections. Every empty array or object section and an empty `cut` are left out. The frame (`world`, `calendar`, `as_of`, `now`, `mode`, `policy`) and every null stay, so a null is still an answer: `character` null means she is hidden from this reader, `style` null that she has no style element, `recent_cursor` null that the read had no `since`. An absent section means nothing in it, never that it was not read (`policy.components` says what was). The answer is typed `OwDraughtCompact` (`cut` optional); without `compact`, or with `compact: false`, it is `OwDraught` as before, the fixed shape. A `compact` that is not a boolean is a TypeError before anything is sent. MCP's `get_draught` defaults to compact; this route defaults to the fixed shape.

## [4.68.0] - 2026-10-23

### Fixed

- **`patchWorld` strips `counts`**, which a keyless `GET /world` carries (the public reader, on since 2026-10-23) and `PATCH` answers as an unknown key, so the body of a keyless read goes back too. A port to another language found it (2026-10-23); the Python package's live wire test went red on the same key the same hour.
- **`reviewNewElement` refuses a reason with an accept** before sending (keel takes `{ decision: 'accept' }` alone; a reason was its 422), and **checks its answer**: an accept that answers no `element`, or a decline no `deleted`, is a `TypeError` naming the route. Both as the Python package does (2026-10-23).

## [4.67.0] - 2026-10-23

### Added

- **The draught's `room` and `proposed` components**: `OwDraughtComponent` is now keel's thirteen, in its order. `room` is the room profile's other elements that reach her (a board entry, a spec, a heart, a vote, a sitting, a member card, a work item that is not open or taken), each there or nowhere; the type missed it since keel shipped it. `proposed` (live 2026-10-23) is every element carrying `x_review_proposed` that reaches her, there or nowhere, whatever section would have held it; `cut.proposed` counts the ones left out, the component unnamed or its budget spent, so a tool handing a draught on can say so. Both are off unless named, as `messages` is: `draught(id, { components: [..., 'room', 'proposed'] })`. `OwDraught.room` and `OwDraught.proposed` are typed.

### Fixed

- **`OwDraughtItem` nests the element**: keel has served each draught row as `{ via, circles?, her_links, grade, dated?, element }` since the route shipped, and the type spread the element's fields onto the row instead. Read `row.element.name`, not `row.name` (which was `undefined` at runtime all along); TypeScript code that read the spread form now fails to compile where it was already wrong. In the same way `OwDraught.character` is `{ self, grade, element }`, and optional (absent unless `self` is served), `work` rows carry `packet` (the work item's `x_packet_elements`), `messages` rows carry `author` (`membership`, `kind`, `role`), and rows may carry `circles`. Read from keel's `elements/draught.py` and its OpenAPI `Draught` schema; nothing at runtime changed.
- Tests: `components: ['room', 'proposed']` is sent as `components=room,proposed`; the published `OwDraughtComponent` lists keel's COMPONENTS in order; the nested rows, `cut.proposed`, `character.element`, `packet`, `author` and `circles` compile against the built `.d.ts`, and a spread read and an unknown component do not. Watched failing with `'proposed'` cut from the type.

## [4.66.0] - 2026-10-23

### Added

- **`createAccountWorld({ name, pin?, keyName?, source?, producer? })`** (account token): `POST /account/worlds` makes a world on the account with its one write key. Sent in keel's spelling, only the keys given (`keyName` as `key_name`: 1 to 80 characters, trimmed, `null` for none; `source` and `producer`: the folder format's provenance lines, each an object or `null`, kept on the World and served by `getWorld()` as `origin`). `pin` only while the account has no PIN (it becomes the account PIN); an account with one must leave it out. Either mistake is a 422 with `err.param === 'pin'` and nothing made, so a tool that cannot tell which account it holds sends without `pin` first and again with it on that 422, as Atlas's Make online does. Returns `OwCreatedAccountWorld`: the world's row as `listAccountWorlds` lists it, plus the full write key once in `key`. No Idempotency-Key (the document declares none), and neither `X-OW-Agent` nor `X-OW-Client` (it declares neither here). keel's document gives the 201 no schema, so the type is read from keel's handler. A world key is a `TypeError`, as is an unknown option or a missing `name`, before anything is sent. Atlas can retire its own `AccountClient.createWorld` for it.
- **The world's queue lists new elements written as proposed** (live 2026-10-23): `worldProposals()` now returns `OwWorldProposalList`, whose rows are `OwWorldProposalRow`, told apart by `kind`: `OwProposal` (`kind: 'proposal'`) or `OwProposedNewElement` (`kind: 'new_element'`: an element carrying `x_review_proposed`, its `by`, `evidence` and `expires` the mark's words, `state` `open` or `lapsed`). One order, newest first by `created_at`; the cursor is opaque and goes back as it came (an old bare proposal id still reads). `listProposals` keeps `OwProposalList`: one element's proposals only.
- **`reviewNewElement(type, id, { decision, reason? })`**: `POST /{type}/{id}/review`, a keeper (the owner or a co-builder, with the PIN) settles a new element written as proposed. `accept` clears the mark and returns `{ element }`; `decline` deletes the element and returns `{ deleted }` (its id); the reason is answered back and kept nowhere. Sends `X-OW-Client`, as the document lists, and no `X-OW-Agent`. A `decision` other than `accept` or `decline`, or an unknown key, is a `TypeError` before sending. Type `OwReviewed`, options `OwReviewInput`.
- **`err.isNotProposed`**: 422 `not_proposed`, the element carries no mark to settle. `isProposedOnly` (403) also answers the seat the mark names.
- **`OwProposal.kind`** (`'proposal'`) and **`OwProposal.omitted`**: a row's `fields` now holds only what differs from the element when proposed, and `omitted` names the fields an upsert left out that were not empty (each in `fields` at its empty value, so an accept empties it; `[]` for a patch, a link edit or `propose`). A propose with nothing new is a 422 with `param: 'fields'`; a seat's write that changes nothing under the world's switch answers 200 with the element and makes no row.

### Changed

- `worldProposals()`'s answer type is `OwWorldProposalList` instead of `OwProposalList`: TypeScript code that reads a proposal's own keys (`fields`, `base`) off a queue row now narrows on `row.kind === 'proposal'` first. The wire changed under it on keel's side: the 4.65.0 type described rows keel no longer sends alone.
- Tests: the body sent for each `createAccountWorld` option alone and together, `null` included, an `undefined` option left out; the PIN dance's 422 surfacing with `err.param` `'pin'`, then the retry with it; the headers on the create (no agent, client or idempotency header); the queue's two kinds and its cursor; both review decisions, their headers and their refusals; the published types. Watched failing on 30 mutants, each restored byte for byte.

## [4.65.0] - 2026-10-23

### Fixed

- **`patchWorld` takes a `getWorld()` body back again** (live 2026-10-23). keel's `GET /world` now serves `origin`, and a PATCH naming it is a 422 (an unknown key), so a world body read and sent back failed. `patchWorld` now leaves out `origin`, and `id` too: keel answers `id` with the same 422 (it is not a key PATCH takes), so the round trip 4.57.1's entry promised never held for a whole body. `owner_character` is still sent.

### Added

- **`OwWorldMeta.origin?: OwWorldOrigin`**, read-only: where the world first came from, `{ source, producer }`, both keys always present, each the folder format's provenance line (spec 4.2) as the tool that made the world from a folder gave it, or `null`. Types `OwWorldOrigin`, `OwWorldSource` (`server`, `world`, `at`) and `OwWorldProducer` (`tool`, `version`, `input`), each open to keys keel keeps as given. The origin is written as the plain keys `source` and `producer`: `patchWorld({ source, producer })` sends them as given (an object, or `null` to clear).
- **The World's extension keys on `OwWorldMeta`**: `x_*`, `atlas_*` and `shadow_*`, typed `unknown` by template-literal index signatures (the first is `x_names`, the names profile `typeWord` reads). `patchWorld` sends every one as given, `null` included (keel removes the key); over keel's 64 KB cap on the whole store the answer is a 422 with `param: extensions`.
- Tests: a full `GET /world` body sent back sends neither `origin` nor `id` and keeps `x_names`; `source`, `producer` and a key of each extension prefix pass untouched, `null` included; the published types declare `origin` and its two keys, and the documented calls (`patchWorld(await getWorld())`, `patchWorld({ source, producer, x_names })`, `typeWord(world, …)`) compile against the built `.d.ts`. Watched failing on mutants: `origin` and `id` each out of the strip list, `origin` out of `OwWorldMeta`, and a narrowed `patchWorld` parameter.

## [4.64.0] - 2026-10-23

### Changed

- **Every options object in the package now refuses an unknown key**, not only the client's typed methods (4.51.0 to 4.53.0): `readWorldFile`, `parseDate`, `resolveCalendarLens`, `lookupWorld`, `renderElement`, `planPhoto`, `preparePhoto`, the client's `request()` escape hatch, `listAll` (with its own keys: a `cursor` it was handed was overwritten unread), the deprecated `tokens.consume` and `new OwSignInError`'s third argument throw a `TypeError` naming the function, the key and the keys it takes, before anything is read, decoded, parsed or sent. A dropped key was never harmless: `readWorldFile(bytes, { maxbytes: 1e6 })` read with the 2 GiB budget, `parseDate(cfg, input, { Now: 12 })` parsed as if the world had no now, and W11's `list('character', { name__icontains })` read every Character and a cleanup script deleted 99 of them (2026-10-22). A plain-JavaScript caller passing a misspelt key will now see a `TypeError` where the call used to run with the default; TypeScript callers were already refused at compile time. `writeWorldFile` and `typeWord` keep their refusals on the same shared check; `typeWord`'s message now reads like the others (`typeWord: unknown option 'plural'. The keys are supertype, many.`).
- Tests: one test calls every options parameter of the exported surface with `{ __unknown__: 1 }` and asserts a `TypeError` naming the key, nothing sent; a second reads `src/index.ts` with the TypeScript checker and fails on any exported object parameter that is neither in that list nor named as data (a calendar config, a world index, an element), so a new options object cannot ship unfenced. Watched failing on mutants of the `readWorldFile`, `parseDate`, `preparePhoto` and `request()` fences, and on an exported options function added without one.

## [4.63.0] - 2026-10-23

### Added

- **`writeWorldFile(files, topDir, { includePrivateRecords })`**, OW-8's private clause (folder format spec v0.3.15, §4.5 rule 11 and §4.7). By default the writer now leaves out, whole, every `records/<producer>/` directory whose entry in `records/RECORDS.json` says `"private": true`, so a tool's own notes do not travel the first time a world is shared. `RECORDS.json` itself travels byte-exact, its private entries kept, so a reader can see a producer was left out. Only the boolean `true` marks a directory private (`"true"`, a string, does not). A producer's name matches its directory by the archive's one fold (NFC, then simple case folding), so a manifest's `Fold` leaves out `records/fold/` on a disk that ignores case. With `includePrivateRecords: true` every record travels as before and the manifest is not read. No manifest, nothing is private. Type `OwWriteWorldFileOptions`.
- **A manifest the writer cannot read is refused, not guessed at**: a `RECORDS.json` that is not JSON, not an array, holds an entry that is not an object, or marks an entry private without a producer name throws a `TypeError` naming the file and the option, having written nothing, unless `includePrivateRecords: true` is passed. A world whose manifest is in an older shape now needs the option to be written. The options object refuses an unknown key, and an `includePrivateRecords` that is not a boolean, with a `TypeError`, before anything else.
- Tests: the conformance set's four private cases, written from its `sources.private` world (each source file checked by its sha256): the default side equals `pass-OW-8-private-left-out` and the asked side `pass-OW-8-private-asked`, entry for entry, and neither is `fail-OW-8-private-partial` or `fail-OW-8-private-manifest-rewritten`. Also the string `"true"`, a producer whose name is a prefix of another's, no manifest, each unreadable manifest refused and carried when asked, and the options. Each behaviour watched failing on its own mutant.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.49`** (same canonical 00.33.00; no schema file moved, no generated type changed, `ONLYWORLDS_VERSION` still `'00.33.00'`). The `.owworld` conformance set grows to 85 zips with the four OW-8 private-records writer cases on `sources.private`; none of the earlier 81 moved.

## [4.62.0] - 2026-10-22

### Added

- **`typeWord(world, type, { supertype, many })`**, the names profile's reader (schema-dist `profiles/names.md`): a world's own word for a type, from `x_names` on the World (a `getWorld()` body, keel serving `x_` keys on the World, or a folder's `world.json`). The supertype's entry first, matched trimmed and without regard to case (the room profile's one definition, shared with `isRoomElement`), then the type's entry, else `null`: print the standard's name. `many: true` gives the plural, `one` when the pair has none. A value that is not a names map is `null` everywhere; a bad entry or an unknown slug is ignored. The options object refuses an unknown key with a `TypeError`. Types `OwNamesMap` and `OwWordPair`. Display only: the API, the folder, the schema and every id keep the standard's names.
- Tests: the profile's 23-case fixture, read from the vendored distribution, as its own test; no world, no map and an unknown option.

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.48`** (same canonical 00.33.00; no schema file moved, no generated type changed, `ONLYWORLDS_VERSION` still `'00.33.00'`). The distribution gains `profiles/names.md` and `profiles/names.fixture.json`, the names profile, and `profiles/checks.md` names the Charter as keel does: the newest Law with supertype `Charter` made by the owner or a co-builder, by `created_at` then id.

## [4.61.0] - 2026-10-22

### Added

- **`delete(type, id, { ifMatch })`** (live 2026-10-22 21:3x): `DELETE` reads `If-Match` exactly as `PATCH` does. With the element's `change_seq` as you read it, a delete of an element someone changed since is refused, `OwPreconditionFailedError` (412) with `current`, nothing deleted; on an element already gone it is the idempotent 204. Under a world's proposals switch a delete is never a proposal. The options object refuses an unknown key like every other.
- Tests: the header sent and left out, the unknown option, the 412; each watched failing with the header dropped. The wire gate now reads from keel's document which Character operations take `If-Match` (it held a hand list of two and missed this one) and fails on 4.60.0.

## [4.60.0] - 2026-10-22

### Added

- **`OwFrontDoor`, and `front_door` on `OwMe` and `OwAgentJoined`** (live 2026-10-22 20:1x). `me()`, `setMyCharacter()` and an agent's `redeemJoin()` answer carry the world's front door for the key: `sponsor` (`{id, kind, name}` of the person who answers for a seat, or null), `sponsor_character`, `my_character`, `charter` (the world's Charter, every member's to read: read it first) and `charter_skill` (up to five Objects the Charter names). Every id is one the key may read; anything hidden is null or left out. Types only: the client already passed the body through. Required on both types, as keel's document declares it; a hand-built `OwMe` in a consumer's test needs the field.

## [4.59.0] - 2026-10-22

### Changed

- **`API-Pin` is sent only where keel checks it** (ruled 2026-10-22). keel verifies a PIN wherever one is sent (argon2, 64 MiB each), and on 2026-10-22 scripts reading with the PIN OOM-killed staging on a cold cache after a restart. The client used to send a configured `apiPin` on every request. It now sends it on every request whose method is not GET (every write: elements, links, bulk, adopt, hide and unhide, media and file tickets, seats, world links, proposals, `setMyCharacter`, `mintWorldKey`, `patchWorld`, and any route added later), on `GET /me` (`me()`, the connection test: keel checks a PIN there when sent), and on every request of a 10-digit legacy key (v1 parity: such a key needs the PIN on reads of a world with a PIN). Any other read from an `ow_w_`, `ow_r_` or member key goes without it; an account token never sent it and still does not. The rule is derived in `request()` from the method and path, so a raw `request()` call follows it too. No API changed.
- Tests: `test/api-pin.test.mjs`, five, on a recorded fetch: eight reads, `me()` and ten writes across POST, PATCH, PUT and DELETE, for an `ow_w_` key with a PIN, a legacy key with a PIN, an `ow_r_` key with none and an account token with one configured; and raw `request()` GETs to other paths, `/me` and other methods. Two existing tests that expected the PIN on a GET now expect none. Mutants: the PIN on every request again fails four tests; without the `/me` clause, three; without the legacy clause, one.

## [4.58.0] - 2026-10-22

### Added

- **The proposed change** (live 2026-10-22 16:25). Six calls: `propose(type, id, { fields, evidence, expires? })` (any member key that reads the element; `fields` cleaned as a PATCH body is; `Idempotency-Key` only when given), `listProposals(type, id, { limit?, cursor? })`, `worldProposals({ state?, since?, element?, limit?, cursor? })` (the queue, newest first; keepers see every row, others their own), `acceptProposal(type, id, pid)` (`{ proposal, element }`: the keeper's own write, one feed row), `declineProposal(type, id, pid, { reason? })` and `withdrawProposal(type, id, pid)` (204). Types `OwProposal`, `OwProposalList`, `OwProposed`, `OwProposalState`, `OwProposalQuery`, `OwWorldProposalQuery`, `OwProposalAccepted`. Every options object refuses an unknown key with a `TypeError` before anything is sent. `X-OW-Client` goes on `propose` and accept, where the document lists it; `X-OW-Agent` on none of them.
- **A write held as a proposal is an error, never a body.** Under the world's **AI seats propose, a person accepts** switch an agent seat's `patch`, `upsert` or `editLinks` answers `202`: the client throws `OwProposedError` (`status` 202, `proposal`, `isProposed`) rather than returning something that is not the element; a `202` with no proposal in its body is a plain `OwApiError` 202. A `/bulk` slot with `status: 202` is left in the result as the document shapes it, typed. `create`, `adopt` and `delete` are not read for a 202: the document gives them none.
- **Five codes**: `isStaleProposal` (`OwStaleProposalError` with `conflicts: [{ field, base, current }]` and `current`, parsed like the 412), `isOwnProposal`, `isProposedOnly`, `isTooManyOpen`, `isFieldNotVisible`.
- **`OwWorldMeta.agent_writes_proposed?: boolean`**, read-only; `patchWorld` strips it with `slug`, `public_page`, `public_read` and `agent_narrator_rule`.
- Tests: 20 on a recorded fetch, 18 red first; two mutants caught. Live on production with the demo key, reads only: `getWorld()` carries `agent_writes_proposed: false`; the queue answers `404` to a read key with no member, as the document says. Not exercised live yet: `propose`, accept, decline, withdraw and the `409` (staging does not serve the proposed change at release time; a round-trip script waits for it). Not wired yet: the queue's `ETag`/`If-None-Match` (a conditional `worldProposals`, on the `changesHead` pattern, when a poller asks).

## [4.57.2] - 2026-10-22

### Changed

- **Schema repinned to schema-dist `v0.33.0-dist.47`** (same canonical 00.33.00; no schema file moved, no generated type changed). The distribution gains `profiles/checks.md` and `profiles/checks.fixture.json`, the checks profile: a work world's Charter carries its house rules as `x_checks_rules`, beside the sentences a person reads. `profiles/room.md` now defines "trimmed and without regard to case" once, for every profile that folds like the room's pairs: trimmed is leading and trailing whitespace removed, nothing inside touched; without regard to case is the trimmed value after simple case folding.

### Fixed

- **`isRoomElement` trims Unicode White_Space exactly**, the 25 code points of the property, at both ends of the type and the supertype. It used JavaScript's `trim()`, which also strips U+FEFF, a byte order mark. As ruled 2026-10-22, a byte order mark stays, so a supertype `"\uFEFFMessage"` is no longer a room element; `" Message\u3000"` still is, and a leading U+200B (zero width space, not White_Space) still is not. The room fixture's 23 cases answer as before.

## [4.57.1] - 2026-10-22

### Fixed

- **`patchWorld` strips `public_read` and `agent_narrator_rule`** beside `slug` and `public_page`: keel answers both as unknown fields (a 422 naming the key; `agent_narrator_rule` measured on staging, `public_read` by keel's own rule), so a world body read with `getWorld` and sent back now round-trips. `owner_character` is accepted by the server and is still sent.

## [4.57.0] - 2026-10-22

### Added

- **The conditional head poll** (live 2026-10-22): `changesHead()` keeps the last head read's `ETag` per client and sends it back as `If-None-Match` on the next one, exactly as received (keel's 200 sends a weak `W/"821:-"`; nothing is quoted, parsed or compared). keel's tag is `"<head>:<epoch>"`, so a view change moves it as a new change does. When nothing moved, keel answers 304 Not Modified with no body, and `changesHead()` returns the `head`, `cursor` and `epoch` of the last 200 with `unchanged: true`; every 200 says `unchanged: false`. keel refunds a 304 against the request budget, so a poll that mostly finds nothing costs little. A 409 `resync_required` from `changesHead()`, `changes()` or `changesAll()` clears the held tag, so the next head read is a full 200 with `epoch_reason`. A 304 while no tag is held is an `OwApiError` with status 304, never a made-up head. The client still never polls or sleeps on its own: the interval is the caller's.
- **The public page on `OwWorldMeta`** (live 2026-10-22), both read-only: `slug` (`string | null`), the page's address, onlyworlds.com/w/<slug>, null while the page is off, and also a keyless `?world=` value; `public_page` (the new `OwWorldPublicPage`), the page as its owner set it: `on`, `palette` (midnight, daylight, parchment, brass, dusk, or null for the house's), `hero` (one plain line), `sections` (the types shown in order, empty for all), `pin` (an element id or null) and `index` (always false for now), every key present with the page off. Both are set by the owner on the world page; `patchWorld()` strips them, so a body read from `getWorld()` stays writable.
- **`request()` gains two options**: `ifNoneMatch` (a tag sent as `If-None-Match` as given) and `onEtag(etag, status)` (called with each response's `ETag` and status before the body is read; with it given, a 304 returns null instead of throwing). Every other path is unchanged.

### Changed

- **`changesHead()`'s return type gains `unchanged: boolean`**, beside `head`, `cursor`, `epoch` and the optional `epoch_reason`.

## [4.56.0] - 2026-10-22

### Added

- **The client's name** (live 2026-10-22): a constructor option `client`, default `'sdk'`, sent as `X-OW-Client` on every element write (`create`, `upsert`, `patch`, `delete`, `editLinks`, `bulk`, `adopt`) and on no read. keel stores it on the element as `changed_client`, so a reader can tell which tool made the last change (`new OwV2Client({ ..., client: 'atlas' })`). The rule is keel's, exact here: lower case letters, digits and hyphens, 1 to 32 characters (`[a-z0-9-]{1,32}`). Anything else, a capital, a space, an empty string, 33 characters or a value that is not a string, is a TypeError at construction naming the option and the rule, and nothing is trimmed; keel's own fence for a stranger's header is to store null, never a 422. The name is the client's claim about itself, never proof; it changes no door and no permission, and `agent` still decides `X-OW-Agent`.
- **`changed_client`** on `OwElementBase` (`string | null`, server-managed, read-only, beside `changed_by` and `changed_via`): the name the last write gave, null when it gave none or one outside the rule, for keel's own writes, and for changes from before names were recorded. Sent back in a write it is ignored. **`deleted_client`** on a `/changes` delete (`OwChangeDelete`, beside `deleted_by` and `deleted_via`), the same for the delete; null on a `hidden` row.

### Changed

- **The constructor refuses an unknown key by name**, as every options object has since 4.52.0: `new OwV2Client({ clinet: 'atlas' })` is a `TypeError` naming the key and the eight the constructor knows, where it fell back to the defaults silently before. Every known caller (Atlas, Lantern, the toolkit) passes known keys only.
- **Schema repinned to schema-dist v0.33.0-dist.46** (same canonical 00.33.00). The dist's example export (`example/world-export.json`) gains `changed_client: null` on its bodies, `walk/lint_folder.py`'s server-key set names `changed_client`, and the README's sentence on server keys names it; `VERSION` and `MANIFEST.json` carry the new serial; no schema file moved. Generated output moves its provenance lines and gains `changed_client`.

## [4.55.0] - 2026-10-22

### Added

- **The room profile** (schema-dist `profiles/room.md`, serial 45; ruled 2026-10-22): `ROOM_PAIRS`, the eight type-and-supertype pairs a parlor puts in a world (narrative/Message, narrative/Board, relation/Work item, construct/Spec, relation/Heart, relation/Vote, event/Sitting, character/Member), and `isRoomElement(el)`, true when an element's type and supertype, each trimmed and compared without regard to case, match one of them **and** it carries the mark `x_room_of` (the id of the world or sitting the room belongs to) as a non-empty string. A pair without the mark is lore (a novel's letters are Narratives with supertype Message); a mark without a pair is not a room element. The pair match is the whole word, a missing or empty supertype is never a room element, and a Law with supertype `Charter` stays lore. A lore view leaves room elements out unless the person asks; the room's own views show them whole. A convention on the 22 types: no type, field or wire change. `ROOM_PAIRS` is generated from the fixture's `pairs` and checked at codegen against the page's table (they must agree, or codegen exits 1); the mark's name is generated from the fixture's `mark.field` and checked against the page. Case is folded by Unicode simple case folding (`simpleCaseFold`), the same fold as the Python package's `is_room_element`. A new test replays the fixture's 23 cases from the vendored dist.

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.45** (same canonical 00.33.00). The dist adds `profiles/room.md` and `profiles/room.fixture.json`; `VERSION`, `README.md` and `MANIFEST.json` carry the new serial; no schema file moved. Generated output moves its provenance lines and gains `ROOM_PAIRS` and the mark's name. Serial 44, the pairs without the mark, was superseded within the hour and is skipped.

## [4.54.0] - 2026-10-22

### Added

- **`Zone.shape`** (canonical 00.33.00, a minor step of the standard): a string in Zone's Scope section beside `role`, saying how the zone's markers are joined. `"polygon"` is a closed area (the last marker joins the first), `"line"` an open path drawn in marker order; lowercase. Empty, absent or any other value means not stated, and a reader draws a polygon. Generated as `shape?: string` on `ZoneV2`, `FIELD_SCHEMA.zone.shape` (`{ type: 'text' }`), and in Zone's `Scope` entry of `ELEMENT_SECTIONS`. `ONLYWORLDS_VERSION` is `'00.33.00'`.

### Changed

- **Schema repinned to schema-dist v0.33.0-dist.43** (canonical 00.33.00). Only `schema/zone.yaml` and `schema.json` moved, by the one field; `VERSION`, `README.md`, `example/world-export.json` and `MANIFEST.json` carry the new version; nothing else.

## [4.53.3] - 2026-10-22

### Changed

- **Schema repinned to schema-dist v0.32.2-dist.42** (same canonical 00.32.02; fixtures/owworld gains `fail-OW-6-marker-bom`, a `mimetype` marker that starts with a byte order mark, 81 cases; nothing else; no schema file moved). It is the case 4.53.2's fix refuses: the reader rejects it as `marker`, and the set runs 81 of 81. Generated output moves its provenance lines only.

## [4.53.2] - 2026-10-22

### Fixed

- **A `mimetype` marker with a byte order mark is refused** (`marker`, spec §4.7 OW-6). The reader compared the entry as decoded text, and `TextDecoder`'s default strips a leading BOM, so a marker of BOM plus the media type passed; the spec says bytes exactly. Found by the Python package's port of the reader (`onlyworlds` 0.17.0), which refused it. No fixture carries the case yet (proposed for the conformance set).

## [4.53.1] - 2026-10-22

### Changed

- **Schema repinned to schema-dist v0.32.2-dist.41** (same canonical 00.32.02; the dist now carries the `.owworld` conformance set at `fixtures/owworld/`, 80 cases, with `verdicts.json` and `CaseFolding-15.1.0.txt`, and its folder lint names a `world.json` with an `api` block that git tracks; no schema file moved). The set's two newest cases are `fail-OW-14-crc`, an entry whose bytes fail the CRC its headers declare, and `fail-OW-14-stored-short`, a stored entry holding fewer bytes than it declares. The reader already refused both as `not_openable`, naming the entry, and needed no change. The world-file conformance test reads the set from the vendored dist, so it runs in CI too, where it used to skip; it also checks that every zip on disk has a verdict. The fold table's test and generator read the dist's `CaseFolding-15.1.0.txt`, the same file the SDK held, and the table is unchanged. Folder spec §4.7 is RULED (v0.3.13). Nothing in the published package changes but its version and these documents: `codegen/` does not ship.

## [4.53.0] - 2026-10-22

### Changed

- **The last seven options objects refuse an unknown key** too: `patch` and `editLinks` (`ifMatch`; the edit itself is `{add, remove}`), `uploadImage`, `createFileTicket`, `uploadFile`, `createWorldLink` and `createSeat`. With 4.51.0 and 4.52.0 every method of the client that takes an object now names a stray key before anything is sent; a client that drops a key it does not know has no place left.

## [4.52.0] - 2026-10-22

### Changed

- **Every options object refuses an unknown key** the way `list()` did in 4.51.0: `draught`, `get`, `create`, `bulk`, `changes`, `changesAll`, `removeImage`, `redeemJoin`, `signInWithPassword`, `mintWorldKey`, `signInWithOnlyWorlds`, `completeSignIn`, `ask` and `sort` throw a TypeError naming the key and the known keys before anything is sent. A dropped key was never harmless: `atomc: true` ran a batch non-atomically, `idempotency_key` let a retry create twice, `afetr` read the whole feed, `mode` misspelt widened a draught to the caller's view. TypeScript callers were already refused at compile time; this is for plain JavaScript.

## [4.51.0] - 2026-10-22

### Changed

- **`list()` and `listAll()` refuse an unknown top-level key** with a TypeError before anything is sent, naming the key and where a wire filter goes (`filter: { name__icontains: ... }`). Until now an unknown key was dropped without a word, so a plain-JavaScript caller who wrote `list('character', { name__icontains: 'probe' })` got every Character, unfiltered, and TypeScript's compile-time check was the only fence. A cleanup script written that way deleted 99 Characters on a test world on 2026-10-22; this is the SDK's half of the lesson. A caller who passed a stray key by accident now hears about it; the known keys are `limit`, `cursor`, `ids`, `createdBy`, `expand`, `fields`, `filter`, `viewAs`.

## [4.50.0] - 2026-10-22

### Added

- `setMyCharacter(characterId | null)`: `PUT /me/character`, a person member's pick of the roster Character that is them in this world; answers the `/me` body. `err.isCharacterHidden` for the 422 `character_hidden` it and the member PATCH answer.
- `hidden?: true` on every element body (`OwElementBase`): present only when the owner or a co-builder hid the element and this reader still sees it; never on other readers' bodies, ignored in a write.
- `site` joins `OwWriteDoor`: a write or delete the owner made signed in on onlyworlds.com.

## [4.49.0] - 2026-10-22

### Changed

- **The world file follows Folder Format §4.7, the `.owworld` archive**, and gives the spec's verdict and cause on every one of the 74 fixtures in its conformance set (`owworld-fixtures`), plus its three on-demand floor cases.
  - The reader parses the central directory itself (zip64 included) and runs every check on names, kinds, methods and sizes before it inflates anything.
  - Six new refusal causes join `OwWorldFileReason`: `duplicate` (OW-17), `collision` (OW-18: NFC, then simple case folding), `link` (OW-20), `method` (OW-21), `name` (OW-22) and `marker` (OW-6). A `Record<OwWorldFileReason, …>` in a caller needs the six new keys.
  - The OW-18 fold is the C and S rows of Unicode's CaseFolding.txt 15.1, built in as a table, never the runtime's casing, so a fold a newer Unicode adds stays out until the pin moves (ruled 2026-10-22). `simpleCaseFold(text)` exports it.
  - Files beside the world's folder are ignored, no longer `more_than_one` (OW-4). A `world.json` under `records/` is a producer's data, not a second world (OW-5). A spanned archive is `not_openable`. An entry that inflates past the size it declares is `too_big` at any budget (OW-14).
  - The default budget is the spec's floor: `WORLD_FILE_MAX_BYTES` 2 GiB (was 1 GiB), `WORLD_FILE_MAX_ENTRIES` 500,000 (was 200,000) (OW-15).
  - A `mimetype` marker is never required. One with other bytes than `WORLD_FILE_MEDIA_TYPE` (`application/vnd.onlyworlds.world+zip`, newly exported) is refused, and the marker is never returned as a file.
  - `files` come back in code point order (the UTF-8 bytes of the name), not UTF-16 order.
  - The writer gives one set of bytes for one input (OW-12, OW-13). It places the `mimetype` marker first and stored, orders entries by the UTF-8 bytes of their names, and stamps every entry 1980-01-01 00:00 (was the clock).
  - The writer writes only `world.json`, `elements/`, `spatial/`, `media/`, `records/` and a tool's dot-folder it is handed (OW-7). It leaves out any other file, and a dot-name or `.meta` inside a content folder. It refuses a `name` or a `collision` as the reader would.

## [4.48.1] - 2026-10-22

### Changed

- Schema repinned to schema-dist `v0.32.2-dist.37` (canonical 00.32.02 unchanged, so no type, field or constant moved): the dist added `profiles/` (identity, calendar with its fixture, packet, review), its folder lint reads known-of stubs and never `records/`, and its export example carries `source` and `exported_as`. The generated headers, `SCHEMA.md` and `AGENTS.md` name the new pin.

## [4.48.0] - 2026-10-22

### Added

- `listHidden()`: `GET /world/hidden`, the world's hidden elements newest first as `OwHiddenRow[]` (`type`, `id`, `set_at`, `set_by`). Any key of the owner's or a co-builder's; served with `Cache-Control: no-store`, so read it each time. For the parlor, whose host room marks what it hid (2026-10-22).

## [4.47.0] - 2026-10-22

### Added
- `draught(characterId, policy)`: `GET /character/{id}/context` (live 2026-10-22 02:05), one Character's context in one read, typed as `OwDraught` with the policy's seven keys (`components`, `mode`, `asOf`, `undated`, `since`, `budget`, `depth`) as `OwDraughtPolicy`.
- `list` takes `ids` (1 to 200, the list's own order; one the key cannot see is absent) and `createdBy` (a membership id, or `'owner'`), the two list filters of the same PR; both were already reachable through `filter`.

## [4.46.0] - 2026-10-22

### Added
- **Sign in with OnlyWorlds** (live 2026-10-22 01:50): `signInWithOnlyWorlds({ clientId, redirectUri, resume, storage, navigate })` mints `state` and a PKCE S256 verifier, keeps them under the client id in `storage` (sessionStorage by default; required in Node), refuses a `redirectUri` that is not an `https:` string before sending, and sends the browser to `/signin/authorize`. `completeSignIn({ clientId, storage, url })` on the callback page checks `state` and the page, takes `code` and `state` out of the address bar, trades the code once at `POST /api/v2/auth/token` with no credential, and returns `OwSignInResult` (`token`, `account`, `resume`); the record is cleared either way and the SDK keeps no token. `OwSignInError` gains `invalid_grant` and `state_mismatch`. `pkceChallenge` and `base64url` exported.

## [4.45.0] - 2026-10-22

### Added
- `hide(type, id)` and `unhide(type, id)`: the hidden mark's writes, `PUT` and `DELETE /{type}/{id}/hidden`, for the parlor (2026-10-22). 204; the element's body and `change_seq` do not move.
- `listAccountWorlds()` (`GET /account/worlds`, `OwAccountWorld[]`: owned and shared worlds with their keys by name and last four) and `mintWorldKey(worldId, { scope, name })` (`POST /account/worlds/{id}/keys`, `OwMintedKey` with the full key once), the two account routes Atlas and the parlor hand-rolled. Account token only.

## [4.44.0] - 2026-10-22

### Added
- `changes({ after })` and `changesAll(since, { after })` (live 2026-10-22 00:55): `GET /changes?after=<ISO time>` returns only the changes made at or after that time, a filter and not a position: order, `cursor`, `has_more` and `head` are unchanged, and the window is read by passing the cursor back as `since` with the same `after`. A bad value is a 422 naming `after`.

## [4.43.0] - 2026-10-22

### Added
- `adopt(type, id, member)`: change who made an element, `POST /{type}/{id}/adopt` with `{member}` (live 2026-10-22 00:43). `member` is a membership id of the world or `'owner'` (`created_by` null). The owner's key or a co-builder's with its PIN; a contributor's is 403 `not_author` (`isNotAuthor`). Returns the updated element; the write takes a new `change_seq` and the feed carries the element with its new `created_by`.
- `createWorldLink`'s `maxUses` is documented for person links too (live the same hour): 2 to 50 lets in that many accounts, each joining once with the link's role. The client sent it already; the comment said player links only.

## [4.42.4] - 2026-10-21

### Fixed
- **`parseDate` refuses a date the typed era does not hold**, rather than reading its number as an absolute year in another era. With a down era Before Gate turning on 6 Frost, "10 Thaw, 1 BG" read as step 39 ("10 Thaw, 2 AG") and "3 Frost, 0 BG" as "3 Frost, 1 BG"; both now answer `not a date in Before Gate`. The absolute reading stays for a step in no era, where `formatStep` prints the absolute year. No date `formatStep` prints changes how it parses: 20,826 round trips over the profile fixture's calendars read the same before and after. Found in Atlas 1.67.1 (2026-10-21).

## [4.42.3] - 2026-10-21

### Fixed
- **`parseDate` reads a down era's dates back to the step they were written from, with a mid-year pivot too.** 4.42.2 moved the display count to the year holding the step before the pivot, and the parse kept the old count, so with a mid-year pivot every date before it parsed back one year early ("6 Frost, 4 BG" read 20 steps early on a 20-step year). Year-boundary pivots were never affected. Found while porting 4.42.2 to the Unity SDK and confirmed on this kernel (2026-10-20); a round-trip test now holds every step on both sides of the pivot.
- `redeemJoin`'s doc names a full world's refusal as 422 `world_full` (`isWorldFull`), as keel answers since the party link; it said `invalid_request` (2026-10-20).

## [4.42.2] - 2026-10-20

Two calendar reading fixes, found writing the `atlas_calendar` profile's conformance fixture (2026-10-20).

### Fixed
- **A down era has no year zero, even when its pivot falls mid-year.** Its year is now counted from the year holding the step just before the pivot, which reads `year_base` (1 by default). With the pivot mid-year, the earlier steps of the pivot's own year read year 0 ("0 BG") and every year before it one lower; with the pivot on a year's first step, nothing changes. The mirror of an up era, whose first partial year is year 1.
- **Equal-start eras resolve by a stated rule:** an up era over a down one, then the later era in the list. The comparator returned `-1` for any pair led by an up era, so two eras of one direction came out in the sort's order rather than the list's.

## [4.42.1] - 2026-10-20

The calendar reader refuses what the `atlas_calendar` profile refuses (schema-dist `profiles/calendar.md`; found by the Unity SDK's port, 2026-10-20).

### Fixed
- **`readCalendarValue` / `readCalendarConfig` no longer throw on a falsy `eras` or `intercalary`** (`false`, `0`, `""`): it threw a `TypeError` where the profile says a reader refuses and shows bare numbers. It now returns `null`.
- **A step is an integer, so the reader now refuses** an era whose `start` or `end` is not a whole number, a `year_base` other than `0` or `1` (a string `"1"` printed as `"01"` before), and month or weekday names that are not strings. Atlas writes none of these; the Unity SDK refuses them the same way.

## [4.42.0] - 2026-10-20

Schema 00.32.02 (2026-10-20): repinned to schema-dist v0.32.2-dist.29.

### Changed
- **A Narrative's `start_date`** reads "Date when the narrative is first told or recorded, measured in world TIME units; the span it recounts lives on its events" (it read "Date when the narrative begins"), and **its `end_date`** reads "Date when the narrative stops being told, measured in world TIME units; empty while it is still told" (it read "Date when the narrative ends"), in the generated doc comments and `SCHEMA.md`. No field, type or link changed.
- **`ONLYWORLDS_VERSION`** is `'00.32.02'`. It is an `as const` export, so its literal type moves too, which is why this is a minor and not a patch.

## [4.41.0] - 2026-10-20

A known-of stub's public fields, live in production, and schema-dist v0.32.1-dist.28, which publishes them.

### Added
- **`PUBLIC_FIELDS`** (generated from the distribution's `presentation.json`, `types.<type>.public`): per element type,
  the fields onlyworlds.com shows on a known-of stub besides the base fields, with their values, as a readonly
  `as const` array; all 22 types present. A Character's are `physicality`, `height`, `weight`, `species` and
  `reputation`; every other type's list is empty for now. Platform behaviour, not a default to override. Codegen
  exits 1 on a tree without the sidecar, a type without the key, or a name that is not a field of its type.
- **`err.isKnownOfNotWritable`**: keel's named refusal of a write carrying `known_of`, true or false (422
  `known_of_not_writable`, `param` known_of). This client never sends `known_of` (4.40.0's strip and refusal are
  unchanged), so it reaches you only through `request()`; `/bulk` puts it in the item's slot.

### Changed
- Repinned to schema-dist v0.32.1-dist.28: `presentation.json` gains `types.<type>.public` and `_meta.public`; no
  schema file moved, so the generated interfaces change only their source lines.
- **A stub's description** on `known_of` (the generated doc comment, `SCHEMA.md` and `AGENTS.md`) says a stub
  keeps its type's `PUBLIC_FIELDS` with their values too; it said every other field reads unset.

## [4.40.0] - 2026-10-20

The "known of" stub's client half, live in production since 2026-10-20 13:47.

### Added
- **`known_of?: true`** on `OwElementBase` (generated; `SCHEMA.md` says it too): present, and true, only on a
  stub, an element a guest or player reaches only through its own Character's sheet, one step out. A stub
  keeps `id`, `type`, `name`, `description`, `supertype`, `subtype`, `image_url`, `created_at`, `updated_at`
  and `change_seq`; every other field reads unset (`""`, `null`, `[]`), `created_by`, `changed_by` and
  `changed_via` are null, it has no extension fields, and its files are 404. For Lantern and Atlas, which
  render stubs.
- **`isKnownOf(el)`**: true only for `known_of: true`; absent or anything else is a whole element.

### Changed
- **A stub is never written**: `upsert`, `patch`, `create` and `bulk` throw a `TypeError` before sending a
  body with `known_of: true` (`bulk` names the item, and sends none of the batch). Stripping the marker would
  turn keel's 422 into a write that blanks the element for any key that may write it (an owner pushing a
  player's copy). `known_of` joins the strip list, so any other value of it is never sent.

## [4.39.0] - 2026-10-20

The party link, live in production since 2026-10-20 13:15.

### Added
- The party link (for Lantern's pick screen): one player link for a
  table of players. `createWorldLink(worldId, { reader: 'player', maxUses, characters })`, sent as `max_uses`
  and `characters`: 2 to 50 uses, each player picking one Character from the owner's list, in its order; no
  list, each player names a fresh Character after themselves. A table takes no `character`. A link for one
  sends what it sent before. `OwWorldLink` and `OwCreatedWorldLink` gain a table's `max_uses` and
  `characters` (`{ id, name, taken }`); `uses` counts a table's seats. `OwJoinPreview` gains a table's
  `max_uses`, `uses_left`, `name_required` and `characters` (`{ id, name, image_url, taken }`).
  `redeemJoin(code, { character })` sends the pick; with `name_required`, `name` alone. A pick a live seat
  already plays is 422 `character_taken` (`err.isCharacterTaken`); a pick off the list, hidden or deleted
  since the link was made, or missing, is 422 `invalid_request` with param `character`
  (`err.isCharacterInvalid`, true for that param only); a world with its 50 players is 422 `world_full` (`err.isWorldFull`, its own code at this package's ask, 2026-10-20); the last place
  lost to another player is the one 404 (`err.isNotFound`).

### Changed
- Repinned to schema-dist v0.32.1-dist.27: only `example/world-export.json` moved (its `schema_version` now 00.32.01, 2026-10-20); no schema file moved, so the generated files change only their source lines.

## [4.38.0] - 2026-10-20

Schema 00.32.01 (Titus's word, 2026-10-20): repinned to schema-dist v0.32.1-dist.26.

### Changed
- **An Event's `characters`** reads "Characters who know about the event: they were present, aware of it, or involved in it" (it read "Key characters relevant to the event"), in the generated doc comment and `SCHEMA.md`. No field, type or link changed.
- **`ONLYWORLDS_VERSION`** is `'00.32.01'`. It is an `as const` export, so its literal type moves too, which is why this is a minor and not a patch.

## [4.37.0] - 2026-10-20

The hidden mark, live in production since 2026-10-20 09:24; walked on staging with the mark on, 25 of 25.

### Added
- A `/changes` delete row's `reason` (`OwDeleteReason`: `deleted` | `hidden` | `out_of_view`; keel's hidden
  mark): an element hidden from this reader leaves its copy as a deleted one does, and a GET of it answers 404,
  not 410. `isResyncRequired`'s comment names every case keel now sends it for, not only a guest's.
- `viewAs` on `get`, `list` and `listAll`, sent as `as` (view as): the owner's key reads as a
  member (a membership id), as a Character's guest (a Character id) or as the public (`'public'`). A member key
  gets 403 `view_as_owner_only` (`err.isViewAsOwnerOnly`); an element hidden from that reader is 404, never 410;
  an unknown value is 422. Until keel's hidden mark is on, keel answers 422 (an unknown parameter).
- `err.resyncReason` (`'role'` | `'view'` | `undefined`) and `OwResyncReason`: why `/changes` answered 409
  `resync_required`, from the envelope's `reason` (only while keel's hidden mark is on).
  `epoch_reason` beside `epoch` on `OwChangesPage` and on `changesHead()`'s answer: why the epoch last moved.

### Changed
- The resync instruction adds the hidden mark's reasons to 4.36.1's keep (Titus, 2026-10-20): after a
  409 `resync_required`, walk again from the start; reason `role` (the key's own role or membership moved):
  keep what the local copy holds that the walk no longer names; reason `view`, or a delete row with reason
  `hidden`: drop it; no reason (keel's hidden mark off): keep it, a reset never empties a copy. A tool never
  empties a copy on its own. `isResyncRequired`'s comment and the `changes`,
  `changesHead` and `OwChangesPage` comments say so.

## [4.36.2] - 2026-10-20

### Changed

- `pinExpectation`'s doc comment: a legacy key that can write sends its PIN on every read of a world that has one, whether or not the world is open to read (the demo split). The `'required-for-private-reads'` literal keeps its name until 5.0, since renaming a literal in a published union is a type break. A demo-range key is kind `legacy` too and never needs a PIN. No code change.

## [4.36.1] - 2026-10-20

### Changed

- The reset rule in `isResyncRequired`'s and `changes`' doc comments: on a 409 `resync_required`, walk from zero and keep what the local copy holds that the new walk does not name; a reset never empties a copy. It said replace. Keel says keep (Titus's ruling, 2026-10-20: sharing is forward-only). No code change.

## [4.36.0] - 2026-10-20

### Changed

- **`fieldLabel`** keeps a word written all in capitals as written (`STR` reads "STR", `plan_B` "Plan B"), so a custom stat block reads the same in every tool (2026-10-20; Lantern and Atlas both call it). Schema field names are all lowercase, so no schema label changes.

## [4.35.0] - 2026-10-20

### Added

- **`createWorldLink(worldId, { preview })`** and `preview` on `OwWorldLink` (live 2026-10-20): a person or player link with `preview: true` is `/join/<world_id>#<code>`, so a chat that unfurls it shows the world's name and picture; the code stays in the fragment. Absent means off, as keel rules for the API; `true` on an agent link is 422, param `preview`. The wire gate failed on production's document until this release.

## [4.34.0] - 2026-10-20

### Added

- **`fieldLabel(name)`** and **`FIELD_ACRONYMS`**: a field name as the words a tool shows, by the house rule (Titus, 2026-10-20): sentence case, acronyms kept wherever they fall (`birth_date` → "Birth date", `image_url` → "Image URL"). Seeded from Atlas's `humanizeFieldName` as of 1.59.1, so Atlas, Lantern and Council read one copy. The name is taken as given: a tool that hides an extension prefix drops it first.

## [4.33.1] - 2026-10-19

### Fixed
- An `agent: true` client's file uploads now declare it: `createFileTicket` (and so `uploadFile`) sends
  `X-OW-Agent`, the one files route keel's document lists it on, so the file reads
  `added_by.agent: true`. The other files routes and the upload host get no such header.

## [4.33.0] - 2026-10-19

### Added
- `FILE_EXTENSIONS` (every extension a file on an element may end in, to its kind: keel's list, `.yml` and
  `.markdown` included) and `fileKindOf(name)` (the kind, or `undefined`), so a file picker's accept list reads
  the SDK's instead of a copy (Atlas, 2026-10-19).

## [4.32.0] - 2026-10-19

### Added
- **Files on elements**, for Atlas's file list on an element:
  - `listFiles(type, id)`: the element's files, newest first (`OwFileRow`: `id`, `name`, `kind`,
    `size`, `label`, `added_by` with `name`, `membership` and `agent`, `added_at`), as keel sends them.
  - `uploadFile(type, id, file, { name?, kind?, label?, ticket?, onProgress? })`: a ticket from the API,
    then the bytes to the upload host, as `uploadImage` does. Takes a File, Blob, ArrayBuffer or
    Uint8Array; the name is a File's own unless given; the kind comes from the name's extension
    (`.yml` is yaml, `.markdown` is md; anything else not taken is a TypeError before any request).
    `onProgress(loaded, total)` reports the bytes sent through XMLHttpRequest where there is one (a
    browser); elsewhere it is called once, at the end. Returns the host's 201 (`OwUploadedFile`).
  - `createFileTicket(type, id, { name, kind?, size, label? })`: the first step alone. No
    Idempotency-Key, by keel's rule.
  - `fileDownloadLink(type, id, fileId)`: the link (`url`) and when it stops working (`exp`, 5 minutes
    on); the link is the credential, so fetch it when the file is opened and don't keep it.
  - `removeFile(type, id, fileId)`: the world's owner or whoever added the file.
  - `worldFiles()`: every file the key may see, with `used_bytes` and `cap_bytes` for "41 MB of 250 MB".
  - `err.isFileTooLarge` (413 `file_too_large`, over 25 MB) and `err.isFilesFull` (403 `files_full`, the
    world's 250 MB has no room). The world's 200 file tickets a day use up as `err.isQuotaExceeded` (429,
    with `retryAfter`), as image tickets do. The upload host's refusals (409 `exists`, 415
    `unsupported_type`, 401 `ticket_*`) arrive as `OwApiError` with their codes, as the image edge's do.
  - Types: `OwFileKind`, `OwFileAddedBy`, `OwFileRow`, `OwWorldFileRow`, `OwWorldFiles`, `OwFileTicket`,
    `OwUploadedFile`, `OwFileDownload`.
  - An `agent: true` client sends no `X-OW-Agent` on the files routes: keel's document declares it
    on the element writes only.

## [4.31.0] — 2026-10-18

### Added
- **Signing in with a password**: `signInWithPassword({ email | username, password, tokenName })`
  turns an email address (or username) and password into a new account token (`ow_a_`) for this device,
  named `tokenName`, the name the account's tokens page lists it under. It signs in at keel's sign-in service
  (`{baseUrl}/auth/app/v1`), mints the token with that session at `POST /account/tokens`, then ends the
  session, whether the mint worked or not. Only the token comes back (`OwSignedIn`: `token`, `id`, `name`,
  `last4`); the password is sent once and held nowhere. Works on a client with no key, and sends no key
  whatever the client holds. Exactly one of `email` and `username`, else a TypeError before sending.
- `OwSignInError`, with a `reason`: `invalid_credentials`, `email_unverified`, `rate_limited` (with
  `retryAfter` when keel sends it), `offline`, `mint_failed` or `failed`, plus keel's `status` and `code`.
  The password is never in its message or properties. For Atlas's sign-in (atlas #387) and Lantern, which
  carried its own copy. The session's end is cut off after five seconds, so a hung network never holds a
  sign-in whose token is already made. Checked live on production (a sign-in, the token reading the
  account's worlds, revoked and read back as `key_revoked`).

### Changed
- `me()`'s doc names the player kind.

## [4.30.1] — 2026-10-16

### Fixed
- **`changes()` and `changesAll()` hand back every cursor as a string**, as `OwChangesPage.cursor` has
  always said. keel sends the cursor of a page at the head of the feed (an empty page, for any key but
  a guest's) as a number, and it passed through as one: a walk of an up-to-date world returned
  `{ cursor: 818 }`, so a cursor stored and compared as a string could miss. `changesHead()` already
  did this. Found on production with a demo key.

## [4.30.0] — 2026-10-16

### Added
- **A friend with only a link**:
  - `redeemJoin(code, { name?, agentName? })`: redeems a join code that needs no account, at `POST /join`,
    sending no credential whatever key the client holds. The answer's `kind` tells the two apart:
    `OwPlayerJoined` (a read key, `ow_r_`, no PIN, and the Character the player reads as) or
    `OwAgentJoined` (a seat's write key, secret and `.env` lines). Shown once; the code is spent, so a
    lost answer means a new link. Every bad code is one 404.
  - `createWorldLink(worldId, { reader: 'player', character? })`: a player link, guest only; `character`
    is a Character's id or `new` (the default). `OwWorldLink.character` names it on the list.
  - `player` joins the `kind` of `OwMe` and `OwMember`.
- **A client with no key**: `apiKey` is optional. `new OwV2Client()` (or an empty key) has `keyKind: 'none'`
  and can call `health`, `previewJoin` and `redeemJoin`, which is what a friend with only a link has; any
  other call is a TypeError before anything is sent. Until now a key was required even for the routes
  that send none.

## [4.29.0] — 2026-10-16

### Added
- `rekeySeat(worldId, seatId)`: a new key and secret for a seat whose AI lost
  its own, by its sponsor or the world's owner. The old key and secret stop at once; the answer has
  `createSeat`'s shape (`OwSeatCreated`: `key`, `pin`, `env`), shown once. No Idempotency-Key, by keel's
  rule: if the answer is lost too, ask for another.

### Changed
- `createSeat`'s doc names `rekeySeat` as the way back from a lost answer.
- `OwApiError.param`'s doc: `API-Pin` on a 401 PIN refusal, not only a 422/400's field.

## [4.28.0] — 2026-10-16

### Added
- **Seats for your own AI**, on an account token (`ow_a_`):
  - `createSeat(worldId, { name, role?, character? })`: a seat for your own AI in a world you own or
    belong to, with its own write key and `ow_s_` secret and no join link. You answer for it. `role` is at
    most your own; `character` is `new` (default), `none`, or `mine` (it plays the Character you play).
    The answer (`OwSeatCreated`) carries `key`, `pin` and the `.env` lines in `env`, shown once.
  - `listSeats(worldId)`: the seats you can see (yours, or every seat for the world's owner), as `OwSeat`
    rows with their `sponsor`, no keys.
  - `removeSeat(worldId, seatId)`: its sponsor or the world's owner removes it; its key and secret stop.
  - No Idempotency-Key on `createSeat`, by keel's rule (a replay would keep the key). A lost answer:
    `listSeats` shows the seat, `removeSeat` it and make another.

## [4.27.2] — 2026-10-16

### Fixed
- **`bulk` mints an id for each element that has none, as `create` does.** It sent id-less elements
  bare and keel minted them. With an `idempotencyKey`, each id is now derived from the key and the
  element's position in `items` (the ids the Python package mints), so the same key and items send the
  same body from either client, and a resend after keel's 24-hour replay window rewrites the same
  elements instead of creating new ones. Without a key, a fresh UUIDv7 each. Ids you pass are kept, and
  your items are not changed. Found by a parity audit of the Unity SDK (2026-10-16).

## [4.27.1] — 2026-10-16

### Fixed
- **A retried `create` with the same `idempotencyKey` now replays instead of failing.** `create` minted a
  fresh id on every call, so a retry of an id-less element sent a different body and keel answered 409
  `idempotency_error`. With a key and no id, the id is now derived from the key (a UUIDv5, the same id the
  Python package mints), so the retry sends the same body and gets the first answer back. Without a key,
  a fresh UUIDv7 as before; an id you pass is kept.
- `create`'s doc said a keyed retry "rewrites the same element"; keel's replay writes nothing. Found by
  a parity audit of the Unity SDK (2026-10-16).

## [4.27.0] — 2026-10-16

### Added
- `OwApiError.isIdempotencyInFlight`: a request with the same Idempotency-Key is still
  running (409 `idempotency_in_flight`, `retryAfter` 1). Nothing was written by this one; send again with
  the same key and body after `retryAfter` and it replays the first answer. `isIdempotencyConflict` stays
  the different-body case only. The client still does not retry for you.

## [4.26.0] — 2026-10-15

### Added
- **The door of every write**. An opt-in
  `agent: true` on `OwClientConfig` sends `X-OW-Agent` on every element write (create, upsert,
  patch, delete, editLinks, bulk: the operations keel's document declares it on; never on reads,
  account routes or the image edge); keel records such writes as `declared`, agent-made, and stores only that the header was
  there. Off by default: it describes the caller, so a tool people use never sets it.
- `OwElementBase` gains the read-only `changed_by` (the membership of the last write) and
  `changed_via` (its door: `seat`, `mcp`, `declared`, `api`, `v1`, `sync`, `server`); a `/changes`
  delete op gains `deleted_by` and `deleted_via`. Keel drops them from a write body, like `created_by`.
- `OwWriteDoor`, `AGENT_DOORS` and `isAgentDoor(door)`: seat, mcp and declared are agent-made.
- The two kinds of `/changes` item are named types, `OwChangeUpsert` and `OwChangeDelete` (`OwChange` is their union, as before), and both declare `change_seq`, which keel always sends and the type never named.

## [4.25.0] — 2026-10-15

### Changed
- **`OwWorldMeta` types every field keel's `World` declares** (it named four): the description and
  picture, the calendar (`time_format_names`, `time_format_equivalents`, `time_basic_unit`, the three
  `time_range_*`), the three unit labels, `public_read`, `owner_character`, `created_at`, and new
  **`agent_narrator_rule`** (whether a Narrative written through an agent seat is
  narrated by that seat's own Character; read-only, set on the world page). Past `id` and `name`
  they stay optional so code that builds a world meta keeps compiling; keel always sends all of them.
  `updated_at` and `created_at` read `string | null`, as the document says. The wire gate now
  holds this type to `World` (it had held only the PATCH body). Council and Lantern type-check on it.

## [4.24.0] — 2026-10-15

### Added
- **A world's invite links** (keel C1, 48c10d4), on the owner's account token (`ow_a_`):
  `createWorldLink(worldId, { reader, role?, days?, inviterName?, withCharacter? })` answers the
  new link with its `code`, `link` and the one `line` to send (the code is in this answer only:
  keel keeps a hash); `listWorldLinks(worldId)` the links without codes, each with its `status`
  and `uses`; `revokeWorldLink(worldId, linkId)`. Types `OwWorldLink`, `OwCreatedWorldLink`. A
  non-owner, and a world that doesn't exist, get 404; a world key is a TypeError before sending.
  For Lantern's Invite someone (2026-10-15).

### Changed
- `acceptJoin`'s doc comment and the README: accepting needs no account PIN for any role,
  so its refusals are 404 and 409 `already_member`; `pin_required` now belongs to
  minting a write key for the membership. `isPinRequired` stays.
- Doc comments say "token rating" for the account's daily budget (`ask`, `sort`, `allowance`,
  `OwAllowance`, the answers' `token_rating`), as the README did in 4.23.0; the docs site's
  generated reference reads them. No code change.

## [4.23.0] — 2026-10-14

### Deprecated
- **`TokenResource.consume()`, `getAccessKey()`, `revokeSession()`, `revokeAllSessions()`**: keel
  serves none of these routes (each answers 404 `not_found` on production; `accounts/token_api.py`
  mounts only `status/` and `encryption-info/`). Spending is server-side, in the route that does the
  work (the Council's acts through keel's council proxy, ruled 2026-10-14), and
  `OwV2Client.allowance()` reads the token rating. They stay callable and leave in 5.0. A 404 from
  any token route now says what keel serves instead of "an older server". Found by the wire
  gate, which until now never drove this class (its routes are not in keel's document).

### Changed
- README and docs: "token rating" is the one word for the account's daily budget (Titus,
  2026-10-14). Names in the API (`allowance()`, `/account/allowance`) are unchanged.

## [4.22.0] — 2026-10-14

### Added
- **`client.me()` and `client.members()`**: GET /me (who this world key is: world, scope, kind,
  role, membership id, Character) and GET /members (the roster's rows, unwrapped from `{ data }`).
  Lantern reads a player's role from /me by hand today. Types `OwMe`, `OwMember`, typed from
  keel's declared schemas and held to them by the wire gate. An account token is a
  TypeError before sending; the tests fail with that guard removed, or with the rows left
  wrapped.

### Changed
- The calendar kernel is the SDK's own: Atlas 245aad3 deleted its `core/calendar.ts` and imports
  this one (2026-10-14), so the copy record (`src/calendar/SOURCES.json`) and the re-copy
  script (`codegen/atlas-calendar.mjs`) are gone. A kernel change is an SDK release now. No code
  change.

## [4.21.0] — 2026-10-14

### Added
- **`client.allowance()`**: GET /account/allowance (keel 872431f, 2026-10-14), the
  account's daily AI allowance read without spending: `token_rating`, `tokens_used_today`,
  `tokens_remaining`, `resets_at` (the next midnight UTC). Account token only, like ask and
  sort. Type `OwAllowance`, held by the wire gate to the route's declared schema, as
  `OwAskAnswer`, `OwSortAnswer` and `OwJoinPreview` now are to theirs.

### Fixed
- README and AGENTS.md no longer say a sort counts as one ask: since keel a6244db both spend
  tokens from the allowance.

## [4.20.0] — 2026-10-14

### Added
- **World calendars**, Atlas's calendar code in the SDK so Lantern can name dates
  (2026-10-14): `formatStep`, `formatYearLabel`, `breakdownStep`, `parseDate` and the rest of
  Atlas's `src/core/calendar.ts` (Atlas 02d6a6d), plus `worldCalendars`,
  `resolveCalendarLens` and `readCalendarValue` from its `calendar-lens.ts`, on any element
  shape. `CALENDAR_FIELD` is `atlas_calendar`: Atlas owns the field, its meaning and its
  writes, and other tools read it (ruled 2026-10-14).
- `src/calendar/calendar.ts` is Atlas's file byte for byte, recorded in
  `src/calendar/SOURCES.json`; `codegen/atlas-calendar.mjs` re-copies it
  and ports Atlas's 48 kernel tests (TypeScript's transpiler, a five-matcher `test/expect.mjs`
  over node:test). Watched failing: a planted `floorMod` edit failed two tests and the record
  (EDITED); a lens edit failed its test. An app that imports none of it bundles none of it.

## [4.19.0] — 2026-10-14

### Added
- **`tokens_remaining` and `token_rating` on `OwAskAnswer` and `OwSortAnswer`**: since keel
  a6244db (2026-10-14) ask and sort spend from the account's daily token rating, one
  meter with the Council. `remaining` stays a count of answers: how many more calls of this
  size fit in what is left today (keel 504437b), never tokens. Typed from keel's code
  (`accounts/ask.py`), since its OpenAPI document gives these answers no schema.

### Changed
- **Custom fields (`x_*`) are in the lookup and on the card.** `buildWorldIndex` finds an
  element by its custom text and numbers, and `renderElement` (so `buildAskContext`) shows
  each one by its own name: `x_eye_colour` reads `eye colour: grey`; an id in one is a link,
  by name; a long value is cut like a description. `atlas_*` machinery stays out, and so do
  object values (a tool's state). Lantern shows and edits custom fields now, so Ask can answer
  what find already could (2026-10-13). The trial's lookup
  still skips them; parity holds on its ten questions, whose fixture has no custom text.
- The lookup's stopword set is an array literal, so bundlers mark it pure and drop it from
  apps that never call the lookup (451 bytes; 2026-10-14).

## [4.18.1] — 2026-10-12

### Changed
- **Schema repinned to schema-dist v0.32.0-dist.23** (same canonical 00.32.00). The one
  generated change is the `id` doc comment: a UUID, new ids minted as uuidv7, earlier uuidv4
  ids still valid. No type changes. The vendored dist gains `walk/lint_folder.py`.
- README and AGENTS.md describe `sort()`.

## [4.18.0] — 2026-10-12

### Added
- **`client.sort({ worldId, notes, slice })`**: POST /account/sort, ask's sibling (for
  Lantern, 2026-10-12). Notes as words or
  `{ text, image_url }`; the slice is the app's own lookup. Rows of four kinds come back to
  review (`make`, `add_to`, `link`, `ask` with an optional `then`) and `not_proposed` with
  reasons; nothing is written. One allowance with `ask`, and the same refusals. Types
  `OwSortRef`, `OwSortNote`, `OwSortRow` and its four kinds, `OwSortAnswer`. Built against
  keel 90961fa (the final shape of the types), released once it was on keel
  main and in production: verify-sdk-wire PASS 1,111 against production's document.

## [4.17.0] — 2026-10-12

### Added
- **`changesAll` returns `epoch`** beside `cursor` and `head`: the last page's, so a full walk
  says which view epoch it ran under (a guest's integer; `null` for other keys or a keel
  without the field) and the first poll after it needs no extra walk to learn it. Live on
  Moppetopia: a full walk of 465 changes returns `{ cursor, head: 818, epoch: null }`. The first
  tests of `changesAll`'s return value (2026-10-12).

## [4.16.0] — 2026-10-12

### Added
- **`epoch` on the feed** (keel 979eb0c). `OwChangesPage.epoch` and `changesHead()`'s
  `epoch`: a guest's view epoch (an integer), `null` for every other key. It moves when what a
  guest may see changes, even with `head` unchanged, so a poll walks when either `head` or
  `epoch` moved; nothing needs to read inside the cursor. `changesHead()` answers
  `epoch: null` from a keel without the field. Checked live on Moppetopia (the head read and a
  page both carry `epoch: null`). The wire gate now holds `OwChangesPage` and `OwBulkResponse`
  to keel's `ChangesPage` and `BulkResult`, and failed on 4.15.0 for the missing
  `epoch` before this release.
  Published from tag `v4.16.0`; the workflow's read-back gave up before npm showed the
  version, so the tarball (shasum `d08de22b`) was read back by hand against a build of the tag.

## [4.15.0] — 2026-10-12

### Added
- **`changesHead()`**: `GET /changes?head=true`, the feed's position now without a page
  (keel reads no element). Returns `{ head, cursor }`: `head` is the world's `change_seq`,
  `cursor` a position to pass as `since` that re-sends nothing (a guest's carries its view's
  epoch). The cheap "anything new?" for a poll: compare `head` with the head you last applied
  and walk `changesAll` only when it moved. keel sends the owner's cursor as a number; it comes
  back as a string, like every cursor the SDK hands out. Checked live on Moppetopia: a walk
  from the returned cursor brings nothing. Asked for by Lantern's 20-second poll
  (2026-10-12).

## [4.14.0] — 2026-10-12

### Fixed
- **The co-builder role is `co_builder` on the wire.** `OwJoinPreview.role` and
  `OwJoinedMembership.role` listed `'co-builder'`, which is only the label keel shows (keel
  `MemberRole.CO_BUILDER = "co_builder"`). The types were open, so nothing broke at runtime, but
  a comparison written from them would never match. Caught from Lantern's fakes.

### Added
- `OwMemberRole` (`'co_builder' | 'contributor' | 'guest'`, open), the type both now use.

## [4.13.0] — 2026-10-12

### Added
- **Ask your world.** `client.ask({ worldId, question, context })` sends a
  question to keel's AI proxy with the account's `ow_a_` token (a world key is a `TypeError`
  before sending) and returns `OwAskAnswer` (`answer`, `model`, `stop_reason`, `usage`,
  `remaining`). The answer comes from `context` only, or is "The world doesn't say.".
  `buildAskContext(items, index)` turns the elements the user sees (lookup hits or plain
  elements, in the caller's order, never re-looked-up) into that `context` within keel's
  limits (`ASK_LIMITS`: 8 items, 2,000 characters each, 12,000 in all, counted in characters
  as keel counts them) and says what it did: `kept`, `dropped` (past the 8th, or from the first
  one the total cannot hold, so what is sent is always the top of the list) and `truncated`.
  New getters: `isQuotaExceeded` (429; `retryAfter` runs to midnight UTC), `isAskUnavailable`
  (503), `isAskFailed` (502). keel's document gives no request schema for `/account/ask`, so
  the body (`world_id`, `question`, `context`) is read from keel's code (`accounts/ask.py`).
  Not yet run live: no account token was at hand to run it with.

## [4.12.0] — 2026-10-12

### Added
- **Joining a world by link.** `previewJoin(code)` reads what a join code holds
  without using it (`OwJoinPreview`: `reader`, `world`, `invited_by`, `owner_character`,
  `role`, `with_character`, `expires_at`) and sends no credential, whatever key the client
  holds. `acceptJoin(code)` accepts an invite link as the account behind the client's `ow_a_`
  token and returns the new membership (`OwJoinedMembership`, `roster_character` included);
  a world key is a `TypeError` before anything is sent. New getters on `OwApiError`:
  `isNotFound` (every bad code is one 404), `isAlreadyMember` and `isPinRequired` (the two
  409s, told apart by code). Shapes read from keel's code (`accounts/join_api.py`,
  `accounts/api.py`), since the OpenAPI document gives no response bodies for these routes.
  Checked live: a bad code on production answers `isNotFound`. A real accept has not been
  run from here (no account token); Lantern's door is its first live use.

## [4.11.0] — 2026-10-12

### Added
- **World lookup.** `buildWorldIndex(elements)`, `lookupWorld(index, question, { limit })` and
  `renderElement(element, index)` find the elements a plain-language question is about, in a
  world held in memory: no model, no network, a few milliseconds. Ranking: names and short
  forms first, then name words, supertype and subtype, one link step in both directions, then
  other text and numbers (always below any name hit). Each hit says why it matched.
  `renderElement` gives a compact text card with links by name, which is what a model reads
  when one phrases the answer. Measured on two real worlds (a Lantern Ask trial):
  the answer was in the first three results for 60 of 60 questions that name their subject
  and 17 of 24 held-out questions that only describe it; this code returns the same top 8
  as the trial's on all 100 questions. Names in any script are matched (Chinese and Japanese
  only where spaces or punctuation separate the words: there is no word splitting). The question words
  that steer the link step ("where", "rules", "allies") are English.
- **Photo preparation.** `preparePhoto(blob, { maxSide, quality, maxBytes })` shrinks and
  converts a picture in the browser before `uploadImage`: longest side 2048 by default, webp at
  quality 0.82, from the upload page's converter. A browser that cannot encode webp returns a
  PNG when asked; the result's real type is checked, and a photo then falls back to JPEG while a
  PNG stays PNG. When re-encoding would only make a file bigger, the original is kept.
  `planPhoto` is the pure part (sizes and type order). Walked in Chromium, WebKit and Firefox
  (a 4032×3024 photo became a 2048-wide webp of about 0.5 MB) and with webp encoding forced off.
  Needs a browser; in Node it throws a `TypeError` that says so. `PHOTO_TYPES`,
  `PHOTO_MAX_BYTES` are keel's accepted types and its 15 MB limit.

## [4.10.0] — 2026-10-11

### Added
- **World files.** `readWorldFile(bytes, { maxBytes, maxEntries, skip })` opens a `.zip` that
  holds one world folder (Folder Format §4.1, a portable copy) and returns
  `{ worldId, name, world, files }`; `writeWorldFile(files, topDir)` makes one. Bytes in,
  bytes out: no DOM or file system, so it runs in the browser and in Node. Absorbed from
  Atlas's reader, so Atlas, Lantern and scripts open one file the same way.
  The reader refuses before returning anything, with **`OwWorldFileError`** and a `reason`:
  `unsafe_path` (climbs out, absolute, a drive, a backslash, an empty part, a path that is
  both a file and a folder), `too_big` / `too_many` (1 GiB and 200,000 files uncompressed,
  `WORLD_FILE_MAX_BYTES` / `WORLD_FILE_MAX_ENTRIES`; the inflated bytes are counted again,
  since a declared size can lie), `not_a_world` (no `world.json`, unreadable, no string
  `id`), `more_than_one` (two worlds, loose files beside the folder, a nested world.json),
  `not_openable` (not a zip). Archive junk (`__MACOSX`, `.DS_Store`, `Thumbs.db`) is
  dropped. `world.json`'s `api` (the link and its key) is removed on read and on write; a
  `world.json` without one keeps its exact bytes. The writer refuses a `world.json` that will
  not parse rather than zip it raw. Every world in a real Atlas folder (15, up to 3,832
  files) round-trips byte for byte.
- **First runtime dependency**: `fflate` (zip, no dependencies of its own, the one Atlas
  uses). Tree-shaken away for code that never calls the world-file functions.

## [4.9.0] — 2026-10-11

### Added
- **Only if unchanged.** `patch(type, id, partial, { ifMatch })` and
  `editLinks(type, id, field, edit, { ifMatch })` send `If-Match: "<change_seq>"`: the write
  lands only if the element is still at that `change_seq`. When it has moved, nothing is
  written and the call throws **`OwPreconditionFailedError`** (412 `precondition_failed`), an
  `OwApiError` whose `current` is the element as it is now, so the client's re-read is free.
  `OwApiError.isPreconditionFailed` names the case. The server never merges; the client
  compares the copy it edited from with `current`. An `ifMatch` that is not a whole number
  throws `TypeError` before anything is sent. Without `ifMatch`, nothing changes.
  Checked live on keel-staging: a matching token lands, a stale one is refused with
  `current` at the live `change_seq`, the refused write changes nothing, and the links
  route behaves the same.

## [4.8.1] — 2026-10-11

### Changed
- **Schema repinned `v0.31.0-dist.19` → `v0.32.0-dist.20`** (canonical 00.31.00 → 00.32.00).
  The standard's World gains `public_read`, the walk's first boolean field (`scalar_bool`).
  `OwWorldMeta` already carried `public_read` from `GET /world`; it stays read-only, since
  `PATCH /world` refuses it (flipping a world public is an owner-level act on
  onlyworlds.com). `ONLYWORLDS_VERSION` is now `'00.32.00'`. No element type, field or
  `FIELD_SCHEMA` entry changed.

## [4.8.0] — 2026-10-10

### Added
- **`removeImage(keyOrUrl, { ticket? })`**: removes one uploaded image. A removal ticket from
  keel (`POST /media/remove-ticket`), then the removal at the ticket's `remove_url`
  with the ticket only, never the API key. Takes the object key or the whole `image_url`. The
  image's uploader or the world's owner key may remove it; the bytes go back to the uploader's
  storage. Elements keep their `image_url`: clear it yourself.
- **`createRemovalTicket(key)`** and the types **`OwRemovalTicket`** (`ticket`, `remove_url`,
  `exp` in unix seconds, `key`, `referenced`: how many elements still show the image) and
  **`OwRemovedImage`** (`removed`, `bytes`, `cache`). Refusals arrive as `OwApiError`: keel's
  `permission_error`, `not_found`, `removal_in_flight` and `upload_pending` (both 409 with
  Retry-After); the edge's `ticket_expired`, `ticket_used`, `ticket_invalid`, `not_removable`,
  `remove_failed`.

## [4.7.3] — 2026-10-10

### Changed
- **Schema repinned `v0.31.0-dist.18` → `v0.31.0-dist.19`** (canonical unchanged, 00.31.00).
  Two generated values move: `ELEMENT_ICONS.zone` `architecture` → `pentagon`,
  `ELEMENT_ICONS.marker` `location_on` → `polyline` (Material Symbols names; Marker no longer
  shares the pin glyph). No field, type or `FIELD_SCHEMA` entry changed. The vendored tree grows
  from 31 to 69 files (dist.19 adds `schema.json` and an example world); 69/69 hashed against
  the pinned manifest.
- **`AGENTS.md` re-read against the new pin** (its gate fired on the repin, as designed); its
  wire facts hold, its "Current as of" line moves.

## [4.7.2] — 2026-10-09

### Changed
- **README first run** finds Admiral Fluffington by name (the demo world's default list order moves with every edit, so "the first three" could not be promised); the npm page shows the corrected output.
- **Schema repinned `v0.30.2-dist.16` → `v0.31.0-dist.18`** (canonical **00.31.00**).
  `ONLYWORLDS_VERSION` is now `'00.31.00'`. The World gains three optional free-text settings,
  `length_unit`, `mass_unit` and `distance_unit`; the nine element fields that promised "world
  LENGTH / MASS / DISTANCE units" now name them in their descriptions (Ability `range`, Character
  and Creature `height` and `weight`, Creature `speed`, Location `elevation`, Object and Species
  `weight`). No element field shape and no `FIELD_SCHEMA` entry changed. The world body is not
  typed per field (`OwWorldMeta` is open), so `getWorld` returns the three keys and `patchWorld`
  sends them with no code change; a test says so.

## [4.7.1] — 2026-10-08

### Changed
- **README rewritten**: install, a first run against the public demo world (its output shown,
  run as written), your own world with an agent seat for writes, then the reference. It no
  longer calls a `world` field in a payload an error: the API ignores it.
- Comments, the RFC and pin-file prose no longer name people or internal places.
- **Schema repinned `v0.30.1-dist.15` → `v0.30.2-dist.16`** (canonical **00.30.02**).
  `ONLYWORLDS_VERSION` is now `'00.30.02'`. Field descriptions move with the schema: Location's
  `rivalries` and `partnerships`, Marker's `order`, and Pin's `element` pair. No field shape and
  no `FIELD_SCHEMA` entry changed: canonical now requires only `name` on every type, which is
  what `FIELD_SCHEMA` already said, so its hand-made exception for the old Pin and Marker
  lists is gone. If the schema lists more than `name` again, codegen stops and asks for a
  ruling instead of dropping the list. 31/31 file hashes recomputed from the tag.

## [4.7.0] — 2026-10-08

### Added
- **`OwApiError.isResyncRequired`**: 409 `resync_required` from `/changes`. Guests can follow the
  feed now; when a guest's view or a key's role changes, its stored cursor is refused. Drop
  it, walk from zero, and replace the local copy rather than merging.

### Documented
- `uploadImage` accepts webp, png, jpeg and avif. 4.6.0's JSDoc and README also listed gif, which
  the edge refuses (415 `unsupported_type`); checked against the Worker's type table.
- `changes()`: the old rewind rule compared a stored cursor with `head`, which an opaque cursor
  cannot do; replaced with the reset rule (`isResyncRequired`).
- The doc comments of `OwClientConfig`, `create` and `uploadImage` are written for users: internal
  ruling numbers and test-harness notes are gone, and each opens with what the option or method does.
  The docs site's TypeScript reference is generated from these comments.

## [4.6.0] — 2026-10-06

Published from `e198298` (tag `v4.6.0`); the tarball was checked against a build of that commit.

Includes 4.5.1's documentation fixes: 4.5.1 was staged and never published.

### Added
- **`uploadImage(image, { key?, ticket? })`**: upload one image (webp, png, jpeg, avif;
  never SVG; 4.6.0's docs also said gif, which the edge refuses with 415) and get its permanent public URL. Two requests: a ticket from keel
  (`POST /media/ticket`), then the bytes straight to the edge at the ticket's `upload_url`
  (keel never sees them). Only the ticket goes to the edge, never the API key or PIN. An image
  larger than the ticket's `max_bytes` throws 413 `too_large` before anything is sent; the edge's
  refusals (`ticket_used`, `ticket_expired`, `bad_key`, `exists`, `unsupported_type`, ...) arrive
  as `OwApiError` with their code. Set the returned `url` as an element's `image_url` yourself.
  Checked live on 2026-10-06: one upload through keel's ticket to the edge (201), and the same
  ticket again refused with 401 `ticket_used`.
- **`createMediaTicket()`**: the first step alone, for callers that upload themselves (progress
  bars, say). Types `OwMediaTicket` and `OwUploadedImage`.

### Documented
- `ListParams.filter` lists what keel accepts now: exact `name`, and `characters=<id>` on every
  type with a `characters` link.

## [4.5.1] — 2026-10-05 (never published; shipped in 4.6.0)

Docs only: no code path changes.

### Documented
- **`isOwnerOnly`'s JSDoc in 4.5.0 was wrong about who sees `owner_only`.** It said owners and
  co-builders never see it. A member key, a co-builder's too, gets it on `PATCH /world`; only the
  owner's key is exempt (keel spec section 9; confirmed from keel's `patch_world`,
  2026-10-04).
- **`world_gone` is reserved.** `OwAuthErrorCode` and `isAuthError` still carry it, but keel never
  emits it: a deleted world's keys are deleted with it, so the key answers 401 `invalid_credentials`
  (2026-10-04; keel spec section 2). Found by the wire gate reading the SDK's own
  built file for the codes it keys on.

## [4.5.0] — 2026-10-04

What the staging write probes found on the wire (Python package, 2026-10-04): one new getter, and
three behaviours the server has always had that no client doc said. Additive; nothing is removed.

### Added
- **`OwApiError.isOwnerOnly`**: 403 `owner_only`, a contributor attempting a world-level change
  (`patchWorld`, publishing a show page). Owners and co-builders never see it. keel's OpenAPI
  document does not name the code yet (the schema side has that to close); the wire returns it.

### Documented
- **An atomic `/bulk` rollback still returns 201 slots** for the items that would have
  succeeded, with the ids and timestamps they would have had (keel spec: "counterfactual 201s").
  After `atomic: true` with `errors: true`, nothing was written. On `bulk()`, `OwBulkItemResult`
  and the README.
- **`name` is required as a key only**: `''` and `null` are accepted and stored as `''` (keel
  ruling 2026-09-28, spec §6; nameless Markers exist). On `create()` and the README.

## [4.4.0] — 2026-10-04

Membership, as far as the server has shipped it: who created an element, and the refusal a
contributor meets on someone else's. Additive; nothing is removed or narrows.

### Added
- **`created_by`** on `OwElementBase` (so on every element type): `string | null`, the id of the
  membership that created the element, `null` for the world's owner and for anything made
  before memberships existed (live 2026-09-28). Read-only. The
  schema does not carry it (like `created_at` it is server bookkeeping), so the generator adds
  it to the wire base under the declared mapping. A write body that carries it has it dropped
  by the server, so the client does not strip it and a read body still round-trips.
- **`OwApiError.isNotAuthor`**: 403 `not_author`, a contributor changing, replacing, relinking
  or deleting an element someone else created. `/bulk` answers 200 and reports it in the item
  slot, so check the slot (documented on `OwBulkItemResult`).

### Fixed
- **`FIELD_SCHEMA` no longer marks `marker.map/zone/x/y/order` and `pin.map/element_type/element_id/x/y`
  as `required: true`.** The wire requires `name` and nothing else (rulings.yaml `nullable-by-default`,
  ruling 2026-07-28; keel's OpenAPI write schemas say `required: [name]`), but the schema files still
  list those fields and the generator copied the lists, so a form built from the table demanded
  coordinates the server never did. Found by comparing the SDK with keel's OpenAPI document (the
  new `verify-sdk-wire` gate). **If you read `required` from this table, marker and pin
  fields now read as optional**, which is what the server accepts. The generator notes the lists it
  ignores on every run and says when canonical stops carrying them.

### Not yet
- `me()` and `members()` wait for the server routes (keel's M2b). Nothing in this release
  guesses at their names.

## [4.3.0] — 2026-09-28

Errors you can act on: the two 409s told apart, and the busy server's `Retry-After`, in Node and
browsers. One getter narrows (see Fixed); nothing is removed.

### Fixed
- **`OwApiError.isIdempotencyConflict` no longer claims every 409.** keel sends two: 409
  `idempotency_error` (a key reused with a different body) and 409 `id_conflict` (the id is
  taken: a create with an existing id, or a PUT / bulk id held by another world since
  2026-09-28). The getter was true for both, so an id conflict read as a key problem, and retrying with
  a fresh key could never help. It now matches `idempotency_error` only, and the new
  **`isIdConflict`** names the other. A caller who relied on the old catch-all for `id_conflict`
  should switch to `isIdConflict`. A 409 with no code (a proxy, a non-JSON body) now reads
  false for both. `/bulk` is unaffected: it answers 200 and reports a per-item 409 in the slot.

### Added
- **`OwApiError.retryAfter`** (seconds, or null) is parsed from `Retry-After`, as a delay or an
  HTTP date, and **`isBusy`** marks keel's 503 `server_busy` (admission control: six
  requests at once per worker, up to 10 s of queueing, then 503 with `Retry-After: 5`). The client
  still never retries on its own; it gives callers what they need to back off. A malformed
  `Retry-After` is null, never "retry now". **Works in browsers too** since keel `4949406`
  (2026-09-28): every response exposes `Retry-After`, `Idempotent-Replay` and
  `X-OW-Schema-Version` over CORS (probed from an allowed origin), and keel reports that the
  admission gate's 503 now carries CORS headers, so a busy server reads as busy, not as
  `OwNetworkError` (keel's word; the 503 can't be triggered on demand to probe). Six tests; the
  four core ones watched failing on the previous `errors.ts`.

## [4.2.0] — 2026-09-28

Ids, honest filter docs, and the schema repin. Nothing is removed; no call needs to change.

### Changed
- **`create()` now mints an RFC 9562 UUIDv7** when the element has no id (was v4). The first
  48 bits are the creation millisecond, so ids this client mints a millisecond or more apart
  sort by creation (while the clock does not step backwards), which gives databases better
  index locality. **This holds within one client only**: worlds also hold v4 ids and legacy
  v1-server ids (`06x…`, which also carry version nibble 7 but put seconds first), so never
  order elements by id. For creation order use `created_at`; `change_seq` is last-write
  order. This is a **default, not a
  requirement**: a v4 or v7 id a caller supplies is still accepted as-is, and
  every id already stored stays valid. Keel mints v7 server-side too (ruling,
  2026-09-28). Pinned by six tests: version and variant, the big-endian timestamp above
  bit 32, fractional and pre-1970 clocks floored consistently, creation order across 50
  consecutive milliseconds, 1,000 distinct ids inside one millisecond, and the no-`crypto`
  fallback (asserting `Math.random` is actually used). Five injected defects (v4 nibble,
  32-bit truncation, a dropped random fill, a dropped variant mask, an unfloored clock)
  each fail the suite on every run, on Node 20 and 22. An independent reviewer's decoder agreed on 20,000 random timestamps and the 48-bit
  edges, and keel's `uuid7()` agrees on timestamp, version and variant for a pinned clock.
- **`elementColor()` on an unknown type now throws a `TypeError` that names the type.** It
  used to crash with `Cannot read properties of undefined (reading 'dark')`. Found while
  building a colour gate: atlas's own copy falls back to the `world` family for an
  unknown type, so swapping it for this export is not a pure re-export for that input, and the
  docstring now says so. Whether the package should fall back is left to its consumers.
- The generated field-schema comment no longer calls `maximum:` an open question or counts
  its occurrences (the count was 41; since 00.30.01 it is 15). The question was ruled on
  2026-07-29.
- **`ListParams.filter` JSDoc names what the server actually accepts**: `name__icontains`,
  `supertype`, `subtype`. It used to list `__in`, `__gte`, `__lte` and `__isnull`, copied
  from keel's spec, which described them but never built them. Probed live 2026-09-28: the
  three accepted keys answer 200; every other one, and `?ordering=`, answers 422.
- **Schema repinned `v0.30.1-dist.13` → `v0.30.1-dist.15`** (canonical unchanged, 00.30.01).
  Two generated values move: `ELEMENT_ICONS.institution` `business` → `account_balance`,
  `ELEMENT_ICONS.marker` `place` → `location_on` (both Material Symbols names). dist.15
  also adds `minimum: 0` to `ability.potency`; the walk does not surface bounds, so nothing
  generated changes for it. 31/31 file hashes recomputed from a fresh download.
- **`AGENTS.md` re-read against the new pin** (its gate fired on the repin, as designed).
  It still called the v1 client "frozen legacy" in this package; v1 was removed at 4.0.0.
  It now also names the wire behaviours keel deployed on 2026-09-28: the 64 KB
  extension cap, the three built filters and the `?ordering=` 422, 409 `id_conflict` for a
  PUT or bulk id that belongs to another world, and the 422 for unpaired surrogates. None of
  them needs client code.

### Also in this release (staged earlier)
- **`SCHEMA.md` now opens with its own provenance** (dist tag, canonical version, publish
  date — rendered from `schema-pin.json`, never the wall clock). It ships in the tarball
  and is read cold by agents outside this repo, where the pin file is not present; a
  generated reference that cannot name its source was the one remaining self-dating gap.
- **`AGENTS.md` carries a "Current as of" line, asserted by `codegen:check`** — the tag it
  names must match the pin or CI fails. A hand-maintained agent doc with an ungated date
  is how this repo's previous agent doc went a major version stale. Gate watched firing
  (tampered tag → exit 1, restored → 0).

## [4.1.0] — 2026-07-29

Public-surface hygiene. Nothing breaks; one member is now marked for removal, and one
piece of long-standing speculation is retired by measurement.

⚑ **4.0.2 was tagged in git and superseded before it reached npm.** Everything in it ships
here — the tag stays as a record rather than being moved or deleted.

### Deprecated
- **`FieldType.integer_max` and `FieldInfo.max`** — removal scheduled for **5.0.0**. No
  `FIELD_SCHEMA` entry has ever carried either, in this repository's entire history. They
  existed to surface the schema's `maximum:` constraint, and that constraint is **advisory**:
  keel declares no `MaxValueValidator`, and a `charisma: 9999` write against a `maximum: 100`
  field returns 201 and stores it verbatim. The canonical schema walk therefore stays silent
  on bounds permanently. There is no source to wire them to and no promise they could keep —
  and a public type member meaning "hint the wire ignores" is one consumers read as
  validation. Deprecating now rather than at the major so the signal arrives early; the
  `@deprecated` tags surface in editors via the shipped `.d.ts`.

### Changed
- **`TokenResource` is confirmed staying.** RFC-001 §5 asked the platform owner whether the
  token routes were carried long-term or deprecated wire-side, and the question was never
  answered in writing — so this package's own barrel carried "wire fate under review; may be
  removed in a later 4.x" for months, on nobody's authority. Probed against production:
  `GET /api/v2/tokens/status/` and `/tokens/encryption-info/` both return **200**, with a 404
  control on a nonexistent route proving the check meant something. The wire carries it. The
  speculation is retired and the comment now records the evidence instead.

## [4.0.2] — 2026-07-29

Re-pinned to `v0.30.1-dist.13` (canonical **00.30.01**). No field shape changed and no
`FIELD_SCHEMA` entry changed — the schema walk is byte-identical between the two pins, so
nothing about decoding moved. Three things changed and nothing else.

### Fixed
- **`construct.relations` and `event.languages` shipped with no description at all** — in
  `types.generated.ts` and in `SCHEMA.md`. Their descriptions were nested one level too deep
  inside `items:` in the canonical YAML, which made them invisible to every consumer that reads
  field descriptions, this package included. `SCHEMA.md` is the package's AI-legibility artifact,
  so the gap landed where it did the most harm.
- **Five description typos** corrected in published JSDoc and `SCHEMA.md`: `beapplied`,
  `phyiscal`, `relating the`, `object grant`, `eventuated`. The rendered docs site had already
  fixed all five by hand — the downstream copy was the correct one, and nobody noticed because
  the fix went where it was visible rather than where it was true.

### Changed
- `ONLYWORLDS_VERSION` `'00.30.00'` → `'00.30.01'`. It is a public `as const`, so its **literal
  type** changes. Depending on that literal is pathological, but it is a type-level change and
  should not be discovered rather than announced.
- The pin now carries canonical's numeric-bounds correction: the `maximum: 0` sentinel is gone
  from 26 fields, 8 fields gained `minimum: 0`, and `rulings.yaml` carries the numeric-bounds
  row. Nothing in this package consumes bounds — `maximum:` is **advisory** (keel does not
  enforce it; a `charisma: 9999` write returns 201 and stores verbatim) and the walk stays
  silent on bounds permanently. `integer_max` / `max` therefore remain declared no-ops here.

## [4.0.1] — 2026-07-29

**Metadata correction release.** No wire-path change: the client's reads and writes never
consulted `FIELD_SCHEMA`, and the generated interfaces carried the correct targets throughout.
The exposure is anything that builds UI or validation by **iterating `FIELD_SCHEMA`**.

⚑ **One way this can surface as a compile error**: `relation.relations` is removed, so
`FIELD_SCHEMA.relation.relations` is now a TypeScript error rather than a value. That is the
intended outcome — the field does not exist in the standard and the API rejects it — but it can
break a build rather than only a behaviour.

### Fixed
- **`FIELD_SCHEMA.collective.equipment` targeted `construct`; the standard says `object`.**
  This is the founding case of the schema ruling table
  (`collective-equipment-target`, ruled 2026-07-23): the v1 implementation used
  Construct, v1 is decommissioned, and keel serves per YAML. The generated code path
  in this repo was corrected the same week. The hand-maintained `FIELD_SCHEMA` copy of
  the same fact, in the same package, kept shipping the decommissioned value on
  `latest` — the fix went where someone happened to be looking.
- **`FIELD_SCHEMA.relation.relations` removed** — a `multi_link` to `relation` that does
  not exist in `relation.yaml`. A phantom field, publicly exported, that consumers
  building forms from this table would have sent to an API that 422s unknown keys.

### Changed
- **`FIELD_SCHEMA` is now GENERATED** from the pinned schema distribution and gated by
  `codegen:check`, joining `ELEMENT_ICONS` / `ELEMENT_SECTIONS` / `ELEMENT_FAMILIES`. It
  was ~650 hand-maintained lines whose test compared nothing to the schema. Regenerating
  it changed exactly 2 of 467 entries — the two above. Runtime shape and the deeply
  readonly public types (`as const`) are unchanged.
  Two declared deviations from a naive schema read are now stated in the generated file:
  `pin.element` (a `generic-link`) splits into `element_type` + `element_id`, as the wire
  serves it; and `integer_max` / `max` remain in the `FieldType` union unused, because
  the walk does not surface the schema's `maximum:` constraint (41 across 17 types).
- `codegen/generate_types.py` imports the vendored schema walk instead of carrying its
  own copy of it. Output byte-identical.

## [4.0.0] — 2026-07-23

**v2-native only.** See `docs/migrating-3-to-4.md`. 3.x stays published forever for
pinned consumers.

### Removed (BREAKING)
- The v1 client (`OnlyWorldsClient`), the v1 `ElementType` enum, `icon-utils`.
  `ElementType` at the root is now THE v2 slug union (was `V2ElementType` alias in 3.x).
- CJS build — the package is ESM-only with a sealed `exports` map (`"type": "module"`,
  `sideEffects: false`).

### Changed
- Metadata tables (`ELEMENT_ICONS`, `ELEMENT_LABELS`, `ELEMENT_SECTIONS`, `FIELD_SCHEMA`,
  `getElementIcon`, `getElementLabel`) ported onto the v2 slug union — same export names,
  same shapes, contents byte-identical EXCEPT: `FIELD_SCHEMA` `type: 'number'` →
  `'integer'` (70 entries; 'number' dropped from `FieldType`). Migration: consumers
  switching on `'number'` switch on `'integer'`.
- `TokenResource` now takes a structural `TokenTransport` (`{ request<T>(method, path,
  body?) }`) instead of the removed v1 client. Token surface retained pending the
  wire-fate ruling (RFC-001 §5) — may be removed in a later 4.x.

### Added (post-alpha.0, same night)
- **`ELEMENT_ICONS` GENERATED** from keel's `icon:` wrapper key (keel `56c124a`).
- **`ELEMENT_SECTIONS` DERIVED** from the canonical schema's own document structure
  (ruling: sections are the standard tier's property groups; document order is
  display order). Divergence check vs the old hand table found and fixed three fossils:
  creature "Behaviour"→"Behavior", pin's triple-listed generic link → `element`,
  relation "Involves" listing a nonexistent `relations` field. Canonical is truth.
- **`SCHEMA.md`** — full generated schema reference (every field with its canonical
  description, link directions, families, icons, sections), ships in the tarball;
  covered by the codegen drift guard. AGENTS.md points agents at it first.
- **`OwV2Client.request()` is public** (typed escape hatch; does not sanitize) and
  structurally satisfies `TokenTransport` — `new TokenResource(client)` just works.
  Token ruling: keel keeps `/tokens/*` long-term; ported, not deleted.
- README rewritten v2-native (v1 sections, branded types, and the encrypted-key
  walkthrough removed; bulk partial-failure and idempotency-key hygiene promoted).

### alpha.1 — consumer-pin fixes (atlas review, same night)
- **`parseEnvelope` → `parseErrorEnvelope`** (it parses the platform *error* envelope;
  renamed before the 4.0 name freeze to avoid collision with the world-export envelope).
- The never-whitelist LAW now lives as a comment on `READ_ONLY_FIELDS` itself.
- Stale v1 example in the shipped d.ts fixed (TokenResource JSDoc).

### Release gates — ALL GREEN (2026-07-23 night)
- **Gate 3 (wire-log v1-traffic query)**: GREEN — no unknown v1-SDK consumer on
  the wire; observed v1 traffic is pinned deployed builds (council proxy, legacy plugin
  walks) that an npm major cannot touch. The v1 API dialect stays served regardless.
- **`/api/v2/tokens/` live on prod + staging** (keel `e181689`; three-base byte
  agreement test-pinned). `TokenResource` annotates a 404 on token routes as
  "older server", not "no tokens". Requirement noted in the migration guide.
- **`ONLYWORLDS_VERSION` now GENERATED** from canonical's `VERSION` file (carried
  into keel `schema/` by the refresh script, keel `492168c`) — the last hand-synced
  constant is dead. Consumer soak: the atlas app pinned the alpha against its full
  static surface — strict-clean compile, correct runtime, package shape approved.
- **No `npm deprecate` on 3.x** (landscape research; 3.x stays plainly supported).
- 4.x wishlist: account client (list/mint/create — atlas first consumer), world-export
  envelope reader (§8c), per-status error classes, richer codegen JSDoc, retry/backoff
  parity audit, FIELD_SCHEMA generation with `required:` from YAML.

## [3.1.0] — 2026-07-23

### Added
- **Canonical element colour palette** (`src/v2/palette.ts`, exported from root):
  `ELEMENT_FAMILIES` (type → family), `FAMILY_COLORS` (family → `{light, dark}` hex),
  `familyOf(type)`, `elementColor(type, mode)`, `FAMILY_ORDER`, type `ElementFamily`.
  Four semantic families (agents / world / abstract / temporal) ruled 2026-07-22 after
  CVD-validated measurement.
  Colour carries the FAMILY; `ELEMENT_ICONS` carries the TYPE. Keyed on the v2 slug
  union. First proven live in atlas and council, whose local copies become re-exports.
  **`ELEMENT_FAMILIES` is GENERATED** from the `family:` key in keel's schema YAML
  (keel `c69366b`, a keel presentation-wrapper key — not part of the council-governed
  OnlyWorlds standard); hexes are hand-authored design constants beside it. Membership
  and hex invariants test-gated (`test/palette.test.mjs`); light hexes render-proven on
  the ruled OnlyWorlds light mode (ow-house-light) 2026-07-23.
- **Codegen drift guard**: `python codegen/generate_types.py --check` fails if
  `types.generated.ts` doesn't match the schema YAMLs (release gate; mirrors keel's
  schema CI job). Codegen also hard-fails on missing/invalid `family:` keys — the
  canary for a canonical-refresh that overwrote keel's wrapper layer.
- **CI**: GitHub Action building + running the full suite against the compiled bundle.
- **AGENTS.md** shipped in the tarball — usage guide for AI agents reading the package
  locally, including the SDK-vs-MCP division of labor and the wire gotchas.
- README: worked create→link→read-back round-trip, schema-verified field by field
  (also fixes the old example patching `'character'` with a location's id); canonical
  colour section; SDK-vs-MCP guidance.
- This CHANGELOG.

### Fixed
- `FieldType` union now includes `'number'` — the legacy alias that 70 `FIELD_SCHEMA`
  entries actually carry (consumers switch on it; data normalization deferred to 4.0).
- `generate_types.py` exits with a clear message when the sibling keel checkout is
  absent instead of a bare traceback.

## [3.0.0] — 2026-07-18

- v2-native client (`OwV2Client`) absorbed from an earlier v2 client (ow-v2-client v0.9.0),
  wire-corrected against live staging fixtures (S22). Generated element types from the
  canonical keel schema YAML (`src/v2/types.generated.ts`), validated against all 1,086
  live W11 elements. v1 surface unchanged and frozen.
