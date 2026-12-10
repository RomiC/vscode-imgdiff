import type { ComparisonState, LoadedComparison } from '../state/comparisonState';
import { element, setActive, type Component } from './dom';

export class PixelDiff implements Component {
  private readonly root = element('pixel-diff-layout');
  private readonly image = element<HTMLImageElement>('diff-image');
  private unsubscribe?: () => void;

  constructor(private readonly comparison: ComparisonState) {}

  mount(): void {
    this.unsubscribe = this.comparison.subscribe((next, previous) => {
      if (next.current && next.current !== previous.current) {
        this.show(next.current);
      }
    });

    if (this.comparison.value.current) {
      this.show(this.comparison.value.current);
    }
  }

  unmount(): void {
    this.unsubscribe?.();
  }

  setActive(active: boolean): void {
    setActive(this.root, 'image-diff__mode-layout--inactive', active);
  }

  private show(comparison: LoadedComparison): void {
    const diff = comparison.data.diff;

    this.image.hidden = !diff;

    if (diff) {
      this.image.src = diff;
    } else {
      this.image.removeAttribute('src');
    }
  }
}
