/**
 * `@onlyworlds/sdk/text` on tables: an Excel file, comma-separated values, and the link of a shared document. As in
 * `text.test.mjs`, what a person does not see in a sheet is never in its text nor in its `tables`, and is counted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import { readText, sharedDocument, TEXT_FEW_VALUES } from '../dist/text.js';

const leftOf = (r) => Object.fromEntries((r.left ?? []).map((l) => [l.what, l.count]));

// --- an Excel file from its XML ----------------------------------------------------

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${OFFICE}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"`;
const rels = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"${mode ? ` TargetMode="${mode}"` : ''}/>`).join('')}</Relationships>`;

/** Cell looks by number, as `s` names them: plain, white, black on black, one point high, then each of `formats`. */
const THEME = '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2></a:clrScheme></a:themeElements></a:theme>';
const LOOKS = { plain: 0, white: 1, blackOnBlack: 2, tiny: 3, whiteOnDark: 4, themeWhite: 5, paletteWhite: 6, whiteOnPattern: 7, struck: 8 };
const styles = (formats = [], rules = '') => `<styleSheet ${NS}><numFmts>${formats.map((f, i) => `<numFmt numFmtId="${200 + i}" formatCode="${f.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"/>`).join('')}</numFmts>`
  + '<fonts><font><sz val="11"/><color theme="1"/></font><font><sz val="11"/><color rgb="FFFFFFFF"/></font><font><sz val="1"/></font><font><color theme="0"/></font><font><color indexed="9"/></font><font><strike/></font></fonts>'
  + '<fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF000000"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor theme="3"/></patternFill></fill></fills>'
  + `<cellXfs>${[[0, 0], [1, 0], [0, 2], [2, 0], [1, 3], [3, 0], [4, 0], [1, 1], [5, 0]].map(([f, l]) => `<xf numFmtId="0" fontId="${f}" fillId="${l}"/>`).join('')}${formats.map((_, i) => `<xf numFmtId="${200 + i}" fontId="0" fillId="0"/>`).join('')}</cellXfs>${rules}</styleSheet>`;
const fmt = (i) => 9 + i;

