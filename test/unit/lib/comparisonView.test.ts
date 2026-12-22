import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { imagePng } from '../../vscode/fixtures/images.mjs';
import { loadVscodeModule } from '../helpers/loadModule.ts';

type ComparisonModule = {
  ImgDiffComparisonView: {
    createFactory: (
      context: unknown,
      config: unknown,
      output: unknown,
      git: unknown
    ) => (panes: unknown, originalTab?: unknown) => unknown;
  };
};

function fixture(
  close: (tab: unknown, preserveFocus: boolean) => Promise<boolean>,
  getTitleRef: () => Promise<string> = async () => 'HEAD'
) {
  const disposable = { dispose() {} };
  const messages: string[] = [];
  const errors: string[] = [];
  const posted: Array<{ type: string; data?: { before: { label: string }; after: { label: string } } }> = [];
  let comparisons = 0;
  const cache = new Map([
    [
      fileURLToPath(new URL('../../../dist/test/lib/image.cjs', import.meta.url)),
      {
        exports: {
          ImgDiffImage: {
            toDataUri: () => 'data:image/png;base64,aW1hZ2U=',
            compare: async () => {
              comparisons++;
              return { diff: null, diffCount: 0, diffPercentage: 0 };
            }
          }
        }
      }
    ]
  ]);
  const panels: Array<{ title: string; revealCount: number }> = [];
  const { ImgDiffComparisonView } = loadVscodeModule<ComparisonModule>(
    new URL('../../../dist/test/lib/comparisonView.cjs', import.meta.url),
    {
      Uri: { joinPath: (...parts: string[]) => ({ toString: () => parts.join('/') }) },
      ViewColumn: { Active: 1 },
      window: {
        createWebviewPanel: () => {
          const panel = {
            title: '',
            revealCount: 0,
            reveal() {
              this.revealCount++;
            },
            onDidDispose: () => disposable,
            onDidChangeViewState: () => disposable,
            webview: {
              asWebviewUri: (uri: unknown) => uri,
              cspSource: 'vscode-webview:',
              onDidReceiveMessage: () => disposable,
              postMessage: (message: {
                type: string;
                data?: { before: { label: string }; after: { label: string } };
              }) => {
                posted.push(message);
                return Promise.resolve(true);
              }
            }
          };
          panels.push(panel);
          return panel;
        },
        tabGroups: { close },
        showErrorMessage: (message: string) => errors.push(message)
      },
      workspace: {
        asRelativePath: (path: string) => path,
        onDidChangeWorkspaceFolders: () => disposable,
        onDidChangeConfiguration: () => disposable
      }
    },
    cache
  );
  const panes = {
    key: 'pair',
    before: { isFile: false },
    after: { isFile: false },
    getInitialTitle: () => 'old.png ↔ new.png (2fa6cde ↔ 63c2e96)',
    getTitle: () => new Promise<string>(() => {})
  };
  const output = { createOutputModule: () => ({ appendLine: (message: string) => messages.push(message) }) };
  const git = {
    getRepository: () => null,
    getTitleRef,
    getDisplayRef: (resource: { isFile: boolean }) => (resource.isFile ? 'Working tree' : 'Index / HEAD')
  };
  const create = ImgDiffComparisonView.createFactory(
    { extensionUri: '/extension', subscriptions: [] },
    { defaultMode: 'blend' },
    output,
    git
  );

  return { create, panes, panels, messages, errors, posted, comparisons: () => comparisons };
}

describe('comparisonView', () => {
  describe('revision and title resolution', () => {
    test('compares valid images with fallback revisions', async () => {
      const { create, errors, posted, comparisons } = fixture(
        async () => true,
        async () => 'Index / HEAD'
      );
      const image = imagePng([255, 0, 0, 255]);
      const before = { isFile: false, path: 'image.png', getData: async () => image };
      const after = { isFile: false, path: 'image.png', getData: async () => image };
      const panes = {
        key: 'pair',
        before,
        after,
        getInitialTitle: () => 'image.png (Index / HEAD ↔ Index / HEAD)',
        getTitle: async () => 'image.png (Index / HEAD ↔ Index / HEAD)'
      };
      const view = create(panes) as { webviewReady: boolean; preparation: unknown; refresh(): Promise<void> };
      view.webviewReady = true;
      view.preparation = { prepare: async () => null };

      await view.refresh();

      const comparison = posted.find((message) => message.type === 'comparison');
      assert.ok(comparison, `The comparison must render: ${JSON.stringify({ posted, errors })}`);
      assert.equal(comparisons(), 1);
      assert.equal(comparison.data?.before.label, 'Index / HEAD · image.png');
      assert.equal(comparison.data?.after.label, 'Index / HEAD · image.png');
      assert.deepEqual(errors, []);
    });

    test('compares valid images when only the title lookup fails', async () => {
      const { create, errors, posted, comparisons } = fixture(
        async () => true,
        async () => 'Staged'
      );
      const image = imagePng([255, 0, 0, 255]);
      const before = { isFile: false, path: 'image.png', getData: async () => image };
      const after = { isFile: false, path: 'image.png', getData: async () => image };
      const panes = {
        key: 'pair',
        before,
        after,
        getInitialTitle: () => 'image.png (Index / HEAD ↔ Index / HEAD)',
        getTitle: async () => {
          throw new Error('Title unavailable');
        }
      };
      const view = create(panes) as { webviewReady: boolean; preparation: unknown; refresh(): Promise<void> };
      view.webviewReady = true;
      view.preparation = { prepare: async () => null };

      await view.refresh();

      const comparison = posted.find((message) => message.type === 'comparison');
      assert.ok(comparison, `The comparison must render: ${JSON.stringify({ posted, errors })}`);
      assert.equal(comparisons(), 1);
      assert.equal(comparison.data?.before.label, 'Staged · image.png');
      assert.equal(comparison.data?.after.label, 'Staged · image.png');
      assert.deepEqual(errors, []);
    });
  });

  describe('factory', () => {
    test('closes the native diff immediately and shows the initial pair title', () => {
      const closed: unknown[] = [];
      const { create, panes, panels } = fixture((tab, preserveFocus) => {
        assert.equal(preserveFocus, true);
        closed.push(tab);
        return new Promise<boolean>(() => {});
      });
      const originalTab = {};

      create(panes, originalTab);

      assert.deepEqual(closed, [originalTab]);
      assert.equal(panels[0].title, 'old.png ↔ new.png (2fa6cde ↔ 63c2e96)');
    });

    test('reuses the comparison and closes the new native diff', () => {
      const closed: unknown[] = [];
      const { create, panes, panels } = fixture(async (tab) => {
        closed.push(tab);
        return true;
      });
      const firstTab = {};
      const secondTab = {};
      const first = create(panes, firstTab);
      const second = create(panes, secondTab);

      assert.equal(second, first);
      assert.equal(panels.length, 1);
      assert.equal(panels[0].revealCount, 1);
      assert.deepEqual(closed, [firstTab, secondTab]);
    });

    test('does not close a tab for a comparison opened without a native diff', () => {
      const closed: unknown[] = [];
      const { create, panes } = fixture(async (tab) => {
        closed.push(tab);
        return true;
      });

      create(panes);
      assert.deepEqual(closed, []);
    });

    test('logs a failed close request', async () => {
      const { create, panes, messages } = fixture(async () => {
        throw new Error('Temporary error');
      });

      create(panes, {});
      await setImmediate();
      assert.deepEqual(messages, ['could not close the native diff tab: Error: Temporary error']);
    });
  });
});
