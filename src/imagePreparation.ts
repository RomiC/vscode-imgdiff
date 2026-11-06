import type { HostToWebviewMessage, PreparedImages, WebviewToHostMessage } from './protocol';

export function pngDataUriBytes(src: string): Buffer {
  if (typeof src !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(src)) {
    throw new Error('The webview returned invalid normalized PNG data.');
  }

  return Buffer.from(src.slice(src.indexOf(',') + 1), 'base64');
}

export class ImagePreparation {
  private nextId = 0;
  private pending?: {
    requestId: number;
    resolve: (images: PreparedImages | null) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  };
  private readonly post: (message: HostToWebviewMessage) => void;
  private readonly timeout: number;

  constructor(post: (message: HostToWebviewMessage) => void, timeout = 30_000) {
    this.post = post;
    this.timeout = timeout;
  }

  prepare(images: PreparedImages): Promise<PreparedImages | null> {
    this.cancel();

    const requestId = ++this.nextId;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.cancel('Image preparation timed out.'), this.timeout);

      this.pending = { requestId, resolve, reject, timer };
      this.post({ type: 'prepare', requestId, images });
    });
  }

  receive(message: WebviewToHostMessage) {
    if (message.type !== 'prepared' && message.type !== 'preparation-error') {
      return;
    }

    const pending = this.pending;

    if (!pending || message.requestId !== pending.requestId) {
      return;
    }

    this.pending = undefined;
    clearTimeout(pending.timer);

    if (message.type === 'preparation-error') {
      pending.reject(new Error(message.message));
    } else {
      pending.resolve(message.images);
    }
  }

  cancel(reason = 'Image preparation was cancelled.') {
    if (!this.pending) {
      return;
    }

    clearTimeout(this.pending.timer);
    this.pending.reject(new Error(reason));
    this.pending = undefined;
  }
}
