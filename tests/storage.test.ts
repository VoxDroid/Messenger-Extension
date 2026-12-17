import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  DEFAULT_SETTINGS,
  DOCK_WIDTH_MAX,
  DOCK_WIDTH_MIN,
  foldersItem,
  getSettings,
  normalizeSettings,
  pruneThreadNames,
  settingsItem,
  threadNamesItem,
  updateFolders,
  updateSettings,
  updateThreadNames,
} from '../src/lib/storage';

beforeEach(() => {
  fakeBrowser.reset();
});

describe('normalizeSettings', () => {
  it('fills in missing keys and strips unknown properties', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ privacy: true })).toEqual({ ...DEFAULT_SETTINGS, privacy: true });
    const withExtra = normalizeSettings({ privacy: true, extra: 'drop-me' } as never);
    expect(withExtra).toEqual({ ...DEFAULT_SETTINGS, privacy: true });
    expect('extra' in withExtra).toBe(false);
  });

  it('rejects non-boolean and non-number types and pulls dockWidth into range', () => {
    expect(normalizeSettings({ dockWidth: 64 }).dockWidth).toBe(DOCK_WIDTH_MIN);
    expect(normalizeSettings({ dockWidth: 500 }).dockWidth).toBe(DOCK_WIDTH_MAX);
    expect(normalizeSettings({ dockWidth: Number.NaN }).dockWidth).toBe(DEFAULT_SETTINGS.dockWidth);
    expect(normalizeSettings({ dockWidth: '88' as never }).dockWidth).toBe(DEFAULT_SETTINGS.dockWidth);
    expect(normalizeSettings({ collapsed: 'yes' as never, privacy: 1 as never })).toEqual(DEFAULT_SETTINGS);
  });

  it('rejects unknown styles and colors', () => {
    const s = normalizeSettings({ initialsStyle: 'rainbow' as never, initialsColor: 'red' });
    expect(s.initialsStyle).toBe(DEFAULT_SETTINGS.initialsStyle);
    expect(s.initialsColor).toBe(DEFAULT_SETTINGS.initialsColor);
  });
});

describe('storage helpers', () => {
  it('reads and updates settings with partial patches and functional updaters serialized cleanly', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    const updated = await updateSettings({ collapsed: true, dockWidth: 88 });
    expect(updated.collapsed).toBe(true);
    expect(updated.dockWidth).toBe(88);
    expect(await settingsItem.getValue()).toMatchObject({ collapsed: true, dockWidth: 88 });

    // Concurrent updates do not clobber each other
    await Promise.all([
      updateSettings((s) => ({ ...s, privacy: !s.privacy })),
      updateSettings({ blurNames: true }),
    ]);
    const final = await getSettings();
    expect(final.privacy).toBe(true);
    expect(final.blurNames).toBe(true);
  });

  it('updates folders and prunes orphaned threadNames', async () => {
    const next = await updateFolders((list) => [
      ...list,
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['1001'] },
    ]);
    expect(next).toHaveLength(1);
    expect(await foldersItem.getValue()).toEqual(next);

    await updateThreadNames((current) => ({ ...current, '1001': 'Alice', '2002': 'Orphan' }));
    const pruned = await pruneThreadNames(next);
    expect(pruned).toEqual({ '1001': 'Alice' });
    expect(await threadNamesItem.getValue()).toEqual({ '1001': 'Alice' });

    // Pruning again when nothing is orphaned returns unchanged map
    const noop = await pruneThreadNames(next);
    expect(noop).toEqual({ '1001': 'Alice' });
  });
});
