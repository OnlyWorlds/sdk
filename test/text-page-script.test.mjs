/**
 * dist/text.global.js, the plain script: run as a browser runs a `<script src>`, with no module loader, and held to
 * what the package's own readText answers, file by file.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { strToU8, zipSync } from 'fflate';
import * as text from '../dist/text.js';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const pkg = JSON.parse(read('../package.json').toString());
const source = read('../dist/text.global.js').toString();

/** What a page's script tag gives: the language, the encoders, and nothing of Node's. */
function page() {
  const box = vm.createContext({ TextEncoder, TextDecoder, Uint8Array });
  const before = new Set(Object.getOwnPropertyNames(vm.runInContext('globalThis', box)));
  vm.runInContext(source, box);
  return { box, added: Object.getOwnPropertyNames(vm.runInContext('globalThis', box)).filter((n) => !before.has(n)) };
}

test('the script puts one name on the page, with every name of the package\'s entry', () => {
  const { box, added } = page();
  assert.deepEqual(added, ['OnlyWorlds']);
  assert.deepEqual(vm.runInContext('Object.keys(OnlyWorlds).sort().join()', box), Object.keys(text).sort().join());
});

test('it is a plain script that says its version, and is small', () => {
  assert.ok(source.startsWith(`/*! @onlyworlds/sdk ${pkg.version},`), source.slice(0, 80));
  assert.doesNotThrow(() => new vm.Script(source)); // a script, not a module: an import or export would throw
  assert.doesNotMatch(source, /\brequire\(|\bfetch\(|XMLHttpRequest|\beval\(|new Function/);
  assert.ok(source.length < 110_000, `${source.length} characters`);
  assert.equal(pkg.exports['./text.global.js'], './dist/text.global.js');
});

test('it answers what the package answers, and the same when asked again', () => {
  const { box } = page();
  const sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Boat</t></is></c></row><row r="2" hidden="1"><c r="A2" t="inlineStr"><is><t>SECRET</t></is></c></row><row r="3"><c r="A3"><v>46023.5</v></c></row></sheetData></worksheet>';
  const rels = (type, target) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/></Relationships>`;
  const files = {
    word: new Uint8Array(read('./fixtures/text/coast.docx')),
    excel: zipSync({
      '_rels/.rels': strToU8(rels('officeDocument', 'xl/workbook.xml')), 'xl/_rels/workbook.xml.rels': strToU8(rels('worksheet', 'sheet1.xml')), 'xl/sheet1.xml': strToU8(sheet),
      'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Boats" r:id="r"/></sheets></workbook>'),
    }),
    opendocument: zipSync({ mimetype: strToU8('application/vnd.oasis.opendocument.text'), 'content.xml': strToU8('<o:document-content xmlns:o="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:t="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><o:body><o:text><t:h>Gull Rock</t:h><t:section t:display="none"><t:p>SECRET</t:p></t:section></o:text></o:body></o:document-content>') }),
    values: strToU8('Boat,Crew\nHeron,4\n'), markdown: strToU8('# The coast 🦊\n\n[map](https://example.org)\n'), old: Uint8Array.from([0xe9, 0x20, 0x93, 0x61, 0x94]),
    refused: strToU8('%PDF-1.7'), broken: new Uint8Array(read('./fixtures/text/coast.docx')).subarray(0, 9000),
  };
  const kinds = new Set();
  for (const [what, data] of Object.entries(files)) {
    box.data = data;
    const want = text.readText(data);
    kinds.add(want.ok ? want.kind : want.reason);
    for (let i = 0; i < 2; i++) assert.equal(vm.runInContext('JSON.stringify(OnlyWorlds.readText(data))', box), JSON.stringify(want), what);
    assert.ok(!JSON.stringify(want).includes('SECRET'));
  }
  assert.deepEqual([...kinds], ['word', 'sheet', 'opendocument', 'markdown', 'text', 'pdf', 'damaged']);
  assert.equal(vm.runInContext("try { OnlyWorlds.readText('x') } catch (e) { e instanceof TypeError }", box), true);
  const link = 'https://docs.google.com/document/d/195j9eDD3ccgjQRttHhJPymLJUCOUjs-jmwTrekvdjFE/edit';
  assert.equal(vm.runInContext(`OnlyWorlds.sharedDocument(${JSON.stringify(link)})`, box), text.sharedDocument(link));
});
