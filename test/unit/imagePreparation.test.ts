import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ImagePreparation, pngDataUriBytes } from '../../src/imagePreparation.ts';
import type { HostToWebviewMessage } from '../../src/protocol';

const images = { before: 'before.png', after: 'after.png' };

describe('imagePreparation', () => {
  describe('Preparation', () => {
    test('preserves original bytes without a PNG round trip when sizes match', async () => {
      const messages: HostToWebviewMessage[] = [];
      const preparation = new ImagePreparation((message) => messages.push(message));
      const pending = preparation.prepare(images);

      assert.deepEqual(messages, [{ type: 'prepare', requestId: 1, images }]);
      preparation.receive({ type: 'prepared', requestId: 1, images: null });
      assert.equal(await pending, null);
    });

    test('correlates replies and ignores stale responses after cancellation', async () => {
      const preparation = new ImagePreparation(() => {});
      const stale = preparation.prepare(images);
      const rejected = assert.rejects(stale, /cancelled/);
      const pending = preparation.prepare(images);

      preparation.receive({ type: 'prepared', requestId: 1, images: null });
      preparation.receive({ type: 'prepared', requestId: 2, images });
      await rejected;
      assert.deepEqual(await pending, images);
    });

    test('rejects the pending job on decode failure, timeout and cancellation', async () => {
      const preparation = new ImagePreparation(() => {}, 10);
      const decode = preparation.prepare(images);

      preparation.receive({ type: 'preparation-error', requestId: 1, message: 'Cannot decode image' });
      await assert.rejects(decode, /Cannot decode/);
      await assert.rejects(preparation.prepare(images), /timed out/);

      const closed = preparation.prepare(images);

      preparation.cancel();
      await assert.rejects(closed, /cancelled/);
    });
  });

  describe('PNG data URIs', () => {
    test('accepts only PNG data URIs from the normalization bridge', () => {
      const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

      assert.deepEqual(pngDataUriBytes(`data:image/png;base64,${png.toString('base64')}`), png);
      assert.throws(() => pngDataUriBytes('file:///etc/passwd'), /invalid normalized PNG/);
      assert.throws(() => pngDataUriBytes('data:image/png;base64,%%%'), /invalid normalized PNG/);
    });
  });
});
