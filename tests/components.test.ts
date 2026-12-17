// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import Switch from '../src/components/Switch.svelte';
import FolderBar from '../src/entrypoints/content/FolderBar.svelte';
import FolderList from '../src/entrypoints/content/FolderList.svelte';
import HoverCard from '../src/entrypoints/content/HoverCard.svelte';
import { ui } from '../src/entrypoints/content/state.svelte';
import { DEFAULT_SETTINGS, activeFolderItem, foldersItem, settingsItem } from '../src/lib/storage';

let host: HTMLDivElement;

async function tick() {
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
}

function mockPopover(el: Element) {
  const htmlEl = el as HTMLElement;
  let open = false;
  htmlEl.showPopover = vi.fn(() => {
    open = true;
  });
  htmlEl.hidePopover = vi.fn(() => {
    open = false;
  });
  vi.spyOn(htmlEl, 'matches').mockImplementation((sel) => sel === ':popover-open' && open);
  Object.defineProperty(htmlEl, 'offsetWidth', { value: 220, configurable: true });
  Object.defineProperty(htmlEl, 'offsetHeight', { value: 120, configurable: true });
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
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
    return anim as unknown as Animation;
  });
  window.confirm = vi.fn(() => true);
  host = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(host);
  ui.settings = { ...DEFAULT_SETTINGS };
  ui.folders = [];
  ui.activeFolder = null;
  ui.threadNames = {};
  ui.rows = [];
  ui.seen = {};
  ui.order = [];
  ui.current = null;
  ui.hover = null;
  ui.picker = null;
  ui.panel = null;

  if (!HTMLElement.prototype.showPopover) {
    HTMLElement.prototype.showPopover = function () {
      this.setAttribute('data-popover-open', 'true');
    };
  }
  if (!HTMLElement.prototype.hidePopover) {
    HTMLElement.prototype.hidePopover = function () {
      this.removeAttribute('data-popover-open');
    };
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Switch.svelte', () => {
  it('renders label, optional hint, icon snippet, and fires onchange', () => {
    const onchange = vi.fn();
    const icon = createRawSnippet(() => ({ render: () => '<svg data-testid="ic"></svg>' }));
    const comp = mount(Switch, {
      target: host,
      props: { label: 'Hide photos', hint: 'Uses initials', checked: false, icon, onchange },
    });

    expect(host.textContent).toContain('Hide photos');
    expect(host.textContent).toContain('Uses initials');
    expect(host.querySelector('[data-testid="ic"]')).not.toBeNull();

    const input = host.querySelector<HTMLInputElement>('input[role="switch"]')!;
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onchange).toHaveBeenCalledWith(true);

    unmount(comp);
  });
});

describe('HoverCard.svelte', () => {
  it('shows hovered chat details, empty preview fallback, and hides when cleared', () => {
    const comp = mount(HoverCard, { target: host });
    const card = host.querySelector('.card')!;
    mockPopover(card);

    ui.hover = { threadId: '1', name: 'Alice', text: 'See you soon', time: '2m ago', unread: true, x: 300, y: 100 };
    flushSync();
    expect(card.textContent).toContain('Alice');
    expect(card.textContent).toContain('2m ago');
    expect(card.textContent).toContain('See you soon');
    expect(card.querySelector('.text.unread')).not.toBeNull();

    ui.hover = { threadId: '2', name: 'Bob', text: '', time: '', unread: false, x: 300, y: 160 };
    flushSync();
    expect(card.textContent).toContain('No message preview');

    ui.hover = null;
    flushSync();
    expect((card as HTMLElement).hidePopover).toHaveBeenCalled();

    unmount(comp);
  });
});

