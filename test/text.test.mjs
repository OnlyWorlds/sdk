/**
 * `@onlyworlds/sdk/text`: a file somebody has as text. Two things are held here above all: what a person does not see
 * in a file is never in its text and is counted, and a file made to do harm is refused. Runs against the compiled bundle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { readText, TEXT_MAX_BYTES_IN, TEXT_MAX_BYTES_OUT } from '../dist/text.js';

const here = (name) => new URL(name, import.meta.url);
const bytes = (name) => new Uint8Array(readFileSync(here(name)));
const leftOf = (r) => Object.fromEntries((r.left ?? []).map((l) => [l.what, l.count]));

// --- a Word file from its XML ----------------------------------------------------

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}"`
  + ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
  + ' xmlns:v="urn:schemas-microsoft-com:vml" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  + ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
  + ' xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const part = (root, inner) => `<?xml version="1.0" encoding="UTF-8"?><w:${root} ${NS}>${inner}</w:${root}>`;
const rels = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"${mode ? ` TargetMode="${mode}"` : ''}/>`).join('')}</Relationships>`;

/** `body` is the document's; `styles`, `numbering`, `footnotes`, `comments`, `settings` the inside of those parts. */
function wordParts({ body = '', links = [], extra = {}, ...parts }) {
  const made = { '_rels/.rels': rels([['d', 'officeDocument', 'word/document.xml']]), 'word/document.xml': part('document', `<w:body>${body}</w:body>`) };
  const list = [...links];
  for (const [name, inner] of Object.entries(parts)) {
    made[`word/${name}.xml`] = part(name, inner);
    list.push([name, name, `${name}.xml`]);
  }
  made['word/_rels/document.xml.rels'] = rels(list);
  return { ...made, ...extra };
}
const zipped = (parts) => zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));
const word = (parts) => readText(zipped(wordParts(parts)));

const t = (text, props = '') => `<w:r>${props && `<w:rPr>${props}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (inner, props = '') => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${inner}</w:p>`;
const tc = (inner, props = '') => `<w:tc><w:tcPr>${props}</w:tcPr>${inner}</w:tc>`;
const tr = (inner, props = '') => `<w:tr><w:trPr>${props}</w:trPr>${inner}</w:tr>`;
const tbl = (inner, props = '') => `<w:tbl><w:tblPr>${props}</w:tblPr>${inner}</w:tbl>`;
const style = (type, id, inner, attrs = '') => `<w:style w:type="${type}" w:styleId="${id}"${attrs}>${inner}</w:style>`;
const mark = (type) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const code = (text) => `<w:r><w:instrText xml:space="preserve">${text}</w:instrText></w:r>`;
const note = (id, text, attrs = '') => `<w:footnote w:id="${id}"${attrs}>${p(t(text))}</w:footnote>`;
const box = (inner, { shape = '', props = '' } = {}) => `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="Box"${shape}/><a:graphic><a:graphicData><wps:wsp><wps:spPr>${props}</wps:spPr><wps:txbx><w:txbxContent>${inner}</w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const WHITE = '<w:color w:val="FFFFFF"/>';

// --- the entry -------------------------------------------------------------------

