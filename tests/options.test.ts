// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '../src/entrypoints/options/App.svelte';
import {
  DEFAULT_SETTINGS,
  activeFolderItem,
  foldersItem,
  getSettings,
  settingsItem,
  threadNamesItem,
} from '../src/lib/storage';

let host: HTMLDivElement;

async function tick() {
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
  vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
    const anim = {
      onfinish: null as (() => void) | null,
      oncancel: null as (() => void) | null,
      cancel: () => {},
      finish: () => {
        anim.onfinish?.();
      },
      finished: Promise.resolve(),
      effect: null,
    };
    queueMicrotask(() => anim.onfinish?.());
    return anim as unknown as Animation;
  });
  vi.stubGlobal('confirm', vi.fn(() => true));
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValueOnce({ version: '0.1.2' } as never);
  vi.spyOn(fakeBrowser.commands, 'getAll').mockImplementation((async () => [
    { name: 'toggle-collapse', description: 'Collapse or expand the chat list', shortcut: 'Alt+Shift+C' },
    { name: 'toggle-privacy', description: 'Hide or show chat photos', shortcut: '' },
    { name: '_execute_action', description: '' },
  ]) as never);
  host = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(host);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('options App.svelte', () => {
  it('loads settings, folders, shortcuts, updates all controls, manages folders, and exports/imports backups', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, initialsStyle: 'custom' });
    await foldersItem.setValue([
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['1001', '1002'] },
      { id: 'f2', name: 'Empty', color: '#E41E3F', threadIds: [] },
    ]);
    await activeFolderItem.setValue('f1');
    await threadNamesItem.setValue({ '1001': 'Alice' });

    const comp = mount(App, { target: host });
    await tick();

    // Shortcuts rendered
    expect(host.textContent).toContain('Alt+Shift+C');
    expect(host.textContent).toContain('Not set');
    expect(host.textContent).toContain('VoxDroid');
    expect(host.textContent).toContain('VoxDroid/Messenger-Extension');
    expect(host.textContent).toContain('v0.1.2');

    // Toggle all Switch inputs
    const switches = host.querySelectorAll<HTMLInputElement>('input[role="switch"]');
    expect(switches.length).toBeGreaterThanOrEqual(6);
    for (const sw of switches) {
      sw.checked = !sw.checked;
      sw.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await tick();

    // Dock width slider
    const range = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    range.value = '88';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect((await getSettings()).dockWidth).toBe(88);

    // Custom initials color swatch & native color input
    const customSwatch = host.querySelector<HTMLButtonElement>('.custom-color .swatch')!;
    customSwatch.click();
    const colorInput = host.querySelector<HTMLInputElement>('input[type="color"]')!;
    colorInput.value = '#123456';
    colorInput.dispatchEvent(new Event('input', { bubbles: true }));
    colorInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect((await getSettings()).initialsColor).toBe('#123456');

    // Switch initials radio style
    const radios = host.querySelectorAll<HTMLInputElement>('input[name="initials-style"]');
    radios[0]!.checked = true;
    radios[0]!.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect((await getSettings()).initialsStyle).toBe('glass');

    // Expand first folder, rename (Enter + Escape), recolor, move down, remove thread
    const folderRows = host.querySelectorAll<HTMLButtonElement>('.folder > button.row');
    folderRows[0]!.click();
    flushSync();

    // Shows Alice and fallback Chat 1002
    expect(host.textContent).toContain('Alice');
    expect(host.textContent).toContain('Chat 1002');

    // Recolor folder
    host.querySelector<HTMLButtonElement>('.details .swatch')!.click();
    await tick();

    // Rename folder via Enter (and ignore IME composing Enter)
    const detailBtns = host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn');
    detailBtns[0]!.click(); // Rename
    flushSync();
    const renameField = host.querySelector<HTMLInputElement>('.details .field')!;
    renameField.value = 'Office';
    renameField.dispatchEvent(new Event('input', { bubbles: true }));
    renameField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
    expect((await foldersItem.getValue())[0]!.name).toBe('Work');
    renameField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await tick();
    expect((await foldersItem.getValue())[0]!.name).toBe('Office');

    // Rename blur and Escape
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[0]!.click();
    flushSync();
    const blurField = host.querySelector<HTMLInputElement>('.details .field')!;
    blurField.dispatchEvent(new FocusEvent('blur'));
    await tick();
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[0]!.click();
    flushSync();
    host.querySelector<HTMLInputElement>('.details .field')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();

    // Remove thread from folder -> also prunes orphaned threadName
    host.querySelector<HTMLButtonElement>('.chats .remove')!.click();
    await tick();
    expect((await foldersItem.getValue())[0]!.threadIds).toEqual(['1002']);
    expect((await threadNamesItem.getValue())['1001']).toBeUndefined();

    // Give folder cards distinct rects so Svelte's animate:flip runs when reordering
    const folderEls = Array.from(host.querySelectorAll<HTMLElement>('.folder'));
    vi.spyOn(folderEls[0]!, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, 0, 600, 60)).mockReturnValue(new DOMRect(0, 60, 600, 60));
    vi.spyOn(folderEls[1]!, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, 60, 600, 60)).mockReturnValue(new DOMRect(0, 0, 600, 60));
    // Move down and Move up
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[2]!.click(); // Move down
    await tick();
    expect((await foldersItem.getValue())[0]!.id).toBe('f2');
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[1]!.click(); // Move up
    await tick();
    expect((await foldersItem.getValue())[0]!.id).toBe('f1');

    // Delete active folder (two-step inline confirmation) -> clears activeFolderItem
    host.querySelector<HTMLButtonElement>('.details .btn.danger')!.click();
    flushSync();
    host.querySelector<HTMLButtonElement>('.details .btn.danger-solid')!.click();
    await tick();
    expect(await foldersItem.getValue()).toHaveLength(1);
    expect(await activeFolderItem.getValue()).toBeNull();

    // Expand empty folder to hit empty folder message
    host.querySelector<HTMLButtonElement>('.folder > button.row')!.click();
    flushSync();
    expect(host.textContent).toContain('Right-click a chat on messenger.com to add it here.');

    // Create new folder via form
    const newInput = host.querySelector<HTMLInputElement>('form.new input')!;
    newInput.value = 'School';
    newInput.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector('form.new')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect((await foldersItem.getValue()).some((f) => f.name === 'School')).toBe(true);

    // Export backup + verify URL.revokeObjectURL fires via timer
    vi.useFakeTimers();
    const createObjSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const backupBtns = host.querySelectorAll<HTMLButtonElement>('section:nth-of-type(4) .btn');
    backupBtns[0]!.click();
    expect(createObjSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');
    vi.useRealTimers();

    // Import button triggers hidden file input click
    const fileInput = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const fileClickSpy = vi.spyOn(fileInput, 'click');
    backupBtns[1]!.click();
    expect(fileClickSpy).toHaveBeenCalled();

    // Import valid JSON backup with threadNames and clear stale activeFolder
    await activeFolderItem.setValue('stale-folder');
    const validFile = {
      size: 256,
      text: async () =>
        JSON.stringify({
          folders: [{ id: 'imp1', name: 'Imported', color: '#0866FF', threadIds: ['999'] }],
          threadNames: { '999': 'Zed', '888': 'Orphan', '../bad': 'Ignore' },
        }),
    };
    Object.defineProperty(fileInput, 'files', { value: [validFile], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    host.querySelector<HTMLButtonElement>('.confirm-bar .btn.primary')!.click();
    await tick();
    expect((await foldersItem.getValue())[0]!.name).toBe('Imported');
    expect(await threadNamesItem.getValue()).toEqual({ '999': 'Zed' });
    expect(await activeFolderItem.getValue()).toBeNull();
    expect(host.textContent).toContain('Imported 1 folder.');

    // Import oversized file rejected
    const hugeFile = { size: 2_000_000, text: async () => '{}' };
    Object.defineProperty(fileInput, 'files', { value: [hugeFile], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(host.textContent).toContain('File is too large');

    // Import invalid JSON shows error notice and auto-clears after 5s
    vi.useFakeTimers();
    const badFile = { size: 10, text: async () => 'not json' };
    Object.defineProperty(fileInput, 'files', { value: [badFile], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
    flushSync();
    expect(host.textContent).toContain("Couldn't import that file.");
    vi.advanceTimersByTime(5000);
    flushSync();
    expect(host.textContent).not.toContain("Couldn't import that file.");
    vi.useRealTimers();

    // Import cancelled via inline Cancel button
    Object.defineProperty(fileInput, 'files', { value: [validFile], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    const cancelImport = Array.from(host.querySelectorAll<HTMLButtonElement>('.confirm-bar .btn')).find((b) => b.textContent?.trim() === 'Cancel')!;
    cancelImport.click();
    flushSync();
    expect(host.querySelector('.confirm-bar')).toBeNull();

    // Empty file list is a no-op
    Object.defineProperty(fileInput, 'files', { value: [], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    unmount(comp);
  });

  it('handles browser.commands.getAll rejection gracefully and mounts options/main.ts onto #app', async () => {
    vi.spyOn(fakeBrowser.commands, 'getAll').mockRejectedValueOnce(new Error('unavailable'));
    const comp = mount(App, { target: host });
    await tick();
    expect(host.textContent).toContain('Messenger Extension');
    unmount(comp);

    document.body.innerHTML = '<div id="app"></div>';
    await import('../src/entrypoints/options/main');
    await tick();
    expect(document.getElementById('app')!.textContent).toContain('Messenger Extension');
  });

  it('reverts settings on storage failure, cancels inline delete, and focuses existing rename input', async () => {
    await foldersItem.setValue([{ id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['1001'] }]);
    const comp = mount(App, { target: host });
    await tick();

    // Storage failure on setting toggle reverts and shows notice
    vi.spyOn(settingsItem, 'setValue').mockRejectedValueOnce(new Error('quota'));
    const sw = host.querySelector<HTMLInputElement>('input[role="switch"]')!;
    sw.checked = !sw.checked;
    sw.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    expect(host.textContent).toContain("Couldn't save that setting.");

    // Expand folder -> click Rename twice (second click focuses existing input)
    host.querySelector<HTMLButtonElement>('.folder > button.row')!.click();
    flushSync();
    const renameBtn = host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[0]!;
    renameBtn.click();
    flushSync();
    const focusSpy = vi.spyOn(host.querySelector<HTMLInputElement>('.details .field')!, 'focus');
    renameBtn.click();
    expect(focusSpy).toHaveBeenCalled();

    // Click Delete -> Cancel
    host.querySelector<HTMLButtonElement>('.details .btn.danger')!.click();
    flushSync();
    const cancelBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')).find((b) => b.textContent?.trim() === 'Cancel')!;
    cancelBtn.click();
    flushSync();
    expect(host.querySelector('.details .btn.danger-solid')).toBeNull();

    // Storage failure on create folder shows notice
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('quota'));
    const newInput = host.querySelector<HTMLInputElement>('form.new input')!;
    newInput.value = 'FailFolder';
    newInput.dispatchEvent(new Event('input', { bubbles: true }));
    host.querySelector('form.new')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect(host.textContent).toContain("Couldn't create that folder.");

    unmount(comp);
  });

  it('shows user-facing notices on storage failures during load, rename, delete, remove, move, and import', async () => {
    // Load failure
    vi.spyOn(settingsItem, 'getValue').mockRejectedValueOnce(new Error('load-fail'));
    const failComp = mount(App, { target: host });
    await tick();
    expect(host.textContent).toContain("Couldn't load saved settings.");
    unmount(failComp);

    // Mount with two folders for mutation failure checks
    await foldersItem.setValue([
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['1001'] },
      { id: 'f2', name: 'Home', color: '#7B61FF', threadIds: [] },
    ]);
    const comp = mount(App, { target: host });
    await tick();

    // Expand first folder
    host.querySelector<HTMLButtonElement>('.folder > button.row')!.click();
    flushSync();

    // Rename failure
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[0]!.click();
    flushSync();
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('rename-fail'));
    const renameField = host.querySelector<HTMLInputElement>('.details .field')!;
    renameField.value = 'NewName';
    renameField.dispatchEvent(new Event('input', { bubbles: true }));
    renameField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await tick();
    expect(host.textContent).toContain("Couldn't rename that folder.");

    // Move failure
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('move-fail'));
    host.querySelectorAll<HTMLButtonElement>('.details .buttons .btn')[2]!.click();
    await tick();
    expect(host.textContent).toContain("Couldn't update folders.");

    // Remove chat failure
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('remove-fail'));
    host.querySelector<HTMLButtonElement>('.chats .remove')!.click();
    await tick();
    expect(host.textContent).toContain("Couldn't remove that chat.");

    // Delete failure
    host.querySelector<HTMLButtonElement>('.details .btn.danger')!.click();
    flushSync();
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('delete-fail'));
    host.querySelector<HTMLButtonElement>('.details .btn.danger-solid')!.click();
    await tick();
    expect(host.textContent).toContain("Couldn't delete that folder.");

    // Import confirm failure
    const fileInput = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const validFile = {
      size: 128,
      text: async () => JSON.stringify({ folders: [{ id: 'imp1', name: 'Imp', color: '#0866FF', threadIds: [] }] }),
    };
    Object.defineProperty(fileInput, 'files', { value: [validFile], configurable: true });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    vi.spyOn(foldersItem, 'setValue').mockRejectedValueOnce(new Error('import-fail'));
    host.querySelector<HTMLButtonElement>('.confirm-bar .btn.primary')!.click();
    await tick();
    expect(host.textContent).toContain("Couldn't import that file.");

    unmount(comp);
  });
});
