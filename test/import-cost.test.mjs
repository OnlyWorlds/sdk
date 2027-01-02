/**
 * What a file costs to read grows with its size, not with the square of it, whatever stands in it: the Kanka converter,
 * `recogniseExport` and `readText`. And a small zip unpacks to no more than a bound, and a long name is not written out
 * as often as a small file asks. Each case here took its text again and again before. Runs against the compiled bundle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { convertKanka, htmlToMarkdown, OwConvertError, parseHtml, recogniseExport } from '../dist/convert.js';
import { readText } from '../dist/text.js';

const r = (s, n) => s.repeat(n);
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const zipped = (files) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));

const entity = (i, ent = {}) => ({ id: i, name: `E${i}`, entity: { id: i, name: `E${i}`, ...ent } });
const kanka = (rows, more = {}) => zipped({ 'campaign.json': '{"id":1,"name":"C"}', 'info.json': '{"export_version":"4.0"}', ...Object.fromEntries(rows.map((row) => [`characters/a_${row.id}.json`, JSON.stringify(row)])), ...more });
const entry = (html) => (n) => kanka([entity(1, { entry: html(n) })]);

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (rows) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rows.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"`;
const word = (body, parts = {}) => zipped({
  '_rels/.rels': rels([['r', 'officeDocument', 'word/document.xml'], ['c', 'core-properties', 'core.xml']]), 'core.xml': '<a/>',
  'word/document.xml': `<w:document ${W}><w:body>${body}</w:body></w:document>`,
  'word/_rels/document.xml.rels': rels(Object.keys(parts).map((name) => [name, name, `${name}.xml`])),
  ...Object.fromEntries(Object.entries(parts).map(([name, inner]) => [`word/${name}.xml`, `<w:${name} ${W}>${inner}</w:${name}>`])),
});
const p = (text, props = '') => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const S = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${OFFICE}"`;
const sheet = (inner, parts = {}) => zipped({
  '_rels/.rels': rels([['r', 'officeDocument', 'xl/workbook.xml']]), 'xl/workbook.xml': `<workbook ${S}><sheets><sheet name="A" r:id="s"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': rels([['s', 'worksheet', 'a.xml'], ...Object.keys(parts).map((name) => [name, name, `${name}.xml`])]), 'xl/a.xml': `<worksheet ${S}>${inner}</worksheet>`,
  ...Object.fromEntries(Object.entries(parts).map(([name, inner2]) => [`xl/${name}.xml`, `<x ${S}>${inner2}</x>`])),
});
const cell = (text) => `<c t="inlineStr"><is><t>${text}</t></is></c>`;
const O = ['office', 'style', 'text', 'table'].map((n) => `xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ');
const open = (kind, body, styles = '') => zipped({
  mimetype: `application/vnd.oasis.opendocument.${kind}`,
  'content.xml': `<office:document-content ${O}><office:automatic-styles>${styles}</office:automatic-styles><office:body><office:${kind}>${body}</office:${kind}></office:body></office:document-content>`,
});
/** A paragraph style on a style on a style, a hundred deep. */
const deep = each(110, (i) => `<style:style style:name="z${i}" style:family="paragraph" style:parent-style-name="z${i + 1}"/>`);
const sayOf = (bytes) => { const t = readText(bytes); return t.ok ? `${t.kind} ${t.characters}` : t.reason; };

