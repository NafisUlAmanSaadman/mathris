import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

LoadSkiaWeb({
  locateFile: (file: string) => file === 'canvaskit.wasm' ? '/canvaskit.wasm' : file,
})
  .then(() => {
    require('expo-router/entry');
  })
  .catch((error: unknown) => {
    console.error('Failed to load Skia Web:', error);
  });
