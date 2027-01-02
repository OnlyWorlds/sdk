/**
 * `@onlyworlds/sdk/text` on an OpenDocument file, a text (.odt) and a workbook (.ods). As in `text.test.mjs`, what a
 * person does not see in it is never in its text, and is counted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { readText } from '../dist/text.js';

const leftOf = (r) => Object.fromEntries((r.left ?? []).map((l) => [l.what, l.count]));
const NS = ['office', 'style', 'text', 'table', ['draw', 'drawing'], ['fo', 'xsl-fo-compatible'], ['number', 'datastyle']].map((x) => (Array.isArray(x) ? x : [x, x]))
  .map(([a, b]) => `xmlns:${a}="urn:oasis:names:tc:opendocument:xmlns:${b}:1.0"`).join(' ')
  + ' xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/"';

/** `body` is the text's or the workbook's own; `auto` the styles made on the way, `named` the file's, `pages` its page masters. */
const openParts = ({ body = '', auto = '', named = '', pages = '', kind = 'text', parts = {} }) => ({
  mimetype: `application/vnd.oasis.opendocument.${kind}`,
  'content.xml': `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${NS}><office:automatic-styles>${auto}</office:automatic-styles><office:body><office:${kind}>${body}</office:${kind}></office:body></office:document-content>`,
  'styles.xml': `<office:document-styles ${NS}><office:styles>${named}</office:styles><office:master-styles>${pages}</office:master-styles></office:document-styles>`,
  ...parts,
});
const zipped = (parts) => zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)])));
const open = (file) => readText(zipped(openParts(file)));

const p = (inner, style) => `<text:p${style ? ` text:style-name="${style}"` : ''}>${inner}</text:p>`;
const span = (inner, style) => `<text:span text:style-name="${style}">${inner}</text:span>`;
const style = (family, name, props, attrs = '') => `<style:style style:name="${name}" style:family="${family}"${attrs}>${props}</style:style>`;
const letters = (attrs) => `<style:text-properties ${attrs}/>`;
const cell = (inner, attrs = '') => `<table:table-cell${attrs}>${inner}</table:table-cell>`;
const row = (cells, attrs = '') => `<table:table-row${attrs}>${cells}</table:table-row>`;
const table = (inner, attrs = '') => `<table:table table:name="T"${attrs}>${inner}</table:table>`;

// --- what comes out ------------------------------------------------------------------------

test('headings, lists, a table, a link, a note, bold and italic', () => {
  const lists = `<text:list-style style:name="L"><text:list-level-style-number text:level="1" style:num-format="1" text:start-value="3"/><text:list-level-style-bullet text:level="2"/></text:list-style>`;
  const r = open({
    auto: lists + style('text', 'B', letters('fo:font-weight="bold"')) + style('text', 'I', letters('fo:font-style="italic"')) + style('text', 'X', letters('style:text-line-through-style="solid"')),
    named: style('paragraph', 'Title', '') + style('paragraph', 'P1', '', ' style:parent-style-name="Title"'),
    body: p('The Lantern Coast', 'P1') + '<text:h text:outline-level="2">Who lives there</text:h>'
      + p(`Mira${span(' keeps', 'B')} the\n   light<text:s text:c="999999999"/>at ${span('Gull Rock', 'I')}<text:note text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body>${p('Older than the tower.')}</text:note-body></text:note>${span(', once', 'X')}.<text:line-break/>See <text:a xlink:href="https://example.org/c">the chart</text:a>, <text:a xlink:href="file:///C:/x">a file</text:a>.`)
      + `<text:list text:style-name="L"><text:list-item>${p('Light the lamp')}${p('at dusk')}<text:list><text:list-item>${p('with oil')}</text:list-item></text:list></text:list-item><text:list-item>${p('Ring the bell')}</text:list-item></text:list>`
      + table(`<table:table-header-rows>${row(cell(p('Boat')) + cell(p('Crew')))}</table:table-header-rows>` + row(cell(p('Heron') + p('old')) + cell(p('4'))) + row(cell(p('both'), ' table:number-columns-spanned="2"') + '<table:covered-table-cell/>')),
  });
  assert.equal(r.kind, 'opendocument');
  assert.equal(r.text, '# The Lantern Coast\n\n## Who lives there\n\nMira **keeps** the light at *Gull Rock*[^1]~~, once~~.\nSee [the chart](https://example.org/c), a file.\n\n3. Light the lamp\n   at dusk\n   - with oil\n4. Ring the bell\n\n| Boat | Crew |\n| --- | --- |\n| Heron<br>old | 4 |\n| both |  |\n\n[^1]: Older than the tower.');
  assert.deepEqual(r.left, []);
});

