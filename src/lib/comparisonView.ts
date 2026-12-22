import { createHash } from 'node:crypto';
import { ViewColumn, window, workspace } from 'vscode';
import type { ExtensionContext, Tab } from 'vscode';
import type { Comparison, WebviewToHostMessage } from '../protocol';
import { ImagePreparation, pngDataUriBytes } from '../imagePreparation';
import type { ImgDiffConfig } from './config';
import { ImgDiffFileWatcher } from './fileWatcher';
import type { ImgDiffGit } from './git';
import { ImgDiffImage } from './image';
import type { ImgDiffOutput } from './output';
import type { ImgDiffOrderedPanes } from './orderedPanes';
import { ImgDiffView } from './view';

const REFRESH_DELAY = 2000;

export type CreateComparisonViewFactory = (
  orderedPanes: ImgDiffOrderedPanes,
  originalTab?: Tab
) => ImgDiffComparisonView;

/**
 * Displays an ordered pair of images with the mode switch. The view creates its
 * own panel, runs the comparison and replaces the native diff tab.
 */
export class ImgDiffComparisonView extends ImgDiffView {
  private readonly output: ImgDiffOutput;
  private readonly preparation: ImagePreparation;
  private panes?: ImgDiffOrderedPanes;
  private webviewReady = false;
  private running = false;
  private queued = false;
  private queuedForce = false;
  private lastError?: string;
  private lastComparisonKey?: string;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  static createFactory(
    context: ExtensionContext,
    config: ImgDiffConfig,
    output: ImgDiffOutput,
    git: ImgDiffGit
  ): CreateComparisonViewFactory {
    const views = new Map<string, ImgDiffComparisonView>();
    const factoryOutput = output.createOutputModule('comparisonView');

    return (orderedPanes: ImgDiffOrderedPanes, originalTab?: Tab) => {
      const key = orderedPanes.key;
      let view = views.get(key);

      if (view) {
        view.reveal();
      } else {
        view = new ImgDiffComparisonView(context, config, output, git);
        views.set(key, view);
        view.panel.onDidDispose(() => views.delete(key));
        view.open(orderedPanes);
      }

      if (originalTab) {
        void window.tabGroups.close(originalTab, true).then(undefined, (error: unknown) => {
          factoryOutput.appendLine(`could not close the native diff tab: ${String(error)}`);
        });
      }

      return view;
    };
  }

  private constructor(
    context: ExtensionContext,
    config: ImgDiffConfig,
    output: ImgDiffOutput,
    private readonly git: ImgDiffGit
  ) {
    super(window.createWebviewPanel('imgdiff.comparison', '', ViewColumn.Active), context, config);

    this.output = output.createOutputModule('comparisonView');
    this.preparation = new ImagePreparation((message) => this.post(message));
  }

  open(orderedPanes: ImgDiffOrderedPanes): void {
    this.panes = orderedPanes;
    this.init(orderedPanes.getInitialTitle());
    void this.updateTitle(orderedPanes);
    this.watchSources(orderedPanes);
    this.onDispose(
      this.panel.onDidChangeViewState((event) => {
        if (event.webviewPanel.visible) {
          this.webviewReady = true;
          void this.refresh();
        } else {
          this.webviewReady = false;
          this.preparation.cancel();
          this.clearRefreshTimer();
        }
      })
    );
  }

  private reveal() {
    this.panel.reveal(this.panel.viewColumn);
  }

  override dispose() {
    this.preparation.cancel();
    this.clearRefreshTimer();
    super.dispose();
  }

  protected override receive(message: WebviewToHostMessage) {
    if (message.type === 'ready') {
      this.clearRefreshTimer();
      this.preparation.cancel();
      this.webviewReady = true;
      void this.refresh(true);
    } else if (message.type === 'refresh') {
      this.clearRefreshTimer();
      void this.refresh(true);
    } else if (message.type === 'display-error' && typeof message.message === 'string') {
      this.reportError(`Cannot display image: ${message.message}`);
    } else {
      this.preparation.receive(message);
    }
  }

