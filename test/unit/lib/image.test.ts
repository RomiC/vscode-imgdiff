import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';

type ImageModule = {
  ImgDiffImage: {
    getFormat(data: Uint8Array): string;
    toDataUri(data: Uint8Array): string;
    compare(
      before: Uint8Array,
      after: Uint8Array,
      options?: { threshold?: number; antialiasing?: boolean }
    ): Promise<{ diff: string | null; diffCount: number; diffPercentage: number }>;
  };
};

const require = createRequire(import.meta.url);

function loadImage() {
  return require('../../../dist/test/lib/image.cjs').ImgDiffImage as ImageModule['ImgDiffImage'];
}

function image(width = 4, height = 3, changed = false) {
  const png = new PNG({ width, height });

  png.data.fill(255);

  if (changed) {
    png.data.set([255, 0, 0, 255], 0);
  }

  return PNG.sync.write(png);
}

function decode(uri: string) {
  return PNG.sync.read(Buffer.from(uri.split(',')[1], 'base64'));
}

describe('ImgDiffImage', () => {
  describe('format detection', () => {
    test('identifies supported formats and converts them to data URIs', () => {
      const ImgDiffImage = loadImage();
      const png = image();
      const jpeg = Buffer.from([0xff, 0xd8, 0xff]);
      const webp = Buffer.from('RIFF0000WEBP');

      for (const [data, format] of [
        [png, 'png'],
        [jpeg, 'jpeg'],
        [webp, 'webp']
      ] as const) {
        assert.equal(ImgDiffImage.getFormat(data), format);
        assert.equal(ImgDiffImage.toDataUri(data), `data:image/${format};base64,${data.toString('base64')}`);
      }
    });

    test('rejects unsupported data before any native process starts', () => {
      const ImgDiffImage = loadImage();
      const pointer = Buffer.from('version https://git-lfs.github.com/spec/v1');

      assert.throws(() => ImgDiffImage.getFormat(pointer), /Unsupported/);
      assert.throws(() => ImgDiffImage.toDataUri(Buffer.alloc(0)), /Unsupported/);
    });
  });

  describe('comparison', () => {
    test('produces only changed pixels on a transparent background', async () => {
      const ImgDiffImage = loadImage();
      const result = await ImgDiffImage.compare(image(), image(4, 3, true), { threshold: 0, antialiasing: false });

      assert.equal(result.diffCount, 1);
      assert.ok(result.diff);

      const mask = decode(result.diff);

      assert.equal(mask.data[3], 255);

      for (let offset = 7; offset < mask.data.length; offset += 4) {
        assert.equal(mask.data[offset], 0);
      }
    });

    test('identical images have an empty diff, and concurrent comparisons stay independent', async () => {
      const ImgDiffImage = loadImage();
      const [same, different] = await Promise.all([
        ImgDiffImage.compare(image(), image()),
        ImgDiffImage.compare(image(), image(4, 3, true))
      ]);

      assert.equal(same.diff, null);
      assert.equal(same.diffCount, 0);
      assert.equal(different.diffCount, 1);
    });

    test('removes its temporary files on success and failure', async () => {
      const ImgDiffImage = loadImage();
      const root = await mkdtemp(join(tmpdir(), 'imgdiff-cleanup-test-'));
      const variable = process.platform === 'win32' ? 'TEMP' : 'TMPDIR';
      const previous = process.env[variable];

      try {
        process.env[variable] = root;
        await ImgDiffImage.compare(image(), image(4, 3, true));
        assert.deepEqual(await readdir(root), []);
        await assert.rejects(ImgDiffImage.compare(image(4, 3), image(6, 5)), /Image dimensions must match/);
        assert.deepEqual(await readdir(root), []);
      } finally {
        if (previous === undefined) {
          delete process.env[variable];
        } else {
          process.env[variable] = previous;
        }

        await rm(root, { recursive: true, force: true });
      }
    });
  });

  describe('error handling', () => {
    test('unequal dimensions must be normalized before they reach odiff', async () => {
      const ImgDiffImage = loadImage();

      await assert.rejects(ImgDiffImage.compare(image(4, 3), image(6, 5)), /Image dimensions must match/);
    });

    test('invalid data is rejected before starting a native process', async () => {
      const ImgDiffImage = loadImage();

      await assert.rejects(ImgDiffImage.compare(Buffer.alloc(0), image()), /Unsupported/);
    });
  });
});
