import type { ComparisonState, LoadedComparison } from '../state/comparisonState';
import { element, setActive, type Component } from './dom';

export class SideBySide implements Component {
  private readonly root = element('side-by-side-layout');
  private readonly beforePane = element('before-pane');
  private readonly beforeImage = element<HTMLImageElement>('before-image');
  private readonly afterImage = element<HTMLImageElement>('after-image');
  private readonly beforeLabel = element('before-label');
  private readonly afterLabel = element('after-label');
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
    setActive(this.root, 'image-diff__layout--inactive', active);
  }

  private show(comparison: LoadedComparison): void {
    const { data, before, after, geometry } = comparison;

    this.beforePane.hidden = data.preview === true;
    this.beforeImage.src = data.before.src;
    this.afterImage.src = data.after.src;
    this.beforeImage.style.objectPosition = `${geometry.before.x}px ${geometry.before.y}px`;
    this.afterImage.style.objectPosition = `${geometry.after.x}px ${geometry.after.y}px`;
    this.beforeLabel.textContent = `Before · ${data.before.label} · ${before.naturalWidth} × ${before.naturalHeight}`;
    this.afterLabel.textContent = `${data.preview ? 'Image' : 'After'} · ${data.after.label} · ${after.naturalWidth} × ${after.naturalHeight}`;
    this.beforeLabel.title = this.beforeLabel.textContent;
    this.afterLabel.title = this.afterLabel.textContent;
  }
}
