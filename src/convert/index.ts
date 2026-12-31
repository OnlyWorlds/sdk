/**
 * `@onlyworlds/sdk/convert`: another tool's export as an OnlyWorlds world folder, in memory. Bytes
 * in, the folder's files and a report out: no file system, no network, the same in a browser and in
 * Node. Each tool has its own reader on one shared core; Kanka's is the first. `worldFolderFiles`
 * writes a world held as plain objects through the same writer. `htmlToMarkdown` writes an export's HTML
 * as Markdown the way the readers do; `parseHtml` and `htmlTreeToMarkdown` do it in two steps, for a tool that
 * changes the tree between them.
 */

export { worldFolderFiles } from './world-folder';
// Which app's export a file is, before anything opens it.
export { recogniseExport, recogniseExportText } from './recognise';
export type { OwExportApp, OwExportReading } from './recognise';
export { convertKanka, kankaReportText, KANKA_MADE_NAMES, OwConvertError } from './kanka';
export type {
  OwConvertErrorReason, OwConvertKankaOptions, OwKankaConversion, OwKankaHidden, OwKankaModule, OwKankaPicture,
  OwKankaReport, OwKankaUntagged,
} from './kanka';
// An export's HTML as Markdown, as the readers write it (the Python package's reader, ported): whole, or as a tree
// a tool can change before it is written.
export { htmlToMarkdown, htmlTreeToMarkdown, parseHtml } from './html';
export type { HtmlNode } from './html';
export { ANY_TYPE } from './core';
export type {
  OwConvertFolded, OwConvertMadeName, OwConvertProducer, OwConvertUnplaced, OwConvertUnresolved, OwFolderFile,
} from './core';
