import { basename } from 'node:path';
import { window, workspace } from 'vscode';
import type { ExtensionContext, Uri, WebviewPanel } from 'vscode';
import type { WebviewToHostMessage } from '../protocol';
import type { ImgDiffConfig } from './config';
import type { ImgDiffGit } from './git';
import { ImgDiffImage } from './image';
import type { ImgDiffOutput } from './output';
import { ImgDiffResource } from './resource';
import { ImgDiffView } from './view';

/**
 * Displays one image in a panel that VS Code created, for example the panel of a
 * custom editor. The view never creates or closes the panel.
 */
export class ImgDiffPreviewView extends ImgDiffView {
  private readonly resource: ImgDiffResource;
  private readonly output: ImgDiffOutput;

  constructor(
    uri: Uri,
    panel: WebviewPanel,
    context: ExtensionContext,
    config: ImgDiffConfig,
    output: ImgDiffOutput,
    private readonly git: ImgDiffGit
  ) {
    super(panel, context, config);
    this.resource = new ImgDiffResource(uri);
    this.output = output.createOutputModule('previewView');
  }

  open() {
    this.init(this.getTitle(this.git.getDisplayRef(this.resource, null)));
    this.updateTitle(this.resource);
  }

  private async updateTitle(resource: ImgDiffResource) {
    try {
      const revision = await this.git.getTitleRef(resource);

      if (!this.isDisposed) {
        this.panel.title = this.getTitle(revision);
      }
    } catch (error: unknown) {
      this.output.appendLine(`could not calculate the preview title: ${String(error)}`);
    }
  }

  protected override receive(message: WebviewToHostMessage) {
    if (message?.type === 'ready' || message?.type === 'refresh') {
      void this.show();
    } else if (message?.type === 'display-error' && typeof message.message === 'string') {
      this.reportError(`Cannot display image: ${message.message}`);
    }
  }

  private async show() {
    try {
      const [data, revision] = await Promise.all([this.resource.getData(), this.git.getTitleRef(this.resource)]);
      const src = ImgDiffImage.toDataUri(data);
      const label = `${revision} · ${workspace.asRelativePath(this.resource.path, false)}`;

      this.update({
        preview: true,
        before: { label, src },
        after: { label, src },
        diff: null,
        diffCount: 0,
        diffPercentage: 0
      });
    } catch (error) {
      this.reportError(`Cannot open image: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private getTitle(revision: string): string {
    return `${basename(this.resource.path)} (${revision})`;
  }

  private reportError(message: string) {
    this.output.appendLine(`${this.resource.toString()}: ${message}`);
    this.post({ type: 'error', message });
    void window.showErrorMessage(`ImgDiff: ${message}`);
  }
}