/** [what it is, the smaller size, the file of a size, what reads it, what it answers at four times the size when that says more] */
const CASES = [
  ['kanka: mentions never closed', 2500, entry((n) => r('[entity:1|', n)), convertKanka],
  ['kanka: an attribute of them', 1700, (n) => kanka([entity(1, { entityAttributes: [{ name: 'location', value: r('[entity:1|', n) }] })]), convertKanka],
  ['a page: end tags of nothing open', 6000, (n) => r('<x>', n) + r('</y>', n), parseHtml],
  ['kanka: line ends inside a pre', 9000, entry((n) => `<pre>a${r('\n', n)}b</pre>`), convertKanka],
  ['kanka: blanks inside a name', 11_000, (n) => kanka([entity(1, { name: `a${r(' ', n)}b` })]), convertKanka],
  ['kanka: blanks inside a mention', 8000, entry((n) => `<pre>[entity:1|a${r(' ', n)}b]</pre>`), convertKanka],
  ['kanka: mentions behind a row of quotes', 2500, (n) => kanka([entity(1, { entry: `<p>${r('&gt; ', n * 3)}${r('[entity:2|a|b] ', n)}</p>` }), entity(2)]), convertKanka],
  ['kanka: attributes of one name', 1200, (n) => kanka([entity(1, { entityAttributes: Array.from({ length: n }, (_, i) => ({ name: 'x', value: String(i) })) })]), convertKanka],
  ['word: a heading of blanks', 10_000, (n) => word(p(`a${r(' ', n)}b`, '<w:outlineLvl w:val="0"/>')), sayOf],
  ['word: a table of blanks', 10_000, (n) => word(`<w:tbl><w:tr><w:tc>${p(`a${r(' ', n)}b`)}</w:tc><w:tc>${p('b')}</w:tc></w:tr></w:tbl>`), sayOf],
  ['word: equations each on a line', 30_000, (n) => word(`<w:p><m:oMathPara>${r('<m:oMath><m:r><m:t>a</m:t></m:r></m:oMath>', n)}</m:oMathPara></w:p>`), sayOf],
  ['word: a list of many levels', 800, (n) => word(r(p('a', '<w:numPr><w:numId w:val="1"/></w:numPr>'), n), { numbering: `<w:abstractNum w:abstractNumId="1">${each(n * 5, (i) => `<w:lvl w:ilvl="${i}"/>`)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>` }), sayOf],
  ['word: a style of many parts', 2000, (n) => word(`<w:p>${r('<w:r><w:rPr><w:rStyle w:val="z"/></w:rPr><w:t>a</w:t></w:r>', n)}</w:p>`, { styles: `<w:style w:type="character" w:styleId="z">${r('<w:x/>', n * 3)}</w:style>` }), sayOf],
  ['xml: a thousand prefixes', 1400, (n) => word(`<w:p ${each(n, (i) => `xmlns:a${i}="b" `)}>${r('<w:r xmlns:z="b"><w:t>a</w:t></w:r>', n)}</w:p>`), sayOf],
  ['excel: a cell of blanks', 14_000, (n) => sheet(`<sheetData><row>${cell('1')}</row><row>${cell(`a${r(' ', n)}b`)}</row></sheetData>`), sayOf],
  ['excel: hidden rows', 5000, (n) => sheet(`<sheetData><row>${cell('a')}</row>${r('<row hidden="1"><c><v>1</v></c></row>', n)}</sheetData>`), sayOf],
  ['odt: spans of one paragraph', 14_000, (n) => open('text', `<text:p>${r('<text:span>a</text:span> b', n)}</text:p>`), sayOf],
  ['odt: a heading of blanks', 20_000, (n) => open('text', `<text:h>a${r('<text:s/>', n)}b</text:h>`), sayOf],
  ['ods: columns hidden one by one', 6000, (n) => open('spreadsheet', `<table:table table:name="A">${r('<table:table-column table:visibility="collapse"/><table:table-column/>', n)}<table:table-row>${r('<table:table-cell><text:p>a</text:p></table:table-cell>', 2 * n)}</table:table-row></table:table>`), sayOf],
];

