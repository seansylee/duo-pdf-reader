import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { Book } from '@/lib/library';
import { getBooks, removeBook } from '@/lib/library';
import { ensurePageImage } from '@/lib/pageImages';
import { importPdf } from '@/lib/pdfImport';

function BookCover({ book }: { book: Book }) {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    ensurePageImage(book.id, book.fileUri, 0)
      .then((image) => {
        if (!cancelled) setUri(image.uri);
      })
      .catch((error) => console.warn('Failed to render cover', error));
    return () => {
      cancelled = true;
    };
  }, [book.id, book.fileUri]);

  if (!uri) {
    return (
      <View style={[styles.cover, styles.coverLoading]}>
        <ActivityIndicator />
      </View>
    );
  }
  return <Image source={{ uri }} style={styles.cover} contentFit="cover" />;
}

export default function LibraryScreen() {
  const router = useRouter();
  const tint = useThemeColor({}, 'tint');
  const [books, setBooks] = useState<Book[]>([]);
  const [importing, setImporting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getBooks().then(setBooks);
    }, [])
  );

  const handleImport = useCallback(async () => {
    setImporting(true);
    try {
      const book = await importPdf();
      if (book) {
        setBooks((prev) => [book, ...prev]);
      }
    } catch (error) {
      console.warn('Failed to import PDF', error);
      Alert.alert('Import failed', 'That file could not be opened as a PDF.');
    } finally {
      setImporting(false);
    }
  }, []);

  const handleDelete = useCallback((book: Book) => {
    Alert.alert(book.title, 'Remove this book from your library?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeBook(book.id);
          setBooks((prev) => prev.filter((b) => b.id !== book.id));
        },
      },
    ]);
  }, []);

  return (
    <ThemedView style={styles.container}>
      <FlatList
        data={books}
        numColumns={2}
        keyExtractor={(book) => book.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <IconSymbol name="book.fill" size={48} color={tint} />
            <ThemedText type="subtitle" style={styles.emptyTitle}>
              Your library is empty
            </ThemedText>
            <ThemedText style={styles.emptyBody}>Tap + to import a PDF and start reading.</ThemedText>
          </View>
        }
        renderItem={({ item }) => {
          const progress = item.pageCount > 1 ? item.lastReadPage / (item.pageCount - 1) : 0;
          return (
            <Pressable
              style={styles.item}
              onPress={() => router.push(`/reader/${item.id}`)}
              onLongPress={() => handleDelete(item)}
            >
              <BookCover book={item} />
              <ThemedText numberOfLines={2} style={styles.itemTitle}>
                {item.title}
              </ThemedText>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.min(100, progress * 100)}%`, backgroundColor: tint },
                  ]}
                />
              </View>
            </Pressable>
          );
        }}
      />
      <Pressable
        style={[styles.fab, { backgroundColor: tint }]}
        onPress={handleImport}
        disabled={importing}>
        {importing ? <ActivityIndicator color="#fff" /> : <IconSymbol name="plus" size={28} color="#fff" />}
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    padding: 16,
    flexGrow: 1,
  },
  item: {
    width: '48%',
    marginHorizontal: '1%',
    marginBottom: 20,
  },
  cover: {
    width: '100%',
    aspectRatio: 0.72,
    borderRadius: 8,
    backgroundColor: '#e5e5e5',
  },
  coverLoading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    marginTop: 8,
    fontSize: 14,
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: '#e5e5e5',
    marginTop: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 120,
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    marginTop: 8,
  },
  emptyBody: {
    textAlign: 'center',
    opacity: 0.7,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 32,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
});