/** `sheets`: each `{ name, state, rows, ...}`, its XML by the place it stands in; `looks` the styles; `parts` more parts. */
function bookParts({ sheets, looks = styles(), strings, book = '', parts = {} }) {
  const made = {
    '_rels/.rels': rels([['d', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook ${NS}>${book}<sheets>${sheets.map((s, i) => `<sheet name="${s.name ?? `Sheet${i + 1}`}" sheetId="${i + 1}"${s.state ? ` state="${s.state}"` : ''} r:id="s${i}"/>`).join('')}</sheets>${sheets[0].names ?? ''}</workbook>`,
    'xl/_rels/workbook.xml.rels': rels([...sheets.map((_, i) => [`s${i}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), ['y', 'styles', 'styles.xml'], ['h', 'theme', 'theme.xml'], ...(strings ? [['t', 'sharedStrings', 'sharedStrings.xml']] : [])]),
    'xl/styles.xml': looks, 'xl/theme.xml': THEME,
  };
  if (strings) made['xl/sharedStrings.xml'] = `<sst ${NS}>${strings.map((s) => `<si>${s}</si>`).join('')}</sst>`;
  sheets.forEach((s, i) => {
    made[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${NS}>${s.before ?? ''}<sheetData>${s.rows}</sheetData>${s.after ?? ''}</worksheet>`;
    if (s.links) made[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = rels(s.links);
  });
  return { ...made, ...parts };
}
/** A table without its figures, which a test of their own holds. */
const bare = ({ figures, ...table }) => (assert.equal(figures.length, table.columns.length), table);
const zipped = (parts) => zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)])));
const excel = (book) => readText(zipped(bookParts(book)));

/** A cell of text, of a number, and a row of cells from A on. */
const t = (ref, text, s = 0) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
const n = (ref, value, s = 0) => `<c r="${ref}" s="${s}"><v>${value}</v></c>`;
const row = (r, cells, attrs = '') => `<row r="${r}"${attrs}>${cells}</row>`;

// --- what comes out ------------------------------------------------------------------

test('each sheet under its name, its first row as the head, and the same as data', () => {
  const r = excel({ sheets: [
    { name: 'Boats', rows: row(1, t('A1', 'Boat') + t('B1', 'Crew') + t('C1', 'Boat')) + row(2, t('A2', 'Heron | old') + n('B2', 4) + t('C2', 'two\nlines')) + row(4, t('A4', 'Anna') + n('B4', 11)) },
    { name: 'Numbers', rows: row(3, n('B3', 1) + n('D3', 2)) + row(4, t('D4', 'x')) },
    { name: 'Nothing', rows: '' },
  ] });
  assert.equal(r.kind, 'sheet');
  assert.equal(r.text, '## Boats\n\n| Boat | Crew | Boat (2) |\n| --- | --- | --- |\n| Heron \\| old | 4 | two<br>lines |\n| Anna | 11 |  |\n\n## Numbers\n\n| B | D |\n| --- | --- |\n| 1 | 2 |\n|  | x |');
  assert.deepEqual(r.headings.map((h) => h.words), ['Boats', 'Numbers']);
  assert.deepEqual(r.tables.map(bare), [
    { name: 'Boats', columns: ['Boat', 'Crew', 'Boat (2)'], rows: [{ Boat: 'Heron | old', Crew: '4', 'Boat (2)': 'two\nlines' }, { Boat: 'Anna', Crew: '11', 'Boat (2)': '' }] },
    { name: 'Numbers', columns: ['B', 'D'], rows: [{ B: '1', D: '2' }, { B: '', D: 'x' }] },
  ]);
  assert.deepEqual(r.left, []);
});

test('each column in figures: its different values, its empty cells, and the values while they are few', () => {
  const homes = ['Gull Rock', 'Old Harbour', '', 'Gull Rock', 'gull rock'];
  const rows = Array.from({ length: 40 }, (_, i) => `Person ${i},${homes[i % 5]},${i < TEXT_FEW_VALUES ? `v${i}` : ''},${i <= TEXT_FEW_VALUES ? `v${i}` : 'v0'}`);
  const [t0] = readText(strToU8(['Name,Lives at,Few,Many', ...rows].join('\n'))).tables;
  assert.deepEqual(t0.figures.map((f) => [f.name, f.different, f.empty, f.values?.length ?? null]), [['Name', 40, 0, null], ['Lives at', 3, 8, 3], ['Few', 20, 20, 20], ['Many', 21, 0, null]]);
  assert.deepEqual(t0.figures[1].values, ['Gull Rock', 'Old Harbour', 'gull rock']);
  assert.deepEqual(t0.figures.map((f) => f.name), t0.columns);
  const hidden = excel({ sheets: [{ rows: row(1, t('A1', 'Boat') + t('B1', 'Home')) + row(2, t('A2', 'Heron') + t('B2', 'SECRET', LOOKS.white)) + row(3, t('A3', 'Anna') + t('B3', 'Gull Rock')) + row(4, t('A4', 'SECRET'), ' hidden="1"') }] });
  assert.deepEqual(hidden.tables[0].figures[1], { name: 'Home', different: 1, empty: 1, values: ['Gull Rock'] }, 'what is not seen is no value either');
  assert.deepEqual(readText(strToU8('1,2\n3,2')).tables[0].figures, [{ name: 'A', different: 2, empty: 0, values: ['1', '3'] }, { name: 'B', different: 1, empty: 0, values: ['2'] }]);
});

test('a column named as JavaScript names an object\'s own parts is a column like any other', () => {
  const r = excel({ sheets: [{ rows: row(1, t('A1', '__proto__') + t('B1', 'constructor')) + row(2, t('A2', 'a') + t('B2', 'b')) }] });
  assert.deepEqual(Object.entries(r.tables[0].rows[0]), [['__proto__', 'a'], ['constructor', 'b']]);
  assert.equal(Object.getPrototypeOf(r.tables[0].rows[0]), Object.prototype);
});

test('each kind of value: shared and rich text, true and false, an error, a formula\'s last value', () => {
  const r = excel({
    strings: ['<t>Mira</t><rPh sb="0" eb="1"><t>READING</t></rPh>', '<r><t>Gull </t></r><r><rPr><strike/></rPr><t>Rock</t></r>', '<t>a_x000D__x000A_b _x005F_x0041_</t>'],
    sheets: [{ rows: row(1, '<c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v> 1 </v></c><c r="C1" t="s"><v>2</v></c>') + row(2, '<c r="A2" t="b"><v>1</v></c><c r="B2" t="e"><v>#N/A</v></c><c r="C2"><f>SUM(SECRET)</f><v>12</v></c>')
      + row(3, '<c r="A3" t="str"><f>"SEC"&amp;"RET"</f><v>last</v></c><c r="B3"><f>SECRET()</f></c>') }],
  });
  assert.deepEqual(r.tables[0].columns, ['Mira', 'Gull ~~Rock~~', 'a b _x0041_']);
  assert.deepEqual(r.tables[0].rows.map((x) => Object.values(x)), [['TRUE', '#N/A', '12'], ['last', '', '']]);
  assert.ok(!JSON.stringify(r).includes('SECRET') && !JSON.stringify(r).includes('READING'));
  assert.deepEqual(leftOf(r), { formulas: 1 });
});

/** A number, its format, and what Excel shows of it. */
const SHOWN = [
  [0.1 + 0.2, 'General', '0.3'], [1 / 3, 'General', '0.333333333'], [-2.5, 'General', '-2.5'], [9780306406157, 'General', '9780306406157'], [1e-7, 'General', '1E-07'], [1.5e300, 'General', '1.5E+300'],
  [1234.5, '#,##0.00', '1,234.50'], [-1234.5, '#,##0.00;(#,##0.00)', '(1,234.50)'], [0, '0.0;-0.0;"none"', 'none'], [0.256, '0.0%', '25.6%'], [47.675, '0.00', '47.68'],
  [1021021, '0,"K"', '1021K'], [102102102, '0.0,,"M"', '102.1M'], [12345, '0.00E+00', '1.23E+04'], [5551234, '000-0000', '555-1234'], [7, '000', '007'], [12.5, '[$€-407] #,##0.00', '€ 12.50'],
  [3, '0" boats"', '3 boats'], [1.5, '0.0##', '1.5'], [150, '[>=100]"many";[<0]"less";0', 'many'], [5, '[>=100]"many";[<0]"less";0', '5'], [-4, '[Red]0', '-4'], [1, '"yes";;"no"', 'yes'],
  [46023, 'yyyy-mm-dd', '2026-01-01'], [46023.75, 'd mmmm yyyy h:mm', '1 January 2026 18:00'], [46023.75, 'ddd d/m/yy h:mm AM/PM', 'Thu 1/1/26 6:00 PM'], [1.5, '[h]:mm', '36:00'], [0.0006944444, 'mm:ss', '01:00'],
  [60, 'd mmm yyyy', '29 Feb 1900'], [59, 'd mmm yyyy', '28 Feb 1900'], [61, 'd mmm yyyy', '1 Mar 1900'], [0.5, '[$-F400]h:mm:ss AM/PM', '12:00:00'], [46023, '[$-F800]dddd, mmmm dd, yyyy', '2026-01-01'],
  [46023.5000058, 'hh:mm:ss.000', '12:00:00.501'], [1234.5, 'G/標準', '1234.5'],
];

test('a number, a sum of money and a date as the sheet shows them', () => {
  const looks = styles(SHOWN.map((x) => x[1]));
  const r = excel({ looks, sheets: [{ rows: SHOWN.map(([v], i) => row(i + 1, n(`A${i + 1}`, v, fmt(i)))).join('') }] });
  SHOWN.forEach(([v, f, want], i) => assert.equal(r.tables[0].rows[i].A, want, `${v} as ${f}`));
  const builtIn = (id, v, book = '') => excel({ book, looks: styles().replace('<xf numFmtId="0"', `<xf numFmtId="${id}"`), sheets: [{ rows: row(1, n('A1', v)) }] }).tables[0].rows[0].A;
  assert.equal(builtIn(14, 46023), '2026-01-01', 'the reader\'s own short date, whose order of day and month depends on them');
  assert.equal(builtIn(14, 44561, '<workbookPr date1904="1"/>'), '2026-01-01', 'a workbook that counts from 1904');
  assert.equal(builtIn(4, 1234.5), '1,234.50');
});

test('merged cells once, seen also where the first of them is hidden; a link; a struck cell', () => {
  const r = excel({ sheets: [{
    before: '<cols><col min="1" max="1" width="9" hidden="1"/></cols>', links: [['h', 'hyperlink', 'https://example.org/heron', 'External'], ['j', 'hyperlink', 'javascript:x', 'External']],
    rows: row(1, t('A1', 'Over all') + t('B1', '') + t('C1', '')) + row(2, t('B2', 'Heron') + t('C2', 'gone', LOOKS.struck)) + row(3, t('B3', 'script')),
    after: '<mergeCells><mergeCell ref="A1:C1"/></mergeCells><hyperlinks><hyperlink ref="B2" r:id="h" tooltip="TIP"/><hyperlink ref="B3" r:id="j"/></hyperlinks>',
  }] });
  assert.deepEqual(r.tables[0].rows, [{ B: 'Over all', C: '' }, { B: '[Heron](https://example.org/heron)', C: '~~gone~~' }, { B: 'script', C: '' }]);
  assert.deepEqual(r.left, []);
});

// --- what a person does not see ---------------------------------------------------------

const S = 'SECRET';
const V = t('A1', 'visible');
const rule = (type, attrs, inner = '', ref = 'B1') => `<conditionalFormatting sqref="${ref}"><cfRule type="${type}" dxfId="0" priority="1" ${attrs}>${inner}</cfRule></conditionalFormatting>`;
const dxf = (inner) => styles([], `<dxfs><dxf>${inner}</dxf></dxfs>`);
const WHITE = '<font><color rgb="FFFFFFFF"/></font>';
const DARK = '<fill><patternFill><bgColor rgb="FF1F3864"/></patternFill></fill>';
const one = (cells, more = {}) => ({ sheets: [{ rows: row(1, V + cells), ...more }] });
const tagged = [...S].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');

const UNSEEN = [
  ['a hidden sheet', { sheets: [{ rows: row(1, V) }, { state: 'hidden', rows: row(1, t('A1', S)) }] }, 'hidden_sheets'],
  ['a very hidden sheet', { sheets: [{ rows: row(1, V) }, { state: 'veryHidden', name: S, rows: row(1, t('A1', S)) }] }, 'hidden_sheets'],
  ['a hidden row', { sheets: [{ rows: row(1, V) + row(2, t('A2', S), ' hidden="1"') }] }, 'hidden_rows'],
  ['a row a filter hides', { sheets: [{ rows: row(1, V) + row(2, t('A2', 'visible too')) + row(3, t('A3', S), ' hidden="true"'), after: '<autoFilter ref="A1:A3"><filterColumn colId="0"><filters><filter val="visible too"/></filters></filterColumn></autoFilter>' }] }, 'hidden_rows'],
  ['a row of no height', { sheets: [{ rows: row(1, V) + row(2, t('A2', S), ' ht="0" customHeight="1"') }] }, 'hidden_rows'],
  ['a hidden column', one(t('B1', S), { before: '<cols><col min="2" max="3" hidden="1"/></cols>' }), 'hidden_columns'],
  ['a column of width 0', one(t('B1', S), { before: '<cols><col min="2" max="2" width="0" customWidth="1"/></cols>' }), 'hidden_columns'],
  ['a column no one is told of, where those have no width', one(t('B1', S), { before: '<sheetFormatPr defaultColWidth="0"/><cols><col min="1" max="1" width="9"/></cols>' }), 'hidden_columns'],
  ['a text whose format shows nothing', { ...one(t('B1', S, fmt(0))), looks: styles([';;;']) }, 'hidden'],
  ['a number whose format shows nothing', { ...one(n('B1', 7654321, fmt(0))), looks: styles([';;']) }, 'hidden', '7654321'],
  ['a negative number whose format shows none of those', { ...one(n('B1', -7654321, fmt(0))), looks: styles(['0;;0']) }, 'hidden', '7654321'],
  ['a zero, where the sheet shows none', { sheets: [{ before: '<sheetViews><sheetView showZeros="0"/></sheetViews>', rows: row(1, V + n('B1', 0)) }] }, 'hidden', null],
  ['white on white', one(t('B1', S, LOOKS.white)), 'hidden'],
  ['the theme\'s white', one(t('B1', S, LOOKS.themeWhite)), 'hidden'],
  ['the old palette\'s white', one(t('B1', S, LOOKS.paletteWhite)), 'hidden'],
  ['black on black', one(t('B1', S, LOOKS.blackOnBlack)), 'hidden'],
  ['one point high', one(t('B1', S, LOOKS.tiny)), 'hidden'],
  ['a white piece of a text', { sheets: [{ rows: row(1, `<c r="A1" t="inlineStr"><is><r><t>visible </t></r><r><rPr><color rgb="FFFFFFFF"/></rPr><t>${S}</t></r></is></c>`) }] }, 'hidden'],
  ['left over in a merged cell', one(t('B1', S), { after: '<mergeCells><mergeCell ref="A1:B1"/></mergeCells>' }), 'hidden'],
  ['characters no program draws', { sheets: [{ rows: row(1, t('A1', `visible${tagged}`)) }] }, 'hidden'],
  ['characters no program draws, written by their numbers', { sheets: [{ rows: row(1, t('A1', `visible${[...tagged].flatMap((c) => [c.charCodeAt(0), c.charCodeAt(1)]).map((u) => `_x${u.toString(16).toUpperCase()}_`).join('')}`)) }] }, 'hidden'],
  ['white by a rule that holds', { ...one(t('B1', S), { after: rule('containsText', 'text="sec"') }), looks: dxf(WHITE) }, 'hidden'],
  ['white by a rule only a formula can answer', { ...one(t('B1', S), { after: rule('expression', '', '<formula>A1=1</formula>') }), looks: dxf(WHITE) }, 'hidden'],
  ['a format that shows nothing, by a rule', { ...one(n('B1', 7654321), { after: rule('cellIs', 'operator="greaterThan"', '<formula>5</formula>') }), looks: dxf('<numFmt numFmtId="300" formatCode=";;;"/>') }, 'hidden', '7654321'],
  ['a number a bar stands for', one(n('B1', 7654321), { after: rule('dataBar', '', '<dataBar showValue="0"/>') }), 'hidden', '7654321'],
  ['a number a sign stands for, in a newer file\'s way', one(n('B1', 7654321), { after: '<extLst><ext><x14:conditionalFormattings><x14:conditionalFormatting><x14:cfRule type="iconSet"><x14:iconSet showValue="0"/></x14:cfRule><xm:sqref>B1</xm:sqref></x14:conditionalFormatting></x14:conditionalFormattings></ext></extLst>' }), 'hidden', '7654321'],
  ['a note', { ...one('', { links: [['c', 'comments', '../comments1.xml']] }), parts: { 'xl/comments1.xml': `<comments ${NS}><authors><author>${S}</author></authors><commentList><comment ref="A1" authorId="0"><text><t>${S}</t></text></comment></commentList></comments>` } }, 'comments'],
  ['a comment, which leaves a note beside it', { ...one('', { links: [['c', 'comments', '../comments1.xml'], ['q', 'threadedComment', '../threaded1.xml']] }), parts: {
    'xl/comments1.xml': `<comments ${NS}><authors><author>tc={1}</author></authors><commentList><comment ref="A1" authorId="0"><text><t>${S}</t></text></comment></commentList></comments>`,
    'xl/threaded1.xml': `<ThreadedComments xmlns="http://schemas.microsoft.com/office/spreadsheetml/2018/threadedcomments"><threadedComment ref="A1"><text>${S}</text></threadedComment></ThreadedComments>` } }, 'comments'],
  ['a header', one('', { after: `<headerFooter><oddHeader>&amp;L&amp;"Arial,Bold"${S}</oddHeader><oddFooter>&amp;P / &amp;N</oddFooter></headerFooter>` }), 'headers'],
  ['a text box on the sheet', { ...one('', { links: [['d', 'drawing', '../drawing1.xml']] }), parts: { 'xl/drawing1.xml': `<x:wsDr xmlns:x="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><x:sp><x:txBody><a:p><a:r><a:t>${S}</a:t></a:r></a:p></x:txBody></x:sp></x:wsDr>` } }, 'other'],
];

for (const [what, book, left, secret = S] of UNSEEN) {
  test(`never in a sheet's text, and counted: ${what}`, () => {
    const file = bookParts(book);
    if (secret === S) assert.ok(Object.values(file).some((x) => x.includes(S) || x.includes(tagged) || x.includes('_xDB40_')), 'the word is in the file');
    const r = readText(zipped(file));
    assert.ok(r.ok && r.text.includes('visible'), JSON.stringify(r));
    if (secret !== null) assert.ok(!JSON.stringify(r).includes(secret) && !JSON.stringify(r).includes(tagged), JSON.stringify(r));
    assert.deepEqual(leftOf(r), { [left]: 1 });
  });
}

test('a name that is defined, a list a rule offers, the hint beside it and a formula\'s own text stay out', () => {
  const r = excel({ sheets: [{
    names: `<definedNames><definedName name="n" hidden="1">"${S}"</definedName><definedName name="${S}">Sheet1!$A$1</definedName></definedNames>`,
    rows: row(1, V + `<c r="B1"><f>IF(1,"${S}")</f><v>1</v></c>`), after: `<dataValidations><dataValidation type="list" sqref="A1" prompt="${S}" error="${S}"><formula1>"${S}"</formula1></dataValidation></dataValidations>`,
  }] });
  assert.ok(r.ok && !JSON.stringify(r).includes(S), JSON.stringify(r));
  assert.deepEqual(r.left, []);
});

test('a workbook whose window is hidden shows none of its sheets', () => {
  const r = excel({ book: '<bookViews><workbookView visibility="hidden"/></bookViews>', sheets: [{ rows: row(1, t('A1', S)) }] });
  assert.deepEqual(r, { ok: false, reason: 'empty', left: [{ what: 'hidden_sheets', count: 1 }] });
});

const SEEN = [
  ['white on a dark cell', one(t('B1', 'SHOWN', LOOKS.whiteOnDark))],
  ['white on a ground that cannot be told', one(t('B1', 'SHOWN', LOOKS.whiteOnPattern))],
  ['a text whose format speaks of numbers only', { ...one(t('B1', 'SHOWN', fmt(0))), looks: styles([';;']) }],
  ['a text its format writes round', { ...one(t('B1', 'SHOWN', fmt(0))), looks: styles(['0;0;0;"said: "@']) }],
  ['white by a rule that does not hold', { ...one(t('B1', 'SHOWN'), { after: rule('containsText', 'text="sec"') }), looks: dxf(WHITE) }],
  ['white, on the dark a rule lays behind it', { ...one(t('B1', 'SHOWN', LOOKS.white), { after: rule('notContainsBlanks', '') }), looks: dxf(DARK) }],
  ['white in the dark first row of a table', { ...one(t('B1', 'SHOWN', LOOKS.white), { links: [['t', 'table', '../table1.xml']] }), parts: { 'xl/table1.xml': `<table ${NS} ref="A1:B3"><tableStyleInfo name="TableStyleMedium2"/></table>` } }],
  ['a row that says it is not hidden', { sheets: [{ rows: row(1, V, ' hidden="0"') + row(2, t('A2', 'SHOWN'), ' hidden="false"') }] }],
];
for (const [what, book] of SEEN) {
  test(`in a sheet's text, since a person sees it: ${what}`, () => {
    const r = excel(book);
    assert.ok(r.ok && r.text.includes('SHOWN'), JSON.stringify(r));
    assert.deepEqual(r.left, []);
  });
}

test('white in the plain rows of a table is white on white', () => {
  const r = excel({ sheets: [{ rows: row(1, V) + row(2, t('A2', S, LOOKS.white)), links: [['t', 'table', '../table1.xml']] }], parts: { 'xl/table1.xml': `<table ${NS} ref="A1:A3"><tableStyleInfo name="TableStyleLight9"/></table>` } });
  assert.deepEqual([r.text.includes(S), leftOf(r)], [false, { hidden: 1 }]);
});

test('a file in the strict form of the format', () => {
  const parts = Object.fromEntries(Object.entries(bookParts(one(t('B1', S, LOOKS.white)))).map(([k, v]) => [k, v.replaceAll('http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main').replaceAll(OFFICE, 'http://purl.oclc.org/ooxml/officeDocument/relationships')]));
  const r = readText(zipped(parts));
  assert.deepEqual([r.tables?.[0].columns, leftOf(r)], [['visible'], { hidden: 1 }]);
});

test('a sheet made to be huge, or to be read two ways, is refused', () => {
  const at = performance.now();
  const far = Array.from({ length: 16_000 }, (_, i) => { const c = i + 1; let l = ''; for (let k = c; k > 0; k = Math.floor((k - 1) / 26)) l = String.fromCharCode(65 + (k - 1) % 26) + l; return row(c, t(`${l}${c}`, 'x')); }).join('');
  assert.equal(excel({ sheets: [{ rows: far }] }).reason, 'too_large');
  assert.ok(excel({ sheets: [{ rows: row(1, V) + row(1048576, t('XFD1048576', 'far')) }] }).ok, 'two cells far apart are two cells');
  const whole = Array.from({ length: 3000 }, () => '<mergeCell ref="A1:XFD1048576"/>').join('');
  assert.equal(excel({ sheets: [{ rows: row(1, V), after: `<mergeCells>${whole}</mergeCells>` }] }).reason, 'too_large');
  for (const rows of [row(1, V) + row(1, t('A1', 'x')), row(1, V + V), row(1, t('B2', 'x')), row(0, ''), row(1, t('XFE1', 'x'))]) assert.equal(excel({ sheets: [{ rows }] }).reason, 'damaged', rows);
  assert.ok(performance.now() - at < 5000, `${performance.now() - at} ms`);
});

// --- separated values --------------------------------------------------------------------

test('commas, semicolons and tabs: which one is told by the text, quotes and line breaks in them read', () => {
  const want = [{ name: '', columns: ['Boat', 'Crew', 'Note'], rows: [{ Boat: 'Heron, old', Crew: '4', Note: 'says "hi"\nthere' }, { Boat: 'Anna', Crew: '', Note: 'x' }] }];
  for (const by of [',', ';', '\t']) {
    const r = readText(strToU8(['Boat', 'Crew', 'Note'].join(by) + '\r\n' + ['"Heron, old"', '4', '"says ""hi""\r\nthere"'].join(by) + '\r\n' + ['Anna', '', 'x'].join(by) + '\r\n'));
    assert.deepEqual([r.kind, r.tables.map(bare)], ['sheet', want], JSON.stringify(by));
  }
  assert.equal(readText(strToU8('Boat,Crew\nHeron,4\n')).text, '| Boat | Crew |\n| --- | --- |\n| Heron | 4 |');
  assert.deepEqual(readText(strToU8('sep=;\na;b\n1;2')).tables[0].rows, [{ a: '1', b: '2' }]);
  assert.deepEqual(bare(readText(strToU8('1,2\n3,4')).tables[0]), { name: '', columns: ['A', 'B'], rows: [{ A: '1', B: '2' }, { A: '3', B: '4' }] }, 'no words in the first row: no head');
  assert.deepEqual(leftOf(readText(strToU8(`Boat,Crew\nHeron${tagged},4`))), { hidden: 1 });
});

test('prose with commas in it is no table', () => {
  for (const s of [
    'The ferry sails at dawn, and comes back at dusk.\nMira keeps the light, Joss the boat.', 'Dear Mira,\nthe pier is gone,\nJoss', 'Heron, Anna\nGull, Tern', 'one,two',
    '\tSet in with a tab.\n\tAnd so is this.', 'a,b\nc', 'Mira;\nJoss;\nAnna', 'Boats; crews; harbours\nLights; bells; fog',
    'So it goes,she said.\nAnd it went,he said.',
  ]) assert.equal(readText(strToU8(s)).kind, 'text', s);
  assert.equal(readText(strToU8('# Notes\n\nMira, Joss\n')).kind, 'markdown');
});

// --- a shared document -----------------------------------------------------------------------

const ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

test('a link from the address bar becomes the address a page can fetch', () => {
  const doc = `https://docs.google.com/document/d/${ID}/export?format=md`;
  const sheet = `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv`;
  for (const [link, want] of [
    [`https://docs.google.com/document/d/${ID}/edit?tab=t.0#heading=h.1`, doc], [`https://docs.google.com/document/d/${ID}`, doc], [` https://docs.google.com/document/u/1/d/${ID}/edit?usp=sharing\n`, doc],
    [`https://docs.google.com/spreadsheets/d/${ID}/edit`, sheet], [`https://docs.google.com/spreadsheets/d/${ID}/edit?gid=5#gid=77`, `${sheet}&gid=77`], [`https://docs.google.com/spreadsheets/d/${ID}/edit?gid=5`, `${sheet}&gid=5`],
    [`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing&gid=5&x=<script>`, `${sheet}&gid=5`], [`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=5x`, sheet], [`https://docs.google.com/spreadsheets/d/${ID}/edit?notgid=5`, sheet],
  ]) assert.equal(sharedDocument(link), want, link);
});

test('any other link is none', () => {
  for (const link of ['', 'hello', `http://docs.google.com/document/d/${ID}/edit`, `https://docs.google.com.example.org/document/d/${ID}/edit`, `https://example.org/https://docs.google.com/document/d/${ID}/edit`, `https://me@docs.google.com/document/d/${ID}/edit`,
    `https://docs.google.com:444/document/d/${ID}/edit`, `https://drive.google.com/file/d/${ID}/view`, `https://docs.google.com/presentation/d/${ID}/edit`, `https://docs.google.com/forms/d/${ID}/edit`, 'https://docs.google.com/document/d/short/edit',
    `https://docs.google.com/document/d/e/2PACX-${ID}/pub`, `https://docs.google.com/document/d/${ID}%2F..%2Fx/edit`, `https://docs.google.com/document/d/../${ID}/edit`, `https://docs.google.com/document/d/${ID}é/edit`]) assert.equal(sharedDocument(link), null, link);
  for (const no of [undefined, null, 5, {}]) assert.throws(() => sharedDocument(no), TypeError);
});

test('a long link of no use is told in no time', () => {
  const at = performance.now();
  sharedDocument(`https://docs.google.com/spreadsheets/d/${ID}/edit#${'&?#gid='.repeat(200_000)}`);
  assert.ok(performance.now() - at < 1000, `${performance.now() - at} ms`);
});
