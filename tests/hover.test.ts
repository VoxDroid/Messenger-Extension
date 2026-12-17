// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cardPosition, hoverEnter, hoverLeave } from '../src/entrypoints/content/hover';
import { ui } from '../src/entrypoints/content/state.svelte';

let now = 10_000;

beforeEach(() => {
  vi.useFakeTimers();
  now += 5000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  hoverLeave();
  ui.picker = null;
  now += 5000;
});

afterEach(() => {
  hoverLeave();
  document.documentElement.style.direction = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('hover', () => {
  it('waits 450ms before showing the hover card, swaps immediately when open, and lingers briefly after close', () => {
    const first = { threadId: '1', name: 'Alice', text: 'Hi', time: '1m', unread: true, x: 100, y: 50 };
    const second = { threadId: '2', name: 'Bob', text: 'Hey', time: '2m', unread: false, x: 100, y: 120 };

    hoverEnter('1', () => first);
    expect(ui.hover).toBeNull();

    // Re-entering same thread while timer is pending is a no-op
    hoverEnter('1', () => first);
    vi.advanceTimersByTime(449);
    expect(ui.hover).toBeNull();

    vi.advanceTimersByTime(1);
    expect(ui.hover).toEqual(first);

    // Already open: entering another chat swaps immediately
    hoverEnter('2', () => second);
    expect(ui.hover).toEqual(second);

    // Leaving hides card and records hiddenAt; re-entering within LINGER (250ms) opens immediately
    hoverLeave();
    expect(ui.hover).toBeNull();
    now += 100;
    hoverEnter('1', () => first);
    expect(ui.hover).toEqual(first);

    // Picker open suppresses showing immediately
    hoverLeave();
    ui.picker = { threadId: '1', x: 0, y: 0 };
    hoverEnter('2', () => second);
    expect(ui.hover).toBeNull();
  });

  it('cancels pending hover when picker opens before delay or show returns null', () => {
    const read = vi.fn(() => ({ threadId: '1', name: 'A', text: 'B', time: '', unread: false, x: 0, y: 0 }));
    hoverEnter('1', read);
    ui.picker = { threadId: '1', x: 10, y: 10 };
    vi.advanceTimersByTime(450);
    expect(read).not.toHaveBeenCalled();
    expect(ui.hover).toBeNull();

    // After picker closes, the same id can be hovered again because key was reset
    ui.picker = null;
    hoverEnter('1', () => null);
    vi.advanceTimersByTime(450);
    expect(ui.hover).toBeNull();

    // And a subsequent hover on the same id works because key was reset on null return
    hoverEnter('1', read);
    vi.advanceTimersByTime(450);
    expect(read).toHaveBeenCalledTimes(1);
    expect(ui.hover?.threadId).toBe('1');
  });

  it('cancels pending hover when leaving before the delay', () => {
    const read = vi.fn(() => ({ threadId: '1', name: 'A', text: 'B', time: '', unread: false, x: 0, y: 0 }));
    hoverEnter('1', read);
    hoverLeave();
    vi.advanceTimersByTime(500);
    expect(read).not.toHaveBeenCalled();
    expect(ui.hover).toBeNull();
  });

  it('computes cardPosition beside the list in LTR and RTL layouts', () => {
    const row = new DOMRect(0, 100, 300, 72);
    const list = new DOMRect(0, 0, 300, 600);
    expect(cardPosition(row, list)).toEqual({ x: 308, y: 100 });

    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
    expect(cardPosition(row, new DOMRect(500, 0, 300, 600))).toEqual({ x: 172, y: 100 });
    expect(cardPosition(row, new DOMRect(100, 0, 300, 600))).toEqual({ x: 8, y: 100 });
  });

  it('refreshes live card content immediately when re-entering the already-open thread', () => {
    let text = 'First';
    const read = vi.fn(() => ({ threadId: '1', name: 'A', text, time: '1m', unread: false, x: 10, y: 20 }));
    hoverEnter('1', read);
    vi.advanceTimersByTime(450);
    expect(ui.hover?.text).toBe('First');

    text = 'Updated';
    hoverEnter('1', read);
    expect(ui.hover?.text).toBe('Updated');

    hoverEnter('1', () => null);
    expect(ui.hover).toBeNull();
  });
});
