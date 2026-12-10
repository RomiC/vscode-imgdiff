import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ComparisonState, type LoadedComparison } from '../../../../src/ui/state/comparisonState.ts';

const current: LoadedComparison = {
  data: {
    before: { label: 'before.png', src: 'before' },
    after: { label: 'after.png', src: 'after' },
    diff: 'diff',
    diffCount: 10,
    diffPercentage: 12.5
  },
  before: {} as HTMLImageElement,
  after: {} as HTMLImageElement,
  geometry: { width: 20, height: 20, before: { x: 0, y: 0 }, after: { x: 0, y: 0 } }
};

describe('ComparisonState', () => {
  describe('Status', () => {
    test('keeps the last comparison through busy and error states', () => {
      const state = new ComparisonState();
      const statuses: string[] = [];
      const unsubscribe = state.subscribe((next) => statuses.push(next.status));

      state.error();
      state.setComparison(current);
      state.busy();
      state.error();
      state.error();
      assert.equal(state.value.current, current);
      assert.deepEqual(statuses, [
        'Comparison failed',
        '10 changed pixels · 12.50%',
        'Computing diff…',
        'Update failed — showing previous comparison'
      ]);
      unsubscribe();
      state.error();
      assert.equal(state.value.current, current);
      assert.equal(state.value.status, 'Update failed — showing previous comparison');
      assert.equal(statuses.length, 4);
    });

    test('reports preview and identical images', () => {
      const state = new ComparisonState();

      state.setComparison({ ...current, data: { ...current.data, preview: true } });
      assert.equal(state.value.status, 'Image preview');
      state.setComparison({ ...current, data: { ...current.data, diff: null, diffCount: 0, diffPercentage: 0 } });
      assert.equal(state.value.status, 'No pixel differences');
    });
  });
});
