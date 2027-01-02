/** A link to a shared document, as somebody copies it out of the address bar. */

/**
 * The address at which a browser can fetch a shared Google document by itself: a Doc as Markdown, a Sheet as CSV (the
 * sheet the link opens, when it says one). `readText` reads what comes back. Null for any other link, a file that only
 * lies in Google Drive and a page published to the web included.
 *
 * Nothing is fetched here. Of the link only the document's id and the sheet's number are used. The document must be
 * shared with anyone who has the link: for any other one Google answers with its sign-in page.
 */
export function sharedDocument(link: string): string | null {
  if (typeof link !== 'string') throw new TypeError('sharedDocument: link is a text, as it stands in the address bar.');
  const m = /^https:\/\/docs\.google\.com\/(document|spreadsheets)\/(?:u\/\d{1,3}\/)?d\/([A-Za-z0-9_-]{20,200})([/?#].*)?$/s.exec(link.trim());
  if (m === null) return null;
  const [, kind, id, rest = ''] = m;
  if (kind === 'document') return `https://docs.google.com/document/d/${id}/export?format=md`;
  // The address bar names the open sheet after the #, a copied link after the ?: what is open counts.
  const hash = rest.indexOf('#');
  const [asked, open] = hash < 0 ? [rest, ''] : [rest.slice(0, hash), rest.slice(hash + 1)];
  const gid = [open, asked].flatMap((part) => part.split(/[?&]/)).map((p) => /^gid=(\d{1,12})$/.exec(p)?.[1]).find((g) => g !== undefined);
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid === undefined ? '' : `&gid=${gid}`}`;
}
