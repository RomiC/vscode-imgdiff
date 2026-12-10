import type { ComparisonState, LoadedComparison } from '../state/comparisonState';
import type { ViewState } from '../state/viewState';
import { element, setActive, type Component } from './dom';

export class Blend implements Component {
  private readonly root = element('blend-layout');
  private readonly canvas = element<HTMLCanvasElement>('blend-canvas');
  private active = false;
  private frame = 0;
  private unsubscribeComparison?: () => void;
  private unsubscribeView?: () => void;

  constructor(
    private readonly comparison: ComparisonState,
    private readonly view: ViewState
  ) {}

  mount(): void {
    this.unsubscribeComparison = this.comparison.subscribe((next, previous) => {
      if (next.current && next.current !== previous.current) {
        this.prepare(next.current);
      }
    });
    this.unsubscribeView = this.view.subscribe((next, previous) => {
      if (next.blend !== previous.blend && this.active) {
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(() => this.draw());
      }
    });

    if (this.comparison.value.current) {
      this.prepare(this.comparison.value.current);
    }
  }

  unmount(): void {
    cancelAnimationFrame(this.frame);
    this.unsubscribeComparison?.();
    this.unsubscribeView?.();
  }

  setActive(active: boolean): void {
    setActive(this.root, 'image-diff__mode-layout--inactive', active);

    if (active && !this.active) {
      this.active = true;
      this.draw();
    } else {
      this.active = active;
    }
  }

  private prepare(comparison: LoadedComparison): void {
    this.canvas.width = comparison.geometry.width;
    this.canvas.height = comparison.geometry.height;
    this.draw();
  }

  private draw(): void {
    const comparison = this.comparison.value.current;

    if (!comparison || comparison.data.preview || !this.active) {
      return;
    }

    const { before, after, geometry } = comparison;
    const context = this.canvas.getContext('2d')!;

    context.clearRect(0, 0, geometry.width, geometry.height);
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1 - this.view.value.blend / 100;
    context.drawImage(before, geometry.before.x, geometry.before.y);
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = this.view.value.blend / 100;
    context.drawImage(after, geometry.after.x, geometry.after.y);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }
}
