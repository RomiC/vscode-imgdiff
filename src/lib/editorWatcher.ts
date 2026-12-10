import type { Disposable, Tab, WebviewPanel } from 'vscode';
import { TabInputTextDiff, window } from 'vscode';
import type { ImgDiffResource } from '.';

/**
 * One image editor panel and the diff tab that owns it.
 *
 * The panel and the tab do not reference each other, so the tab comes from the
 * current window state: the active tab in the panel column.
 */
export class ImgDiffEditorWatcher {
  static create(
    imageResource: ImgDiffResource,
    panel: WebviewPanel,
    onDelete: (editor: ImgDiffEditorWatcher) => void,
    onChange: () => void
  ): ImgDiffEditorWatcher | undefined {
    if (!imageResource.isImage) {
      return undefined;
    }

    return new ImgDiffEditorWatcher(imageResource, panel, onDelete, onChange);
  }

  parentTab: Tab | undefined;
  private listeners: Disposable[];

  private constructor(
    readonly imageResource: ImgDiffResource,
    readonly panel: WebviewPanel,
    private onDelete: (editor: ImgDiffEditorWatcher) => void,
    private onChange: () => void
  ) {
    this.listeners = [
      panel.onDidDispose(() => {
        this.dispose();
        this.onDelete(this);
      }),
      panel.onDidChangeViewState(() => {
        if (this.findParentTab()) {
          this.onChange();
        }
      })
    ];
    this.findParentTab();
  }

  findParentTab(): Tab | undefined {
    if (this.parentTab) {
      return this.parentTab;
    }

    if (!this.panel.visible) {
      return undefined;
    }

    const column = this.panel.viewColumn ?? window.tabGroups.activeTabGroup.viewColumn;
    const group = window.tabGroups.all.find((candidate) => candidate.viewColumn === column);

    this.parentTab = group?.tabs.find((tab) => {
      if (!tab.isActive) {
        return false;
      }

      if (tab.input === undefined) {
        return true;
      }

      return (
        tab.input instanceof TabInputTextDiff &&
        [tab.input.original, tab.input.modified].some((uri) => uri.toString() === this.imageResource.toString())
      );
    });

    return this.parentTab;
  }

  dispose() {
    this.listeners.forEach((listener) => listener.dispose());
  }
}
