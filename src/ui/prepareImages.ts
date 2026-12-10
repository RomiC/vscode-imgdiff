import type { PreparedImages } from '../protocol';
import { imageGeometry } from './imageGeometry';

export async function loadImage(src: string) {
  const image = new Image();

  image.src = src;
  await image.decode();
  return image;
}

export async function prepareImages(images: PreparedImages): Promise<PreparedImages | null> {
  const [before, after] = await Promise.all([loadImage(images.before), loadImage(images.after)]);

  if (before.naturalWidth === after.naturalWidth && before.naturalHeight === after.naturalHeight) {
    return null;
  }

  const geometry = imageGeometry(
    { width: before.naturalWidth, height: before.naturalHeight },
    { width: after.naturalWidth, height: after.naturalHeight }
  );
  const canvas = document.createElement('canvas');

  canvas.width = geometry.width;
  canvas.height = geometry.height;

  const context = canvas.getContext('2d');

  if (!context || canvas.width === 0 || canvas.height === 0) {
    throw new Error('Cannot create the image padding canvas.');
  }

  const pad = (image: HTMLImageElement, offset: { x: number; y: number }) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, offset.x, offset.y);

    const png = canvas.toDataURL('image/png');

    if (!png.startsWith('data:image/png;base64,')) {
      throw new Error('Image dimensions exceed the canvas limit.');
    }

    return png;
  };

  // Keep native bytes for equal-size images; only unequal layouts make a PNG round trip through Canvas.
  return { before: pad(before, geometry.before), after: pad(after, geometry.after) };
}
