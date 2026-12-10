import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BasicState } from '../../../../src/ui/state/basicState.ts';

interface Snapshot {
  count: number;
  label: string;
  optional?: string;
}

class TestState extends BasicState<Snapshot> {
  set(patch: Partial<Snapshot>): void {
    this.update(patch);
  }
}

describe('BasicState', () => {
  describe('Updates', () => {
    test('partial updates preserve other values and notify listeners with separate snapshots', () => {
      const state = new TestState({ count: 1, label: 'before', optional: 'value' });
      const changes: [Readonly<Snapshot>, Readonly<Snapshot>][] = [];
      const unsubscribe = state.subscribe((next, previous) => changes.push([next, previous]));
      const initial = state.value;

      state.set({ count: 2 });
      assert.deepEqual(state.value, { count: 2, label: 'before', optional: 'value' });
      assert.deepEqual(initial, { count: 1, label: 'before', optional: 'value' });
      assert.equal(changes[0][1], initial);
      assert.equal(changes[0][0], state.value);

      state.set({ label: 'after', optional: undefined });
      assert.deepEqual(state.value, { count: 2, label: 'after', optional: undefined });
      assert.deepEqual(changes[1][1], { count: 2, label: 'before', optional: 'value' });
      unsubscribe();
      state.set({ count: 3 });
      assert.equal(changes.length, 2);
    });

    test('unchanged and empty updates do not notify listeners', () => {
      const state = new TestState({ count: 1, label: 'same' });
      let calls = 0;

      state.subscribe(() => calls++);

      const initial = state.value;

      state.set({});
      state.set({ count: 1, label: 'same' });
      assert.equal(state.value, initial);
      assert.equal(calls, 0);
    });
  });
});
