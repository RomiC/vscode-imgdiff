import { Uri } from 'vscode';
import type { Disposable, ExtensionContext, WebviewPanel } from 'vscode';
import { viewerHtml } from '../html';
import type { Comparison, HostToWebviewMessage, WebviewToHostMessage } from '../protocol';
import type { ImgDiffConfig } from './config';

/**
 * Shared panel plumbing for the views: HTML, asset roots, message channel and
 * disposal. Subclasses supply the data and react to webview messages.
 */
export abstract class ImgDiffView implements Disposable {
  private readonly disposables = new Set<Disposable>();
  private disposed = false;

  protected constructor(
    protected readonly panel: WebviewPanel,
    private readonly context: ExtensionContext,
    protected readonly config: ImgDiffConfig
  ) {}

  protected get isDisposed() {
    return this.disposed;
  }

  dispose() {
    this.disposed = true;

    for (const disposable of this.disposables) {
      disposable.dispose();
    }

    this.disposables.clear();
  }

  onDispose(disposable: Disposable) {
    this.disposables.add(disposable);

    return () => this.disposables.delete(disposable);
  }

  protected receive(_message: WebviewToHostMessage) {}

  protected init(title: string) {
    const root = Uri.joinPath(this.context.extensionUri, 'dist');
    const script = this.panel.webview.asWebviewUri(Uri.joinPath(root, 'ui', 'viewer.js')).toString();
    const style = this.panel.webview.asWebviewUri(Uri.joinPath(root, 'ui', 'viewer.css')).toString();

    this.panel.title = title;
    this.panel.webview.options = { enableScripts: true, localResourceRoots: [root] };
    this.panel.webview.html = viewerHtml(script, style, this.panel.webview.cspSource, this.config.defaultMode);

    this.disposables.add(this.panel.onDidDispose(() => this.dispose()));
    this.disposables.add(
      this.panel.webview.onDidReceiveMessage((message: WebviewToHostMessage) => this.receive(message))
    );
  }

  protected post(message: HostToWebviewMessage) {
    if (!this.disposed) {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- VS Code's API has no targetOrigin.
      void this.panel.webview.postMessage(message);
    }
  }

  protected update(comparison: Comparison) {
    this.post({ type: 'comparison', data: comparison });
  }
}
