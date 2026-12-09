// Schedule the whole catalog together so offscreen rows cannot each start a batch.
export interface CoverTask {
  key: string;
  visible: boolean;
  load: (signal: AbortSignal) => Promise<void>;
}

export class CoverQueue {
  private rows = new Map<string, () => CoverTask[]>();
  private active = new Set<string>();
  private finished = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private controller = new AbortController();

  row(id: string, plan: () => CoverTask[]) {
    if (this.controller.signal.aborted) this.controller = new AbortController();
    this.rows.set(id, plan);
    this.schedule();
    return () => { this.rows.delete(id); this.schedule(); };
  }

  schedule = () => {
    if (!this.timer && this.rows.size && !this.controller.signal.aborted) {
      this.timer = setTimeout(() => { this.timer = undefined; this.pump(); }, 16);
    }
  };

  private pump() {
    const jobs = Array.from(this.rows.values()).flatMap(plan => plan());
    const pending = jobs.filter(job => !this.finished.has(job.key));
    const foreground = pending.some(job => job.visible);
    const limit = foreground ? 6 : 2;
    for (const job of pending) {
      if (this.active.size >= limit) break;
      if (job.visible !== foreground || this.active.has(job.key)) continue;
      this.active.add(job.key);
      const signal = this.controller.signal;
      void job.load(signal).catch(() => {}).finally(() => {
        if (signal.aborted) return;
        this.active.delete(job.key);
        this.finished.add(job.key);
        this.schedule();
      });
    }
  }

  close() {
    clearTimeout(this.timer);
    this.controller.abort();
    this.rows.clear();
    this.active.clear();
    this.finished.clear();
    this.timer = undefined;
  }
}
