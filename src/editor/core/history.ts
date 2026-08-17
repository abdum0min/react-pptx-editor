/**
 * Generic snapshot history.
 *
 * The original kept `past: Presentation[]` / `future: Presentation[]` inside
 * the Zustand store, deep-cloned with `JSON.parse(JSON.stringify(...))` and
 * never capped — a 40-slide deck reached tens of megabytes after a hundred
 * edits. Three behavioural fixes come with the extraction:
 *
 *  - a size cap, so memory is bounded;
 *  - `transaction()`, so a gesture or a batch of mutations is one entry
 *    instead of none (the original's multi-drag snapshotted *after* mutating,
 *    which made the entry a no-op and undo appear broken);
 *  - `coalesceMs`, so a burst of same-label edits (typing) collapses.
 *
 * Snapshot rather than command-based: the document is small, snapshots are
 * trivially correct, and inverse-op bugs are the main source of undo defects.
 */

export interface HistoryOptions<T> {
  limit?: number;
  clone?: (value: T) => T;
  /** Merge consecutive pushes with the same label within this window (ms). */
  coalesceMs?: number;
  now?: () => number;
}

export interface HistoryEntry<T> {
  snapshot: T;
  label: string;
  time: number;
}

const defaultClone = <T,>(value: T): T =>
  typeof structuredClone === 'function'
    ? structuredClone(value)
    : (JSON.parse(JSON.stringify(value)) as T);

export class History<T> {
  private past: HistoryEntry<T>[] = [];
  private future: HistoryEntry<T>[] = [];
  private depth = 0;
  /** Snapshot captured when the outermost transaction opened. */
  private pending: HistoryEntry<T> | null = null;

  private readonly limit: number;
  private readonly clone: (value: T) => T;
  private readonly coalesceMs: number;
  private readonly now: () => number;

  constructor(options: HistoryOptions<T> = {}) {
    this.limit = options.limit ?? 100;
    this.clone = options.clone ?? defaultClone;
    this.coalesceMs = options.coalesceMs ?? 0;
    this.now = options.now ?? (() => Date.now());
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get size(): { past: number; future: number } {
    return { past: this.past.length, future: this.future.length };
  }

  /**
   * Record `current` as the state to return to. Call this *before* mutating.
   * Inside a transaction it is a no-op — the transaction already captured the
   * pre-state, so a batch produces exactly one entry.
   */
  push(current: T, label = 'edit'): void {
    if (this.depth > 0) return;

    const time = this.now();
    const last = this.past[this.past.length - 1];

    if (
      this.coalesceMs > 0 &&
      last !== undefined &&
      last.label === label &&
      time - last.time <= this.coalesceMs
    ) {
      // Keep the older snapshot (further back in time) but refresh the clock so
      // a continuous burst keeps collapsing.
      last.time = time;
      this.future = [];
      return;
    }

    this.past.push({ snapshot: this.clone(current), label, time });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  /**
   * Run `fn` as a single undoable step. `current` is the state *before* the
   * mutations. Nested transactions join the outermost one.
   */
  transaction<R>(current: T, label: string, fn: () => R): R {
    if (this.depth === 0) {
      this.pending = { snapshot: this.clone(current), label, time: this.now() };
    }
    this.depth++;
    try {
      return fn();
    } finally {
      this.depth--;
      if (this.depth === 0 && this.pending) {
        this.past.push(this.pending);
        if (this.past.length > this.limit) this.past.shift();
        this.future = [];
        this.pending = null;
      }
    }
  }

  /** Abandon the in-flight transaction without recording it. */
  cancelTransaction(): void {
    this.depth = 0;
    this.pending = null;
  }

  /** Returns the state to restore, or null when there is nothing to undo. */
  undo(current: T): T | null {
    const entry = this.past.pop();
    if (!entry) return null;
    this.future.unshift({ snapshot: this.clone(current), label: entry.label, time: this.now() });
    if (this.future.length > this.limit) this.future.pop();
    return entry.snapshot;
  }

  /** Returns the state to restore, or null when there is nothing to redo. */
  redo(current: T): T | null {
    const entry = this.future.shift();
    if (!entry) return null;
    this.past.push({ snapshot: this.clone(current), label: entry.label, time: this.now() });
    if (this.past.length > this.limit) this.past.shift();
    return entry.snapshot;
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.depth = 0;
    this.pending = null;
  }
}

export function createHistory<T>(options?: HistoryOptions<T>): History<T> {
  return new History<T>(options);
}
