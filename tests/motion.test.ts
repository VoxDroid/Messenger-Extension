// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ms, reducedMotion, smooth, spring } from '../src/lib/motion';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('motion', () => {
  it('computes spring and smooth easing curves across [0, 1]', () => {
    expect(spring(0)).toBe(0);
    expect(spring(1)).toBe(1);
    expect(spring(0.25)).toBeGreaterThan(0);
    expect(spring(0.5)).toBeGreaterThan(0.5);

    expect(smooth(0)).toBe(0);
    expect(smooth(1)).toBe(1);
    expect(smooth(0.5)).toBeGreaterThan(0.5);
    expect(smooth(0.5)).toBeLessThan(1);
  });

  it('respects prefers-reduced-motion in reducedMotion() and ms()', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    expect(reducedMotion()).toBe(false);
    expect(ms(420)).toBe(420);

    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(reducedMotion()).toBe(true);
    expect(ms(420)).toBe(0);
  });
});
