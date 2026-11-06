import type { ComparisonState } from '../state/comparisonState';
import type { ViewState } from '../state/viewState';
import { Blend } from './blend';
import { element, setActive, type Component } from './dom';
import { PixelDiff } from './pixelDiff';
import { SideBySide } from './sideBySide';
import { Split } from './split';
import type { ViewerCommands } from './toolbar';
import { Viewport } from './viewport';

export class ImageLayout implements Component {
  private readonly root = element('viewer');
  private readonly combined = element('combined-pane');
  private readonly label = element('combined-label');
  private readonly stages = [...document.querySelectorAll<HTMLElement>('.image-diff__stage')];
  private readonly viewports = [...document.querySelectorAll<HTMLElement>('.image-diff__viewport')];
  private readonly side: SideBySide;
  private readonly blend: Blend;
  private readonly split: Split;
  private readonly pixelDiff: PixelDiff;
  private readonly inputs: Viewport[];
  private observer?: ResizeObserver;
  private unsubscribeView?: () => void;
  private unsubscribeComparison?: () => void;
  private visibleMode?: string;

  constructor(
    private readonly comparison: ComparisonState,
    private readonly view: ViewState,
    commands: ViewerCommands
  ) {
    this.side = new SideBySide(comparison);
    this.blend = new Blend(comparison, view);
    this.split = new Split(comparison, view);
    this.pixelDiff = new PixelDiff(comparison);
    this.inputs = this.viewports.map((viewport) => new Viewport(viewport, comparison, view, commands));
  }

  mount(): void {
    this.side.mount();
    this.blend.mount();
    this.split.mount();
    this.pixelDiff.mount();
    this.inputs.forEach((input) => input.mount());
    this.unsubscribeView = this.view.subscribe((next, previous) => {
      this.render();

      if (next.mode !== previous.mode && next.fitted) {
        this.fit();
      }
    });
    this.unsubscribeComparison = this.comparison.subscribe((next, previous) => {
      if (next.current && next.current !== previous.current) {
        this.label.textContent = `${next.current.data.before.label} → ${next.current.data.after.label}`;
        this.render();

        if (this.view.value.fitted) {
          this.fit();
        }
      }
    });
    this.render();
    this.observer = new ResizeObserver(() => {
      if (this.view.value.fitted) {
        this.fit();
      }

      this.render();
      this.split.render();
    });
    this.observer.observe(this.root);
  }

  unmount(): void {
    this.observer?.disconnect();
    this.unsubscribeView?.();
    this.unsubscribeComparison?.();
    this.inputs.forEach((input) => input.unmount());
    this.side.unmount();
    this.blend.unmount();
    this.split.unmount();
    this.pixelDiff.unmount();
  }

  fit(): void {
    const current = this.comparison.value.current;

    if (!current) {
      return;
    }

    const viewport = current.data.preview
      ? this.viewports[1]
      : this.view.value.mode === 'side-by-side'
        ? this.viewports[0]
        : this.viewports[2];

    this.view.setFit(viewport.clientWidth, viewport.clientHeight, current.geometry.width, current.geometry.height);
  }

  zoom(factor: number, x = 0, y = 0): void {
    if (this.comparison.value.current?.geometry.width) {
      this.view.setZoom(this.view.value.scale * factor, x, y);
    }
  }

  private render(): void {
    const { mode, scale, panX, panY } = this.view.value;
    const current = this.comparison.value.current;
    const preview = current?.data.preview === true;
    const visibleMode = preview ? 'preview' : mode;

    if (this.visibleMode !== visibleMode) {
      if (this.visibleMode !== undefined) {
        this.inputs.forEach((input) => input.cancelDrag());
      }

      this.visibleMode = visibleMode;

      const side = preview || mode === 'side-by-side';

      this.root.dataset.mode = visibleMode;
      this.root.classList.toggle('image-diff__viewer--preview', preview);
      this.side.setActive(side);
      setActive(this.combined, 'image-diff__layout--inactive', !side);
      this.blend.setActive(!preview && mode === 'blend');
      this.split.setActive(!preview && mode === 'split');
      this.pixelDiff.setActive(!preview && mode === 'pixel-diff');
    }

    const width = current?.geometry.width ?? 0;
    const height = current?.geometry.height ?? 0;

    for (const stage of this.stages) {
      stage.style.width = `${width}px`;
      stage.style.height = `${height}px`;
      stage.style.transform = `translate(${panX - (width * scale) / 2}px, ${panY - (height * scale) / 2}px) scale(${scale})`;
    }
  }
}
