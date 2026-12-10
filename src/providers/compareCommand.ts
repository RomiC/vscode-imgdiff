import { commands, Uri, window } from 'vscode';
import type { Disposable, SourceControlResourceState } from 'vscode';
import { ImgDiffPairOrdered, ImgDiffResource } from '../lib';
import type { ImgDiffGit, ImgDiffOutput } from '../lib';
import { CreateComparisonViewFactory } from '../lib/comparisonView';

const COMPARE_COMMAND = 'imgdiff.compare';
const VSCODE_DIFF_COMMAND = 'vscode.diff';

interface GitResourceState extends SourceControlResourceState {
  readonly leftUri?: Uri;
  readonly rightUri?: Uri;
}

export class ImgDiffCompareCommandProvider implements Disposable {
  private readonly registerDisposable: Disposable;
  private readonly output: ImgDiffOutput;

  constructor(git: ImgDiffGit, createComparisonView: CreateComparisonViewFactory, output: ImgDiffOutput) {
    this.output = output.createOutputModule('compareCommand');
    this.registerDisposable = commands.registerCommand(COMPARE_COMMAND, async (state: GitResourceState | undefined) => {
      if (!state) {
        return;
      }

      const pair = this.getDiffPair(state);

      if (!pair) {
        this.output.appendLine('This change does not have supported image revisions to compare');
        void window.showErrorMessage('ImgDiff: This change does not have supported image revisions to compare');
        return;
      }

      const first = new ImgDiffResource(pair.before);
      const second = new ImgDiffResource(pair.after);

      if (!first.isImage || !second.isImage) {
        this.output.appendLine(`unsupported resources: ${first.path}, ${second.path}`);
        void window.showErrorMessage('ImgDiff: This change does not have supported image revisions to compare');
        return;
      }

      const orderedPanes = await new ImgDiffPairOrdered(
        {
          first,
          second,
          tab: undefined
        },
        git,
        output
      ).getOrdered();

      createComparisonView(orderedPanes);
    });
  }

  dispose() {
    this.registerDisposable.dispose();
  }

  private getDiffPair(state: GitResourceState): { before: Uri; after: Uri } | null {
    if (state.leftUri && state.rightUri) {
      return { before: state.leftUri, after: state.rightUri };
    }

    if (state.command?.command !== VSCODE_DIFF_COMMAND || !Array.isArray(state.command?.arguments)) {
      return null;
    }

    const [before, after] = state.command.arguments;

    if (!(before instanceof Uri) || !(after instanceof Uri)) {
      return null;
    }

    return {
      before,
      after
    };
  }
}
