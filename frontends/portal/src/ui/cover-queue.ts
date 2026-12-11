// Schedule the whole catalog together so offscreen rows cannot each start a batch.
export interface CoverTask {
  key: string;
  visible: boolean;
  load: (signal: AbortSignal) => Promise<'retry' | void>;
}

export class CoverQueue {
  private rows = new Map<string, () => CoverTask[]>();
  private active = new Set<string>();
  private finished = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private retryAt = new Map<string, number>();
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
    clearTimeout(this.retryTimer);
    const now = Date.now();
    let nextRetry = Infinity;
    const jobs = Array.from(this.rows.values()).flatMap(plan => plan());
    const pending = jobs.filter(job => {
      if (this.finished.has(job.key)) return false;
      const retryAt = this.retryAt.get(job.key);
      if (retryAt === undefined) return true;
      if (!job.visible) return false;
      if (retryAt <= now) return true;
      nextRetry = Math.min(nextRetry, retryAt);
      return false;
    });
    if (Number.isFinite(nextRetry)) this.retryTimer = setTimeout(this.schedule, nextRetry - now);
    const foreground = pending.some(job => job.visible);
    const limit = foreground ? 6 : 2;
    for (const job of pending) {
      if (this.active.size >= limit) break;
      if (job.visible !== foreground || this.active.has(job.key)) continue;
      this.active.add(job.key);
      const signal = this.controller.signal;
      void job.load(signal).catch(() => {}).then(result => {
        if (signal.aborted) return;
        this.active.delete(job.key);
        if (result === 'retry' && !this.retryAt.has(job.key)) {
          // Cool down outside the concurrency slots and retry only while visible.
          this.retryAt.set(job.key, Date.now() + 2500);
        } else {
          this.retryAt.delete(job.key);
          this.finished.add(job.key);
        }
        this.schedule();
      });
    }
  }

  close() {
    clearTimeout(this.timer);
    clearTimeout(this.retryTimer);
    this.controller.abort();
    this.rows.clear();
    this.active.clear();
    this.finished.clear();
    this.retryAt.clear();
    this.timer = undefined;
  }
}