describe('FolderList.svelte', () => {
  it('renders members, unseen fallbacks, empty state, broken photos, clicks, contextmenu, and hover', () => {
    vi.useFakeTimers();
    let now = 20_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    ui.folders = [
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['200', '100', '300'] },
      { id: 'f2', name: 'Empty', color: '#E41E3F', threadIds: [] },
    ];
    ui.activeFolder = 'f1';
    ui.order = ['100', '200'];
    ui.threadNames = { '300': 'Charlie' };
    ui.current = '100';
    ui.panel = { x: 0, y: 80, width: 320, height: 500, start: 8, end: 8 };
    ui.seen = {
      '100': {
        threadId: '100',
        name: 'Alice',
        unread: true,
        text: 'Hello!',
        time: '1 minute ago',
        ago: '1m',
        photos: ['https://example.com/a.jpg', 'https://example.com/b.jpg'],
        path: '/t/100/',
      },
      '200': {
        threadId: '200',
        name: 'Bob',
        unread: false,
        text: '',
        time: '',
        ago: '',
        photos: [],
        path: '/e2ee/t/200/',
      },
    };
    ui.settings = { ...DEFAULT_SETTINGS, privacy: true, initialsStyle: 'glass', blurNames: true, blurPreviews: true };

    const comp = mount(FolderList, { target: host });
    const rows = host.querySelectorAll<HTMLAnchorElement>('.row');
    expect(rows).toHaveLength(3);
    expect(rows[0]!.textContent).toContain('Alice');
    expect(rows[1]!.textContent).toContain('Bob');
    expect(rows[2]!.textContent).toContain('Charlie');
    expect(rows[0]!.getAttribute('aria-current')).toBe('page');

    // Broken image triggers onerror -> falls back to initials
    const imgs = rows[0]!.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    imgs[0]!.dispatchEvent(new Event('error'));
    flushSync();
    expect(rows[0]!.querySelectorAll('img')).toHaveLength(1);

    // Modifier click returns early (native link behavior)
    const pushSpy = vi.spyOn(history, 'pushState').mockImplementation(() => {});
    rows[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(pushSpy).not.toHaveBeenCalled();

    // Normal left click opens chat (use rows[1] since ctrl+click above navigated happy-dom to /t/100/)
    rows[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(pushSpy).toHaveBeenCalledWith(history.state, '', `${location.origin}/e2ee/t/200/`);

    // Shift+right-click is ignored
    rows[0]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, shiftKey: true, button: 2, clientX: 40, clientY: 20 }));
    expect(ui.picker).toBeNull();

    // Right-click with 0,0 (keyboard context menu) uses bounding rect
    rows[0]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
    expect(ui.picker?.threadId).toBe('100');

    // Right-click with coordinates
    rows[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 60 }));
    expect(ui.picker).toEqual({ threadId: '200', x: 50, y: 60 });
    ui.picker = null;

    // Hover enter (touch skipped, mouse schedules hover)
    rows[0]!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
    vi.advanceTimersByTime(500);
    expect(ui.hover).toBeNull();

    rows[0]!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    vi.advanceTimersByTime(450);
    expect(ui.hover?.threadId).toBe('100');

    // Pointer leave hides hover
    host.querySelector('.panel')!.dispatchEvent(new PointerEvent('pointerleave'));
    expect(ui.hover).toBeNull();

    // Collapsed mode renders badge-dot for unread
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: true, hoverPreview: false };
    flushSync();
    expect(host.querySelector('.badge-dot')).not.toBeNull();

    // Empty folder shows empty state when expanded
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: false };
    ui.activeFolder = 'f2';
    flushSync();
    expect(host.textContent).toContain('No chats in Empty yet');

    now += 1000;
    unmount(comp);
  });

  it('runs row transitions, unread pop, flip reorder, and scroll hoverLeave with motion enabled', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    ui.folders = [{ id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['100'] }];
    ui.activeFolder = 'f1';
    ui.order = ['100'];
    ui.panel = { x: 0, y: 80, width: 320, height: 500, start: 8, end: 8 };
    ui.seen = {
      '100': { threadId: '100', name: 'Alice', unread: false, text: 'Hi', time: '1m', ago: '1m', photos: [], path: '/t/100/' },
      '200': { threadId: '200', name: 'Bob', unread: true, text: 'Hey', time: 'now', ago: '1m', photos: [], path: '/t/200/' },
    };

    const comp = mount(FolderList, { target: host });
    // Scroll panel triggers hoverLeave
    ui.hover = { threadId: '100', name: 'Alice', text: 'Hi', time: '1m', unread: false, x: 0, y: 0 };
    host.querySelector('.panel')!.dispatchEvent(new Event('scroll'));
    expect(ui.hover).toBeNull();

    // Toggle unread on existing member -> triggers transition:pop css callback
    ui.seen = { ...ui.seen, '100': { ...ui.seen['100']!, unread: true } };
    flushSync();

    // Add a second member dynamically -> triggers in:rowIn
    ui.folders = [{ id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['100', '200'] }];
    flushSync();

    // Give items distinct rects so Svelte's animate:flip detects movement and runs duration(d)
    const items = Array.from(host.querySelectorAll<HTMLElement>('.item'));
    vi.spyOn(items[0]!, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, 0, 300, 72)).mockReturnValue(new DOMRect(0, 72, 300, 72));
    vi.spyOn(items[1]!, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, 72, 300, 72)).mockReturnValue(new DOMRect(0, 0, 300, 72));
    ui.order = ['200', '100'];
    flushSync();

    // Remove a member -> triggers out:rowOut
    ui.folders = [{ id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['200'] }];
    flushSync();

    unmount(comp);
  });
});

