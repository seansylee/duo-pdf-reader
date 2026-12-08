import * as FileSystem from 'expo-file-system';
import { decode } from 'jpeg-js';
import PdfThumbnail from 'react-native-pdf-thumbnail';

import type { PageCrop } from './library';

export const NO_CROP: PageCrop = { left: 0, top: 0, right: 0, bottom: 0 };

const SAMPLE_WIDTH = 300;
const MAX_SAMPLES = 12;
// A pixel is "ink" unless every channel is this close to white.
const INK_THRESHOLD = 235;
// A row/column only counts as content with this share of ink pixels, so a
// stray speck or scanner edge doesn't pin the crop to the page edge.
const MIN_INK_SHARE = 0.004;
// Safety margin kept around the detected content (share of page size), so
// anti-aliased edges and drop shadows are never clipped.
const SAFETY_PAD = 0.015;
// Not worth the visual jump if the trim is smaller than this on every side.
const MIN_TRIM = 0.01;

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Spreads up to MAX_SAMPLES body pages across the book, skipping first and last (covers). */
function samplePages(pageCount: number): number[] {
  const first = pageCount > 3 ? 1 : 0;
  const last = pageCount > 3 ? pageCount - 2 : pageCount - 1;
  const span = last - first + 1;
  const count = Math.min(MAX_SAMPLES, span);
  const pages = new Set<number>();
  for (let i = 0; i < count; i++) {
    pages.add(first + Math.round((i * (span - 1)) / Math.max(count - 1, 1)));
  }
  return [...pages];
}

/** Bounding box of non-white content in one page, as fractions of its size. */
async function contentBounds(fileUri: string, page: number): Promise<PageCrop | null> {
  const thumb = await PdfThumbnail.generate(fileUri, page, { maxWidth: SAMPLE_WIDTH, quality: 100 });
  const base64 = await FileSystem.readAsStringAsync(thumb.uri, { encoding: FileSystem.EncodingType.Base64 });
  const { width, height, data } = decode(base64ToBytes(base64), { useTArray: true, formatAsRGBA: true });

  const colInk = new Uint32Array(width);
  const rowInk = new Uint32Array(height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (Math.min(data[i], data[i + 1], data[i + 2]) < INK_THRESHOLD) {
        colInk[x]++;
        rowInk[y]++;
      }
    }
  }

  const colMin = Math.max(2, MIN_INK_SHARE * height);
  const rowMin = Math.max(2, MIN_INK_SHARE * width);
  let minX = 0;
  while (minX < width && colInk[minX] < colMin) minX++;
  let maxX = width - 1;
  while (maxX > minX && colInk[maxX] < colMin) maxX--;
  let minY = 0;
  while (minY < height && rowInk[minY] < rowMin) minY++;
  let maxY = height - 1;
  while (maxY > minY && rowInk[maxY] < rowMin) maxY--;

  // A blank page says nothing about the book's margins.
  if (minX >= maxX || minY >= maxY) return null;
  return {
    left: minX / width,
    top: minY / height,
    right: (width - 1 - maxX) / width,
    bottom: (height - 1 - maxY) / height,
  };
}

/**
 * Finds the blank border shared by a book's pages: the smallest margin seen on
 * each side across sampled pages (so no page's content is clipped), minus a
 * safety pad. One crop per book keeps pages from jumping around when turned.
 */
export async function detectContentCrop(fileUri: string, pageCount: number): Promise<PageCrop> {
  const margins: PageCrop[] = [];
  for (const page of samplePages(pageCount)) {
    try {
      const bounds = await contentBounds(fileUri, page);
      if (bounds) margins.push(bounds);
    } catch (error) {
      console.warn(`Skipping page ${page} for margin detection`, error);
    }
  }
  if (margins.length === 0) return NO_CROP;

  const trim = (side: keyof PageCrop) => Math.max(0, Math.min(...margins.map((m) => m[side])) - SAFETY_PAD);
  const crop = { left: trim('left'), top: trim('top'), right: trim('right'), bottom: trim('bottom') };
  const worthIt = Object.values(crop).some((value) => value >= MIN_TRIM);
  return worthIt ? crop : NO_CROP;
}
