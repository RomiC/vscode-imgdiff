import type { HostToWebviewMessage, ViewerState, WebviewToHostMessage } from '../protocol';
import { ComparisonState } from './state/comparisonState';
import { Footer } from './components/footer';
import { ImageLayout } from './components/imageLayout';
import { Toolbar, type ViewerCommands } from './components/toolbar';
import { imageGeometry } from './imageGeometry';
import { loadImage, prepareImages } from './prepareImages';
import { ViewState } from './state/viewState';

declare function acquireVsCodeApi(): {
  postMessage(message: WebviewToHostMessage): void;
  getState(): Partial<ViewerState> | undefined;
  setState(state: ViewerState): void;
};

const vscode = acquireVsCodeApi();

function send(message: WebviewToHostMessage) {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- VS Code's API has no targetOrigin.
  vscode.postMessage(message);
}

const view = new ViewState(vscode.getState(), document.body.dataset.defaultMode, (state) => vscode.setState(state));
const comparison = new ComparisonState();
const commands: ViewerCommands = {
  fit: () => layout.fit(),
  refresh: () => send({ type: 'refresh' }),
  zoom: (factor, x, y) => layout.zoom(factor, x, y)
};
const toolbar = new Toolbar(view, commands);
const footer = new Footer(comparison);
const layout = new ImageLayout(comparison, view, commands);

toolbar.mount();
footer.mount();

const unsubscribePreview = comparison.subscribe((next, previous) => {
  if (next.current && next.current !== previous.current) {
    toolbar.setPreview(next.current.data.preview === true);
  }
});

layout.mount();

let generation = 0;
let disposed = false;

window.addEventListener('message', async (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;

  if (message.type === 'prepare') {
    try {
      const images = await prepareImages(message.images);

      if (!disposed) {
        send({ type: 'prepared', requestId: message.requestId, images });
      }
    } catch (cause) {
      if (!disposed) {
        send({
          type: 'preparation-error',
          requestId: message.requestId,
          message: cause instanceof Error ? cause.message : String(cause)
        });
      }
    }
  } else if (message.type === 'busy') {
    comparison.busy();
  } else if (message.type === 'error') {
    comparison.error();
  } else if (message.type === 'comparison') {
    const request = ++generation;

    try {
      const data = message.data;
      const [before, after] = await Promise.all([
        loadImage(data.before.src),
        loadImage(data.after.src),
        data.diff ? loadImage(data.diff) : Promise.resolve(undefined)
      ]);

      if (disposed || request !== generation) {
        return;
      }

      const geometry = imageGeometry(
        { width: before.naturalWidth, height: before.naturalHeight },
        { width: after.naturalWidth, height: after.naturalHeight }
      );

      comparison.setComparison({ data, before, after, geometry });
    } catch (cause) {
      if (disposed || request !== generation) {
        return;
      }

      send({ type: 'display-error', message: cause instanceof Error ? cause.message : String(cause) });
      comparison.error();
    }
  }
});
window.addEventListener(
  'pagehide',
  () => {
    disposed = true;
    unsubscribePreview();
    toolbar.unmount();
    footer.unmount();
    layout.unmount();
  },
  { once: true }
);
send({ type: 'ready' });
