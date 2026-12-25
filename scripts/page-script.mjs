// Builds dist/world-file.global.js, the plain script a page with no build step loads: src/page/world-file.ts in one
// file, its names on the global OnlyWorlds. It opens with the version, and with the notices of what others made in it,
// whole, from THIRD-PARTY-NOTICES.txt: a page takes this file alone. Run by `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'tsup';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
await build({
  entry: { 'world-file': 'src/page/world-file.ts' }, format: ['iife'], globalName: 'OnlyWorlds', platform: 'browser', minify: true, clean: false, silent: true, config: false,
});
const sections = readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8').replaceAll('\r\n', '\n').split(`\n${'-'.repeat(80)}\n`).map((s) => s.trim());
const notice = (title) => {
  const found = sections.filter((s) => s.startsWith(title));
  if (found.length !== 1) throw new Error(`THIRD-PARTY-NOTICES.txt has ${found.length} sections that open with "${title}"`);
  return found[0];
};
const file = 'dist/world-file.global.js';
const head = `/*! @onlyworlds/sdk ${version}, world files for a page with no build step. MIT, github.com/OnlyWorlds/sdk.\nWith the data and code below, each under its own licence.\n\n${notice('Unicode Character Database')}\n\n${notice('fflate')}\n*/\n`;
writeFileSync(file, head + readFileSync(file, 'utf8'));
