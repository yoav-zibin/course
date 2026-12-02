const CAROUSEL_LOOKAHEAD = 160;

export class CatalogViewport {
  private top = 0;
  private height = 0;
  private listeners = new Set<() => void>();

  update(top: number, height: number) {
    if (top === this.top && height === this.height) return;
    this.top = top;
    this.height = height;
    for (const listener of this.listeners) listener();
  }

  resize(height: number) {
    this.update(this.top, height);
  }

  includes(y: number, height: number) {
    return this.height > 0 && y + height > this.top - CAROUSEL_LOOKAHEAD &&
      y < this.top + this.height + CAROUSEL_LOOKAHEAD;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
}
