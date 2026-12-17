import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '../src/entrypoints/background';
import { foldersItem, getSettings, settingsItem, threadNamesItem } from '../src/lib/storage';

beforeEach(() => {
  fakeBrowser.reset();
  vi.restoreAllMocks();
});

describe('background', () => {
  it('opens the options page when the toolbar icon is clicked and toggles settings on commands', async () => {
    const openOptions = vi.spyOn(fakeBrowser.runtime, 'openOptionsPage').mockResolvedValue();
    let commandHandler: ((command: string) => Promise<void>) | undefined;
    let clickHandler: (() => void) | undefined;

    vi.spyOn(fakeBrowser.commands.onCommand, 'addListener').mockImplementation((cb) => {
      commandHandler = cb as (command: string) => Promise<void>;
    });
    vi.spyOn(fakeBrowser.action.onClicked, 'addListener').mockImplementation((cb) => {
      clickHandler = cb as () => void;
    });

    background.main();
    expect(commandHandler).toBeDefined();
    expect(clickHandler).toBeDefined();

    // Toolbar icon click
    clickHandler!();
    await Promise.resolve();
    expect(openOptions).toHaveBeenCalledTimes(1);

    // Rejected openOptionsPage is caught without unhandled rejection
    openOptions.mockRejectedValueOnce(new Error('denied'));
    clickHandler!();
    await new Promise((r) => setTimeout(r, 0));

    // Toggle collapse command
    expect((await getSettings()).collapsed).toBe(false);
    await commandHandler!('toggle-collapse');
    expect((await getSettings()).collapsed).toBe(true);

    // Toggle privacy command
    expect((await getSettings()).privacy).toBe(false);
    await commandHandler!('toggle-privacy');
    expect((await getSettings()).privacy).toBe(true);

    // Concurrent commands serialize cleanly without losing either toggle
    await Promise.all([commandHandler!('toggle-collapse'), commandHandler!('toggle-privacy')]);
    expect((await getSettings()).collapsed).toBe(false);
    expect((await getSettings()).privacy).toBe(false);

    // Unknown command is ignored
    await commandHandler!('unknown-command');
    expect((await getSettings()).collapsed).toBe(false);
    expect((await getSettings()).privacy).toBe(false);

    // Storage failure inside command handler is caught cleanly
    vi.spyOn(settingsItem, 'setValue').mockRejectedValueOnce(new Error('quota'));
    await expect(commandHandler!('toggle-collapse')).resolves.toBeUndefined();
  });

  it('falls back to browserAction when action is unavailable (MV2)', async () => {
    const openOptions = vi.spyOn(fakeBrowser.runtime, 'openOptionsPage').mockResolvedValue();
    let clickHandler: (() => void) | undefined;

    vi.spyOn(fakeBrowser.commands.onCommand, 'addListener').mockImplementation(() => {});
    vi.spyOn(fakeBrowser.browserAction.onClicked, 'addListener').mockImplementation((cb) => {
      clickHandler = cb as () => void;
    });

    const origAction = fakeBrowser.action;
    Object.defineProperty(fakeBrowser, 'action', { value: undefined, configurable: true });
    try {
      background.main();
      clickHandler!();
      await Promise.resolve();
      expect(openOptions).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(fakeBrowser, 'action', { value: origAction, configurable: true });
    }
  });

  it('normalizes storage and prunes orphaned threadNames on extension update', async () => {
    let installedHandler: ((details: { reason: string }) => void) | undefined;
    vi.spyOn(fakeBrowser.runtime.onInstalled, 'addListener').mockImplementation((cb) => {
      installedHandler = cb as (details: { reason: string }) => void;
    });
    vi.spyOn(fakeBrowser.commands.onCommand, 'addListener').mockImplementation(() => {});
    vi.spyOn(fakeBrowser.action.onClicked, 'addListener').mockImplementation(() => {});

    await foldersItem.setValue([{ id: 'f1', name: '  Work  ', color: 'bad', threadIds: ['1001', '../bad'] }]);
    await threadNamesItem.setValue({ '1001': 'Alice', '9999': 'Orphan' });

    background.main();
    expect(installedHandler).toBeDefined();

    // Non-update reason is a no-op
    installedHandler!({ reason: 'install' });
    await new Promise((r) => setTimeout(r, 10));
    expect((await threadNamesItem.getValue())['9999']).toBe('Orphan');

    // Update reason normalizes folders/settings and prunes orphans
    installedHandler!({ reason: 'update' });
    await new Promise((r) => setTimeout(r, 20));
    const folders = await foldersItem.getValue();
    expect(folders[0]!.name).toBe('Work');
    expect(folders[0]!.threadIds).toEqual(['1001']);
    expect(await threadNamesItem.getValue()).toEqual({ '1001': 'Alice' });

    // Storage failure during migration is swallowed cleanly
    vi.spyOn(settingsItem, 'setValue').mockRejectedValueOnce(new Error('quota'));
    installedHandler!({ reason: 'update' });
    await new Promise((r) => setTimeout(r, 20));
  });
});
