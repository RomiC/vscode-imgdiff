export interface ImageSize {
  width: number;
  height: number;
}

export interface ImageGeometry extends ImageSize {
  before: { x: number; y: number };
  after: { x: number; y: number };
}

export function imageGeometry(before: ImageSize, after: ImageSize): ImageGeometry {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);

  return {
    width,
    height,
    before: { x: Math.floor((width - before.width) / 2), y: Math.floor((height - before.height) / 2) },
    after: { x: Math.floor((width - after.width) / 2), y: Math.floor((height - after.height) / 2) }
  };
}