describe('FolderBar.svelte', () => {
  it('handles tab selection, inline create/rename, drag-and-drop, chat picker, folder menu, and popovers', async () => {
    const f1 = { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['100'] };
    const f2 = { id: 'f2', name: 'Friends', color: '#E41E3F', threadIds: [] };
    await foldersItem.setValue([f1, f2]);
    ui.folders = [f1, f2];
    ui.seen = {
      '100': {
        threadId: '100',
        name: 'Alice',
        unread: true,
        text: 'Yo',
        time: 'now',
        ago: '1m',
        photos: [],
        path: '/t/100/',
      },
    };

    const comp = mount(FolderBar, { target: host });
    host.querySelectorAll('.pop, .card').forEach(mockPopover);

    // Select folder tab and toggle off
    const tabs = host.querySelectorAll<HTMLButtonElement>('.tab');
    expect(tabs).toHaveLength(3); // All + 2 folders
    tabs[1]!.click();
    await tick();
    expect(await activeFolderItem.getValue()).toBe('f1');
    ui.activeFolder = 'f1';
    flushSync();
    tabs[1]!.click();
    await tick();
    expect(await activeFolderItem.getValue()).toBeNull();
    ui.activeFolder = null;
    flushSync();

    // Create folder inline (Escape cancels, Enter submits)
    host.querySelector<HTMLButtonElement>('button[aria-label="New folder"]')!.click();
    flushSync();
    let input = host.querySelector<HTMLInputElement>('.tab-input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(host.querySelector('.tab-input')).toBeNull();

    host.querySelector<HTMLButtonElement>('button[aria-label="New folder"]')!.click();
    flushSync();
    input = host.querySelector<HTMLInputElement>('.tab-input')!;
    input.value = 'Gaming';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await tick();
    expect((await foldersItem.getValue()).some((f) => f.name === 'Gaming')).toBe(true);

    // Drag and drop onto folder tab and onto '+' button
    const makeDragEvent = (type: string, uri: string) => {
      const ev = new Event(type, { bubbles: true, cancelable: true }) as unknown as DragEvent;
      Object.defineProperty(ev, 'dataTransfer', {
        value: {
          types: ['text/uri-list'],
          dropEffect: 'none',
          getData: (t: string) => (t === 'text/uri-list' ? uri : ''),
        },
      });
      return ev;
    };
    tabs[2]!.dispatchEvent(makeDragEvent('dragover', 'https://www.messenger.com/t/555/'));
    flushSync();
    tabs[2]!.dispatchEvent(new Event('dragleave', { bubbles: true }));
    tabs[2]!.dispatchEvent(makeDragEvent('drop', 'https://www.messenger.com/t/555/'));
    await tick();
    expect((await foldersItem.getValue()).find((f) => f.id === 'f2')?.threadIds).toContain('555');

    // Drop on '+' button starts create for that thread
    const addBtn = host.querySelector<HTMLButtonElement>('.add')!;
    addBtn.dispatchEvent(makeDragEvent('dragover', 'https://www.messenger.com/t/777/'));
    addBtn.dispatchEvent(new Event('dragleave', { bubbles: true }));
    addBtn.dispatchEvent(makeDragEvent('drop', 'https://www.messenger.com/t/777/'));
    flushSync();
    // Drop with invalid URI does nothing
    tabs[2]!.dispatchEvent(makeDragEvent('drop', 'https://example.com/nope'));

    // Open chat folder picker popover
    ui.picker = { threadId: '100', x: 100, y: 100 };
    flushSync();
    const pickerMenu = host.querySelector('[aria-label="Folders for this chat"]')!;
    const checkItem = pickerMenu.querySelector<HTMLButtonElement>('.item')!;
    checkItem.click();
    await tick();
    const pickerInput = pickerMenu.querySelector<HTMLInputElement>('.field')!;
    pickerInput.value = 'VIP';
    pickerInput.dispatchEvent(new Event('input', { bubbles: true }));
    pickerMenu.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();

    // Outside click closes picker
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    flushSync();
    expect(ui.picker).toBeNull();

    // Open folder options context menu: recolor, move left/right, rename, delete
    tabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    const folderMenu = host.querySelector('[aria-label="Folder options"]')!;
    folderMenu.querySelector<HTMLButtonElement>('.swatch')!.click();
    await tick();

    const menuItems = folderMenu.querySelectorAll<HTMLButtonElement>('.item');
    menuItems[1]!.click(); // Move left
    menuItems[2]!.click(); // Move right
    menuItems[0]!.click(); // Rename
    flushSync();
    const renameInput = host.querySelector<HTMLInputElement>('.tab-input')!;
    renameInput.value = 'Work Renamed';
    renameInput.dispatchEvent(new Event('input', { bubbles: true }));
    renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await tick();

    // Rename Escape
    tabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    folderMenu.querySelectorAll<HTMLButtonElement>('.item')[0]!.click();
    flushSync();
    host.querySelector<HTMLInputElement>('.tab-input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();

    // Delete folder (confirm true)
    tabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    folderMenu.querySelector<HTMLButtonElement>('.item.danger')!.click();
    await tick();

    // Escape closes menu
    tabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();

    // Collapsed dock mode renders badges
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: true };
    flushSync();
    expect(host.querySelector('.bar.collapsed')).not.toBeNull();
    expect(host.querySelector('.all-badge')).not.toBeNull();

    // Dynamically adding a folder after mount triggers in:tabIn, and renaming the active tab clears the pill
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: false };
    ui.activeFolder = 'f1';
    ui.folders = [...ui.folders, { id: 'f3', name: 'NewTab', color: '#00A400', threadIds: [] }];
    flushSync();
    const f1Tab = host.querySelectorAll<HTMLButtonElement>('.tab')[1]!;
    f1Tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    host.querySelectorAll<HTMLButtonElement>('[aria-label="Folder options"] .item')[0]!.click();
    flushSync();
    expect(host.querySelector('.pill')).toBeNull();

    // Closing folderMenu when its folder is deleted from ui.folders
    const tabNow = host.querySelectorAll<HTMLButtonElement>('.tab')[1]!;
    const savedFolders = ui.folders;
    tabNow.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    flushSync();
    ui.folders = [];
    flushSync();
    ui.folders = savedFolders;
    flushSync();

    // Hiding folder bar closes both ui.picker and folderMenu
    const remTab = host.querySelectorAll<HTMLButtonElement>('.tab')[1]!;
    remTab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    ui.picker = { threadId: '100', x: 10, y: 10 };
    flushSync();
    ui.settings = { ...DEFAULT_SETTINGS, showFolders: false };
    flushSync();
    expect(ui.picker).toBeNull();

    unmount(comp);
  });
});

