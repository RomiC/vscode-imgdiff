import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, type ODiffOptions } from 'odiff-bin';

/** Image data format, which also names the `data:` URI subtype. */
export enum ImageFormat {
  Png = 'png',
  Jpeg = 'jpeg',
  Webp = 'webp'
}

/** Image byte helpers and the `odiff-bin` comparison. */
export class ImgDiffImage {
  static getFormat(data: Uint8Array): ImageFormat {
    const bytes = Buffer.from(data);

    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      return ImageFormat.Png;
    }

    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return ImageFormat.Jpeg;
    }

    if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
      return ImageFormat.Webp;
    }

    throw new Error('Unsupported image data. Choose a PNG, JPEG or WebP image (not a Git LFS pointer).');
  }

  static toDataUri(data: Uint8Array): string {
    return `data:image/${ImgDiffImage.getFormat(data)};base64,${Buffer.from(data).toString('base64')}`;
  }

  static async compare(before: Uint8Array, after: Uint8Array, options: ODiffOptions = {}) {
    const beforeFormat = ImgDiffImage.getFormat(before);
    const afterFormat = ImgDiffImage.getFormat(after);
    const directory = await mkdtemp(join(tmpdir(), 'vscode-imgdiff-'));

    try {
      // The one-shot CLI takes paths, so buffers are spooled next to the mask to keep this stateless per comparison.
      const beforePath = join(directory, `before.${ImgDiffImage.fileExtension(beforeFormat)}`);
      const afterPath = join(directory, `after.${ImgDiffImage.fileExtension(afterFormat)}`);
      const output = join(directory, 'diff.png');

      await Promise.all([writeFile(beforePath, before), writeFile(afterPath, after)]);

      const result = await compare(beforePath, afterPath, output, {
        ...options,
        outputDiffMask: true,
        diffOverlay: false,
        failOnLayoutDiff: true
      });

      if (result.match) {
        return { diff: null, diffCount: 0, diffPercentage: 0 };
      }

      if (result.reason === 'layout-diff') {
        throw new Error('Image dimensions must match. Pad unequal-size images in the webview before comparing.');
      }

      if (result.reason !== 'pixel-diff') {
        throw new Error(`ImgDiff could not compare these images: ${result.reason}`);
      }

      return {
        diff: `data:image/png;base64,${(await readFile(output)).toString('base64')}`,
        diffCount: result.diffCount,
        diffPercentage: result.diffPercentage
      };
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  /** `odiff` derives the format from the spooled file name, which uses `jpg` for JPEG. */
  private static fileExtension(format: ImageFormat) {
    return format === ImageFormat.Jpeg ? 'jpg' : format;
  }
}
