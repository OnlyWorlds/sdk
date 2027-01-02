/** Why a file gives no text. */
export type OwTextRefusal =
  /** A PDF: its reader is another one. */
  | 'pdf'
  /** Word's file of before 2007 (.doc): saved again as .docx it can be read. */
  | 'old_word'
  /** Excel's file of before 2007 (.xls). */
  | 'old_excel'
  /** A web page: a style sheet can hide words in it that only a browser knows of. Open it and copy its text. */
  | 'web_page'
  /** Rich text (.rtf): saved again as .docx it can be read. */
  | 'rtf'
  /** A file of Apple's Pages, Numbers or Keynote: exported from there as Word or Excel it can be read. */
  | 'pages'
  /** An app's export, named in `app`: `recogniseExport` of `@onlyworlds/sdk/convert` says more about it. */
  | 'export'
  /** A world file, or a world's folder zipped. */
  | 'world'
  /** It asks for a password. */
  | 'locked'
  /** Broken, or made so that no program should open it. */
  | 'damaged'
  /** No text in it. */
  | 'empty'
  /** More than `TEXT_MAX_BYTES_IN` in, or more than `TEXT_MAX_BYTES_OUT` of text out. */
  | 'too_large'
  /** No kind of file this reads. */
  | 'unknown';

/** Thrown inside the readers, answered by `readText`. Module-internal: not in the package's exports. */
export class Refused extends Error {
  constructor(readonly reason: OwTextRefusal, why: string) {
    super(why);
  }
}
