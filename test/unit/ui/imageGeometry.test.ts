import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { imageGeometry } from '../../../src/ui/imageGeometry.ts';

describe('imageGeometry', () => {
  describe('Centering', () => {
    test('centers both images and puts odd pixels on the right and bottom', () => {
      assert.deepEqual(imageGeometry({ width: 4, height: 3 }, { width: 7, height: 6 }), {
        width: 7,
        height: 6,
        before: { x: 1, y: 1 },
        after: { x: 0, y: 0 }
      });
      assert.deepEqual(imageGeometry({ width: 8, height: 3 }, { width: 4, height: 6 }), {
        width: 8,
        height: 6,
        before: { x: 0, y: 1 },
        after: { x: 2, y: 0 }
      });
    });
  });
});
