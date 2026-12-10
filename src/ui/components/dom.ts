export function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function setActive(root: HTMLElement, modifier: string, active: boolean): void {
  root.classList.toggle(modifier, !active);
  root.inert = !active;
  root.setAttribute('aria-hidden', String(!active));
}

export interface Component {
  mount(): void;
  unmount(): void;
}
