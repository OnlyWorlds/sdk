// Builds dist/world-file.global.js, the plain script a page with no build step loads: src/page/world-file.ts in one
// file, its names on the global OnlyWorlds, its first line the version and the licences. Run by `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'tsup';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
await build({
  entry: { 'world-file': 'src/page/world-file.ts' }, format: ['iife'], globalName: 'OnlyWorlds', platform: 'browser', minify: true, clean: false, silent: true, config: false,
});
const file = 'dist/world-file.global.js';
const head = `/*! @onlyworlds/sdk ${version}, world files for a page with no build step. MIT, github.com/OnlyWorlds/sdk. With fflate, MIT, (c) Arjun Barrett. */\n`;
writeFileSync(file, head + readFileSync(file, 'utf8'));
