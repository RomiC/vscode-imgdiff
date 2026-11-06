import type { Disposable, Tab, Uri, WebviewPanel } from 'vscode';
import { window } from 'vscode';
import { ImgDiffEditorWatcher, ImgDiffResource } from '.';
import type { ImgDiffOutput } from '.';

/**
 * Two image revisions of one diff tab. The service cannot tell the diff sides
 * apart, so `first` and `second` are in discovery order only.
 */
export interface ImgDiffPair {
  first: ImgDiffResource;
  second: ImgDiffResource;
  tab?: Tab;
}

type ImgPairFoundCallback = (pair: ImgDiffPair) => void;

export function isTabOpen(tab: Tab) {
  return tab.isActive && window.tabGroups.all.some((group) => group.tabs.includes(tab));
}

/**
 * Creates a service to match pair of 2 image editors in a single tab.
 *
 * The diff tab has 2 panels (before and after), each has its own image editor.
 * But these panels (and therefore editors) knows nothing about each other
 * and their parent diff tab. The service aims to pair both panels
 * and obtain their parent tab
 */
export class ImgDiffEditorsPairing {
  private trackedEditors: Set<ImgDiffEditorWatcher>;
  private processedTabs: WeakSet<Tab>;
  private pairFoundHandlers: Set<ImgPairFoundCallback>;
  private tabsWatcher: Disposable;

  constructor(private readonly output: ImgDiffOutput) {
    this.trackedEditors = new Set<ImgDiffEditorWatcher>();
    this.processedTabs = new WeakSet();
    this.pairFoundHandlers = new Set();
    this.tabsWatcher = window.tabGroups.onDidChangeTabs(this.onTabsChange.bind(this));
  }

  track(uri: Uri, panel: WebviewPanel) {
    const imageResource = new ImgDiffResource(uri);
    const editor = ImgDiffEditorWatcher.create(
      imageResource,
      panel,
      this.deleteEditor.bind(this),
      this.checkPairs.bind(this)
    );

    if (!editor) {
      this.output.appendLine(`skip non-image resource "${imageResource.path}"`);
      return;
    }

    this.trackedEditors.add(editor);
    this.checkPairs();
  }

  /** Allows a tab to pair again, for example when the comparison was skipped. */
  release(tab: Tab) {
    this.processedTabs.delete(tab);
  }

  onPairFound(callback: ImgPairFoundCallback): () => void {
    this.pairFoundHandlers.add(callback);

    return () => {
      this.pairFoundHandlers.delete(callback);
    };
  }

  dispose() {
    for (const editor of this.trackedEditors) {
      editor.dispose();
    }

    this.trackedEditors.clear();
    this.pairFoundHandlers.clear();
    this.tabsWatcher.dispose();
  }

  private deleteEditor(editor: ImgDiffEditorWatcher) {
    this.trackedEditors.delete(editor);
  }

  private onTabsChange() {
    for (const editor of this.trackedEditors) {
      if (!editor.parentTab) {
        editor.findParentTab();
      }
    }

    this.checkPairs();
  }

  private checkPairs() {
    const tabs = new Map<Tab, Map<string, ImgDiffResource>>();

    for (const editor of this.trackedEditors) {
      const tab = editor.parentTab;

      if (!tab || this.processedTabs.has(tab)) {
        continue;
      }

      const resources = tabs.get(tab) ?? new Map<string, ImgDiffResource>();

      resources.set(editor.imageResource.toString(), editor.imageResource);
      tabs.set(tab, resources);
    }

    for (const [tab, resources] of tabs) {
      if (resources.size !== 2) {
        continue;
      }

      const [first, second] = [...resources.values()];

      if (!this.isComparableResources(first, second)) {
        continue;
      }

      this.processedTabs.add(tab);
      this.output.appendLine(`paired "${first.path}" and "${second.path}" in tab "${tab.label}"`);

      for (const handler of this.pairFoundHandlers) {
        handler({ first, second, tab });
      }
    }
  }

  private isComparableResources(resource1: ImgDiffResource, resource2: ImgDiffResource): boolean {
    if (!resource1.isGit && !resource2.isGit) {
      return false;
    }

    if (resource1.osPath === resource2.osPath) {
      return true;
    }

    // A staged rename compares the committed path with the renamed index path.
    const renamePair =
      resource1.isGit &&
      resource2.isGit &&
      ((resource1.ref === 'HEAD' && resource2.ref === '') || (resource2.ref === 'HEAD' && resource1.ref === ''));

    return renamePair;
  }
}
