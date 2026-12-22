import { extensions } from 'vscode';
import type { API, GitExtension, Repository } from '../types/git';
import type { ImgDiffResource, ImgDiffOutput } from './';

export enum ComparisonKind {
  Staged = 'staged',
  WorkingTree = 'working-tree'
}

const WORKING_TREE_REFS = new Set<string>(['~', '', 'HEAD']);
const OBJECT_NAME_REGEX = /^[0-9a-f]{7,40}$/i;

/**
 * Access to the built-in Git extension. Create the instance with `activate()`,
 * which resolves after the extension exports become available.
 */
export class ImgDiffGit {
  private readonly api: API;

  static async activate(output: ImgDiffOutput): Promise<ImgDiffGit> {
    const git = extensions.getExtension<GitExtension>('vscode.git');
    const gitOutput = output.createOutputModule('git');

    if (!git) {
      gitOutput.appendLine('vscode.git extension is not found or disabled.');

      throw new Error('vscode.git extension is not found or disabled! ImgDiff requires it to proceed.');
    }

    try {
      return new ImgDiffGit(await git.activate(), gitOutput);
    } catch (err: unknown) {
      gitOutput.appendLine(`vscode.git activation failed: ${(err as Error).message}`);

      throw new Error('vscode.git extension activation failed!', {
        cause: err
      });
    }
  }

  private constructor(
    extension: GitExtension,
    private readonly output: ImgDiffOutput
  ) {
    this.api = extension.getAPI(1);
  }

  getComparisonKind(before: ImgDiffResource, after: ImgDiffResource): ComparisonKind | null {
    if (!before.params) {
      return null;
    }

    if (before.ref === 'HEAD' && after.ref === '') {
      return ComparisonKind.Staged;
    }

    if (after.isFile && before.ref !== undefined && WORKING_TREE_REFS.has(before.ref)) {
      return ComparisonKind.WorkingTree;
    }

    return null;
  }

  getRepository(resource: ImgDiffResource): Repository | null {
    return this.api.getRepository(resource.uri);
  }

  async getHeadHash(resource: ImgDiffResource): Promise<string | null> {
    try {
      const repository = this.getRepository(resource);

      if (!repository) {
        return null;
      }

      return (await repository.getCommit('HEAD')).hash ?? null;
    } catch (err: unknown) {
      this.output.appendLine(`failed to get HEAD hash for "${resource.path}": ${(err as Error).message}`);
      return null;
    }
  }

  async getTitleRef(resource: ImgDiffResource): Promise<string> {
    try {
      if (resource.ref === '~') {
        const repository = this.getRepository(resource);
        const staged = repository?.state.indexChanges.some((change) =>
          [change.uri, change.originalUri, change.renameUri].some((uri) => uri?.fsPath === resource.osPath)
        );

        return staged ? 'Staged' : 'HEAD';
      }

      const headHash = resource.ref && OBJECT_NAME_REGEX.test(resource.ref) ? await this.getHeadHash(resource) : null;

      return this.getDisplayRef(resource, headHash);
    } catch (error: unknown) {
      this.output.appendLine(`failed to resolve revision for "${resource.path}": ${String(error)}`);
      return this.getDisplayRef(resource, null);
    }
  }

  getDisplayRef(resource: ImgDiffResource, headHash: string | null): string {
    const { ref } = resource;

    if (ref === undefined) {
      return 'Working tree';
    }

    if (ref === '') {
      return 'Staged';
    }

    if (ref === '~') {
      return 'Index / HEAD';
    }

    if (headHash && ref.toLowerCase() === headHash.toLowerCase()) {
      return 'HEAD';
    }

    if (OBJECT_NAME_REGEX.test(ref)) {
      return ref.slice(0, 7);
    }

    return ref;
  }
}