  private async refresh(force = false) {
    const panes = this.panes;

    if (!panes || this.isDisposed || !this.webviewReady) {
      return;
    }

    if (this.running) {
      this.queued = true;
      this.queuedForce ||= force;
      return;
    }

    this.running = true;

    try {
      const options = {
        threshold: this.config.threshold,
        antialiasing: this.config.antialiasing,
        diffColor: this.config.diffColor
      };
      void this.updateTitle(panes);
      const [before, after, beforeRef, afterRef] = await Promise.all([
        panes.before.getData(),
        panes.after.getData(),
        this.git.getTitleRef(panes.before),
        this.git.getTitleRef(panes.after)
      ]);
      const beforeLabel = `${beforeRef} · ${workspace.asRelativePath(panes.before.path, false)}`;
      const afterLabel = `${afterRef} · ${workspace.asRelativePath(panes.after.path, false)}`;
      const key = JSON.stringify([
        createHash('sha256').update(before).digest('hex'),
        createHash('sha256').update(after).digest('hex'),
        options,
        beforeLabel,
        afterLabel
      ]);

      if (this.isDisposed || !this.webviewReady) {
        return;
      }

      if (!force && !this.lastError && key === this.lastComparisonKey) {
        return;
      }

      this.post({ type: 'busy' });

      const images = { before: ImgDiffImage.toDataUri(before), after: ImgDiffImage.toDataUri(after) };
      const normalized = await this.preparation.prepare(images);
      const result = await ImgDiffImage.compare(
        normalized ? pngDataUriBytes(normalized.before) : before,
        normalized ? pngDataUriBytes(normalized.after) : after,
        options
      );
      const data: Comparison = {
        before: { label: beforeLabel, src: images.before },
        after: { label: afterLabel, src: images.after },
        ...result
      };

      if (this.isDisposed || !this.webviewReady) {
        return;
      }

      this.lastComparisonKey = key;
      this.lastError = undefined;
      this.update(data);

      if (normalized && !this.queued) {
        void window.showInformationMessage(
          'ImgDiff: The images have different sizes. ImgDiff compares the images on a centered transparent canvas.'
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      if (!this.isDisposed && this.webviewReady && !this.queued) {
        this.reportError(`Cannot compare images: ${message}`);
      }
    } finally {
      this.running = false;

      if (this.queued && !this.isDisposed) {
        const forceQueued = this.queuedForce;

        this.queued = false;
        this.queuedForce = false;
        void this.refresh(forceQueued);
      }
    }
  }

  private watchSources(panes: ImgDiffOrderedPanes) {
    for (const resource of [panes.before, panes.after]) {
      if (resource.isFile) {
        this.onDispose(new ImgDiffFileWatcher(resource.uri, () => this.scheduleRefresh()));
        continue;
      }

      const repository = this.git.getRepository(resource);

      if (repository) {
        this.onDispose(repository.state.onDidChange(() => this.scheduleRefresh()));
      }
    }

    this.onDispose(workspace.onDidChangeWorkspaceFolders(() => this.scheduleRefresh()));
    this.onDispose(
      workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('imgdiff')) {
          this.scheduleRefresh();
        }
      })
    );
  }

  private scheduleRefresh() {
    this.panes?.invalidateTitle();

    if (this.refreshTimer) {
      return;
    }

    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      if (this.panes) {
        void this.updateTitle(this.panes);
      }
      void this.refresh();
    }, REFRESH_DELAY);
  }

  private clearRefreshTimer() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
  }

  private reportError(message: string) {
    const panes = this.panes;

    this.output.appendLine(panes ? `${panes.before.uri} ↔ ${panes.after.uri}: ${message}` : message);
    this.post({ type: 'error', message });

    if (this.lastError !== message) {
      void window.showErrorMessage(`ImgDiff: ${message}`);
    }

    this.lastError = message;
  }

  private async updateTitle(panes: ImgDiffOrderedPanes) {
    const titlePromise = panes.getTitle();

    try {
      const title = await titlePromise;

      if (!this.isDisposed && titlePromise === panes.getTitle()) {
        this.panel.title = title;
      }
    } catch (error) {
      this.output.appendLine(`could not calculate the comparison title: ${String(error)}`);
    }
  }
}
