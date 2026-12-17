import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '../src/entrypoints/background';
import { getSettings, settingsItem } from '../src/lib/storage';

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

  it('falls back to browserAction when action is unavailable (MV2)', () => {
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
      expect(openOptions).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(fakeBrowser, 'action', { value: origAction, configurable: true });
    }
  });
});
