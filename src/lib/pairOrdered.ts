import type { ImgDiffGit, ImgDiffPair, ImgDiffOutput, ImgDiffResource } from './';
import { ImgDiffOrderedPanes } from './orderedPanes';

export class ImgDiffPairOrdered {
  private ordered: Promise<ImgDiffOrderedPanes>;

  constructor(
    private readonly pair: ImgDiffPair,
    private readonly git: ImgDiffGit,
    private readonly output: ImgDiffOutput
  ) {
    this.ordered = this.settle();
  }

  private async settle(): Promise<ImgDiffOrderedPanes> {
    const { first, second } = this.pair;
    const orderedPair =
      this.orderGitImagePair(first, second) ??
      (await this.orderGitHistoryImagePair(first, second)) ??
      this.getDiscoveryOrderPair(first, second);

    this.output.appendLine(`order: "${orderedPair.before}" -> "${orderedPair.after}"`);

    return orderedPair;
  }

  private getDiscoveryOrderPair(first: ImgDiffResource, second: ImgDiffResource): ImgDiffOrderedPanes {
    this.output.appendLine(`no Git order for "${first.path}" and "${second.path}", keeping pane order`);

    return this.getOrderedPair(first, second);
  }

  getOrdered(): Promise<ImgDiffOrderedPanes> {
    return this.ordered;
  }

  private orderGitImagePair(first: ImgDiffResource, second: ImgDiffResource): ImgDiffOrderedPanes | null {
    if (this.git.getComparisonKind(first, second)) {
      return this.getOrderedPair(first, second);
    }

    if (this.git.getComparisonKind(second, first)) {
      return this.getOrderedPair(second, first);
    }

    if (first.isGit && second.isFile) {
      return this.getOrderedPair(first, second);
    }

    if (first.isFile && second.isGit) {
      return this.getOrderedPair(second, first);
    }

    return null;
  }

  private async orderGitHistoryImagePair(
    first: ImgDiffResource,
    second: ImgDiffResource
  ): Promise<ImgDiffOrderedPanes | null> {
    try {
      if (!first.ref || !second.ref || first.ref === '~' || second.ref === '~') {
        return null;
      }

      const firstRepo = this.git.getRepository(first);
      const secondRepo = this.git.getRepository(second);

      if (!firstRepo || !secondRepo) {
        this.output.appendLine(`no repository for "${first.path}" and "${second.path}"`);
        return null;
      }

      if (firstRepo.rootUri.toString() !== secondRepo.rootUri.toString()) {
        this.output.appendLine(`"${first.path}" and "${second.path}" are not in one repository`);
        return null;
      }

      const repo = firstRepo; // just a shortcut, to avoid confusion in code below

      const [
        { hash: firstCommitHash, parents: firstCommitParents },
        { hash: secondCommitHash, parents: secondCommitParents }
      ] = await Promise.all([repo.getCommit(first.ref), repo.getCommit(second.ref)]);

      if (firstCommitHash === secondCommitHash) {
        this.output.appendLine(`both sides of "${first.path}" point at ${firstCommitHash.slice(0, 7)}`);
        return null;
      }

      if (secondCommitParents.includes(firstCommitHash)) {
        return this.getOrderedPair(first, second);
      }

      if (firstCommitParents.includes(secondCommitHash)) {
        return this.getOrderedPair(second, first);
      }

      const base = await repo.getMergeBase(firstCommitHash, secondCommitHash);

      if (base === firstCommitHash) {
        return this.getOrderedPair(first, second);
      }

      if (base === secondCommitHash) {
        return this.getOrderedPair(second, first);
      }

      this.output.appendLine(`"${first.ref}" and "${second.ref}" of "${first.path}" have no Git order`);

      return null;
    } catch (err: unknown) {
      this.output.appendLine(`failed to order pair ("${first.ref}", "${second.ref}"): ${(err as Error).message}`);

      return null;
    }
  }

  private getOrderedPair(before: ImgDiffResource, after: ImgDiffResource): ImgDiffOrderedPanes {
    return new ImgDiffOrderedPanes(before, after, this.git);
  }

  static create(pair: ImgDiffPair, git: ImgDiffGit, output: ImgDiffOutput): ImgDiffPairOrdered {
    return new ImgDiffPairOrdered(pair, git, output.createOutputModule('pairOrdered'));
  }
}
