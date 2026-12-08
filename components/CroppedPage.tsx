import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PageCrop } from '@/lib/library';

type Props = {
  uri: string;
  /** Pixel size of the uncropped page image. */
  imageSize: { width: number; height: number };
  crop: PageCrop;
  /** false: show the whole trimmed page; true: scale it up to cover, clipping overflow. */
  fill: boolean;
};

/** Shows the part of a page image inside `crop`, centered in whatever box it is given. */
export function CroppedPage({ uri, imageSize, crop, fill }: Props) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  let image = null;
  if (box && box.width > 0 && box.height > 0) {
    const { width: iw, height: ih } = imageSize;
    const cropWidth = iw * (1 - crop.left - crop.right);
    const cropHeight = ih * (1 - crop.top - crop.bottom);
    const xScale = box.width / cropWidth;
    const yScale = box.height / cropHeight;
    const scale = fill ? Math.max(xScale, yScale) : Math.min(xScale, yScale);
    image = (
      <Image
        source={{ uri }}
        contentFit="fill"
        style={{
          position: 'absolute',
          width: iw * scale,
          height: ih * scale,
          left: box.width / 2 - (crop.left * iw + cropWidth / 2) * scale,
          top: box.height / 2 - (crop.top * ih + cropHeight / 2) * scale,
        }}
      />
    );
  }

  return (
    <View style={styles.page} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {image}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    height: '100%',
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
});