describe('FolderList & FolderBar keyboard, a11y, and inline confirm flows', () => {
  it('supports FolderList keyboard focus hover and collapsed empty state', () => {
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: true, hoverPreview: true };
    ui.folders = [{ id: 'f_empty', name: 'Empty', color: '#0866FF', threadIds: [] }];
    ui.activeFolder = 'f_empty';
    ui.panel = { x: 0, y: 0, width: 80, height: 400, start: 4, end: 4 };
    const comp = mount(FolderList, { target: host });
    flushSync();
    expect(host.querySelector('.empty.compact')).not.toBeNull();

    // Now switch to non-empty folder and trigger focusin / focusout
    ui.folders = [{ id: 'f_one', name: 'One', color: '#0866FF', threadIds: ['100'] }];
    ui.activeFolder = 'f_one';
    ui.seen = {
      '100': { threadId: '100', path: '/t/100/', name: 'Alice', text: 'Hi', ago: '1m', time: '1m', unread: false, photos: [] },
    };
    flushSync();
    const row = host.querySelector<HTMLElement>('.row')!;
    vi.spyOn(row, 'matches').mockReturnValue(true);
    row.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    row.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    unmount(comp);
  });

  it('handles FolderBar tablist arrow/Home/End navigation, All tab click, keyboard folder menu, inline delete cancel & confirm, and Escape', async () => {
    const folders = [
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['100'] },
      { id: 'f2', name: 'Friends', color: '#7B61FF', threadIds: [] },
    ];
    await foldersItem.setValue(folders);
    await activeFolderItem.setValue('f1');
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: false, showFolders: true };
    ui.folders = folders;
    ui.activeFolder = 'f1';
    ui.seen = { '100': { threadId: '100', path: '/t/100/', name: 'Alice', text: 'Hi', ago: '1m', time: '1m', unread: false, photos: [] } };

    const comp = mount(FolderBar, { target: host });
    flushSync();

    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.length).toBe(3);

    // ArrowRight, ArrowLeft, Home, End on tablist
    tabs[0]!.focus();
    tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    tabs[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    tabs[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));

    // Click "All" tab -> select(null)
    tabs[0]!.click();
    await tick();
    expect(await activeFolderItem.getValue()).toBeNull();

    // Open folder menu via keyboard (clientX=0, clientY=0), test Cancel then Confirm Delete
    tabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
    flushSync();
    const deleteBtn = host.querySelector<HTMLButtonElement>('.item.danger')!;
    deleteBtn.click();
    flushSync();
    // Cancel
    host.querySelector<HTMLButtonElement>('.btn.secondary')!.click();
    flushSync();
    expect((await foldersItem.getValue()).length).toBe(2);

    // Click Delete again -> confirm Delete
    host.querySelector<HTMLButtonElement>('.item.danger')!.click();
    flushSync();
    host.querySelector<HTMLButtonElement>('.btn.danger-solid')!.click();
    await tick();
    expect((await foldersItem.getValue()).map((f) => f.id)).toEqual(['f2']);

    // Open folder menu on f2 and close with Escape (stops propagation)
    const remainingTabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    remainingTabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    flushSync();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(esc);
    flushSync();

    // Collapsed rename expands dock
    ui.settings = { ...DEFAULT_SETTINGS, collapsed: true, showFolders: true };
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true, showFolders: true });
    flushSync();
    const collapsedTabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    collapsedTabs[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    flushSync();
    const renameBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.item')).find((b) => b.textContent?.trim() === 'Rename')!;
    renameBtn.click();
    await tick();
    expect((await settingsItem.getValue()).collapsed).toBe(false);

    unmount(comp);
  });
});
