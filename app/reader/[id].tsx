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

export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [book, setBook] = useState<Book | null | undefined>(undefined);

  useEffect(() => {
    getBook(id).then((result) => setBook(result ?? null));
  }, [id]);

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
      <BookReader book={book} />
      <SafeAreaView style={styles.backButtonArea} pointerEvents="box-none">
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <IconSymbol name="chevron.left" size={22} color="#fff" />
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
  backButtonArea: {
    position: 'absolute',
    top: 0,
    left: 0,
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