test('a text box stands after its paragraph, a picture and a chart are counted, a reading stands in brackets', () => {
  const r = open({
    body: p(`see<draw:frame><draw:text-box>${p('In the box')}</draw:text-box></draw:frame><draw:frame><draw:image xlink:href="a.png"/></draw:frame><draw:frame><draw:object xlink:href="./Object 1"/><draw:image xlink:href="r.png"/></draw:frame>`) + p('<text:ruby><text:ruby-base>東京</text:ruby-base><text:ruby-text>Tokyo</text:ruby-text></text:ruby>'),
    parts: { 'Object 1/content.xml': '<!DOCTYPE x><office:document-content><office:chart/></office:document-content>' },
  });
  assert.deepEqual([r.text, leftOf(r)], ['see\n\nIn the box\n\n東京 (Tokyo)', { pictures: 1, charts: 1 }]);
});

test('a workbook: each sheet a table, repeated cells and rows, a value with no text beside it', () => {
  const r = open({ kind: 'spreadsheet', body: `<table:table table:name="Boats">${row(cell(p('Boat')) + cell(p('Crew'), ' table:number-columns-repeated="2"') + cell('', ' table:number-columns-repeated="16000"'))}${row(cell(p('Heron')) + cell('', ' office:value-type="float" office:value="4.50"') + cell(p('x')), ' table:number-rows-repeated="2"')}${row(cell('', ' table:number-columns-repeated="16384"'), ' table:number-rows-repeated="1048000"')}</table:table>` });
  assert.equal(r.kind, 'sheet');
  assert.deepEqual(r.tables.map(({ figures, ...table }) => table), [{ name: 'Boats', columns: ['Boat', 'Crew', 'Crew (2)'], rows: [{ Boat: 'Heron', Crew: '4.5', 'Crew (2)': 'x' }, { Boat: 'Heron', Crew: '4.5', 'Crew (2)': 'x' }] }]);
  assert.deepEqual(r.left, []);
});

test('a file with a password is locked, and one with a document type is damaged', () => {
  const manifest = '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry><manifest:encryption-data/></manifest:file-entry></manifest:manifest>';
  assert.equal(open({ body: p('x'), parts: { 'META-INF/manifest.xml': manifest } }).reason, 'locked');
  assert.equal(readText(zipped({ mimetype: 'application/vnd.oasis.opendocument.text', 'encrypted-package': 'x' })).reason, 'locked');
  assert.equal(open({ body: p('x'), parts: { 'META-INF/manifest.xml': '<!DOCTYPE manifest:manifest PUBLIC "-//OpenOffice.org//DTD Manifest 1.0//EN" "Manifest.dtd"><manifest/>' } }).text, 'x', 'as OpenOffice wrote it');
  const file = openParts({ body: p('&e;') });
  assert.equal(readText(zipped({ ...file, 'content.xml': file['content.xml'].replace('<office:document-content', '<!DOCTYPE x [<!ENTITY e "E">]><office:document-content') })).reason, 'damaged');
});

test('a workbook that repeats without end is refused', () => {
  const at = performance.now();
  assert.equal(open({ kind: 'spreadsheet', body: table(row(cell(p('x'), ' table:number-columns-repeated="16384"'), ' table:number-rows-repeated="1048576"')) }).reason, 'too_large');
  assert.ok(performance.now() - at < 2000, `${performance.now() - at} ms`);
});

// --- what a person does not see ---------------------------------------------------------------

const S = 'SECRET';
const V = p('visible');
const NONE = letters('text:display="none"');
const note = (text) => `<text:note text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body>${p(text)}</text:note-body></text:note>`;
const sheet = (rows, more = {}) => ({ kind: 'spreadsheet', ...more, body: table((more.columns ?? '') + rows, more.attrs ?? '') });

