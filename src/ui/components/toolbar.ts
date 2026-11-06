import { isMode } from '../../protocol';
import type { ViewState } from '../state/viewState';
import { element, type Component } from './dom';

export interface ViewerCommands {
  fit(): void;
  refresh(): void;
  zoom(factor: number, x?: number, y?: number): void;
}

export class Toolbar implements Component {
  private readonly modeSwitch = document.querySelector<HTMLElement>('.image-diff__mode-switch')!;
  private readonly buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-mode]')];
  private readonly blendControl = element('blend-control');
  private readonly blend = element<HTMLInputElement>('blend');
  private readonly actualSize = element('actual-size');
  private abort?: AbortController;
  private unsubscribe?: () => void;
  private preview = false;

  constructor(
    private readonly view: ViewState,
    private readonly commands: ViewerCommands
  ) {}

  mount(): void {
    this.abort = new AbortController();

    const signal = this.abort.signal;

    for (const button of this.buttons) {
      button.addEventListener(
        'click',
        () => {
          if (isMode(button.dataset.mode)) {
            this.view.setMode(button.dataset.mode);
          }
        },
        { signal }
      );
    }

    this.blend.addEventListener('input', () => this.view.setBlend(Number(this.blend.value)), { signal });
    element('zoom-in').addEventListener('click', () => this.commands.zoom(1.2), { signal });
    element('zoom-out').addEventListener('click', () => this.commands.zoom(1 / 1.2), { signal });
    this.actualSize.addEventListener('click', () => this.view.setActualSize(), { signal });
    element('fit').addEventListener('click', () => this.commands.fit(), { signal });
    element('refresh').addEventListener('click', () => this.commands.refresh(), { signal });
    this.unsubscribe = this.view.subscribe(() => this.render());
    this.render();
  }

  unmount(): void {
    this.abort?.abort();
    this.unsubscribe?.();
  }

  setPreview(preview: boolean): void {
    this.preview = preview;
    this.render();
  }

  private render(): void {
    const { mode, blend, scale } = this.view.value;

    this.modeSwitch.hidden = this.preview;
    this.blendControl.hidden = this.preview || mode !== 'blend';
    this.blend.value = String(blend);
    this.actualSize.textContent = `${Math.round(scale * 100)}%`;

    for (const button of this.buttons) {
      const active = button.dataset.mode === mode;

      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('image-diff__mode-button--active', active);
    }
  }
}
