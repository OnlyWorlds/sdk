// Times `folderFetch` of the built package on the work rust/ow-folder/examples/bench.rs times: reading a folder, then
// the key's GET requests on it, each the median of 20 runs, on the practice folder and on it copied 50 times.
//
//   npm ci && npm run build && node --expose-gc rust/bench.mjs [1 | 50]
import { readFileSync } from 'node:fs';
import { folderFetch } from '../dist/folder.js';

const RUNS = 20;
const only = Number(process.argv[2] ?? 0);
const load = (name) => JSON.parse(readFileSync(new URL(`./key/${name}`, import.meta.url), 'utf8'));
const practice = load('practice.folder.json').files.map((f) => ({ path: f.path, data: new Uint8Array(Buffer.from(f.base64, 'base64')) }));
const { base, cases } = load('answers.json');
const urls = cases.filter((c) => c.folder === 'practice' && !c.method).map((c) => base + c.path);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** Every UUID in the bytes with its last two digits changed by `k`: a copy's ids, and its links to them. */
const renamed = (data, k) => new TextEncoder().encode(new TextDecoder().decode(data)
  .replace(UUID, (id) => id.slice(0, 34) + (parseInt(id.slice(34), 16) ^ k).toString(16).padStart(2, '0')));
function copied(entries, times) {
  const out = [...entries];
  for (let k = 1; k < times; k++) {
    for (const e of entries) if (e.path !== 'world.json') out.push({ path: e.path.replaceAll('.json', `-${k}.json`), data: renamed(e.data, k) });
  }
  return out;
}
const median = (ms) => { ms.sort((a, b) => a - b); return (ms[RUNS / 2 - 1] + ms[RUNS / 2]) / 2; };
const memory = (line) => {
  try { return Number(readFileSync('/proc/self/status', 'utf8').match(new RegExp(`^${line}:\\s+(\\d+)`, 'm'))[1]) / 1024; } catch { return 0; }
};

console.log(`node     files  read ms  ${urls.length} requests ms  bytes answered  memory MB: entries, and the folder  peak`);
for (const times of [1, 50]) {
  if (only && only !== times) continue;
  const entries = copied(practice, times);
  globalThis.gc?.();
  const before = memory('VmRSS');
  const reads = []; const answers = []; let held = 0; let bytes = 0;
  for (let run = 0; run < RUNS; run++) {
    let start = performance.now();
    const f = folderFetch(entries);
    if ((await f('/health')).status !== 200) throw new Error('the folder was not read');
    reads.push(performance.now() - start);
    if (run === 0) { globalThis.gc?.(); held = memory('VmRSS') - before; }
    start = performance.now();
    bytes = 0;
    for (const url of urls) bytes += Buffer.byteLength(await (await f(url)).text());
    answers.push(performance.now() - start);
  }
  const cell = (v, n) => String(v).padStart(n);
  console.log(`x${String(times).padEnd(6)} ${cell(entries.length, 6)} ${cell(median(reads).toFixed(2), 8)} ${cell(median(answers).toFixed(2), 17)} ${cell(bytes, 15)} ${cell(before.toFixed(0), 11)} ${cell(held.toFixed(0), 16)} ${cell(memory('VmHWM').toFixed(0), 17)}`);
}
