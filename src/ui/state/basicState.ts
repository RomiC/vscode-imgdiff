type Listener<T> = (state: Readonly<T>, previous: Readonly<T>) => void;

export class BasicState<T extends object> {
  private current: T;
  private readonly listeners = new Set<Listener<T>>();

  constructor(initial: T) {
    this.current = initial;
  }

  get value(): Readonly<T> {
    return this.current;
  }

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected update(patch: Partial<T>): void {
    const previous = this.current;
    const next = { ...previous, ...patch };

    if ((Object.keys(patch) as (keyof T)[]).every((key) => next[key] === previous[key])) {
      return;
    }

    this.current = next;

    for (const listener of this.listeners) {
      listener(next, previous);
    }
  }
}
