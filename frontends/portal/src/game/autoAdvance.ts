import type { AutoAdvance } from './types';

/* The host-owned timer behind a game's `auto_advance` offer.
 *
 * A game never gets a clock: it names one enabled local-only button and a
 * delay, and this controller decides whether a timer may exist at all. One
 * timer per renderer, at most 64 advances and 90 seconds of auto-play in one
 * sequence, and the sequence is keyed by the host's own state identity
 * (`context`: revision, move count, status, replay, acting seat) — never by
 * anything the game returns. Changing `key` or `event_id` every step, or
 * alternating offers with empty responses, therefore cannot reset the caps
 * within one state. Only a genuine state change (a new context) or a real
 * user interaction starts a fresh sequence; manual controls stay available
 * either way, including after a cap stops the timer.
 *
 * Clock and scheduler are injected so tests are deterministic and a harness
 * that never advances time simply never fires. */

export const AUTO_ADVANCE_MAX_STEPS = 64;
export const AUTO_ADVANCE_MAX_MS = 90_000;

export type AutoAdvanceDeps = {
  now: () => number;
  schedule: (run: () => void, delayMs: number) => unknown;
  cancel: (timer: unknown) => void;
  /** Tap the offered local-only button. The host revalidates the scene,
   * revision and context before dispatching, so a late timer is inert. */
  fire: (eventId: string, context: string) => void;
};

export type AutoAdvanceOffer = {
  /** Host state identity this offer belongs to. */
  context: string;
  /** False in replay, a walkthrough, under reduced motion, while busy or
   * when the rendered scene no longer offers the button. */
  eligible: boolean;
  /** Motion still playing from the response that made this offer. The
   * previous timer never survives motion starting; the new offer's delay
   * counts from when that motion ends, and the motion time still counts
   * against the 90-second sequence cap. */
  motionMs?: number;
};

type Pending = {
  key: string; eventId: string; context: string;
  timer: unknown; firesAt: number; generation: number;
};

export class AutoAdvanceController {
  private deps: AutoAdvanceDeps;
  private pending: Pending | null = null;
  private paused: {key: string; eventId: string; context: string; remainingMs: number; pausedAt: number} | null = null;
  private sequence: {context: string; advances: number; startedAt: number} | null = null;
  private generation = 0;
  private disposed = false;
  private suspended = false;

  constructor(deps: AutoAdvanceDeps) { this.deps = deps; }

  /** Whether a timer is currently armed (a paused one is not). */
  get armed(): boolean { return this.pending !== null; }
  /** Advances already fired in the current sequence. */
  get advances(): number { return this.sequence?.advances ?? 0; }

  /** Take the latest response's offer, or its absence. The same key and
   * event in the same state keep the running timer untouched, so an
   * identical redelivery does not restart the delay; anything else replaces
   * it, and no offer (or an ineligible one) cancels it. */
  offer(auto: AutoAdvance | undefined, {context, eligible, motionMs = 0}: AutoAdvanceOffer): void {
    if (this.disposed) return;
    if (this.sequence && this.sequence.context !== context) this.sequence = null;
    if (this.pending && this.pending.context !== context) this.cancelPending();
    if (this.paused && this.paused.context !== context) this.paused = null;
    if (!auto || !eligible) { this.cancelPending(); this.paused = null; return; }
    if (this.pending?.key === auto.key && this.pending.eventId === auto.event_id) return;
    if (this.paused?.key === auto.key && this.paused.eventId === auto.event_id) return;
    this.cancelPending();
    this.paused = null;
    const now = this.deps.now();
    this.sequence ??= {context, advances: 0, startedAt: now};
    const delay = Math.max(0, motionMs) + auto.delay_ms;
    if (this.sequence.advances >= AUTO_ADVANCE_MAX_STEPS) return;
    if (now + delay - this.sequence.startedAt > AUTO_ADVANCE_MAX_MS) return;
    // A state delivered to a background tab waits for the player instead of
    // playing a recap nobody is watching.
    if (this.suspended) this.paused = {key: auto.key, eventId: auto.event_id, context, remainingMs: delay, pausedAt: now};
    else this.arm(auto.key, auto.event_id, context, delay);
  }

  /** A real tap, drag, key or camera gesture: the player has taken over, so
   * the pending step dies first and the next offer starts a fresh sequence.
   * Skip and Back are ordinary local controls and need no special case. */
  userInteraction(): void {
    this.cancelPending();
    this.paused = null;
    this.sequence = null;
  }

  /** State, move count or revision moved on, motion or a submission started,
   * or reduced motion turned on. The sequence counters survive unless the
   * state itself changed, which `offer` sees through the new context. */
  interrupt(): void {
    this.cancelPending();
    this.paused = null;
  }

  /** The app or tab went to the background. Freeze the remaining delay
   * instead of letting a throttled timer fire late; nothing can burst on
   * return because there is only ever one timer and it resumes with the time
   * it had left. Background time does not eat the 90-second cap. */
  pause(): void {
    this.suspended = true;
    if (!this.pending) return;
    const now = this.deps.now();
    const {key, eventId, context, firesAt} = this.pending;
    this.cancelPending();
    this.paused = {key, eventId, context, remainingMs: Math.max(0, firesAt - now), pausedAt: now};
  }

  resume(): void {
    this.suspended = false;
    if (this.disposed || !this.paused) return;
    const {key, eventId, context, remainingMs, pausedAt} = this.paused;
    this.paused = null;
    if (this.sequence?.context === context) this.sequence.startedAt += this.deps.now() - pausedAt;
    this.arm(key, eventId, context, remainingMs);
  }

  dispose(): void {
    this.disposed = true;
    this.cancelPending();
    this.paused = null;
    this.sequence = null;
  }

  private arm(key: string, eventId: string, context: string, delayMs: number): void {
    const generation = ++this.generation;
    const timer = this.deps.schedule(() => {
      // A scheduler that delivers a cancelled callback anyway (a throttled
      // background tab, a race with unmount) must find nothing to fire.
      if (this.disposed || this.pending?.generation !== generation) return;
      this.pending = null;
      if (this.sequence?.context === context) this.sequence.advances++;
      this.deps.fire(eventId, context);
    }, delayMs);
    this.pending = {key, eventId, context, timer, firesAt: this.deps.now() + delayMs, generation};
  }

  private cancelPending(): void {
    if (!this.pending) return;
    this.deps.cancel(this.pending.timer);
    this.pending = null;
    this.generation++;
  }
}
