/**
 * An element's own picture in `media/` (folder format, section 4): an `image_url` that is the path of a file in the
 * folder, and which file it names. The one place that reads such a value; the Python package's `_own_picture.py` reads
 * it the same. The path means something only beside its folder, so it is nothing to send online.
 *
 * `@onlyworlds/sdk/folder` has it as `ownPictures`, which checks what it is handed.
 */
import { nfc } from './nfc';

const MEDIA = 'media/';
const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Which of a folder's files an `image_url` names. `paths` are its files, from the folder, with `/` between the parts;
 * only those under `media/` can be named. The answer is the file's own path, or null: for a value that is no path in
 * the folder, and for one that names nothing.
 *
 * A value is taken as written first, then percent-decoded, then both once more in NFC. Two files that are only alike
 * are nobody's to choose between.
 */
export function picturesAmong(paths: Iterable<string>): (value: unknown) => string | null {
  const files = new Set([...paths].filter(p => p.startsWith(MEDIA)));
  let alike: Map<string, string | null> | undefined;
  return value => {
    if (typeof value !== 'string' || !value.startsWith(MEDIA)) return null;
    const readings = readingsOf(value).filter(r => !leadsNowhere(r));
    for (const r of readings) if (files.has(r)) return r;
    if (!alike) {
      alike = new Map();
      for (const path of files) {
        const key = nfc(path);
        alike.set(key, alike.has(key) ? null : path);
      }
    }
    for (const r of readings) {
      const found = alike.get(nfc(r));
      if (found) return found;
    }
    return null;
  };
}

/** As written, and percent-decoded as UTF-8: a percent sign that begins no escape stays, and escapes that are not UTF-8 are no reading at all. */
function readingsOf(value: string): string[] {
  try {
    return [value, value.replace(/(?:%[0-9a-f]{2})+/gi, run =>
      strict.decode(Uint8Array.from({ length: run.length / 3 }, (_, i) => parseInt(run.slice(i * 3 + 1, i * 3 + 3), 16))))];
  } catch {
    return [value];
  }
}

const leadsNowhere = (path: string): boolean =>
  path.includes('\\') || path.split('/').some(part => part === '' || part === '.' || part === '..');