/** A PNG of these chunks. A chunk can say another length than it has. */
const chunk = (what, data = '', size = data.length) => { const d = strToU8(data), out = new Uint8Array(d.length + 12); new DataView(out.buffer).setUint32(0, size); out.set(strToU8(what), 4); out.set(d, 8); return out; };
const png = (...chunks) => { const out = new Uint8Array(8 + chunks.reduce((n, c) => n + c.length, 0)); out.set([137, 80, 78, 71, 13, 10, 26, 10]); let at = 8; for (const c of chunks) { out.set(c, at); at += c.length; } return out; };
CASES.push(
  ['which file: JSON that might be a card, again and again', 3000, (n) => strToU8(`{"a":[${r('"spec"    ,"entries"    ,', n)}`), recogniseExport],
  ['which file: a lorebook of many entries', 120_000, (n) => strToU8(`{"entries":{${each(n, (i) => `"${i}":{"key":["k"],"content":"C"},`)}"x":0}}`), recogniseExport],
  // Once is over too soon to be measured.
  ['which file: a picture in many pieces', 24_000, (n) => png(...Array.from({ length: n }, () => chunk('tEXt', 'Title'))), (data) => { for (let i = 0; i < 10; i++) recogniseExport(data); }],
);
const took = (run) => { const t = process.cpuUsage(); run(); const { user, system } = process.cpuUsage(t); return (user + system) / 1000; };

test('no list is read whole to add to it once', () => {
  // `if (!list.includes(id)) list.push(id)` costs the square of a page's mentions, and hides in the time of a whole import.
  const dir = new URL('../src/convert/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    assert.deepEqual(text.match(/!([\w.]+)\.includes\([^)]*\)\)+\s*\1\.push\(/g) ?? [], [], file);
  }
});

for (const [name, n, make, read] of CASES) {
  test(`a cost grows with the file and not with its square: ${name}`, () => {
    // In processor time, for a file and for one four times as long: four times the work is fine, sixteen times is not. Measured again
    // before it is red, three times at most: one clean-up of memory can fall into the longer run alone. Windows counts that time in
    // steps of 16 ms, so less than two of them is no measure of the short one.
    const [small, large] = [make(n), make(4 * n)], all = [];
    for (let i = 0; i < 3; i++) {
      const [short, long] = [took(() => read(small)), took(() => read(large))];
      if (long < 100 || long < 8 * Math.max(short, 32)) return;
      all.push([Math.round(short), Math.round(long)]);
    }
    assert.fail(`four times the file took far more than four times as long, in ms: ${JSON.stringify(all)}`);
  });
}

test('what a small file asks for again and again ends with "too large", and soon', () => {
  const files = {
    'one long text in many cells': sheet(`<sheetData>${each(250, () => '<row><c t="s"><v>0</v></c></row>')}</sheetData>`, { sharedStrings: `<si><t>${r('a b', 300_000)}</t></si>` }),
    'a table style of many parts in many cells': word(`<w:tbl><w:tblPr><w:tblStyle w:val="t"/></w:tblPr>${r(`<w:tr><w:tc>${p('a')}</w:tc></w:tr>`, 3000)}</w:tbl>`, { styles: `<w:style w:type="table" w:styleId="t">${r('<w:tblStylePr w:type="wholeTable"/>', 50_000)}</w:style>` }),
    'merged cells in one row': sheet(`<sheetData><row>${r('<c><v>1</v></c>', 16_000)}</row></sheetData><mergeCells>${r('<mergeCell ref="A1:B1"/>', 60_000)}</mergeCells>`),
    'a long text repeated along a row': open('spreadsheet', `<table:table table:name="A"><table:table-row><table:table-cell table:number-columns-repeated="2000"><text:p>${r('a|', 50_000)}</text:p></table:table-cell></table:table-row></table:table>`),
  };
  for (const [name, bytes] of Object.entries(files)) {
    assert.ok(bytes.length < 200_000, `${name}: a small file, ${bytes.length} bytes`);
    let answer;
    const ms = took(() => { answer = readText(bytes); });
    assert.deepEqual(answer, { ok: false, reason: 'too_large' }, name);
    assert.ok(ms < 20_000, `${name}: ${Math.round(ms)} ms`);
  }
});