const UNSEEN = [
  // A text
  ['deleted under tracked changes', { body: `<text:tracked-changes><text:changed-region text:id="c"><text:deletion><office:change-info><dc:creator>A</dc:creator></office:change-info>${p(S)}</text:deletion></text:changed-region></text:tracked-changes>${p('visible<text:change text:change-id="c"/>')}` }, 'deleted'],
  ['a comment', { body: p(`visible<office:annotation><dc:creator>${S}</dc:creator>${p(S)}</office:annotation>`) }, 'comments'],
  ['hidden by its style', { auto: style('text', 'H', NONE), body: p(`visible${span(S, 'H')}`) }, 'hidden'],
  ['hidden by the style its style is based on', { named: style('text', 'H', NONE), auto: style('text', 'T', '', ' style:parent-style-name="H"'), body: p(`visible${span(S, 'T')}`) }, 'hidden'],
  ['hidden by its paragraph\'s style', { auto: style('paragraph', 'H', NONE), body: V + p(S, 'H') }, 'hidden'],
  ['hidden by the file\'s default', { named: `<style:default-style style:family="paragraph">${NONE}</style:default-style>${style('paragraph', 'N', letters('text:display="true"'))}`, body: p('visible', 'N') + p(S) }, 'hidden'],
  ['hidden where a condition holds', { named: style('paragraph', 'H', NONE), auto: style('paragraph', 'M', '<style:map style:condition="x" style:apply-style-name="H"/>'), body: V + p(S, 'M') }, 'hidden'],
  ['a hidden paragraph', { body: V + p(`<text:hidden-paragraph text:condition="ooow:1" text:is-hidden="true"/>${S}`) }, 'hidden'],
  ['a paragraph hidden by a condition with no answer', { body: V + p(`<text:hidden-paragraph text:condition="ooow:x"/>${S}`) }, 'hidden'],
  ['a hidden text field', { body: p(`visible<text:hidden-text text:is-hidden="true" text:string-value="${S}">${S}</text:hidden-text>`) }, 'hidden'],
  ['a field that is not shown', { body: p(`visible<text:variable-set text:display="none">${S}</text:variable-set>`) }, 'hidden'],
  ['a hidden section', { body: `${V}<text:section text:display="none">${p(S)}${table(row(cell(p(S))))}</text:section>` }, 'hidden'],
  ['a section hidden by a condition', { body: `${V}<text:section text:display="condition" text:condition="ooow:x">${p(S)}</text:section>` }, 'hidden'],
  ['white on white', { auto: style('text', 'W', letters('fo:color="#ffffff"')), body: p(`visible${span(S, 'W')}`) }, 'hidden'],
  ['one point high', { auto: style('text', 'W', letters('fo:font-size="1pt"')), body: p(`visible${span(S, 'W')}`) }, 'hidden'],
  ['with a colour that lets everything through', { auto: style('text', 'W', letters('fo:color="#000000" loext:opacity="0%"')), body: p(`visible${span(S, 'W')}`) }, 'hidden'],
  ['a shape that is only printed', { body: p(`visible<draw:frame draw:display="printer"><draw:text-box>${p(S)}</draw:text-box></draw:frame>`) }, 'hidden'],
  ['a hidden row', { body: V + table(row(cell(p('a')) + cell(p('b'))) + row(cell(p(S)) + cell(p(S)), ' table:visibility="collapse"')) }, 'hidden'],
  ['under a merged cell', { body: V + table(row(cell(p('a'), ' table:number-columns-spanned="2"') + `<table:covered-table-cell>${p(S)}</table:covered-table-cell>`) + row(cell(p('b')) + cell(p('c')))) }, 'hidden'],
  ['a note of a hidden text', { auto: style('text', 'H', NONE), body: p(`visible${span(note(S), 'H')}`) }, 'notes'],
  ['a script, which is no text', { body: p(`visible<text:script>${S}</text:script>`) }, 'other'],
  ['a header', { pages: `<style:master-page style:name="Standard"><style:header>${p(S)}</style:header></style:master-page>`, body: V }, 'headers'],
  // A workbook
  ['a hidden sheet', { kind: 'spreadsheet', auto: style('table', 'H', '<style:table-properties table:display="false"/>'), body: table(row(cell(V))) + table(row(cell(p(S))), ' table:style-name="H"') }, 'hidden_sheets'],
  ['a hidden row of a sheet', sheet(row(cell(V)) + row(cell(p(S)), ' table:visibility="collapse"')), 'hidden_rows'],
  ['a row a filter hides', sheet(row(cell(V)) + row(cell(p(S)), ' table:visibility="filter"')), 'hidden_rows'],
  ['a closed group of rows', sheet(row(cell(V)) + `<table:table-row-group table:display="false">${row(cell(p(S)))}</table:table-row-group>`), 'hidden_rows'],
  ['a hidden column of a sheet', sheet(row(cell(V) + cell(p(S))), { columns: '<table:table-column/><table:table-column table:visibility="collapse"/>' }), 'hidden_columns'],
  ['a comment on a cell', sheet(row(cell(`<office:annotation>${p(S)}</office:annotation>${V}`))), 'comments'],
  ['a comment on an empty cell', sheet(row(cell(V) + cell(`<office:annotation>${p(S)}</office:annotation>`))), 'comments'],
  ['white in a cell', sheet(row(cell(V) + cell(p(S), ' table:style-name="W"')), { auto: style('table-cell', 'W', letters('fo:color="#ffffff"')) }), 'hidden'],
  ['white by its column\'s style', sheet(row(cell(V) + cell(p(S))), { auto: style('table-cell', 'W', letters('fo:color="#ffffff"')), columns: '<table:table-column/><table:table-column table:default-cell-style-name="W"/>' }), 'hidden'],
  ['a value its format shows nothing of', sheet(row(cell(V) + cell('<text:p/>', ' office:value-type="float" office:value="7654321"'))), 'hidden'],
  ['a value with an empty format', sheet(row(cell(V) + cell('', ' office:value="7654321" table:style-name="E"')), { auto: '<number:number-style style:name="N9"/>' + style('table-cell', 'E', '', ' style:data-style-name="N9"') }), 'hidden'],
  ['a cell shut on a protected sheet', sheet(row(cell(V) + cell(p(S), ' table:style-name="C"')), { attrs: ' table:protected="true"', auto: style('table-cell', 'C', '<style:table-cell-properties style:cell-protect="hidden-and-protected"/>') }), 'hidden'],
];

