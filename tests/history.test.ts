import { describe, expect, it } from 'vitest';

// History is internal implementation, so it is not part of the public surface —
// tested directly against its module.
import { createHistory } from '../src/editor/core/history';

interface Doc {
  n: number;
}

describe('History', () => {
  it('starts empty', () => {
    const h = createHistory<Doc>();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undo({ n: 0 })).toBeNull();
    expect(h.redo({ n: 0 })).toBeNull();
  });

  it('restores the exact prior state', () => {
    const h = createHistory<Doc>();
    h.push({ n: 1 });
    expect(h.undo({ n: 2 })).toEqual({ n: 1 });
  });

  it('redoes forward again', () => {
    const h = createHistory<Doc>();
    h.push({ n: 1 });
    const undone = h.undo({ n: 2 });
    expect(undone).toEqual({ n: 1 });
    expect(h.redo(undone as Doc)).toEqual({ n: 2 });
  });

  it('snapshots defensively so later mutation cannot corrupt history', () => {
    const h = createHistory<Doc>();
    const live: Doc = { n: 1 };
    h.push(live);
    live.n = 99;
    expect(h.undo({ n: 2 })).toEqual({ n: 1 });
  });

  it('clears the redo stack on a new push', () => {
    const h = createHistory<Doc>();
    h.push({ n: 1 });
    h.undo({ n: 2 });
    expect(h.canRedo).toBe(true);

    h.push({ n: 1 });
    expect(h.canRedo).toBe(false);
  });

  it('evicts the oldest entry past the limit', () => {
    const h = createHistory<Doc>({ limit: 3 });
    for (let i = 0; i < 10; i++) h.push({ n: i });
    expect(h.size.past).toBe(3);
    // Only the last three pushes survive: 7, 8, 9.
    expect(h.undo({ n: 10 })).toEqual({ n: 9 });
    expect(h.undo({ n: 9 })).toEqual({ n: 8 });
    expect(h.undo({ n: 8 })).toEqual({ n: 7 });
    expect(h.canUndo).toBe(false);
  });

  it('records a transaction as exactly one entry', () => {
    const h = createHistory<Doc>();
    h.transaction({ n: 0 }, 'batch', () => {
      h.push({ n: 1 });
      h.push({ n: 2 });
      h.push({ n: 3 });
    });

    expect(h.size.past).toBe(1);
    expect(h.undo({ n: 3 })).toEqual({ n: 0 });
  });

  it('joins nested transactions into the outermost one', () => {
    const h = createHistory<Doc>();
    h.transaction({ n: 0 }, 'outer', () => {
      h.transaction({ n: 1 }, 'inner', () => {
        h.push({ n: 2 });
      });
    });

    expect(h.size.past).toBe(1);
    expect(h.undo({ n: 5 })).toEqual({ n: 0 });
  });

  it('returns the transaction body result', () => {
    const h = createHistory<Doc>();
    expect(h.transaction({ n: 0 }, 'x', () => 'result')).toBe('result');
  });

  it('still closes the transaction when the body throws', () => {
    const h = createHistory<Doc>();
    expect(() =>
      h.transaction({ n: 0 }, 'boom', () => {
        throw new Error('boom');
      }),
    ).toThrow('boom');

    // The entry is recorded and the depth is reset, so the next push works.
    expect(h.size.past).toBe(1);
    h.push({ n: 1 });
    expect(h.size.past).toBe(2);
  });

  it('coalesces same-label pushes inside the window', () => {
    let now = 1000;
    const h = createHistory<Doc>({ coalesceMs: 500, now: () => now });

    h.push({ n: 1 }, 'typing');
    now += 100;
    h.push({ n: 2 }, 'typing');
    now += 100;
    h.push({ n: 3 }, 'typing');

    expect(h.size.past).toBe(1);
    // Undo returns to before the burst started, not to an intermediate state.
    expect(h.undo({ n: 4 })).toEqual({ n: 1 });
  });

  it('does not coalesce across different labels', () => {
    let now = 1000;
    const h = createHistory<Doc>({ coalesceMs: 500, now: () => now });

    h.push({ n: 1 }, 'typing');
    now += 10;
    h.push({ n: 2 }, 'move');

    expect(h.size.past).toBe(2);
  });

  it('does not coalesce once the window has elapsed', () => {
    let now = 1000;
    const h = createHistory<Doc>({ coalesceMs: 500, now: () => now });

    h.push({ n: 1 }, 'typing');
    now += 900;
    h.push({ n: 2 }, 'typing');

    expect(h.size.past).toBe(2);
  });

  it('discards an in-flight transaction on cancel', () => {
    const h = createHistory<Doc>();
    h.transaction({ n: 0 }, 'x', () => {
      h.cancelTransaction();
    });
    expect(h.size.past).toBe(0);
  });
});
