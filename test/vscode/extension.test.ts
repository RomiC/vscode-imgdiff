/* oxlint-disable eslint/no-await-in-loop -- Editor state polling must wait between checks. */
import { strict } from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as vscode from 'vscode';
import { extensionUnderTest } from './helpers/extension.ts';

function tabs() {
  return vscode.window.tabGroups.all.flatMap((group) => group.tabs);
}

function comparisonTabs() {
  return tabs().filter(
    (tab) => tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith('imgdiff.comparison')
  );
}

async function waitFor(predicate: () => boolean, timeout = 20000) {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('Timed out waiting for the expected editor state');
}

async function closeTabs() {
  await vscode.window.tabGroups.close(tabs());
}

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** The workbench can resolve editor associations a moment after the setting changes. */
async function openDiff(open: () => Thenable<unknown>, ready: () => boolean) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await open();

    try {
      await waitFor(ready, 8000);

      return;
    } catch {
      await closeTabs();
      await delay(300);
    }
  }

  await open();
  await waitFor(ready);
}

suite('ImgDiff extension', () => {
  let file: vscode.Uri;
  let other: vscode.Uri;

  function gitUri(ref: string) {
    return file.with({ scheme: 'git', query: JSON.stringify({ path: file.fsPath, ref }) });
  }

  suiteSetup(async () => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri;

    strict.ok(root, 'The test workspace must be open');

    file = vscode.Uri.joinPath(root, 'assets/logo.png');
    other = vscode.Uri.joinPath(root, 'assets/other.png');
    await extensionUnderTest().activate();
    await vscode.extensions.getExtension('vscode.git')?.activate();

    // Wait until the Git file system provider serves the committed revision, so the diff is not resolved natively.
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        await vscode.workspace.fs.stat(gitUri('~'));

        return;
      } catch {
        await delay(100);
      }
    }

    throw new Error('The Git file system provider did not become ready');
  });

  teardown(async () => {
    await closeTabs();
  });

  test('registers the ImgDiff command', async () => {
    const commands = await vscode.commands.getCommands(true);

    strict.ok(commands.includes('imgdiff.compare'));
  });

  test('opens one comparison from an SCM resource pair', async () => {
    const before = gitUri('~');

    await vscode.commands.executeCommand('imgdiff.compare', {
      leftUri: before,
      rightUri: file,
      command: { command: 'vscode.diff', title: 'Compare with ImgDiff', arguments: [before, file] }
    });

    await waitFor(() => comparisonTabs().length === 1 && tabs().length === 1);
    strict.equal(tabs().length, 1, 'The comparison replaces every other tab');
    await waitFor(() => comparisonTabs()[0].label === 'logo.png (HEAD ↔ Working tree)');
  });

  test('keeps a two-file diff as two previews without a comparison', async () => {
    await openDiff(
      () => vscode.commands.executeCommand('vscode.diff', file, other, 'Two-file diff'),
      () => tabs().length === 1 && tabs()[0].input === undefined
    );
    await delay(1500);

    strict.equal(comparisonTabs().length, 0, 'A two-file diff must not become a comparison');
    strict.equal(tabs().length, 1, 'The diff tab stays open');
    strict.equal(tabs()[0].input, undefined, 'Both panes stay custom editors, so the diff exposes no text input');
  });

  test('converts a one-file diff through the diff editor association', async () => {
    await openDiff(
      () => vscode.commands.executeCommand('vscode.diff', gitUri('~'), file, 'Working-tree diff'),
      () => comparisonTabs().length === 1 && tabs().length === 1
    );

    strict.equal(tabs().length, 1, 'The native diff closes after the comparison opens');
  });

  test('titles staged and unstaged comparisons from their actual revisions', async () => {
    const root = vscode.workspace.workspaceFolders![0].uri.fsPath;
    const git = vscode.extensions.getExtension('vscode.git')!.exports.getAPI(1);
    const repository = git.getRepository(file);

    strict.ok(repository, 'The Git repository must be open');
    execFileSync('git', ['add', 'assets/logo.png'], { cwd: root });

    try {
      await waitFor(() => repository.state.indexChanges.length > 0);
      await vscode.commands.executeCommand('imgdiff.compare', { leftUri: gitUri('HEAD'), rightUri: gitUri('') });
      await waitFor(() => comparisonTabs().length === 1 && comparisonTabs()[0].label === 'logo.png (HEAD ↔ Staged)');
      await closeTabs();

      await vscode.commands.executeCommand('imgdiff.compare', { leftUri: gitUri('~'), rightUri: file });
      await waitFor(
        () => comparisonTabs().length === 1 && comparisonTabs()[0].label === 'logo.png (Staged ↔ Working tree)'
      );
    } finally {
      execFileSync('git', ['reset', 'HEAD', '--', 'assets/logo.png'], { cwd: root });
    }
  });

  test('reuses concurrent SCM command comparisons', async () => {
    const state = { leftUri: gitUri('~'), rightUri: file };

    await Promise.all([
      vscode.commands.executeCommand('imgdiff.compare', state),
      vscode.commands.executeCommand('imgdiff.compare', state)
    ]);
    await waitFor(() => comparisonTabs().length === 1);
    await delay(500);
    strict.equal(comparisonTabs().length, 1);
  });

  test('reuses a commit comparison and opens it again after it closes', async () => {
    const root = vscode.workspace.workspaceFolders![0].uri.fsPath;

    execFileSync('git', ['add', 'assets/logo.png'], { cwd: root });
    execFileSync('git', ['commit', '-m', 'Change image'], { cwd: root });
    const before = execFileSync('git', ['rev-parse', 'HEAD~1'], { cwd: root, encoding: 'utf8' }).trim();
    const after = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    execFileSync('git', ['commit', '--allow-empty', '-m', 'Advance HEAD'], { cwd: root });

    try {
      const open = () => vscode.commands.executeCommand('vscode.diff', gitUri(before), gitUri(after), 'Commit diff');

      await openDiff(open, () => comparisonTabs().length === 1 && tabs().length === 1);
      const original = comparisonTabs()[0];
      strict.equal(original.label, `logo.png (${before.slice(0, 7)} ↔ ${after.slice(0, 7)})`);
      await vscode.commands.executeCommand('vscode.open', gitUri(before), { preview: false });
      const otherRevision = other.with({ scheme: 'git', query: JSON.stringify({ path: other.fsPath, ref: before }) });
      await vscode.commands.executeCommand('vscode.open', otherRevision, { preview: false });
      await open();
      await waitFor(() => comparisonTabs().length === 1 && original.isActive && tabs().length === 3);
      strict.equal(comparisonTabs()[0], original);

      await openDiff(
        () => vscode.commands.executeCommand('vscode.diff', gitUri(before), file, 'Working-tree diff'),
        () => comparisonTabs().length === 2
      );
      strict.equal(comparisonTabs().length, 2, 'Different resource pairs have separate panels');

      await vscode.window.tabGroups.close(original);
      await open();
      await waitFor(() => comparisonTabs().length === 2 && !tabs().includes(original));
      strict.ok(!comparisonTabs().includes(original), 'A closed comparison is created again');
    } finally {
      execFileSync('git', ['reset', '--mixed', 'HEAD~2'], { cwd: root });
    }
  });

  test('shows a revision in a single-image preview tab title', async () => {
    await vscode.commands.executeCommand('vscode.openWith', file, 'imgdiff.image');
    await waitFor(() => tabs().some((tab) => tab.label === 'logo.png (Working tree)'));
    await closeTabs();

    await vscode.commands.executeCommand('vscode.openWith', gitUri('HEAD'), 'imgdiff.image');
    await waitFor(() => tabs().some((tab) => tab.label === 'logo.png (HEAD)'));
  });

  test('keeps a single image native even with a diff association', async () => {
    await vscode.commands.executeCommand('vscode.open', file);
    await new Promise((resolve) => setTimeout(resolve, 2000));

    strict.equal(comparisonTabs().length, 0, 'A single image must not open a comparison');
  });
});
