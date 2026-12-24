/**
 * `dist/world-file.global.js`: the world file's writer and reader as one plain script, for a page with no build
 * step. A `<script src>` loads it, from a CDN or from a copy beside the page, on a page opened by a double click
 * too, where the browser refuses a module's import of a file. Its names are on the global `OnlyWorlds`, each the
 * package's own function. No client and no network: what goes in is the page's own data.
 */
export { OwWorldFileError, readWorldFile, writeWorldFile } from '../world-file';
export { worldFolderFiles } from '../convert/world-folder';
export { elementIdFor } from '../folder/element-id';