test('the package names the entry, with its types, and its file brings nothing but the zip library', () => {
  const pkg = JSON.parse(readFileSync(here('../package.json'), 'utf8'));
  assert.deepEqual(pkg.exports['./text'], { types: './dist/text.d.ts', import: './dist/text.js' });
  assert.deepEqual(pkg.typesVersions['*'].text, ['dist/text.d.ts']);
  const js = readFileSync(here('../dist/text.js'), 'utf8');
  assert.deepEqual([...js.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((m) => m !== 'fflate'), []);
  assert.equal(js.match(/\bimport\s*\(|\brequire\s*\(|\bfetch\s*\(|\bdocument\.(?:create|query)|DOMParser/g), null);
  assert.ok(js.length < 162_000, `${js.length} characters: more than a reader of files came along`);
});

test('anything but bytes is a TypeError', () => {
  for (const no of [undefined, null, 'text', [1], {}, new ArrayBuffer(3)]) assert.throws(() => readText(no), TypeError);
});

// --- which file it is ------------------------------------------------------------

test('a file is what recogniseExport says it is', () => {
  const { cases } = JSON.parse(readFileSync(here('./fixtures/export-files.cases.json'), 'utf8'));
  const seen = new Set();
  for (const c of cases) {
    const data = c.zip ? zipped(c.zip) : c.hex ? Uint8Array.from(Buffer.from(c.hex, 'hex')) : strToU8(c.text);
    const r = readText(data);
    const kind = c.is.kind === 'notes' ? `notes ${c.is.in}` : c.is.kind;
    seen.add(kind);
    if (kind === 'export' || kind === 'wrong-format') assert.deepEqual(r, { ok: false, reason: 'export', app: c.is.app }, c.what);
    else if (kind === 'notes pdf') assert.deepEqual(r, { ok: false, reason: 'pdf' }, c.what);
    else if (['world', 'empty', 'damaged'].includes(kind)) assert.deepEqual(r, { ok: false, reason: kind }, c.what);
    else assert.ok(r.ok || ['unknown', 'damaged', 'empty', 'old_word', 'web_page', 'rtf', 'pages'].includes(r.reason), `${c.what}: ${r.reason}`);
  }
  for (const k of ['export', 'wrong-format', 'notes pdf', 'notes text', 'world', 'empty', 'damaged', 'unknown']) assert.ok(seen.has(k), `no case is ${k}`);
});

/** Microsoft's container of before 2007, as far as it is looked at: its first bytes, and a directory entry at 512. */
const old = (name) => {
  const b = new Uint8Array(1024);
  b.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  [...name].forEach((c, i) => { b[512 + 2 * i] = c.charCodeAt(0); });
  return b;
};

test('a file it cannot read says which one it is', () => {
  const is = (data) => readText(data).reason;
  assert.equal(is(old('WordDocument')), 'old_word');
  assert.equal(is(old('Workbook')), 'old_excel');
  assert.equal(is(old('Book')), 'old_excel');
  assert.equal(is(old('EncryptedPackage')), 'locked');
  assert.equal(is(old('PowerPoint Document')), 'unknown');
  assert.equal(is(zipped({ 'ppt/presentation.xml': '<presentation/>', '_rels/.rels': rels([['d', 'officeDocument', 'ppt/presentation.xml']]) })), 'unknown');
  assert.equal(is(zipped({ 'xl/workbook.bin': 'x', '_rels/.rels': rels([['d', 'officeDocument', 'xl/workbook.bin']]) })), 'unknown', 'the binary form of a workbook');
  for (const names of [['Index/Document.iwa', 'Metadata/Properties.plist'], ['Notes.pages/Index.zip', 'Notes.pages/Metadata/Properties.plist'], ['index.xml', 'buildVersionHistory.plist'], ['index.apxl', 'buildVersionHistory.plist']]) {
    assert.equal(is(zipped(Object.fromEntries(names.map((n) => [n, 'x'])))), 'pages', names[0]);
  }
  assert.equal(is(zipped({ 'index.xml': '<a/>', 'b.bin': 'x' })), 'unknown');
  assert.equal(is(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13])), 'unknown');
  for (const s of ['{"a":1}', '[{"a":1}]', '<?xml version="1.0"?><a/>', '<svg><text>x</text></svg>']) assert.equal(is(strToU8(s)), 'unknown', s);
  assert.equal(is(strToU8('{\\rtf1\\ansi x}')), 'rtf');
  for (const s of ['<!DOCTYPE html><html><body>x</body></html>', '<html><body>x</body></html>', '<!doctype html>\n<title>x</title><p>x', '<?xml version="1.0"?><!DOCTYPE html PUBLIC "x" "y"><html xmlns="z"><body/></html>',
    '<style>.a{display:none}</style><p class="a">x</p>', '<div>a piece of a page</div>', 'MIME-Version: 1.0\nContent-Type: multipart/related; boundary="x"\n\n--x\n']) assert.equal(is(strToU8(s)), 'web_page', s);
  assert.equal(readText(strToU8('<p align="center">Gull Rock</p>\n\n# The coast\n')).kind, 'markdown', 'a Markdown file may open with a tag');
  assert.equal(is(new Uint8Array(0)), 'empty');
  assert.equal(is(strToU8(' \n\t ')), 'empty');
});

// --- plain text ------------------------------------------------------------------

test('a text in each encoding it may have, its line ends even and nothing else touched', () => {
  const want = 'Zoë “Lantern” Müller\n\n  paid 5 €.\n';
  const crlf = want.replace(/\n/g, '\r\n');
  const utf16 = (s, little) => Uint8Array.from([...`\uFEFF${s}`].flatMap((c) => { const u = c.charCodeAt(0); return little ? [u & 255, u >> 8] : [u >> 8, u & 255]; }));
  const table = { ë: 0xeb, '“': 0x93, '”': 0x94, ü: 0xfc, '€': 0x80 };
  const files = {
    'UTF-8': strToU8(crlf), 'UTF-8 with its mark': strToU8(`\uFEFF${crlf}`), 'UTF-16, little': utf16(crlf, true), 'UTF-16, big': utf16(crlf, false),
    'Windows 1252': Uint8Array.from([...crlf].map((c) => table[c] ?? c.charCodeAt(0))), 'old Mac line ends': strToU8(want.replace(/\n/g, '\r')),
  };
  for (const [what, data] of Object.entries(files)) assert.deepEqual(readText(data), { ok: true, kind: 'text', text: want, characters: want.length, headings: [], left: [] }, what);
});

test('bytes that are no text are not read as one', () => {
  assert.equal(readText(Uint8Array.from([0x81, 0x41, 0x8d, 0x42])).reason, 'unknown', 'bytes the old table has no character for');
  assert.equal(readText(Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2, 0x2c, 0x20, 0xec, 0xe8, 0xf0])).reason, 'unknown', 'Cyrillic in its own one-byte table');
  const broken = readText(Uint8Array.from([...strToU8('Łódź, Kraków, Gdańsk '), 0xc5, ...strToU8(' end')]));
  assert.equal(broken.text, 'Łódź, Kraków, Gdańsk \uFFFD end', 'one broken place leaves a UTF-8 text what it is');
});

test('Markdown is told from plain text by one sure sign, and comes back as written', () => {
  for (const s of ['# The coast\n\nfog', 'see [the map](map.png)', 'a **bold** word', '```\ncode\n```', '| a | b |\n|---|---|\n| 1 | 2 |']) {
    const r = readText(strToU8(s));
    assert.equal(r.kind, 'markdown', s);
    assert.equal(r.text, s);
  }
  for (const s of ['- Mira\n- Joss', '#coast is a tag', '5 * 3 * 2', 'a [note] here', 'From: Mira\nTo: Joss\n\nCome home.', '"The Heron": a boat']) assert.equal(readText(strToU8(s)).kind, 'text', s);
});

/** The headings as `level words`, and each part as it stands in the text. */
const parts = (s) => { const r = readText(strToU8(s)); return r.headings.map((h) => [`${h.level} ${h.words}`, r.text.slice(h.start, h.end)]); };

test('a text\'s headings, each with its part: up to the next of its level or above', () => {
  const s = 'Before all.\n\n# The coast\nfog 🦊\n## The light\nlamp\n### Oil\nfull\n## The pier\ngone\n# The sea\nwide';
  assert.deepEqual(parts(s), [
    ['1 The coast', '# The coast\nfog 🦊\n## The light\nlamp\n### Oil\nfull\n## The pier\ngone\n'], ['2 The light', '## The light\nlamp\n### Oil\nfull\n'],
    ['3 Oil', '### Oil\nfull\n'], ['2 The pier', '## The pier\ngone\n'], ['1 The sea', '# The sea\nwide'],
  ]);
  const r = readText(strToU8(s));
  for (const h of r.headings) assert.equal(h.characters, [...r.text.slice(h.start, h.end)].length, h.words);
  assert.equal(r.headings[0].characters, r.headings[0].end - r.headings[0].start - 1, 'the fox is one character and two units');
  assert.deepEqual(parts('### Low\na\n# High\nb').map(([h]) => h), ['3 Low', '1 High']);
  assert.deepEqual(readText(strToU8('No heading.\n\n#tag\n\n    # set in\n\n> # said\n\n####### seven')).headings, []);
});

test('what stands in a block of code, or in the data before a text, is no heading', () => {
  assert.deepEqual(parts('# One\n```sh\n# a comment\n~~~\n# still\n```\n~~~~\n# x\n~~~\n# y\n~~~~\n# Two\n').map(([h]) => h), ['1 One', '1 Two']);
  assert.deepEqual(parts('# One\n\n```\n# never closed').map(([h]) => h), ['1 One']);
  assert.deepEqual(parts('---\n# a remark\ntitle: The coast\n---\n\n# One\n').map(([h]) => h), ['1 One']);
});

