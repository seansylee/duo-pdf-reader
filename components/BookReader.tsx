import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import PageFlipper, { type PageFlipperInstance } from 'react-native-page-flipper';

import { ThemedView } from '@/components/ThemedView';
import type { Book } from '@/lib/library';
import { updateProgress } from '@/lib/library';
import { prefetchAround } from '@/lib/pageImages';

// A4-ish fallback ratio used until the first page's real dimensions are known.
const DEFAULT_PAGE_SIZE = { width: 420, height: 594 };
// Below this window width, a half-width pane gets too cramped to read.
const MIN_SPREAD_WIDTH = 600;

export function BookReader({ book }: { book: Book }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // No API distinguishes "iPhone Duo unfolded" from "any device rotated to
  // landscape" here (see README for why), so a wide landscape window is
  // treated as a book-style spread — the same rule iPad apps like Apple
  // Books already use.
  const isBookSpread = windowWidth > windowHeight && windowWidth >= MIN_SPREAD_WIDTH;
  const flipperRef = useRef<PageFlipperInstance>(null);
  const hasResumedRef = useRef(false);
  const [pages, setPages] = useState<string[]>(() => Array(book.pageCount).fill(''));
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const onPageReady = useCallback((page: number, image: { uri: string; width: number; height: number }) => {
    setPages((prev) => {
      if (prev[page] === image.uri) return prev;
      const next = [...prev];
      next[page] = image.uri;
      return next;
    });
    if (page === 0) {
      setPageSize({ width: image.width, height: image.height });
    }
  }, []);

  useEffect(() => {
    if (isBookSpread) {
      const spreadLeft = Math.floor(book.lastReadPage / 2) * 2;
      prefetchAround(book.id, book.fileUri, spreadLeft, book.pageCount, onPageReady);
      prefetchAround(book.id, book.fileUri, spreadLeft + 1, book.pageCount, onPageReady);
    } else {
      prefetchAround(book.id, book.fileUri, book.lastReadPage, book.pageCount, onPageReady);
    }
  }, [book.id, book.fileUri, book.lastReadPage, book.pageCount, isBookSpread, onPageReady]);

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
        prefetchAround(book.id, book.fileUri, leftPage, book.pageCount, onPageReady);
        prefetchAround(book.id, book.fileUri, leftPage + 1, book.pageCount, onPageReady);
        updateProgress(book.id, leftPage).catch((error) => console.warn('Failed to save progress', error));
      } else {
        prefetchAround(book.id, book.fileUri, index, book.pageCount, onPageReady);
        updateProgress(book.id, index).catch((error) => console.warn('Failed to save progress', error));
      }
    },
    [book.id, book.fileUri, book.pageCount, isBookSpread, onPageReady]
  );

  const containerWidth = isBookSpread ? windowWidth / 2 : windowWidth;
  const containerHeight = windowHeight;
  const widthFromHeight = containerHeight * (pageSize.width / pageSize.height);
  const fittedWidth = Math.min(containerWidth, widthFromHeight);
  const fittedHeight = fittedWidth * (pageSize.height / pageSize.width);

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
            <Image source={{ uri }} style={styles.page} contentFit="contain" />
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
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
