import { basename, dirname } from 'node:path';
import { workspace } from 'vscode';
import type { ImgDiffGit } from './git';
import type { ImgDiffResource } from './resource';

export class ImgDiffOrderedPanes {
  private cachedTitle?: Promise<string>;

  constructor(
    readonly before: ImgDiffResource,
    readonly after: ImgDiffResource,
    private readonly git: ImgDiffGit
  ) {}

  get key(): string {
    return JSON.stringify([this.before.toString(), this.after.toString()]);
  }

  getInitialTitle(): string {
    return this.formatTitle(this.git.getDisplayRef(this.before, null), this.git.getDisplayRef(this.after, null));
  }

  getTitle(): Promise<string> {
    if (!this.cachedTitle) {
      const title = this.createTitle();
      this.cachedTitle = title;
      void title.catch(() => {
        if (this.cachedTitle === title) {
          this.cachedTitle = undefined;
        }
      });
    }

    return this.cachedTitle;
  }

  invalidateTitle() {
    this.cachedTitle = undefined;
  }

  private async createTitle(): Promise<string> {
    const [beforeRef, afterRef] = await Promise.all([
      this.git.getTitleRef(this.before),
      this.git.getTitleRef(this.after)
    ]);

    return this.formatTitle(beforeRef, afterRef);
  }

  private formatTitle(beforeRef: string, afterRef: string): string {
    const beforePath = workspace.asRelativePath(this.before.path, false);
    const afterPath = workspace.asRelativePath(this.after.path, false);
    const beforeName = basename(beforePath);
    const afterName = basename(afterPath);
    let name = beforeName;

    if (beforePath !== afterPath) {
      name =
        dirname(beforePath) === dirname(afterPath) ? `${beforeName} ↔ ${afterName}` : `${beforePath} ↔ ${afterPath}`;
    }

    return `${name} (${beforeRef} ↔ ${afterRef})`;
  }
}
