import AsyncStorage from '@react-native-async-storage/async-storage';

const FILL_KEY = 'duo-reader/fill-pages';

/** Whether pages are scaled up to fill the screen (clipping overflow) instead of fitting whole. */
export async function getFillPages(): Promise<boolean> {
  return (await AsyncStorage.getItem(FILL_KEY)) === 'true';
}

export async function setFillPages(fill: boolean): Promise<void> {
  await AsyncStorage.setItem(FILL_KEY, String(fill));
}
