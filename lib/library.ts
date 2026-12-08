import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

/** Blank border to trim from every page, as fractions (0–1) of the page's width/height. */
export type PageCrop = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type Book = {
  id: string;
  title: string;
  fileUri: string;
  pageCount: number;
  lastReadPage: number;
  dateAdded: number;
  /** Detected on first open; undefined until then. */
  crop?: PageCrop;
};

const STORAGE_KEY = 'duo-reader/library';

async function readAll(): Promise<Book[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Book[]) : [];
}

async function writeAll(books: Book[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(books));
}

export async function getBooks(): Promise<Book[]> {
  const books = await readAll();
  return books.sort((a, b) => b.dateAdded - a.dateAdded);
}

export async function getBook(id: string): Promise<Book | undefined> {
  const books = await readAll();
  return books.find((b) => b.id === id);
}

export async function addBook(book: Book): Promise<void> {
  const books = await readAll();
  books.push(book);
  await writeAll(books);
}

export async function updateProgress(id: string, lastReadPage: number): Promise<void> {
  const books = await readAll();
  const next = books.map((b) => (b.id === id ? { ...b, lastReadPage } : b));
  await writeAll(next);
}

export async function updateCrop(id: string, crop: PageCrop): Promise<void> {
  const books = await readAll();
  await writeAll(books.map((b) => (b.id === id ? { ...b, crop } : b)));
}

export async function removeBook(id: string): Promise<void> {
  const books = await readAll();
  const book = books.find((b) => b.id === id);
  await writeAll(books.filter((b) => b.id !== id));
  if (!book) return;
  await FileSystem.deleteAsync(book.fileUri, { idempotent: true });
  await FileSystem.deleteAsync(`${FileSystem.cacheDirectory}pages/${book.id}`, { idempotent: true });
}
