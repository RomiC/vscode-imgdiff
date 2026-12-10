/* oxlint-disable eslint/no-await-in-loop -- CDP polling must wait between checks. */
import { strict as assert } from 'node:assert';
import type { Browser } from '@playwright/test';
import * as vscode from 'vscode';
import { comparisonFrame, connect, previewFrame, setMode } from './helpers/screenshot.ts';

const EXTENSION_ID = 'local-dev.vscode-imgdiff';

const modes = [
  { label: 'Side-by-side', value: 'side-by-side' },
  { label: 'Blend', value: 'blend' },
  { label: 'Split', value: 'split' },
  { label: 'Pixel-diff', value: 'pixel-diff' }
];

async function setDefaultMode(mode: string) {
  await vscode.workspace.getConfiguration('imgdiff').update('defaultMode', mode, vscode.ConfigurationTarget.Global);
}

suite('ImgDiff viewer', () => {
  let file: vscode.Uri;
  let browser: Browser | undefined;

  async function open() {
    const before = file.with({ scheme: 'git', query: JSON.stringify({ path: file.fsPath, ref: '~' }) });

    await vscode.commands.executeCommand('imgdiff.compare', {
      leftUri: before,
      rightUri: file,
      command: { command: 'vscode.diff', title: 'Compare with ImgDiff', arguments: [before, file] }
    });

    browser = await connect(browser);

    return comparisonFrame(browser);
  }

  suiteSetup(async () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    const workspace = vscode.workspace.workspaceFolders?.[0]?.uri;

    assert.ok(extension, 'The ImgDiff extension must load');
    assert.ok(workspace, 'The test workspace must be open');

    file = vscode.Uri.joinPath(workspace, 'assets/logo.png');
    await extension.activate();
  });

  teardown(async () => {
    await vscode.window.tabGroups.close(vscode.window.tabGroups.all.flatMap((group) => group.tabs));
  });

  suiteTeardown(async () => {
    await vscode.workspace
      .getConfiguration('imgdiff')
      .update('defaultMode', undefined, vscode.ConfigurationTarget.Global);
    await browser?.close();
  });

  for (const mode of modes) {
    test(`starts in the configured ${mode.value} mode`, async () => {
      await setDefaultMode(mode.value);

      const frame = await open();

      assert.equal(await frame.evaluate(() => document.getElementById('viewer')?.dataset.mode), mode.value);
    });
  }

  test('keeps one active mode and one pressed mode button', async () => {
    const frame = await open();

    for (const mode of modes) {
      await setMode(frame, mode.label, mode.value);

      const state = await frame.evaluate(() => ({
        active: document.querySelector('.image-diff__mode-button--active')?.textContent?.trim(),
        pressed: [...document.querySelectorAll('button[data-mode]')]
          .filter((button) => button.getAttribute('aria-pressed') === 'true')
          .map((button) => button.textContent?.trim())
      }));

      assert.equal(state.active, mode.label);
      assert.deepEqual(state.pressed, [mode.label]);
    }
  });

  test('keeps the zoom level when the mode changes', async () => {
    const frame = await open();

    await frame.locator('#zoom-in').click();
    await frame.locator('#zoom-in').click();

    const zoomed = await frame.locator('#actual-size').innerText();

    assert.notEqual(zoomed, '100%');

    await setMode(frame, 'Split', 'split');
    assert.equal(await frame.locator('#actual-size').innerText(), zoomed);
  });

  test('hides both originals in pixel-diff mode', async () => {
    const frame = await open();

    await setMode(frame, 'Pixel-diff', 'pixel-diff');

    const state = await frame.evaluate(() => ({
      inactiveLayouts: document.querySelectorAll('[class*="layout--inactive"]').length,
      diffVisible: !document.getElementById('diff-image')?.hasAttribute('hidden')
    }));

    assert.ok(state.inactiveLayouts >= 3, 'Every colour layout is inactive');
    assert.equal(state.diffVisible, true);
  });

  test('shows a single image preview for the imgdiff.image editor', async () => {
    await vscode.commands.executeCommand('vscode.openWith', file, 'imgdiff.image');

    browser = await connect(browser);

    const frame = await previewFrame(browser);

    const state = await frame.evaluate(() => ({
      status: document.getElementById('status')?.textContent ?? '',
      beforeHidden: document.getElementById('before-pane')?.hasAttribute('hidden') ?? false,
      modeSwitchHidden: document.querySelector('.image-diff__mode-switch')?.hasAttribute('hidden') ?? false
    }));

    assert.match(state.status, /Image preview/);
    assert.equal(state.beforeHidden, true, 'The preview hides the Before pane');
    assert.equal(state.modeSwitchHidden, true, 'The preview hides the mode switch');
  });
});
