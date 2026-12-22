import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ImgDiffGit } from '../../../src/lib/git.ts';
import type { ImgDiffOrderedPanes } from '../../../src/lib/orderedPanes.ts';
import type { ImgDiffResource } from '../../../src/lib/resource.ts';
import { loadVscodeModule } from '../helpers/loadModule.ts';

const { ImgDiffOrderedPanes: OrderedPanes } = loadVscodeModule<{
  ImgDiffOrderedPanes: new (before: ImgDiffResource, after: ImgDiffResource, git: ImgDiffGit) => ImgDiffOrderedPanes;
}>(new URL('../../../dist/test/lib/orderedPanes.cjs', import.meta.url), {
  workspace: { asRelativePath: (path: string) => path }
});

function resource(uri: string, path = 'image.png'): ImgDiffResource {
  return { path, toString: () => uri } as ImgDiffResource;
}

describe('ImgDiffOrderedPanes', () => {
  describe('key', () => {
    test('identifies the ordered resource pair', () => {
      const git = {} as ImgDiffGit;
      const first = new OrderedPanes(resource('git:/image.png?ref=one'), resource('file:/image.png'), git);
      const same = new OrderedPanes(resource('git:/image.png?ref=one'), resource('file:/image.png'), git);
      const reversed = new OrderedPanes(same.after, same.before, git);
      const different = new OrderedPanes(resource('git:/image.png?ref=two'), same.after, git);

      assert.equal(first.key, same.key);
      assert.notEqual(first.key, reversed.key);
      assert.notEqual(first.key, different.key);
    });

    test('does not confuse separators or quotes inside resource URIs', () => {
      const git = {} as ImgDiffGit;
      const first = new OrderedPanes(resource('a","b'), resource('c'), git);
      const second = new OrderedPanes(resource('a'), resource('b","c'), git);

      assert.notEqual(first.key, second.key);
    });
  });

  describe('title', () => {
    test('formats an initial title without waiting for revision resolution', () => {
      const before = resource('before', 'old/img.png');
      const after = resource('after', 'new/img.png');
      let lookups = 0;
      const git = {
        getDisplayRef: (item: ImgDiffResource) => (item === before ? '2fa6cde' : '63c2e96'),
        getTitleRef: async () => {
          lookups++;
          return 'HEAD';
        }
      } as unknown as ImgDiffGit;
      const panes = new OrderedPanes(before, after, git);

      assert.equal(panes.getInitialTitle(), 'old/img.png ↔ new/img.png (2fa6cde ↔ 63c2e96)');
      assert.equal(lookups, 0);
    });

    test('formats revisions, renames and moves', async () => {
      const cases = [
        ['assets/img.png', 'assets/img.png', '2fa6cde', '63c2e96', 'img.png (2fa6cde ↔ 63c2e96)'],
        ['img.png', 'img.png', 'HEAD', 'Staged', 'img.png (HEAD ↔ Staged)'],
        ['img.png', 'img.png', 'HEAD', 'Working tree', 'img.png (HEAD ↔ Working tree)'],
        ['img.png', 'img.png', 'Staged', 'Working tree', 'img.png (Staged ↔ Working tree)'],
        ['img.png', 'img.png', 'Empty', '2fa6cde', 'img.png (Empty ↔ 2fa6cde)'],
        ['assets/old.png', 'assets/new.png', 'HEAD', 'Staged', 'old.png ↔ new.png (HEAD ↔ Staged)'],
        ['old/img.png', 'new/img.png', '2fa6cde', '63c2e96', 'old/img.png ↔ new/img.png (2fa6cde ↔ 63c2e96)']
      ];

      await Promise.all(
        cases.map(async ([beforePath, afterPath, beforeRef, afterRef, expected]) => {
          const before = resource('before', beforePath);
          const after = resource('after', afterPath);
          const git = {
            getTitleRef: async (item: ImgDiffResource) => (item === before ? beforeRef : afterRef)
          } as ImgDiffGit;
          assert.equal(await new OrderedPanes(before, after, git).getTitle(), expected);
        })
      );
    });

    test('caches the title until it is invalidated', async () => {
      let calls = 0;
      let beforeRef = 'HEAD';
      const before = resource('before');
      const after = resource('after');
      const git = {
        getTitleRef: async (item: ImgDiffResource) => {
          calls++;
          return item === before ? beforeRef : 'Working tree';
        }
      } as ImgDiffGit;
      const panes = new OrderedPanes(before, after, git);

      const first = panes.getTitle();
      assert.equal(panes.getTitle(), first);
      assert.equal(await first, 'image.png (HEAD ↔ Working tree)');
      beforeRef = 'Staged';
      assert.equal(await panes.getTitle(), 'image.png (HEAD ↔ Working tree)');
      assert.equal(calls, 2);

      panes.invalidateTitle();
      assert.equal(await panes.getTitle(), 'image.png (Staged ↔ Working tree)');
      assert.equal(calls, 4);
    });

    test('retries a failed title calculation', async () => {
      let fail = true;
      const git = {
        getTitleRef: async () => {
          if (fail) {
            throw new Error('Unavailable');
          }
          return 'HEAD';
        }
      } as unknown as ImgDiffGit;
      const panes = new OrderedPanes(resource('before'), resource('after'), git);

      await assert.rejects(panes.getTitle(), /Unavailable/);
      fail = false;
      assert.equal(await panes.getTitle(), 'image.png (HEAD ↔ HEAD)');
    });
  });
});
