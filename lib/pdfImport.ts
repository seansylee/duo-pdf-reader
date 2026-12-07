import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

import { addBook, type Book } from './library';
import { getPageCount } from './pageImages';

const PDFS_DIR = `${FileSystem.documentDirectory}pdfs/`;

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function titleFromFileName(name: string): string {
  return name.replace(/\.pdf$/i, '');
}

/** Opens the document picker; returns null if the user cancels. */
export async function importPdf(): Promise<Book | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  const id = makeId();
  const fileUri = `${PDFS_DIR}${id}.pdf`;

  await FileSystem.makeDirectoryAsync(PDFS_DIR, { intermediates: true });
  await FileSystem.copyAsync({ from: asset.uri, to: fileUri });

  const pageCount = await getPageCount(fileUri);

  const book: Book = {
    id,
    title: titleFromFileName(asset.name),
    fileUri,
    pageCount,
    lastReadPage: 0,
    dateAdded: Date.now(),
  };
  await addBook(book);
  return book;
}
