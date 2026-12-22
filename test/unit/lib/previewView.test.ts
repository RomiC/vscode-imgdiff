import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadVscodeModule } from '../helpers/loadModule.ts';

type PreviewView = { open(): void; receive(message: { type: string }): void };
type PreviewModule = {
  ImgDiffPreviewView: new (
    uri: unknown,
    panel: unknown,
    context: unknown,
    config: unknown,
    output: unknown,
    git: unknown
  ) => PreviewView;
};

const errors: string[] = [];
const fs = { readFile: async () => Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]) };

const { ImgDiffPreviewView } = loadVscodeModule<PreviewModule>(
  new URL('../../../dist/test/lib/previewView.cjs', import.meta.url),
  {
    Uri: { joinPath: (...parts: string[]) => ({ toString: () => parts.join('/') }) },
    window: { showErrorMessage: (message: string) => errors.push(message) },
    workspace: {
      fs,
      asRelativePath: (path: string) => path
    }
  }
);

function preview(getTitleRef: (resource: unknown) => Promise<string>) {
  const messages: string[] = [];
  const posted: Array<{ type: string; data?: { before: { label: string } } }> = [];
  errors.length = 0;
  fs.readFile = async () => Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const disposable = { dispose() {} };
  const panel = {
    title: '',
    onDidDispose: () => disposable,
    webview: {
      asWebviewUri: (uri: unknown) => uri,
      cspSource: 'vscode-webview:',
      onDidReceiveMessage: () => disposable,
      postMessage: (message: { type: string; data?: { before: { label: string } } }) => {
        posted.push(message);
        return Promise.resolve(true);
      }
    }
  };
  const output = { createOutputModule: () => ({ appendLine: (message: string) => messages.push(message) }) };
  const git = { getDisplayRef: () => 'Index / HEAD', getTitleRef };
  const uri = { scheme: 'git', query: JSON.stringify({ path: '/workspace/image.png', ref: '~' }) };
  const view = new ImgDiffPreviewView(
    uri,
    panel,
    { extensionUri: '/extension' },
    { defaultMode: 'blend' },
    output,
    git
  );

  return { view, panel, messages, posted };
}

describe('previewView', () => {
  describe('image display', () => {
    test('shows the image with a fallback revision when Git is unavailable', async () => {
      const gitMessages: string[] = [];
      const { ImgDiffGit } = loadVscodeModule<{
        ImgDiffGit: { activate(output: unknown): Promise<{ getTitleRef(resource: unknown): Promise<string> }> };
      }>(new URL('../../../dist/test/lib/git.cjs', import.meta.url), {
        extensions: {
          getExtension: () => ({
            activate: async () => ({
              getAPI: () => ({
                getRepository: () => {
                  throw new Error('Git unavailable');
                }
              })
            })
          })
        }
      });
      const output = { createOutputModule: () => ({ appendLine: (message: string) => gitMessages.push(message) }) };
      const git = await ImgDiffGit.activate(output);
      const { view, posted } = preview((resource) => git.getTitleRef(resource));

      view.open();
      view.receive({ type: 'ready' });
      await setImmediate();

      assert.equal(posted[0]?.type, 'comparison');
      assert.equal(posted[0]?.data?.before.label, 'Index / HEAD · /workspace/image.png');
      assert.ok(gitMessages.some((message) => message.includes('Git unavailable')));
      assert.deepEqual(errors, []);
    });

    test('still reports an image read failure', async () => {
      const { view, posted } = preview(async () => 'Staged');
      fs.readFile = async () => {
        throw new Error('Image unavailable');
      };

      view.open();
      view.receive({ type: 'ready' });
      await setImmediate();

      assert.equal(posted[0]?.type, 'error');
      assert.match(errors[0], /^ImgDiff: Cannot open image: (?:Error: )?Image unavailable$/);
    });
  });

  describe('title resolution', () => {
    test('logs a failed revision lookup and keeps the initial title', async () => {
      const { view, panel, messages } = preview(async () => {
        throw new Error('Git unavailable');
      });

      view.open();
      await setImmediate();

      assert.equal(panel.title, 'image.png (Index / HEAD)');
      assert.deepEqual(messages, ['could not calculate the preview title: Error: Git unavailable']);
    });

    test('updates the title when the revision lookup succeeds', async () => {
      const { view, panel, messages } = preview(async () => 'Staged');

      view.open();
      await setImmediate();

      assert.equal(panel.title, 'image.png (Staged)');
      assert.deepEqual(messages, []);
    });
  });
});
