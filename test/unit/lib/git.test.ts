import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ImgDiffResource } from '../../../src/lib/resource.ts';
import { loadVscodeModule } from '../helpers/loadModule.ts';

type GitModule = {
  ImgDiffGit: { activate(output: unknown): Promise<{ getTitleRef(resource: ImgDiffResource): Promise<string> }> };
};

async function git(getRepository: () => unknown) {
  const messages: string[] = [];
  const output = { createOutputModule: () => ({ appendLine: (message: string) => messages.push(message) }) };
  const { ImgDiffGit } = loadVscodeModule<GitModule>(new URL('../../../dist/test/lib/git.cjs', import.meta.url), {
    extensions: { getExtension: () => ({ activate: async () => ({ getAPI: () => ({ getRepository }) }) }) }
  });

  return { git: await ImgDiffGit.activate(output), messages };
}

function resource(ref: string): ImgDiffResource {
  return { ref, path: '/workspace/image.png', osPath: '/workspace/image.png', uri: {} } as ImgDiffResource;
}

describe('ImgDiffGit', () => {
  describe('title revision', () => {
    test('falls back to the display reference if the repository lookup fails', async () => {
      const fixture = await git(() => {
        throw new Error('Git unavailable');
      });

      assert.equal(await fixture.git.getTitleRef(resource('~')), 'Index / HEAD');
      assert.deepEqual(fixture.messages, [
        'failed to resolve revision for "/workspace/image.png": Error: Git unavailable'
      ]);
    });

    test('uses the index state to distinguish staged and HEAD revisions', async () => {
      const change = { uri: { fsPath: '/workspace/image.png' }, originalUri: { fsPath: '/workspace/image.png' } };
      const staged = await git(() => ({ state: { indexChanges: [change] } }));
      const head = await git(() => ({ state: { indexChanges: [] } }));

      assert.equal(await staged.git.getTitleRef(resource('~')), 'Staged');
      assert.equal(await head.git.getTitleRef(resource('~')), 'HEAD');
    });

    test('keeps the short commit ID if the HEAD lookup fails', async () => {
      const fixture = await git(() => {
        throw new Error('Git unavailable');
      });

      assert.equal(await fixture.git.getTitleRef(resource('1234567890abcdef')), '1234567');
      assert.equal(fixture.messages.length, 1);
    });
  });
});
