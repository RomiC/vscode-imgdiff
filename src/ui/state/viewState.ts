import { defaultMode, isMode, type Mode, type ViewerState } from '../../protocol.ts';
import { BasicState } from './basicState.ts';

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const number = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export class ViewState extends BasicState<ViewerState> {
  constructor(saved: Partial<ViewerState> | undefined, configuredMode: unknown, persist: (state: ViewerState) => void) {
    super({
      mode: isMode(saved?.mode) ? saved.mode : isMode(configuredMode) ? configuredMode : defaultMode,
      blend: clamp(number(saved?.blend, 50), 0, 100),
      split: clamp(number(saved?.split, 50), 0, 100),
      scale: clamp(number(saved?.scale, 1), 0.01, 32),
      panX: number(saved?.panX, 0),
      panY: number(saved?.panY, 0),
      fitted: saved?.fitted !== false
    });
    persist({ ...this.value });
    this.subscribe((state) => persist({ ...state }));
  }

  setMode(mode: Mode): void {
    this.update({ mode });
  }

  setBlend(value: number): void {
    this.update({ blend: clamp(value, 0, 100) });
  }

  setSplit(value: number): void {
    this.update({ split: clamp(value, 0, 100) });
  }

  setZoom(value: number, x = 0, y = 0): void {
    const scale = clamp(value, 0.01, 32);
    const ratio = scale / this.value.scale;

    this.update({
      scale,
      panX: x - (x - this.value.panX) * ratio,
      panY: y - (y - this.value.panY) * ratio,
      fitted: false
    });
  }

  setPan(x: number, y: number): void {
    this.update({ panX: x, panY: y, fitted: false });
  }

  setActualSize(): void {
    this.update({ scale: 1, panX: 0, panY: 0, fitted: false });
  }

  setFit(viewportWidth: number, viewportHeight: number, width: number, height: number): void {
    if (!width || !height || !viewportWidth || !viewportHeight) {
      return;
    }

    this.update({
      scale: clamp(Math.min((viewportWidth - 40) / width, (viewportHeight - 40) / height, 1), 0.01, 32),
      panX: 0,
      panY: 0,
      fitted: true
    });
  }
}
