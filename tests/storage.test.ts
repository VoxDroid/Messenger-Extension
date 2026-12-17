import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  DEFAULT_SETTINGS,
  getFolders,
  importFoldersAndNames,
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

  it('uses navigator.locks when available, recovers queue after rejection, ignores undefined keys, and imports atomically', async () => {
    const lockRequest = vi.fn(async (_name: string, cb: () => Promise<unknown>) => cb());
    const origLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
    Object.defineProperty(navigator, 'locks', {
      value: { request: lockRequest },
      configurable: true,
    });
    try {
      await updateSettings({ collapsed: true, privacy: undefined });
      expect(lockRequest).toHaveBeenCalledWith('mce-storage-settings', expect.any(Function));
      expect((await getSettings()).collapsed).toBe(true);
      expect((await getSettings()).privacy).toBe(false);

      // Rejection in one queued op does not wedge subsequent ops
      vi.spyOn(settingsItem, 'setValue').mockRejectedValueOnce(new Error('transient'));
      await expect(updateSettings({ privacy: true })).rejects.toThrow('transient');
      const after = await updateSettings({ hoverPreview: false });
      expect(after.hoverPreview).toBe(false);

      // Atomic importFoldersAndNames + getFolders
      const imported = await importFoldersAndNames(
        [{ id: 'f1', name: 'Team', color: '#0866FF', threadIds: ['100'] }],
        { '100': 'Alice', '999': 'Orphan' },
      );
      expect(imported.folders).toHaveLength(1);
      expect(imported.threadNames).toEqual({ '100': 'Alice' });
      expect(await getFolders()).toEqual(imported.folders);
    } finally {
      if (origLocks) Object.defineProperty(navigator, 'locks', origLocks);
      else delete (navigator as unknown as Record<string, unknown>).locks;
    }
  });
});
