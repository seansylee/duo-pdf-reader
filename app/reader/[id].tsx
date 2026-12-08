import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { BookReader } from '@/components/BookReader';
import { IconSymbol } from '@/components/ui/IconSymbol';
import type { Book } from '@/lib/library';
import { getBook } from '@/lib/library';
import { getFillPages, setFillPages } from '@/lib/readerSettings';

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [book, setBook] = useState<Book | null | undefined>(undefined);
  const [fill, setFill] = useState(false);

  useEffect(() => {
    getBook(id).then((result) => setBook(result ?? null));
  }, [id]);

  useEffect(() => {
    getFillPages().then(setFill);
  }, []);

  const toggleFill = () => {
    const next = !fill;
    setFill(next);
    setFillPages(next).catch((error) => console.warn('Failed to save fill setting', error));
  };

  if (book === undefined) {
    return <ThemedView style={styles.fill} />;
  }

  if (book === null) {
    return (
      <ThemedView style={[styles.fill, styles.centered]}>
        <ThemedText>This book could not be found.</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.fill}>
      <BookReader book={book} fill={fill} />
      <SafeAreaView style={styles.backButtonArea} pointerEvents="box-none">
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <IconSymbol name="chevron.left" size={22} color="#fff" />
        </Pressable>
        <Pressable
          style={styles.backButton}
          onPress={toggleFill}
          accessibilityLabel={fill ? 'Fit whole pages' : 'Fill the screen'}
        >
          <IconSymbol
            name={fill ? 'arrow.down.right.and.arrow.up.left' : 'arrow.up.left.and.arrow.down.right'}
            size={20}
            color="#fff"
          />
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Holds the back button and the fit/fill toggle side by side.
  backButtonArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    flexDirection: 'row',
  },
  backButton: {
    margin: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
});
