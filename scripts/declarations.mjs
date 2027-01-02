import { dts } from 'rollup-plugin-dts';

// Bundle each entry independently so it has no shared declaration chunks.
const entries = ['index', 'waymark', 'convert', 'folder', 'mcp', 'calendar', 'signin', 'waymark-card', 'text'];

export default entries.map(name => ({
  input: name === 'index' ? 'src/index.ts' : `src/${name}/index.ts`,
  output: { file: `dist/${name}.d.ts`, format: 'es' },
  plugins: [dts()],
}));
