import { workspace } from 'vscode';
import type { Uri } from 'vscode';

interface ResourceParams {
  path: string;
  ref: string;
}

/**
 * One side of an image diff. A `git:` URI carries the revision in its query;
 * a `file:` URI is the working tree.
 */
export class ImgDiffResource {
  readonly params?: ResourceParams;

  constructor(public readonly uri: Uri) {
    this.params = ImgDiffResource.parse(uri);
  }

  get scheme() {
    return this.uri.scheme;
  }

  get isGit() {
    return this.scheme === 'git';
  }

  get isFile() {
    return this.scheme === 'file';
  }

  get path() {
    return this.params?.path ?? this.uri.path;
  }

  /** OS path in one form for both schemes, so `git:` and `file:` sides can be compared. */
  get osPath() {
    return this.params?.path ?? this.uri.fsPath;
  }

  get ref() {
    return this.params?.ref;
  }

  get isImage() {
    return /\.(png|jpe?g|webp)$/i.test(this.path);
  }

  /** Reads this revision: the working file, or the blob that Git serves for the ref. */
  async getData(): Promise<Uint8Array> {
    return workspace.fs.readFile(this.uri);
  }

  private static parse(uri: Uri): ResourceParams | undefined {
    if (uri.scheme !== 'git') {
      return undefined;
    }

    try {
      const params: unknown = JSON.parse(uri.query);

      if (
        params !== null &&
        typeof params === 'object' &&
        'path' in params &&
        'ref' in params &&
        typeof params.path === 'string' &&
        typeof params.ref === 'string'
      ) {
        return { path: params.path, ref: params.ref };
      }
    } catch {
      // An unparseable query means no Git revision.
    }

    return undefined;
  }

  toString() {
    return this.uri.toString();
  }
}
