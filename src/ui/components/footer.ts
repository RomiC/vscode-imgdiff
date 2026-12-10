import type { ComparisonState } from '../state/comparisonState';
import { element, type Component } from './dom';

export class Footer implements Component {
  private readonly status = element('status');
  private unsubscribe?: () => void;

  constructor(private readonly comparison: ComparisonState) {}

  mount(): void {
    this.unsubscribe = this.comparison.subscribe((next) => {
      this.status.textContent = next.status;
    });
    this.status.textContent = this.comparison.value.status;
  }

  unmount(): void {
    this.unsubscribe?.();
  }
}
