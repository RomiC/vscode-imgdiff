import type { ComparisonState } from '../state/comparisonState';
import { clamp, type ViewState } from '../state/viewState';
import type { Component } from './dom';
import type { ViewerCommands } from './toolbar';

export class Viewport implements Component {
  private abort?: AbortController;
  private drag?: { id: number; x: number; y: number };

  constructor(
    private readonly element: HTMLElement,
    private readonly comparison: ComparisonState,
    private readonly view: ViewState,
    private readonly commands: ViewerCommands
  ) {}

  mount(): void {
    this.abort = new AbortController();

    const signal = this.abort.signal;

    this.element.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();

        const rect = this.element.getBoundingClientRect();
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);

        this.commands.zoom(
          Math.exp(-clamp(delta, -500, 500) * 0.002),
          event.clientX - rect.left - rect.width / 2,
          event.clientY - rect.top - rect.height / 2
        );
      },
      { passive: false, signal }
    );
    this.element.addEventListener(
      'pointerdown',
      (event) => {
        if (
          event.button !== 0 ||
          !this.comparison.value.current?.geometry.width ||
          (event.target as HTMLElement).closest('#split-handle')
        ) {
          return;
        }

        event.preventDefault();
        this.element.focus();
        this.element.setPointerCapture(event.pointerId);
        this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        this.element.classList.add('image-diff__viewport--dragging');
      },
      { signal }
    );
    this.element.addEventListener(
      'pointermove',
      (event) => {
        if (!this.drag || this.drag.id !== event.pointerId) {
          return;
        }

        this.view.setPan(
          this.view.value.panX + (event.clientX - this.drag.x),
          this.view.value.panY + (event.clientY - this.drag.y)
        );
        this.drag.x = event.clientX;
        this.drag.y = event.clientY;
      },
      { signal }
    );

    for (const name of ['lostpointercapture', 'pointercancel', 'pointerup']) {
      this.element.addEventListener(name, () => this.cancelDrag(), { signal });
    }

    this.element.addEventListener(
      'dblclick',
      (event) => {
        if (!(event.target as HTMLElement).closest('#split-handle')) {
          this.commands.fit();
        }
      },
      { signal }
    );
    this.element.addEventListener(
      'keydown',
      (event) => {
        if (event.target === document.getElementById('split-handle')) {
          return;
        }

        if (event.key === '+' || event.key === '=') {
          this.commands.zoom(1.2);
        } else if (event.key === '-') {
          this.commands.zoom(1 / 1.2);
        } else if (event.key === '0') {
          this.commands.fit();
        } else if (event.key.startsWith('Arrow')) {
          this.view.setPan(
            this.view.value.panX + (event.key === 'ArrowLeft' ? 30 : event.key === 'ArrowRight' ? -30 : 0),
            this.view.value.panY + (event.key === 'ArrowUp' ? 30 : event.key === 'ArrowDown' ? -30 : 0)
          );
        } else {
          return;
        }

        event.preventDefault();
      },
      { signal }
    );
  }

  cancelDrag(): void {
    const drag = this.drag;

    this.drag = undefined;

    if (drag && this.element.hasPointerCapture(drag.id)) {
      this.element.releasePointerCapture(drag.id);
    }

    this.element.classList.remove('image-diff__viewport--dragging');
  }

  unmount(): void {
    this.cancelDrag();
    this.abort?.abort();
  }
}