test('columns and styles said over and over, and styles a hundred deep, are read once', () => {
  const columns = sheet(`<cols><col min="2" max="2" hidden="1"/>${r('<col min="1" max="16384"/>', 20_000)}</cols><sheetData><row>${cell('a')}${cell('b')}${cell('c')}</row><row>${cell('1')}</row></sheetData>`);
  const conditions = open('text', '<text:p text:style-name="a">a</text:p>', `${deep}<style:style style:name="a" style:family="paragraph">${r('<style:map style:apply-style-name="z0"/>', 60_000)}</style:style>`);
  let first, second;
  assert.ok(took(() => { first = readText(columns); }) < 2500);
  assert.equal(first.text, '## A\n\n| a | c |\n| --- | --- |\n| 1 |  |');
  assert.deepEqual(first.left, [{ what: 'hidden_columns', count: 1 }]);
  assert.ok(took(() => { second = readText(conditions); }) < 2500);
  assert.equal(second.text, 'a');
});

test('a number with a thousand places is written in threes, and quickly', () => {
  const styles = (code) => ({ styles: `<numFmts><numFmt numFmtId="200" formatCode="${code}"/></numFmts><cellXfs><xf numFmtId="200"/></cellXfs>` });
  const cells = (n, code) => sheet(`<sheetData>${each(n, () => '<row><c s="0"><v>1234567</v></c></row>')}</sheetData>`, styles(code));
  for (const [code, text] of [['#,##0', '1,234,567'], ['#,##0.0', '1,234,567.0'], ['0', '1234567'], [`#,##${r('0', 12)}`, '000,001,234,567']]) {
    assert.match(readText(cells(2, code)).text, new RegExp(`^## A\\n\\n\\| A \\|\\n\\| --- \\|\\n\\| ${text} \\|`), code);
  }
  let answer;
  assert.ok(took(() => { answer = readText(cells(1000, `#,##${r('0', 990)}`)); }) < 2500);
  assert.equal(answer.tables[0].rows[0].A.length, 990 + 329);
});

test('a hidden row or column shows the rest of a cell that is merged across it', () => {
  const book = (rows, merged) => sheet(`<cols><col min="1" max="1" hidden="1"/></cols><sheetData>${rows}</sheetData><mergeCells>${merged}</mergeCells>`);
  const shown = readText(book(`<row r="1" hidden="1"><c r="A1"><v>7</v></c></row><row r="2" hidden="1"/><row r="3"><c r="B3"/><c r="C3"><v>8</v></c></row>`, '<mergeCell ref="A1:B3"/>'));
  assert.equal(shown.text, '## A\n\n| B | C |\n| --- | --- |\n| 7 | 8 |');
  const gone = readText(book(`<row r="1" hidden="1"><c r="A1"><v>7</v></c></row><row r="2" hidden="1"/><row r="3"><c r="C3"><v>8</v></c></row>`, '<mergeCell ref="A1:B2"/>'));
  assert.equal(gone.text, '## A\n\n| C |\n| --- |\n| 8 |');
  assert.deepEqual(gone.left, [{ what: 'hidden_rows', count: 1 }]);
});

// --- what a zip unpacks to -----------------------------------------------------------------------------------------

const MB = 1024 * 1024;
const tooLarge = (bytes, says) => assert.throws(() => convertKanka(bytes, { source: 'a.zip' }), (e) => e instanceof OwConvertError && e.reason === 'too_large' && says.test(e.message));

/** A zip whose directory names its last file so many times, each time by another name of the same length. */
function named(zip, times, name = (i) => null) {
  const view = new DataView(zip.buffer, zip.byteOffset), end = zip.length - 22, from = view.getUint32(end + 16, true), count = view.getUint16(end + 10, true);
  let at = from;
  for (let i = 1; i < count; i++) at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  const row = zip.subarray(at, end), out = new Uint8Array(at + row.length * times + 22), o = new DataView(out.buffer);
  out.set(zip.subarray(0, at));
  for (let i = 0; i < times; i++) { out.set(row, at + i * row.length); if (name(i)) out.set(strToU8(name(i)), at + i * row.length + 46); }
  out.set(zip.subarray(end), out.length - 22);
  o.setUint16(out.length - 14, count - 1 + times, true); o.setUint16(out.length - 12, count - 1 + times, true); o.setUint32(out.length - 10, at - from + row.length * times, true);
  return out;
}

