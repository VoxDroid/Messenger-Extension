import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, DOCK_WIDTH_MAX, DOCK_WIDTH_MIN, normalizeSettings } from '../src/lib/storage';

describe('normalizeSettings', () => {
  it('fills in missing keys', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ privacy: true })).toEqual({ ...DEFAULT_SETTINGS, privacy: true });
  });

  it('pulls stored values back into range', () => {
    expect(normalizeSettings({ dockWidth: 64 }).dockWidth).toBe(DOCK_WIDTH_MIN);
    expect(normalizeSettings({ dockWidth: 500 }).dockWidth).toBe(DOCK_WIDTH_MAX);
    expect(normalizeSettings({ dockWidth: Number.NaN }).dockWidth).toBe(DEFAULT_SETTINGS.dockWidth);
  });

  it('rejects unknown styles and colors', () => {
    const s = normalizeSettings({ initialsStyle: 'rainbow' as never, initialsColor: 'red' });
    expect(s.initialsStyle).toBe(DEFAULT_SETTINGS.initialsStyle);
    expect(s.initialsColor).toBe(DEFAULT_SETTINGS.initialsColor);
  });
});
