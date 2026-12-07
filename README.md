# duo-pdf-reader

An iPhone app for reading your own PDFs like a book — import a file and turn pages with a book-style flip animation.

Built with [Expo](https://expo.dev) (React Native + TypeScript).

## Running it

This app uses native modules (`react-native-pdf-thumbnail`, `react-native-page-flipper`), so it **will not run in Expo Go**. Use a dev client build instead:

```sh
npx expo prebuild
npx expo run:ios
```

This requires the full Xcode app (not just the Command Line Tools) to build and launch the iOS Simulator.

## How it works

- **Import**: `expo-document-picker` + `expo-file-system` copy a picked PDF into the app's local storage (`lib/pdfImport.ts`).
- **Library**: book metadata (title, page count, reading progress) is persisted with `@react-native-async-storage/async-storage` (`lib/library.ts`).
- **Pages**: each PDF page is rendered to a cached JPEG on demand via `react-native-pdf-thumbnail`, a page or two ahead of where you're reading (`lib/pageImages.ts`).
- **Reader**: `react-native-page-flipper` renders the cached page images with a drag-to-curl, book-style turn animation (`components/BookReader.tsx`).
- **Two-page spread**: built for iPhone Duo — when unfolded flat, its inner display reads as a wide landscape window with the two pages side by side. There's no API yet to tell "Duo unfolded" apart from "any device rotated to landscape" (the one community library for this, `react-native-iphone-duo`, hit a hard React Native codegen incompatibility with this project's RN 0.79 — its native spec uses a typed `EventEmitter<T>` pattern that RN's older codegen can't parse), so `components/BookReader.tsx` instead treats any sufficiently wide landscape window as a book-style spread — the same rule iPad apps like Apple Books use. Revisit if a compatible hinge-detection library shows up, or once this project upgrades React Native far enough for `react-native-iphone-duo` to build.
