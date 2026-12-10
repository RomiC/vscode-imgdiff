/* oxlint-disable eslint/no-await-in-loop -- CDP polling and sequential mode captures must wait. */
import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import * as vscode from 'vscode';
import { captureStable, comparisonFrame, connect, expectScreenshot, setMode } from './helpers/screenshot.ts';

const EXTENSION_ID = 'local-dev.vscode-imgdiff';

const modes = [
  { label: 'Side-by-side', value: 'side-by-side' },
  { label: 'Blend', value: 'blend' },
  { label: 'Split', value: 'split' },
  { label: 'Pixel-diff', value: 'pixel-diff' }
];

suite('ImgDiff screenshots', () => {
  let root: string;
  let output: string;
  let browser: Browser | undefined;

  suiteSetup(async () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    const workspace = vscode.workspace.workspaceFolders?.[0]?.uri;

    assert.ok(extension, 'The ImgDiff extension must load');
    assert.ok(workspace, 'The test workspace must be open');

    root = extension.extensionPath;
    output = join(root, 'test-results/vscode');

    await mkdir(output, { recursive: true });
    await extension.activate();
  });

  suiteTeardown(async () => {
    await browser?.close();
  });

  teardown(async () => {
    await vscode.window.tabGroups.close(vscode.window.tabGroups.all.flatMap((group) => group.tabs));
  });

  test('captures every comparison mode', async () => {
    const workspace = vscode.workspace.workspaceFolders?.[0]?.uri;
    const file = vscode.Uri.joinPath(workspace!, 'assets/logo.png');
    const before = file.with({ scheme: 'git', query: JSON.stringify({ path: file.fsPath, ref: '~' }) });

    await vscode.commands.executeCommand('imgdiff.compare', {
      leftUri: before,
      rightUri: file,
      command: { command: 'vscode.diff', title: 'Compare with ImgDiff', arguments: [before, file] }
    });

    browser = await connect(browser);

    const frame = await comparisonFrame(browser);

    for (const mode of modes) {
      await setMode(frame, mode.label, mode.value);

      const actual = join(output, `mode-${mode.value}.png`);

      await captureStable(frame, actual);
      await expectScreenshot(root, actual, `mode-${mode.value}`);
    }
  });
});
