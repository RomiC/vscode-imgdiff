import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ViewerState } from '../../../../src/protocol.ts';
import { ViewState } from '../../../../src/ui/state/viewState.ts';

describe('ViewState', () => {
  describe('Restore', () => {
    test('restores valid values, clamps invalid values and persists only view data', () => {
      const saved: ViewerState[] = [];
      const view = new ViewState(
        { mode: 'invalid' as ViewerState['mode'], blend: 200, split: -1, scale: Number.NaN, panX: Infinity },
        'blend',
        (state) => saved.push(state)
      );

      assert.deepEqual(view.value, { mode: 'blend', blend: 100, split: 0, scale: 1, panX: 0, panY: 0, fitted: true });
      assert.deepEqual(saved, [view.value]);
      assert.deepEqual(Object.keys(saved[0]), ['mode', 'blend', 'split', 'scale', 'panX', 'panY', 'fitted']);
      assert.equal(new ViewState({ mode: 'split' }, 'blend', () => {}).value.mode, 'split');
      assert.equal(new ViewState(undefined, 'invalid', () => {}).value.mode, 'side-by-side');
    });
  });

  describe('Zoom and pan', () => {
    test('preserves the zoom anchor and uses one pan for all modes', () => {
      const saved: ViewerState[] = [];
      const view = new ViewState(undefined, 'side-by-side', (state) => saved.push(state));
      let notifications = 0;
      const unsubscribe = view.subscribe(() => notifications++);

      view.setPan(20, -10);
      view.setZoom(2, 100, 40);
      assert.equal(view.value.scale, 2);
      assert.equal(view.value.panX, -60);
      assert.equal(view.value.panY, -60);
      assert.equal(view.value.fitted, false);
      view.setMode('split');
      assert.equal(view.value.panX, -60);
      assert.equal(view.value.panY, -60);
      view.setSplit(110);
      view.setBlend(-10);
      assert.equal(view.value.split, 100);
      assert.equal(view.value.blend, 0);
      view.setBlend(0);
      assert.equal(saved.length, notifications + 1);
      unsubscribe();
      view.setActualSize();
      assert.deepEqual([view.value.scale, view.value.panX, view.value.panY, view.value.fitted], [1, 0, 0, false]);
      assert.equal(saved.length, notifications + 2);
    });

    test('setters use absolute values', () => {
      const view = new ViewState(undefined, 'side-by-side', () => {});

      view.setPan(10, 20);
      view.setPan(3, 4);
      assert.deepEqual([view.value.panX, view.value.panY], [3, 4]);
      view.setZoom(2);
      view.setZoom(4);
      assert.equal(view.value.scale, 4);
    });
  });

  describe('Fit', () => {
    test('uses visible viewport dimensions and resets the pan', () => {
      const view = new ViewState(undefined, 'split', () => {});

      view.setPan(20, 30);
      view.setFit(0, 400, 1000, 500);
      assert.equal(view.value.fitted, false);
      view.setFit(600, 400, 1000, 500);
      assert.equal(view.value.scale, 0.56);
      assert.deepEqual([view.value.panX, view.value.panY, view.value.fitted], [0, 0, true]);
      view.setFit(4000, 4000, 1000, 500);
      assert.equal(view.value.scale, 1);
      view.setZoom(100);
      assert.equal(view.value.scale, 32);
      view.setZoom(0.00001);
      assert.equal(view.value.scale, 0.01);
    });
  });
});
