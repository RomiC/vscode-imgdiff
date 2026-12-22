import { window } from 'vscode';
import type { Disposable, ExtensionContext } from 'vscode';
import { ImgDiffConfig, ImgDiffOutput, ImgDiffPreviewView, type ImgDiffEditorsPairing, type ImgDiffGit } from '../lib';

const IMAGE_EDITOR_VIEW_TYPE = 'imgdiff.image';

export class ImgDiffCustomEditorProvider implements Disposable {
  private registerDisposable: Disposable;

  constructor(
    context: ExtensionContext,
    config: ImgDiffConfig,
    output: ImgDiffOutput,
    pairing: ImgDiffEditorsPairing,
    git: ImgDiffGit
  ) {
    this.registerDisposable = window.registerCustomEditorProvider(
      IMAGE_EDITOR_VIEW_TYPE,
      {
        openCustomDocument(uri) {
          return { uri, dispose() {} };
        },
        resolveCustomEditor(document, webviewPanel, token) {
          if (token.isCancellationRequested) {
            return;
          }

          pairing.track(document.uri, webviewPanel);

          void new ImgDiffPreviewView(document.uri, webviewPanel, context, config, output, git).open();
        }
      },
      {
        supportsMultipleEditorsPerDocument: true
      }
    );
  }

  dispose() {
    this.registerDisposable.dispose();
  }
}
