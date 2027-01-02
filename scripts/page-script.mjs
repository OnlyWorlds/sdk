// Builds the plain scripts a page with no build step loads, each in one file, its names on the global OnlyWorlds:
// dist/world-file.global.js from src/page/world-file.ts, and dist/text.global.js from src/page/text.ts. A page may load
// both, in either order: the second adds its names to the first's. Each opens with the version, and with the notices of
// what others made in it, whole, from THIRD-PARTY-NOTICES.txt: a page takes this file alone. Run by `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'tsup';

const SCRIPTS = [
  { name: 'world-file', what: 'world files', notices: ['Unicode Character Database', 'fflate'] },
  { name: 'text', what: 'a file somebody has as text,', notices: ['fflate'] },
];

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const sections = readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8').replaceAll('\r\n', '\n').split(`\n${'-'.repeat(80)}\n`).map((s) => s.trim());
const notice = (title) => {
  const found = sections.filter((s) => s.startsWith(title));
  if (found.length !== 1) throw new Error(`THIRD-PARTY-NOTICES.txt has ${found.length} sections that open with "${title}"`);
  return found[0];
};
for (const { name, what, notices } of SCRIPTS) {
  await build({
    entry: { [name]: `src/page/${name}.ts` }, format: ['iife'], globalName: 'OnlyWorlds', platform: 'browser', minify: true, clean: false, silent: true, config: false,
  });
  const file = `dist/${name}.global.js`;
  const code = readFileSync(file, 'utf8').trimEnd();
  const made = /^("use strict";)?var OnlyWorlds=([^]+\}\)\(\));((?:\s*\/\*![^]*?\*\/)*)$/.exec(code);
  if (made === null) throw new Error(`${file} does not put its names on OnlyWorlds as this script expects`);
  const head = `/*! @onlyworlds/sdk ${version}, ${what} for a page with no build step. MIT, github.com/OnlyWorlds/sdk.\nWith the data and code below, each under its own licence.\n\n${notices.map(notice).join('\n\n')}\n*/\n`;
  writeFileSync(file, `${head}${made[1] ?? ''}var OnlyWorlds=Object.assign(OnlyWorlds||{},${made[2]});${made[3]}\n`);
}
