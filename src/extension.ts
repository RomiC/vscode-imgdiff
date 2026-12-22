import * as vscode from 'vscode';
import {
  ImgDiffComparisonView,
  ImgDiffConfig,
  ImgDiffGit,
  ImgDiffOutput,
  ImgDiffEditorsPairing,
  ImgDiffPairOrdered
} from './lib';
import { isTabOpen } from './lib/editorsPairing';
import { ImgDiffCustomEditorProvider } from './providers/customEditor';
import { ImgDiffCompareCommandProvider } from './providers/compareCommand';

export async function activate(context: vscode.ExtensionContext) {
  const output = new ImgDiffOutput(vscode.window.createOutputChannel('ImgDiff'));
  const config = new ImgDiffConfig();
  const git = await ImgDiffGit.activate(output);
  const diffPairing = new ImgDiffEditorsPairing(output.createOutputModule('pairing'));
  const customEditorProvider = new ImgDiffCustomEditorProvider(context, config, output, diffPairing, git);
  const createComparisonView = ImgDiffComparisonView.createFactory(context, config, output, git);
  const compareCommandProvider = new ImgDiffCompareCommandProvider(git, createComparisonView, output);

  diffPairing.onPairFound(async (pair) => {
    const ordered = await new ImgDiffPairOrdered(pair, git, output).getOrdered();

    // Git ordering is asynchronous; the user can close the diff before it resolves.
    if (pair.tab && !isTabOpen(pair.tab)) {
      diffPairing.release(pair.tab);
      return;
    }

    createComparisonView(ordered, pair.tab);
  });

  context.subscriptions.push(output, diffPairing, customEditorProvider, compareCommandProvider);
}
