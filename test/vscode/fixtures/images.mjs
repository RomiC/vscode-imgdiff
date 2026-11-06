import { PNG } from 'pngjs';

/** Solid-colour PNG, shared by the UI fixtures and the VS Code test workspace. */
export function imagePng(color, width = 160, height = 120) {
  const png = new PNG({ width, height });

  for (let offset = 0; offset < png.data.length; offset += 4) {
    png.data.set(color, offset);
  }

  return PNG.sync.write(png);
}

export function imageDataUri(color, width = 160, height = 120) {
  return `data:image/png;base64,${imagePng(color, width, height).toString('base64')}`;
}

/** A dashboard mockup used as a realistic image: header, three cards and a bar chart. */
export function dashboardPng(changed) {
  const png = new PNG({ width: 480, height: 320 });
  const rectangle = (x, y, width, height, color) => {
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) {
        png.data.set(color, (row * png.width + column) * 4);
      }
    }
  };

  rectangle(16, 16, 448, 288, [239, 243, 249, 255]);
  rectangle(16, 16, 448, 44, [31, 54, 88, 255]);
  rectangle(32, 30, 90, 10, [211, 225, 244, 255]);

  for (let i = 0; i < 3; i++) {
    const x = 32 + i * 144;

    rectangle(x, 80, 128, 74, [255, 255, 255, 255]);
    rectangle(x + 12, 92, 64, 6, [150, 164, 185, 255]);
    rectangle(
      x + 12,
      114,
      changed && i === 1 ? 94 : 52,
      20,
      changed && i === 1 ? [34, 158, 108, 255] : [49, 111, 214, 255]
    );
  }

  rectangle(32, 176, 416, 108, [255, 255, 255, 255]);

  for (let i = 0; i < 7; i++) {
    const barHeight = 20 + i * 7 + (changed && i > 3 ? 16 : 0);

    rectangle(48 + i * 56, 268 - barHeight, 32, barHeight, [82, 128, 212, 255]);
  }

  return PNG.sync.write(png);
}
