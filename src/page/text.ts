/**
 * `dist/text.global.js`: a file somebody has as text, as one plain script, for a page with no build step. A
 * `<script src>` loads it, from a CDN or from a copy beside the page. Its names are on the global `OnlyWorlds`, each
 * the package's own function, beside those of `world-file.global.js` when a page loads both. No network: the file
 * stays on the page.
 */
export { readText, sharedDocument, TEXT_FEW_VALUES, TEXT_MAX_BYTES_IN, TEXT_MAX_BYTES_OUT } from '../text';
