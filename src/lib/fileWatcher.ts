import { dirname } from 'node:path';
import { RelativePattern, workspace } from 'vscode';
import type { Disposable, Uri } from 'vscode';

/**
 * Watches one file: change, create and delete events call the callback when the
 * event URI matches the watched file. Disposing stops the watcher and listeners.
 */
export class ImgDiffFileWatcher implements Disposable {
  private readonly disposables: Disposable[];

  constructor(
    private readonly file: Uri,
    private readonly callback: (file: Uri) => void
  ) {
    const watcher = workspace.createFileSystemWatcher(new RelativePattern(dirname(file.fsPath), '*'));

    this.disposables = [
      watcher,
      watcher.onDidChange((changed) => this.onChange(changed)),
      watcher.onDidCreate((created) => this.onChange(created)),
      watcher.onDidDelete((deleted) => this.onChange(deleted))
    ];
  }

  dispose() {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }

    this.disposables.length = 0;
  }

  private onChange(changed: Uri) {
    if (changed.toString() === this.file.toString()) {
      this.callback(changed);
    }
  }
}
