import * as FileSystem from 'expo-file-system';
import PdfThumbnail from 'react-native-pdf-thumbnail';

const PROBE_SIZE = { maxWidth: 16, maxHeight: 16, quality: 1 };

async function pageExists(fileUri: string, page: number): Promise<boolean> {
  try {
    await PdfThumbnail.generate(fileUri, page, PROBE_SIZE);
    return true;
  } catch (error: any) {
    if (error?.code === 'INVALID_PAGE') return false;
    throw error;
  }
}

/** Finds the page count without rendering every page, via exponential + binary search. */
export async function getPageCount(fileUri: string): Promise<number> {
  let lo = 0;
  let hi = 1;
  while (await pageExists(fileUri, hi)) {
    lo = hi;
    hi *= 2;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await pageExists(fileUri, mid)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo + 1;
}

function cacheDirFor(bookId: string): string {
  return `${FileSystem.cacheDirectory}pages/${bookId}/`;
}

function cachePathFor(bookId: string, page: number): string {
  return `${cacheDirFor(bookId)}${page}.jpg`;
}

export type PageImage = {
  uri: string;
  width: number;
  height: number;
};

/** Returns a cached page image, generating and caching it on first request. */
export async function ensurePageImage(
  bookId: string,
  fileUri: string,
  page: number
): Promise<PageImage> {
  const cachePath = cachePathFor(bookId, page);
  const existing = await FileSystem.getInfoAsync(cachePath);
  if (existing.exists) {
    // Dimensions aren't persisted alongside the cached file; re-derive lazily by
    // re-reading them from a fresh (cheap, already-cached on the native side
    // by iOS/Android file caches) generate call would defeat the cache, so we
    // store them next to the image instead.
    const meta = await FileSystem.getInfoAsync(`${cachePath}.json`);
    if (meta.exists) {
      const { width, height } = JSON.parse(
        await FileSystem.readAsStringAsync(`${cachePath}.json`)
      );
      return { uri: cachePath, width, height };
    }
  }

  const result = await PdfThumbnail.generate(fileUri, page, { quality: 85 });
  await FileSystem.makeDirectoryAsync(cacheDirFor(bookId), { intermediates: true });
  await FileSystem.copyAsync({ from: result.uri, to: cachePath });
  await FileSystem.writeAsStringAsync(
    `${cachePath}.json`,
    JSON.stringify({ width: result.width, height: result.height })
  );
  return { uri: cachePath, width: result.width, height: result.height };
}

/** Pre-generates pages `from`..`to` (inclusive), clamped to the book's bounds. */
export function prefetchRange(
  bookId: string,
  fileUri: string,
  from: number,
  to: number,
  pageCount: number,
  onReady: (page: number, image: PageImage) => void
): void {
  for (let target = Math.max(from, 0); target <= Math.min(to, pageCount - 1); target++) {
    ensurePageImage(bookId, fileUri, target)
      .then((image) => onReady(target, image))
      .catch((error) => console.warn(`Failed to render page ${target}`, error));
  }
}

/** Pre-generates the given page and its immediate neighbors, clamped to the book's bounds. */
export function prefetchAround(
  bookId: string,
  fileUri: string,
  page: number,
  pageCount: number,
  onReady: (page: number, image: PageImage) => void
): void {
  prefetchRange(bookId, fileUri, page - 1, page + 1, pageCount, onReady);
}