test('a zip that unpacks to too much is refused, by one of its files or by all of them together', () => {
  const big = new Uint8Array(90 * MB).fill(0x20);
  big.set(strToU8('{}'));
  const zip = kanka([], { 'characters/b0.json': big });
  const files = [named(zip, 3, (i) => `characters/b${i}.json`)];
  // One that says it holds 300 MB: no room is made for it, and its bytes are not looked at.
  const says = (bytes) => { const v = new DataView(bytes.buffer, bytes.byteOffset), end = bytes.length - 22; let at = v.getUint32(end + 16, true); for (let i = 1; i < v.getUint16(end + 10, true); i++) at += 46 + v.getUint16(at + 28, true); v.setUint32(at + 24, 300 * MB, true); return bytes; };
  files.push(says(kanka([], { 'characters/b.json': '{}' })));
  for (const bytes of files) {
    assert.ok(bytes.length < 2 * MB);
    tooLarge(bytes, /^a\.zip: the export unpacks to more than 268435456 bytes; refused$/);
  }
  // What is never read, a picture, does not count.
  assert.equal(convertKanka(says(kanka([entity(1)], { 'gallery/a.png': 'x' }))).report.total, 1);
});

test('a picture made to cost is told soon', () => {
  const card = chunk('tEXt', 'chara\0e30='), idat = Array.from({ length: 100_000 }, () => chunk('IDAT'));
  const none = { kind: 'unknown' }, one = { kind: 'export', app: 'sillytavern' };
  for (const [what, data, is] of [
    ['a length it has not', png(chunk('IDAT', 'x', 2 ** 32 - 1), card), none],
    ['a card of a length it has not', png(chunk('tEXt', 'chara\0e30=', 2 ** 31)), none],
    ['64 MB of base64', png(chunk('tEXt', `chara\0${r('A', 64 * 1024 * 1024)}`)), one],
    ['a card behind a hundred thousand pieces', png(...idat, card), none],
    ['a card before them', png(card, ...idat), one],
  ]) {
    let answer;
    const ms = took(() => { answer = recogniseExport(data); });
    assert.deepEqual(answer, is, what);
    assert.ok(ms < 1500, `${what}: ${Math.round(ms)} ms`);
  }
});

test('a small page that a zip names over and over is unpacked once', () => {
  const out = named(zipped({ 'a.md': new Uint8Array(1_000_000).fill(0x20) }), 5000);
  let answer;
  const ms = took(() => { answer = recogniseExport(out); });
  assert.deepEqual(answer, { kind: 'notes', in: 'text' });
  assert.ok(ms < 1500, `${Math.round(ms)} ms`);
});

test('a long name that is mentioned again and again is refused', () => {
  tooLarge(kanka([entity(1, { entry: r('[entity:2]', 7000) }), entity(2, { name: r('b', 10_000) })]), /^a\.zip: the export says its names so often/);
  tooLarge(kanka([entity(1, { name: r('b', 10_000), entry: r('[entity:9]', 7000) })]), /^a\.zip: the export says its names so often/);
  assert.equal(convertKanka(kanka([entity(1, { entry: r('[entity:2]', 7000) }), entity(2)])).report.total, 2);
});

test('lists in lists that would be written out many times over are refused, soon, and those people write are not', () => {
  const nested = (deep, lines) => r('<ul><li>', deep) + r('a line<br>', lines);
  for (const where of ['entry', 'campaign']) {
    const html = nested(300, 40_000);
    const zip = where === 'entry' ? kanka([entity(1, { entry: html })]) : kanka([entity(1)], { 'campaign.json': JSON.stringify({ id: 1, name: 'C', entry: html }) });
    assert.ok(took(() => tooLarge(zip, /^a\.zip: the export's pages hold elements in elements so deep/)) < 10_000, where);
  }
  assert.throws(() => htmlToMarkdown(nested(300, 40_000)), /elements in elements so deep/);
  const text = htmlToMarkdown(nested(20, 40_000));
  assert.equal(text.split('\n').length, 40_000);
  assert.ok(text.endsWith(`\n${' '.repeat(40)}a line`));
});
