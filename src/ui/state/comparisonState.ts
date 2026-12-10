import type { Comparison } from '../../protocol';
import type { ImageGeometry } from '../imageGeometry.ts';
import { BasicState } from './basicState.ts';

export interface LoadedComparison {
  data: Comparison;
  before: HTMLImageElement;
  after: HTMLImageElement;
  geometry: ImageGeometry;
}

export interface ComparisonSnapshot {
  current?: LoadedComparison;
  status: string;
}

export class ComparisonState extends BasicState<ComparisonSnapshot> {
  constructor() {
    super({ status: 'Loading images…' });
  }

  busy(): void {
    this.update({ status: 'Computing diff…' });
  }

  error(): void {
    this.update({
      status: this.value.current ? 'Update failed — showing previous comparison' : 'Comparison failed'
    });
  }

  setComparison(current: LoadedComparison): void {
    const data = current.data;
    const status = data.preview
      ? 'Image preview'
      : data.diffCount === 0
        ? 'No pixel differences'
        : `${data.diffCount.toLocaleString()} changed pixels · ${data.diffPercentage.toFixed(2)}%`;

    this.update({ current, status });
  }
}