for (const [what, file, left] of UNSEEN) {
  test(`never in an OpenDocument file's text, and counted: ${what}`, () => {
    const parts = openParts(file);
    assert.ok(Object.values(parts).some((x) => x.includes(S) || x.includes('7654321')), 'the word is in the file');
    const r = readText(zipped(parts));
    assert.ok(r.ok && r.text.includes('visible'), JSON.stringify(r));
    assert.ok(!JSON.stringify(r).includes(S) && !JSON.stringify(r).includes('7654321'), JSON.stringify(r));
    assert.deepEqual(leftOf(r), { [left]: 1 });
  });
}

const SEEN = [
  ['the automatic colour, as LibreOffice writes it', { auto: style('text', 'A', letters('style:use-window-font-color="true" loext:opacity="0%" fo:color="#ffffff"')), body: p(span('SHOWN', 'A')) }],
  ['white on its own dark ground', { auto: style('text', 'W', letters('fo:color="#ffffff" fo:background-color="#1f3864"')), body: p(span('SHOWN', 'W')) }],
  ['white in a dark paragraph', { auto: style('paragraph', 'D', '<style:paragraph-properties fo:background-color="#1f3864"/>') + style('text', 'W', letters('fo:color="#ffffff"')), body: p(span('SHOWN', 'W'), 'D') }],
  ['white in a dark cell', { auto: style('table-cell', 'D', '<style:table-cell-properties fo:background-color="#1f3864"/>') + style('text', 'W', letters('fo:color="#ffffff"')), body: table(row(cell(p(span('SHOWN', 'W')), ' table:style-name="D"') + cell(V))) }],
  ['white on a dark page', { auto: '<style:page-layout style:name="p"><style:page-layout-properties fo:background-color="#101010"/></style:page-layout>' + style('text', 'W', letters('fo:color="#ffffff"')), body: p(span('SHOWN', 'W')) }],
  ['white in a dark box', { auto: style('graphic', 'D', '<style:graphic-properties draw:fill="solid" draw:fill-color="#1f3864"/>') + style('text', 'W', letters('fo:color="#ffffff"')), body: p(`<draw:frame draw:style-name="D"><draw:text-box>${p(span('SHOWN', 'W'))}</draw:text-box></draw:frame>`) }],
  ['a text whose condition says it is shown', { body: p('<text:hidden-text text:is-hidden="false">SHOWN</text:hidden-text>') }],
  ['put in under tracked changes', { body: `<text:tracked-changes><text:changed-region text:id="c"><text:insertion/></text:changed-region></text:tracked-changes>${p('<text:change-start text:change-id="c"/>SHOWN<text:change-end text:change-id="c"/>')}` }],
  ['a header of a page the file does not use, or of fields alone', { pages: `<style:master-page style:name="Standard"><style:header>${p('<text:sheet-name>???</text:sheet-name><text:page-number>1</text:page-number>')}</style:header></style:master-page><style:master-page style:name="Report"><style:header>${p('Report')}</style:header></style:master-page>`, body: p('SHOWN') }],
];
for (const [what, file] of SEEN) {
  test(`in an OpenDocument file's text, since a person sees it: ${what}`, () => {
    const r = open(file);
    assert.ok(r.ok && r.text.includes('SHOWN'), JSON.stringify(r));
    assert.deepEqual(r.left, []);
  });
}