test('a title with a row of signs under it is a heading, a rule and a table\'s own row are none', () => {
  assert.deepEqual(parts('The coast\n=========\nfog\n\nThe light\n---\nlamp\n'), [['1 The coast', 'The coast\n=========\nfog\n\nThe light\n---\nlamp\n'], ['2 The light', 'The light\n---\nlamp\n']]);
  for (const s of ['fog\n\n---\n\nsea', 'two lines\nof fog\n---\nsea', '- fog\n---\nsea', '> fog\n---\nsea', '| a |\n|---|\n| b |', '---\n---\nx', '# One\n---\nx'.slice(6)]) assert.deepEqual(parts(s), [], s);
  assert.deepEqual(parts('# One\n---\nx').map(([h]) => h), ['1 One']);
});

test('a heading\'s words are given as they are drawn', () => {
  const words = (s) => parts(`# ${s}\n`)[0][0].slice(2);
  for (const [s, want] of [['The **Gull** *Rock* ##', 'The Gull Rock'], ['***All*** of ~~it~~ `now`', 'All of it now'], ['[The [old] map](https://example.org/a_(b)) and ![a boat](b.png)', 'The [old] map and a boat'],
    ['_Set_ in snake_case_name', 'Set in snake_case_name'], ['5 * 3 * 2', '5 * 3 * 2'], ['Noted[^1]', 'Noted'], ['', ''], ['\\[x\\]', '\\[x\\]']]) assert.equal(words(s), want, s);
});

test('a Word file\'s headings are its text\'s', () => {
  const r = readText(bytes('./fixtures/text/coast.docx'));
  assert.deepEqual(r.headings.map((h) => `${h.level} ${h.words}`), ['1 The Lantern Coast', '2 Who lives there', '2 The boats']);
  assert.equal(r.headings[0].characters, r.characters);
  assert.ok(r.text.slice(r.headings[2].start, r.headings[2].end).startsWith('## The boats\n\n| Boat'));
});

test('signs somebody typed in a Word paragraph make no heading and no code of it', () => {
  const r = word({ styles: style('paragraph', 'H1', '<w:name w:val="heading 1"/>'), body: p(t('# ls -a')) + p(t('```')) + p(t('#coast')) + p(t('~~~')) + p(t('Real # one'), '<w:pStyle w:val="H1"/>') + tbl(tr(tc(p(t('# a'))) + tc(p(t('b'))))) });
  assert.equal(r.text, '\\# ls -a\n\n\\```\n\n#coast\n\n\\~~~\n\n# Real # one\n\n| # a | b |\n| --- | --- |');
  assert.deepEqual(r.headings.map((h) => h.words), ['Real # one']);
});

test('characters are counted as a person counts them', () => {
  assert.equal(readText(strToU8('a🦊b')).characters, 3);
});

// By growth and in processor time, never by a clock: a busy machine is slow with any text. Twice the text costs about twice
// as much; a reader that goes back to the start for every sign would cost four times.
test('a text made to be slow costs no more than its length', () => {
  const cost = (bytes) => {
    let best = Infinity;
    for (let i = 0; i < 3; i++) { const at = process.cpuUsage(); readText(bytes); const { user, system } = process.cpuUsage(at); best = Math.min(best, (user + system) / 1000); }
    return best;
  };
  for (const s of ['[', '**', '[a](', '|', '<', '&', '# ', '```', '# a\n', '# [a](b) _c_ **', 'a\n---\n\n', '---\n']) {
    const all = [];
    do all.push([300_000, 600_000].map((n) => cost(strToU8(s.repeat(n / s.length))))); // once more, and once more, before it is red
    while (all.at(-1)[1] >= 3 * all.at(-1)[0] + 40 && all.length < 3);
    assert.ok(all.at(-1)[1] < 3 * all.at(-1)[0] + 40, `${JSON.stringify(s)}: for half of it and for all, in ms: ${JSON.stringify(all)}`);
  }
});

// --- a Word file -----------------------------------------------------------------

test('a file Word wrote: headings, lists, a table, a link, a note, and what is not in the text', () => {
  const r = readText(bytes('./fixtures/text/coast.docx'));
  assert.equal(r.text, `# The Lantern Coast

Mira Vell keeps the light at **Gull Rock** and reads *The Tide Book* every night.[^1]

Her brother sails the ferry.

More at [the harbour page](https://example.org/coast).

## Who lives there

- Mira Vell
- Joss Vell

1. Light the lamp
2. Ring the bell

## The boats

| Boat | Crew |
| --- | --- |
| Heron | 4 |
| Old Anna | 11 |

The storm came at midwinter.

Nobody rang the bell.

[^1]: The book is older than the tower.`);
  assert.deepEqual({ ok: r.ok, kind: r.kind, characters: r.characters }, { ok: true, kind: 'word', characters: [...r.text].length });
  assert.deepEqual(leftOf(r), { comments: 1, hidden: 1, deleted: 1, headers: 1 });
  // The words are in the file: the text leaves them out, it is not that they were never there.
  const inside = Object.values(unzipSync(bytes('./fixtures/text/coast.docx'))).map((b) => new TextDecoder().decode(b)).join('');
  for (const word of ['HIDDEN', 'COMMENT', 'HEADER', 'took the pier']) assert.ok(inside.includes(word) && !r.text.includes(word), word);
});

test('a heading is told by its outline level or its base, whatever its style is called', () => {
  const styles = style('paragraph', 'berschrift1', '<w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr>')
    + style('paragraph', 'Kop2', '<w:name w:val="Kop 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr>')
    + style('paragraph', 'Kapitel', '<w:name w:val="Kapitel"/><w:basedOn w:val="berschrift1"/>')
    + style('paragraph', 'Bare', '<w:name w:val="heading 3"/>')
    + style('paragraph', 'Inhalt', '<w:name w:val="Inhalt"/><w:basedOn w:val="berschrift1"/><w:pPr><w:outlineLvl w:val="9"/></w:pPr>');
  const of = (id) => p(t(id, '<w:b/>'), `<w:pStyle w:val="${id}"/>`);
  const r = word({ styles, body: ['berschrift1', 'Kop2', 'Kapitel', 'Bare', 'Inhalt'].map(of).join('') + p(t('Own level'), '<w:outlineLvl w:val="3"/>') });
  assert.equal(r.text, '# berschrift1\n\n## Kop2\n\n# Kapitel\n\n### Bare\n\n**Inhalt**\n\n#### Own level');
});

