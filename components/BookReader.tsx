import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import PageFlipper, { type PageFlipperInstance } from 'react-native-page-flipper';

import { CroppedPage } from '@/components/CroppedPage';
import { ThemedView } from '@/components/ThemedView';
import type { Book, PageCrop } from '@/lib/library';
import { updateCrop, updateProgress } from '@/lib/library';
import { NO_CROP, detectContentCrop } from '@/lib/pageCrop';
import { prefetchAround, prefetchRange } from '@/lib/pageImages';

// A4-ish fallback ratio used until the first page's real dimensions are known.
const DEFAULT_PAGE_SIZE = { width: 420, height: 594 };
// Below this window width, a half-width pane gets too cramped to read.
const MIN_SPREAD_WIDTH = 600;

export function BookReader({ book, fill }: { book: Book; fill: boolean }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // No API distinguishes "iPhone Duo unfolded" from "any device rotated to
  // landscape" here (see README for why), so a wide landscape window is
  // treated as a book-style spread — the same rule iPad apps like Apple
  // Books already use.
  const isBookSpread = windowWidth > windowHeight && windowWidth >= MIN_SPREAD_WIDTH;
  const flipperRef = useRef<PageFlipperInstance>(null);
  const hasResumedRef = useRef(false);
  const hasImageSizeRef = useRef(false);
  const [pages, setPages] = useState<string[]>(() => Array(book.pageCount).fill(''));
  // Pixel size of the uncropped page images.
  const [imageSize, setImageSize] = useState(DEFAULT_PAGE_SIZE);
  // Blank border trimmed from every page; found on first open and then saved.
  const [crop, setCrop] = useState<PageCrop | undefined>(book.crop);

  useEffect(() => {
    if (crop) return;
    let cancelled = false;
    detectContentCrop(book.fileUri, book.pageCount)
      .catch((error) => {
        console.warn('Failed to detect page margins', error);
        return NO_CROP;
      })
      .then((detected) => {
        if (cancelled) return;
        setCrop(detected);
        updateCrop(book.id, detected).catch((error) => console.warn('Failed to save page crop', error));
      });
    return () => {
      cancelled = true;
    };
  }, [crop, book.id, book.fileUri, book.pageCount]);

  const onPageReady = useCallback((page: number, image: { uri: string; width: number; height: number }) => {
    setPages((prev) => {
      if (prev[page] === image.uri) return prev;
      const next = [...prev];
      next[page] = image.uri;
      return next;
    });
    // Pages share one size, so the first to load is enough — page 0 never loads
    // when resuming mid-book.
    if (!hasImageSizeRef.current) {
      hasImageSizeRef.current = true;
      setImageSize({ width: image.width, height: image.height });
    }
  }, []);

  // A page turn shows both pages of the neighboring spread (the turning page's
  // back face and the page revealed under it), so load the previous, current and
  // next spreads in full: pages leftPage-2 .. leftPage+3.
  const prefetchSpreads = useCallback(
    (leftPage: number) =>
      prefetchRange(book.id, book.fileUri, leftPage - 2, leftPage + 3, book.pageCount, onPageReady),
    [book.id, book.fileUri, book.pageCount, onPageReady]
  );

  useEffect(() => {
    if (isBookSpread) {
      prefetchSpreads(Math.floor(book.lastReadPage / 2) * 2);
    } else {
      prefetchAround(book.id, book.fileUri, book.lastReadPage, book.pageCount, onPageReady);
    }
  }, [book.id, book.fileUri, book.lastReadPage, book.pageCount, isBookSpread, onPageReady, prefetchSpreads]);

  useEffect(() => {
    if (hasResumedRef.current) return;
    if (book.lastReadPage === 0) {
      hasResumedRef.current = true;
      return;
    }
    // The spread's left page is what gets prefetched and checked for
    // readiness; `onFlippedEnd` below always indexes from that same page.
    const spreadLeft = Math.floor(book.lastReadPage / 2) * 2;
    const targetFlatPage = isBookSpread ? spreadLeft : book.lastReadPage;
    if (pages[targetFlatPage]) {
      hasResumedRef.current = true;
      flipperRef.current?.goToPage(isBookSpread ? spreadLeft / 2 : targetFlatPage);
    }
  }, [pages, book.lastReadPage, isBookSpread]);

  const handleFlippedEnd = useCallback(
    (index: number) => {
      if (isBookSpread) {
        const leftPage = index * 2;
        prefetchSpreads(leftPage);
        updateProgress(book.id, leftPage).catch((error) => console.warn('Failed to save progress', error));
      } else {
        prefetchAround(book.id, book.fileUri, index, book.pageCount, onPageReady);
        updateProgress(book.id, index).catch((error) => console.warn('Failed to save progress', error));
      }
    },
    [book.id, book.fileUri, book.pageCount, isBookSpread, onPageReady, prefetchSpreads]
  );

  if (!crop) {
    return (
      <ThemedView style={[styles.container, styles.loading]}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const containerWidth = isBookSpread ? windowWidth / 2 : windowWidth;
  const containerHeight = windowHeight;
  // Aspect ratio of one page after trimming its blank border.
  const croppedAspect =
    (imageSize.width * (1 - crop.left - crop.right)) / (imageSize.height * (1 - crop.top - crop.bottom));
  // Fit: the whole trimmed page, letterboxed. Fill: a page as big as its pane;
  // CroppedPage then scales the trimmed image to cover it, clipping any overflow.
  const widthFromHeight = containerHeight * croppedAspect;
  const fittedWidth = fill ? containerWidth : Math.min(containerWidth, widthFromHeight);
  const fittedHeight = fill ? containerHeight : fittedWidth / croppedAspect;

  return (
    <ThemedView style={styles.container}>
      <PageFlipper
        ref={flipperRef}
        data={pages}
        pageSize={{ width: fittedWidth, height: fittedHeight }}
        portrait={!isBookSpread}
        singleImageMode
        pressable
        enabled
        onFlippedEnd={handleFlippedEnd}
        contentContainerStyle={styles.flipper}
        renderPage={(uri: string | undefined) =>
          uri ? (
            <CroppedPage uri={uri} imageSize={imageSize} crop={crop} fill={fill} />
          ) : uri === undefined ? (
            // Past the last page of an odd-length book in spread mode — no such page.
            <View style={styles.page} />
          ) : (
            <View style={[styles.page, styles.loading]}>
              <ActivityIndicator />
            </View>
          )
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  // No centering here: PageFlipper sizes itself from its own onLayout and
  // centers its content, so a centered parent shrinks it to 0x0.
  container: {
    flex: 1,
  },
  flipper: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
  },
  page: {
    height: '100%',
    width: '100%',
    backgroundColor: '#fff',
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
