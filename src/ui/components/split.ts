import type { ComparisonState, LoadedComparison } from '../state/comparisonState';
import type { ViewState } from '../state/viewState';
import { element, setActive, type Component } from './dom';

export class Split implements Component {
  private readonly root = element('split-layout');
  private readonly before = element<HTMLImageElement>('combined-before');
  private readonly after = element<HTMLImageElement>('combined-after');
  private readonly handle = element('split-handle');
  private readonly viewport = element('combined-pane').querySelector<HTMLElement>('.image-diff__viewport')!;
  private abort?: AbortController;
  private unsubscribeComparison?: () => void;
  private unsubscribeView?: () => void;
  private dragging = false;
  private pointerId?: number;

  constructor(
    private readonly comparison: ComparisonState,
    private readonly view: ViewState
  ) {}

  mount(): void {
    this.abort = new AbortController();

    const signal = this.abort.signal;

    this.handle.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || !this.comparison.value.current?.geometry.width) {
          return;
        }

        event.stopPropagation();
        event.preventDefault();
        this.handle.focus();
        this.handle.setPointerCapture(event.pointerId);
        this.dragging = true;
        this.pointerId = event.pointerId;
        this.handle.classList.add('image-diff__split-handle--active');
        document.body.classList.add('image-diff--resizing');
        this.setPosition(event.clientX);
      },
      { signal }
    );
    this.handle.addEventListener(
      'pointermove',
      (event) => {
        if (this.dragging) {
          this.setPosition(event.clientX);
        }
      },
      { signal }
    );

    for (const name of ['lostpointercapture', 'pointerup', 'pointercancel']) {
      this.handle.addEventListener(name, () => this.endDrag(), { signal });
    }

    this.handle.addEventListener(
      'keydown',
      (event) => {
        const step = event.shiftKey ? 10 : 1;

        if (event.key === 'ArrowLeft') {
          this.view.setSplit(this.view.value.split - step);
        } else if (event.key === 'ArrowRight') {
          this.view.setSplit(this.view.value.split + step);
        } else if (event.key === 'Home') {
          this.view.setSplit(0);
        } else if (event.key === 'End') {
          this.view.setSplit(100);
        } else {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
      },
      { signal }
    );
    this.unsubscribeView = this.view.subscribe(() => this.render());
    this.unsubscribeComparison = this.comparison.subscribe((next, previous) => {
      if (next.current && next.current !== previous.current) {
        this.show(next.current);
      }
    });

    if (this.comparison.value.current) {
      this.show(this.comparison.value.current);
    }

    this.render();
  }

  unmount(): void {
    this.endDrag();
    this.abort?.abort();
    this.unsubscribeView?.();
    this.unsubscribeComparison?.();
  }

  setActive(active: boolean): void {
    if (!active) {
      this.endDrag();
    }

    setActive(this.root, 'image-diff__mode-layout--inactive', active);
  }

  render(): void {
    const { split, scale, panX } = this.view.value;
    const width = this.comparison.value.current?.geometry.width ?? 0;

    this.before.style.clipPath = `inset(0 ${100 - split}% 0 0)`;
    this.after.style.clipPath = `inset(0 0 0 ${split}%)`;
    this.handle.style.left = `${this.viewport.clientWidth / 2 + panX + (split / 100 - 0.5) * width * scale}px`;
    this.handle.setAttribute('aria-valuenow', String(Math.round(split)));
  }

  private show(comparison: LoadedComparison): void {
    const { data, geometry } = comparison;

    this.before.src = data.before.src;
    this.after.src = data.after.src;
    this.before.style.objectPosition = `${geometry.before.x}px ${geometry.before.y}px`;
    this.after.style.objectPosition = `${geometry.after.x}px ${geometry.after.y}px`;
    this.render();
  }

  private setPosition(clientX: number): void {
    const width = this.comparison.value.current?.geometry.width ?? 0;

    if (!width) {
      return;
    }

    const { panX, scale } = this.view.value;
    const bounds = this.viewport.getBoundingClientRect();
    const left = bounds.left + bounds.width / 2 + panX - (width * scale) / 2;

    this.view.setSplit(((clientX - left) / (width * scale)) * 100);
  }

  private endDrag(): void {
    const pointerId = this.pointerId;

    this.pointerId = undefined;
    this.dragging = false;

    if (pointerId !== undefined && this.handle.hasPointerCapture(pointerId)) {
      this.handle.releasePointerCapture(pointerId);
    }

    this.handle.classList.remove('image-diff__split-handle--active');
    document.body.classList.remove('image-diff--resizing');
  }
}