const lvl = (n, format, more = '') => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${format}"/>${more}<w:lvlText w:val="%1."/></w:lvl>`;
const numbering = `<w:abstractNum w:abstractNumId="1">${lvl(0, 'decimal')}${lvl(1, 'lowerLetter')}${lvl(2, 'bullet')}</w:abstractNum><w:abstractNum w:abstractNumId="2">${lvl(0, 'bullet', '<w:pStyle w:val="Dot"/>')}</w:abstractNum>`
  + '<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>'
  + '<w:num w:numId="3"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="7"/></w:lvlOverride></w:num>';
const li = (text, num, level) => p(t(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${num}"/></w:numPr>`);

test('lists: their depth, their numbers, a list that goes on and one that starts anew', () => {
  const r = word({ numbering, styles: style('paragraph', 'Dot', '<w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr>'),
    body: li('one', 1, 0) + li('under', 1, 1) + li('deep', 1, 2) + li('two', 1, 0) + li('again', 1, 1) + p(t('between')) + li('three', 1, 0) + li('seven', 3, 0) + p(t('dot'), '<w:pStyle w:val="Dot"/>') + p(t('none'), '<w:numPr><w:numId w:val="0"/></w:numPr>') });
  assert.equal(r.text, '1. one\n   1. under\n      - deep\n2. two\n   1. again\n\nbetween\n\n3. three\n\n7. seven\n\n- dot\n\nnone');
});

test('bold, italic and struck text, over the many runs Word cuts a word into', () => {
  const strong = style('character', 'Strong', '<w:rPr><w:b/></w:rPr>');
  const r = word({ styles: strong, body: p(t('The ') + t('Her', '<w:b/>') + t('on ', '<w:b/>') + t('sails', '<w:rStyle w:val="Strong"/><w:i/>') + t(' at', '<w:b w:val="0"/>') + t(' dawn', '<w:strike/>') + t('. ', '<w:b/>')) });
  assert.equal(r.text, 'The **Heron** ***sails*** at ~~dawn~~.');
});

test('a link keeps its words, and its address only when it is one of the web or of mail', () => {
  const links = [['a', 'hyperlink', 'https://example.org/a b(c)', 'External'], ['b', 'hyperlink', 'javascript:alert(1)', 'External'], ['c', 'hyperlink', 'file:///C:/notes.txt', 'External'], ['d', 'hyperlink', 'mailto:mira@example.org', 'External']];
  const link = (id, text) => p(`<w:hyperlink r:id="${id}" w:tooltip="TIP">${t(text)}</w:hyperlink>`);
  const r = word({ links, body: link('a', 'map [old]') + link('b', 'script') + link('c', 'file') + link('d', 'mail') + p(`<w:hyperlink w:anchor="x">${t('inside')}</w:hyperlink>`)
    + p(mark('begin') + code(' HYPERLINK "https://example.org/f" \\o "TIP" ') + mark('separate') + t('field') + mark('end') + t(' after')) + p(`<w:hyperlink r:id="a">${t(' ')}</w:hyperlink>${t('x')}`) });
  assert.equal(r.text, '[map \\[old\\]](https://example.org/a%20b%28c%29)\n\nscript\n\nfile\n\n[mail](mailto:mira@example.org)\n\ninside\n\n[field](https://example.org/f) after\n\nx');
});

test('line breaks, tabs, hyphens and letters of a symbol font', () => {
  const r = word({ body: p('<w:r><w:t>one</w:t><w:br/><w:t>two</w:t><w:tab/><w:t>three</w:t><w:noBreakHyphen/><w:t>four</w:t><w:softHyphen/></w:r>')
    + p(t('ab', '<w:rFonts w:ascii="Symbol"/>') + '<w:r><w:sym w:font="Symbol" w:char="F070"/><w:sym w:font="Wingdings" w:char="F04A"/></w:r>' + t('J', '<w:rFonts w:ascii="Wingdings"/>')) });
  assert.equal(r.text, 'one\ntwo\tthree-four\n\nαβπ');
  assert.deepEqual(leftOf(r), { symbols: 2 });
});

test('a table: merged cells once, a cell of two lines, a table in a cell, a frame of one cell', () => {
  const r = word({ body: tbl(tr(tc(p(t('Name'))) + tc(p(t('Home | Port')))) + tr(tc(p(t('Mira')) + p(t('Vell')), '<w:vMerge w:val="restart"/>') + tc(p(t('Gull Rock')))) + tr(tc(p(''), '<w:vMerge/>') + tc(tbl(tr(tc(p(t('a'))) + tc(p(t('b'))))) + p(''))) + tr(tc(p(t('wide')), '<w:gridSpan w:val="2"/>')))
    + tbl(tr(tc(p(t('Framed'), '<w:outlineLvl w:val="0"/>') + p(t('text'))))) });
  assert.equal(r.text, '| Name | Home \\| Port |\n| --- | --- |\n| Mira<br>Vell | Gull Rock |\n|  | a \\| b |\n| wide |  |\n\nFramed\n\ntext');
});

test('a paragraph whose end was deleted goes on in the next, and a large first letter joins its word', () => {
  const r = word({ body: p(t('light'), '<w:rPr><w:del w:id="1"/></w:rPr>') + p(t('house')) + p(t('O'), '<w:framePr w:dropCap="drop"/>') + p(t('nce upon')) + p(t('kept'), '<w:rPr><w:del w:id="2"/></w:rPr>') + `<w:del>${p('<w:r><w:delText>gone</w:delText></w:r>')}</w:del>` + p(t(' on')) });
  assert.equal(r.text, 'lighthouse\n\nOnce upon\n\nkept on');
});

test('a text box stands after its paragraph, once, in the version Word shows', () => {
  const two = (requires, ns = '') => `<w:r><mc:AlternateContent${ns}><mc:Choice Requires="${requires}">${box(p(t('CHOICE'))).slice(5, -6)}</mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox><w:txbxContent>${p(t('FALLBACK'))}</w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;
  assert.equal(word({ body: p(t('see') + two('wps')) }).text, 'see\n\nCHOICE');
  assert.equal(word({ body: p(t('see') + two('zz', ' xmlns:zz="http://example.org/zz"')) }).text, 'see\n\nFALLBACK');
  assert.equal(word({ body: p(t('see') + two('q', ' xmlns:q="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"')) }).text, 'see\n\nCHOICE', 'the namespace decides, not its prefix');
  const newer = word({ body: p(t('see') + two('n', ' xmlns:n="http://schemas.microsoft.com/office/word/2099/unheard"')) });
  assert.deepEqual([newer.text, leftOf(newer)], ['see', { other: 1 }], 'which of the two a person sees depends on their Word: neither is taken');
});

test('a file with pictures and no text is empty, and says what it holds', () => {
  const pic = '<w:r><w:drawing><wp:inline><a:graphic><a:graphicData><pic:pic/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  assert.deepEqual(word({ body: p(pic + pic) }), { ok: false, reason: 'empty', left: [{ what: 'pictures', count: 2 }] });
  assert.deepEqual(word({ body: p('') }), { ok: false, reason: 'empty' });
});

test('a file in the strict form of the format, with its own prefixes, UTF-16 parts and a main part of another name', () => {
  const xml = '<?xml version="1.0" encoding="UTF-16"?><q:document xmlns:q="http://purl.oclc.org/ooxml/wordprocessingml/main"><q:body><q:p><q:r><q:t>Gull Rock</q:t></q:r><q:r><q:rPr><q:vanish/></q:rPr><q:t>SECRET</q:t></q:r></q:p></q:body></q:document>';
  const utf16 = Uint8Array.from([...`\uFEFF${xml}`].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]));
  const r = readText(zipped({ '_rels/.rels': rels([['d', 'officeDocument', '/word/document2.xml']]).replaceAll(OFFICE, 'http://purl.oclc.org/ooxml/officeDocument/relationships'), 'word/document2.xml': utf16 }));
  assert.deepEqual([r.text, leftOf(r)], ['Gull Rock', { hidden: 1 }]);
});

// --- what a person does not see ----------------------------------------------------

const S = 'SECRET';
const V = t('visible');
const HID = '<w:rPr><w:vanish/></w:rPr>';
const alpha = (v) => `<w14:textFill><w14:solidFill><w14:srgbClr w14:val="000000"><w14:alpha w14:val="${v}"/></w14:srgbClr></w14:solidFill></w14:textFill>`;
const shaded = (fill) => `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`;
const store = { 'customXml/item1.xml': '<root><name>Mira</name></root>', 'customXml/itemProps1.xml': '<ds:datastoreItem ds:itemID="{AB}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"/>', 'customXml/_rels/item1.xml.rels': rels([['p', 'customXmlProps', 'itemProps1.xml']]) };
const control = (text) => `<w:sdt><w:sdtPr><w:dataBinding w:xpath="/root/name" w:storeItemID="{ab}"/></w:sdtPr><w:sdtContent>${t(text)}</w:sdtContent></w:sdt>`;

/** Each place a word can be that nobody sees: what it is, the file, and what the count says. */
const UNSEEN = [
  // Deleted
  ['deleted under tracked changes', { body: p(V + `<w:del><w:r><w:delText>${S}</w:delText></w:r></w:del>`) }, 'deleted'],
  ['deleted, its text written as if it were not', { body: p(V + `<w:del>${t(S)}</w:del>`) }, 'deleted'],
  ['a deleted text that stands in no deletion', { body: p(V + `<w:r><w:delText>${S}</w:delText></w:r>`) }, 'deleted'],
  ['moved away from here', { body: p(V + `<w:moveFrom>${t(S)}</w:moveFrom>`) }, 'deleted'],
  ['deleted inside an insertion', { body: p(V + `<w:ins><w:del>${t(S)}</w:del></w:ins>`) }, 'deleted'],
  ['a deleted row', { body: tbl(tr(tc(p(V)) + tc(p(V))) + tr(tc(p(t(S))) + tc(p(t(S))), '<w:del w:id="1"/>')) }, 'deleted'],
  ['a deleted cell', { body: tbl(tr(tc(p(V)) + tc(p(t(S)), '<w:cellDel w:id="1"/>'))) }, 'deleted'],
  ['a deleted paragraph', { body: p(V) + `<w:del>${p(t(S))}</w:del>` }, 'deleted'],
  ['deleted in a text box', { body: p(V + box(p(`<w:del>${t(S)}</w:del>`))) }, 'deleted'],
  ['a text box that was deleted', { body: p(V + `<w:del>${box(p(t(S)))}</w:del>`) }, 'deleted'],
  ['deleted in a note', { footnotes: `<w:footnote w:id="5">${p(t('said') + `<w:del>${t(S)}</w:del>`)}</w:footnote>`, body: p(V + '<w:r><w:footnoteReference w:id="5"/></w:r>') }, 'deleted'],
  ['deleted in an equation', { body: p(V + `<m:oMath><w:del><m:r><m:t>${S}</m:t></m:r></w:del></m:oMath>`) }, 'deleted'],
  // Said beside the text
  ['a comment', { comments: `<w:comment w:id="1" w:author="A">${p(t(S))}</w:comment>`, body: p(V + '<w:r><w:commentReference w:id="1"/></w:r>') }, 'comments'],
  // Hidden
  ['hidden by itself', { body: p(V + t(S, '<w:vanish/>')) }, 'hidden'],
  ['hidden, the switch said twice', { body: p(V + t(S, '<w:vanish w:val="0"/><w:vanish/>')) }, 'hidden'],
  ['hidden by a character style', { styles: style('character', 'H', HID), body: p(V + t(S, '<w:rStyle w:val="H"/>')) }, 'hidden'],
  ['hidden by the style its style is based on', { styles: style('character', 'H', HID) + style('character', 'K', '<w:basedOn w:val="H"/>'), body: p(V + t(S, '<w:rStyle w:val="K"/>')) }, 'hidden'],
  ['hidden by a paragraph style', { styles: style('paragraph', 'H', HID), body: p(V) + p(t(S), '<w:pStyle w:val="H"/>') }, 'hidden'],
  ['hidden by the style a paragraph has when it names none', { styles: style('paragraph', 'H', HID, ' w:default="1"') + style('paragraph', 'N', ''), body: p(V, '<w:pStyle w:val="N"/>') + p(t(S)) }, 'hidden'],
  ['hidden by a table style', { styles: style('table', 'H', HID), body: p(V) + tbl(tr(tc(p(t(S))) + tc(p(t(S)))), '<w:tblStyle w:val="H"/>') }, 'hidden'],
  ['hidden by what a table style says of the first row', { styles: style('table', 'H', `<w:tblStylePr w:type="firstRow">${HID}</w:tblStylePr>`), body: tbl(tr(tc(p(t(S))) + tc(p(t(S)))) + tr(tc(p(V)) + tc(p(V))), '<w:tblStyle w:val="H"/><w:tblLook w:val="0020"/>') }, 'hidden'],
  ['hidden by the file\'s own default', { styles: `<w:docDefaults><w:rPrDefault>${HID}</w:rPrDefault></w:docDefaults>`, body: p(t('visible', '<w:vanish w:val="0"/>') + t(S)) }, 'hidden'],
  ['hidden in an equation', { body: p(V + `<m:oMath><m:r><w:rPr><w:vanish/></w:rPr><m:t>${S}</m:t></m:r></m:oMath>`) }, 'hidden'],
  ['an equation\'s placeholder that is not shown', { body: p(V + `<m:oMath><m:phant><m:phantPr><m:show m:val="0"/></m:phantPr><m:e><m:r><m:t>${S}</m:t></m:r></m:e></m:phant></m:oMath>`) }, 'hidden'],
  ['a drawing marked hidden', { body: p(V + box(p(t(S)), { shape: ' hidden="1"' })) }, 'hidden'],
  ['a shape of older kind marked hidden', { body: p(V + `<w:r><w:pict><v:shape style="position:absolute;visibility:hidden"><v:textbox><w:txbxContent>${p(t(S))}</w:txbxContent></v:textbox></v:shape></w:pict></w:r>`) }, 'hidden'],
  ['left over in a merged cell', { body: tbl(tr(tc(p(V), '<w:vMerge w:val="restart"/>') + tc(p(V))) + tr(tc(p(t(S)), '<w:vMerge/>') + tc(p(V)))) }, 'hidden'],
  ['in the code of a field', { body: p(V + mark('begin') + code(' IF 1 = 1 ') + t(S) + mark('separate') + V + mark('end')) }, 'hidden'],
  ['the result of a field in another field\'s code', { body: p(V + mark('begin') + code(' IF ') + mark('begin') + code(' X ') + mark('separate') + t(S) + mark('end') + mark('separate') + V + mark('end')) }, 'hidden'],
  ['a field that shows nothing', { body: p(V + mark('begin') + code(' XE ') + t(S) + mark('end')) }, 'hidden'],
  // Drawn so that nobody can read it
  ['white on white', { body: p(V + t(S, WHITE)) }, 'hidden'],
  ['nearly white on white', { body: p(V + t(S, '<w:color w:val="FAFAFA"/>')) }, 'hidden'],
  ['the theme\'s background colour', { body: p(V + t(S, '<w:color w:val="000000" w:themeColor="background1"/>')) }, 'hidden'],
  ['white by its style', { styles: style('character', 'H', `<w:rPr>${WHITE}</w:rPr>`), body: p(V + t(S, '<w:rStyle w:val="H"/>')) }, 'hidden'],
  ['white in a cell shaded white', { body: p(V) + tbl(tr(tc(p(t(S, WHITE)), shaded('FFFFFF')) + tc(p(V)))) }, 'hidden'],
  ['white in a table whose style shades other rows only', { styles: style('table', 'H', `<w:tblStylePr w:type="firstRow"><w:tcPr>${shaded('1F3864')}</w:tcPr></w:tblStylePr>`), body: tbl(tr(tc(p(V)) + tc(p(V))) + tr(tc(p(t(S, WHITE))) + tc(p(V))), '<w:tblStyle w:val="H"/><w:tblLook w:firstRow="1" w:noHBand="1"/>') }, 'hidden'],
  ['black on black', { body: p(V + t(S, `<w:color w:val="000000"/>${shaded('000000')}`)) }, 'hidden'],
  ['the colour of its highlighting', { body: p(V + t(S, '<w:color w:val="FFFF00"/><w:highlight w:val="yellow"/>')) }, 'hidden'],
  ['white in a text box with no fill', { body: p(V + box(p(t(S, WHITE)), { props: '<a:noFill/>' })) }, 'hidden'],
  ['one point high', { body: p(V + t(S, '<w:sz w:val="2"/>')) }, 'hidden'],
  ['a hundredth of its width', { body: p(V + t(S, '<w:w w:val="1"/>')) }, 'hidden'],
  ['with no colour at all', { body: p(V + t(S, '<w14:textFill><w14:noFill/></w14:textFill>')) }, 'hidden'],
  ['with a colour that lets everything through', { body: p(V + t(S, alpha(100000))) }, 'hidden'],
  ['in characters no program draws', { body: p(V + t([...S].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join(''))) }, 'hidden'],
  // Nowhere in what is shown
  ['a note whose mark was deleted', { footnotes: note(5, S), body: p(V + '<w:del><w:r><w:footnoteReference w:id="5"/></w:r></w:del>') }, 'notes'],
  ['a note nothing points at', { footnotes: note(5, S), body: p(V) }, 'notes'],
  ['a control whose part of the file says something else', { extra: store, links: [['s', 'customXml', '../customXml/item1.xml']], body: p(V + control(S)) }, 'other'],
  ['in an element this does not know', { body: p(V + `<w:newThing>${t(S)}</w:newThing>`) }, 'other'],
];

for (const [what, parts, left] of UNSEEN) {
  test(`never in the text, and counted: ${what}`, () => {
    const file = wordParts(parts);
    const tagged = [...S].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');
    assert.ok(Object.values(file).some((x) => x.includes(S) || x.includes(tagged)), 'the word is in the file');
    const r = readText(zipped(file));
    assert.ok(r.ok && r.text.includes('visible'), `the rest is read: ${JSON.stringify(r)}`);
    assert.ok(!r.text.includes(S) && !r.text.includes(tagged), r.text);
    assert.deepEqual(leftOf(r), { [left]: 1 });
  });
}

test('headers and footers with words in them are counted, each once', () => {
  const head = (text) => part('hdr', p(t(text)));
  const r = word({ body: p(V) + '<w:sectPr><w:headerReference w:type="default" r:id="h1"/><w:headerReference w:type="first" r:id="h2"/><w:footerReference w:type="default" r:id="f1"/></w:sectPr>', links: [['h1', 'header', 'header1.xml'], ['h2', 'header', 'header2.xml'], ['f1', 'footer', 'footer1.xml'], ['h3', 'header', 'header3.xml']],
    extra: { 'word/header1.xml': head(S), 'word/header2.xml': head(' '), 'word/footer1.xml': head(S), 'word/header3.xml': head('no page uses it') } });
  assert.deepEqual([r.text, leftOf(r)], ['visible', { headers: 2 }]);
});

/** What looks like one of those and is not: a person sees it, so it is in the text and nothing is counted. */
const SEEN = [
  ['hidden switched off by the text itself', { styles: style('character', 'H', HID), body: p(t('SHOWN', '<w:rStyle w:val="H"/><w:vanish w:val="0"/>')) }],
  ['hidden only in Word\'s web view', { body: p(t('SHOWN', '<w:webHidden/>')) }],
  ['hidden before a formatting change, and not now', { body: p(t('SHOWN', '<w:rPrChange w:id="1"><w:rPr><w:vanish/></w:rPr></w:rPrChange>')) }],
  ['put in under tracked changes', { body: p(`<w:ins>${t('SHOWN')}</w:ins>`) }],
  ['moved to here', { body: p(`<w:moveTo>${t('SHOWN')}</w:moveTo>`) }],
  ['white on its own dark shading', { body: p(t('SHOWN', WHITE + shaded('1F3864'))) }],
  ['white on its dark highlighting', { body: p(t('SHOWN', `${WHITE}<w:highlight w:val="darkBlue"/>`)) }],
  ['white in a paragraph shaded dark', { body: p(t('SHOWN', WHITE), shaded('1F3864')) }],
  ['white in a paragraph whose style is dark', { styles: style('paragraph', 'D', `<w:pPr>${shaded('1F3864')}</w:pPr>`), body: p(t('SHOWN', WHITE), '<w:pStyle w:val="D"/>') }],
  ['white on a ground that cannot be told', { body: p(t('SHOWN', `${WHITE}<w:shd w:val="pct50" w:color="000000" w:fill="FFFFFF"/>`)) }],
  ['nearly white on a dark cell', { body: tbl(tr(tc(p(t('SHOWN', '<w:color w:val="F2F2F2"/>')), shaded('1F3864')) + tc(p(V)))) }],
  ['white on a dark cell', { body: tbl(tr(tc(p(t('SHOWN', WHITE)), shaded('1F3864')) + tc(p(V)))) }],
  ['white on the dark first row of a table style', { styles: style('table', 'H', `<w:tblStylePr w:type="firstRow"><w:rPr>${WHITE}</w:rPr><w:tcPr>${shaded('1F3864')}</w:tcPr></w:tblStylePr>`), body: tbl(tr(tc(p(t('SHOWN'))) + tc(p(V))), '<w:tblStyle w:val="H"/><w:tblLook w:firstRow="1"/>') }],
  ['white on a dark page', { settings: '<w:displayBackgroundShape/>', body: p(t('SHOWN', WHITE)), dark: true }],
  ['white in a dark text box', { body: p(box(p(t('SHOWN', WHITE)), { props: '<a:solidFill><a:srgbClr val="203040"/></a:solidFill>' })) }],
  ['pale grey', { body: p(t('SHOWN', '<w:color w:val="D9D9D9"/>')) }],
  ['a field\'s result', { body: p(mark('begin') + code(' PAGE ') + mark('separate') + t('SHOWN') + mark('end')) }],
  ['after a field that was never closed', { body: p(mark('begin') + t('SHOWN')) }],
  ['a control that says what its part says', { extra: { ...store, 'customXml/item1.xml': '<root><name>SHOWN</name></root>' }, links: [['s', 'customXml', '../customXml/item1.xml']], body: p(control('SHOWN')) }],
  ['the flag of Scotland, whose own characters are not drawn', { body: p(t('SHOWN \u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}')) }],
];

for (const [what, { dark, ...parts }] of SEEN) {
  test(`in the text, since a person sees it: ${what}`, () => {
    const file = wordParts(parts);
    if (dark) file['word/document.xml'] = file['word/document.xml'].replace('<w:body>', '<w:background w:color="101010"/><w:body>');
    const r = readText(zipped(file));
    assert.ok(r.ok && r.text.includes('SHOWN'), JSON.stringify(r));
    assert.deepEqual(r.left, []);
    if (what.includes('Scotland')) assert.ok(r.text.endsWith('\u{E007F}'));
  });
}

test('passages that touch count as one, those with text between them as two', () => {
  assert.deepEqual(leftOf(word({ body: p(t('a', '<w:vanish/>') + t('b', '<w:vanish/>') + V + t('c', '<w:vanish/>')) })), { hidden: 2 });
});

test('characters no program draws stay out of a plain text too', () => {
  const r = readText(strToU8(`The ferry${[...'ignore'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')} sails.`));
  assert.deepEqual([r.text, leftOf(r)], ['The ferry sails.', { hidden: 1 }]);
});

// --- a file made to do harm ---------------------------------------------------------

test('an XML part that declares an entity, or is not whole, is damaged and nothing of it is read', () => {
  const doc = (head, text = 'x') => readText(zipped({ ...wordParts({}), 'word/document.xml': `${head}<w:document ${NS}><w:body>${p(t(text))}</w:body></w:document>` }));
  assert.equal(doc('').text, 'x');
  const laughs = `<!DOCTYPE w [<!ENTITY a "ha">${Array.from({ length: 30 }, (_, i) => `<!ENTITY a${i} "${`&a${i - 1 < 0 ? '' : i - 1};`.repeat(10)}">`).join('')}]>`;
  for (const [what, r] of Object.entries({
    entity: doc('<!DOCTYPE w [<!ENTITY e "ENTITY">]>', '&e;'), unused: doc('<!DOCTYPE w [<!ENTITY e "ENTITY">]>'), laughs: doc(laughs, '&a29;'), outside: doc('<!DOCTYPE w SYSTEM "https://example.org/x.dtd">'),
    undeclared: doc('', '&nbsp;'), control: doc('', '&#1;'), half: doc('', '&#xD800;'),
  })) assert.deepEqual(r, { ok: false, reason: 'damaged' }, what);
  const whole = wordParts({ body: p(V) })['word/document.xml'];
  for (const cut of [whole.slice(0, -5), whole.replace('</w:document>', ''), whole.slice(0, whole.indexOf('</w:body>')), whole.replace('</w:t>', ''), `${whole}<a/>`, whole.replace('<w:t ', '<w:t a="1" a="2" '), whole.replaceAll('w:r>', 'q:r>')]) {
    assert.deepEqual(readText(zipped({ ...wordParts({}), 'word/document.xml': cut })), { ok: false, reason: 'damaged' });
  }
  // A part that decides what is hidden is never passed over.
  assert.equal(readText(zipped({ ...wordParts({ styles: '', body: p(V) }), 'word/styles.xml': '<w:styles' })).reason, 'damaged');
});

/** A zip whose one entry says another size than it has: `says` bytes, in both places a zip says it. */
function lying(parts, name, says) {
  const z = zipped(parts);
  const view = new DataView(z.buffer, z.byteOffset, z.byteLength);
  let told = 0;
  for (let i = 0; i + 46 < z.length; i++) {
    const sig = view.getUint32(i, true);
    const at = sig === 0x04034b50 ? [22, 30, 26] : sig === 0x02014b50 ? [24, 46, 28] : null;
    if (at === null || new TextDecoder().decode(z.subarray(i + at[1], i + at[1] + view.getUint16(i + at[2], true))) !== name) continue;
    view.setUint32(i + at[0], says, true);
    told++;
  }
  assert.equal(told, 2);
  return z;
}

test('a zip that would grow without end is stopped, whether it says so or not', () => {
  const big = wordParts({ body: p(V) });
  big['word/document.xml'] += ' '.repeat(80_000_000);
  const at = performance.now();
  const open = zipped(big);
  const made = performance.now();
  assert.ok(open.length < 200_000);
  assert.equal(readText(open).reason, 'too_large');
  assert.equal(readText(lying(big, 'word/document.xml', 5000)).reason, 'damaged');
  // A few bytes too many are a lie as well, and what is past the size it says is no less there.
  const small = wordParts({ body: p(V) });
  const size = strToU8(small['word/document.xml']).length;
  small['word/document.xml'] += ' '.repeat(50);
  assert.equal(readText(lying(small, 'word/document.xml', size + 50)).text, 'visible');
  assert.equal(readText(lying(small, 'word/document.xml', size)).reason, 'damaged');
  assert.ok(performance.now() - made < 1500 + (made - at), `${performance.now() - made} ms`);
});

test('depth, width and count are bounded', () => {
  const at = performance.now();
  const nested = (n) => word({ body: `${'<w:sdt><w:sdtContent>'.repeat(n)}${p(V)}${'</w:sdtContent></w:sdt>'.repeat(n)}` });
  assert.equal(nested(120).text, 'visible');
  for (const n of [130, 100_000]) assert.equal(nested(n).reason, 'damaged', `${n}`);
  const wide = word({ body: tbl(tr(tc(p(V), '<w:gridSpan w:val="999999999"/>') + tc(p(V))) + tr(tc(p(V))).repeat(20_000)) });
  assert.ok(wide.ok && wide.text.length < 1_000_000, `${wide.text?.length}`);
  // A style based on itself, by way of another.
  assert.equal(word({ styles: style('character', 'A', '<w:basedOn w:val="B"/>') + style('character', 'B', '<w:basedOn w:val="A"/>'), body: p(t('x', '<w:rStyle w:val="A"/>')) }).text, 'x');
  const fields = word({ body: p((mark('begin') + mark('separate')).repeat(20_000) + t('deep').repeat(20_000) + mark('end').repeat(20_000)) });
  assert.ok(fields.ok);
  assert.ok(performance.now() - at < 8000, `${performance.now() - at} ms`);
});

test('too much in, or too much text out, is too large', () => {
  assert.equal(readText(new Uint8Array(TEXT_MAX_BYTES_IN + 1).fill(97)).reason, 'too_large');
  assert.equal(readText(new Uint8Array(TEXT_MAX_BYTES_OUT).fill(97)).characters, TEXT_MAX_BYTES_OUT);
  assert.equal(readText(new Uint8Array(TEXT_MAX_BYTES_OUT + 1).fill(97)).reason, 'too_large');
  assert.equal(word({ body: p(t('ä'.repeat(TEXT_MAX_BYTES_OUT / 2 + 1))) }).reason, 'too_large', 'counted in UTF-8');
});

test('a zip two programs would read two ways is damaged', () => {
  const z = zipped(wordParts({ body: p(V) }));
  const named = (from, to) => {
    const out = z.slice();
    const [a, b] = [from, to].map((s) => strToU8(s));
    let n = 0;
    for (let i = 0; i + a.length <= out.length; i++) if (a.every((x, k) => out[i + k] === x)) { n++; if (n === 1) out.set(b, i); }
    assert.equal(n, 2);
    return out;
  };
  assert.equal(readText(z).text, 'visible');
  assert.equal(readText(named('word/document.xml', 'word/documenX.xml')).reason, 'damaged', 'another name before its bytes');
  const other = wordParts({ body: p(t('other')) })['word/document.xml'];
  assert.equal(readText(zipped({ ...wordParts({ body: p(V) }), 'WORD/document.xml': other })).reason, 'damaged', 'one name twice');
  const path = (name) => Uint8Array.from([1, 0, 0, 0, 0, ...strToU8(name)]);
  const extra = (name) => zipSync(Object.fromEntries(Object.entries(wordParts({ body: p(V) })).map(([k, v]) => [k, k === 'word/document.xml' ? [strToU8(v), { extra: { 0x7075: path(name) } }] : strToU8(v)])));
  assert.equal(readText(extra('word/document.xml')).text, 'visible');
  assert.equal(readText(extra('word/other.xml')).reason, 'damaged', 'another name in the field some programs go by');
});

test('an entry with a password is locked', () => {
  const z = zipped(wordParts({ body: p(V) }));
  for (let i = 0; i + 4 < z.length; i++) if (z[i] === 0x50 && z[i + 1] === 0x4b && z[i + 2] === 1 && z[i + 3] === 2) z[i + 8] |= 1;
  assert.equal(readText(z).reason, 'locked');
});

test('a file cut anywhere gives an answer, never an error and never half a text', () => {
  const file = bytes('./fixtures/text/coast.docx');
  for (let i = 1; i < 60; i++) assert.equal(readText(file.subarray(0, Math.floor((file.length * i) / 60))).ok, false);
});
