// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  addToFolder,
  cancelPendingNav,
  createFolderWith,
  hidePopover,
  nameOf,
  openChat,
  placePopover,
  toggleInFolder,
} from '../src/entrypoints/content/actions';
import { ui } from '../src/entrypoints/content/state.svelte';
import { foldersItem, threadNamesItem } from '../src/lib/storage';

beforeEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = '';
  cancelPendingNav();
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
});

afterEach(() => {
  cancelPendingNav();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('actions', () => {
  it('resolves chat names from rows, seen, threadNames, or fallback Chat safely', () => {
    expect(nameOf('12345678')).toBe('Chat');
    expect(nameOf('toString')).toBe('Chat');
    ui.threadNames = { '12345678': 'Saved Name' };
    expect(nameOf('12345678')).toBe('Saved Name');
    ui.seen = {
      '12345678': {
        threadId: '12345678',
        name: 'Seen Name',
        unread: false,
        text: '',
        time: '',
        ago: '',
        photos: [],
        path: '/t/12345678/',
      },
    };
    expect(nameOf('12345678')).toBe('Seen Name');
    ui.rows = [
      {
        threadId: '12345678',
        name: 'Live Name',
        unread: false,
        text: '',
        time: '',
        ago: '',
        photos: [],
        path: '/t/12345678/',
      },
    ];
    expect(nameOf('12345678')).toBe('Live Name');
  });

  it('creates folders with optional thread, adds and toggles threads, saves and prunes row names', async () => {
    ui.rows = [{ threadId: '101', name: 'Alice', unread: false, text: '', time: '', ago: '', photos: [], path: '/t/101/' }];

    await createFolderWith('Work', '101');
    let folders = await foldersItem.getValue();
    expect(folders).toHaveLength(1);
    expect(folders[0]!.threadIds).toEqual(['101']);
    expect(await threadNamesItem.getValue()).toEqual({ '101': 'Alice' });

    // Empty name does not create a folder
    await createFolderWith('   ', '101');
    expect(await foldersItem.getValue()).toHaveLength(1);

    await createFolderWith('Empty', null);
    folders = await foldersItem.getValue();
    expect(folders).toHaveLength(2);
    expect(folders[1]!.threadIds).toEqual([]);

    // addToFolder with seen row and unseen thread
    ui.threadNames = { '101': 'Alice' };
    await addToFolder(folders[1]!.id, '101');
    await addToFolder(folders[1]!.id, '999');
    folders = await foldersItem.getValue();
    expect(folders[1]!.threadIds).toEqual(['101', '999']);

    // toggleInFolder removes from one folder while still in another -> keeps name
    await toggleInFolder(folders[1]!.id, '101');
    folders = await foldersItem.getValue();
    expect(folders[1]!.threadIds).toEqual(['999']);
    expect((await threadNamesItem.getValue())['101']).toBe('Alice');

    // toggleInFolder removes from last folder -> prunes threadNames
    await toggleInFolder(folders[0]!.id, '101');
    expect((await threadNamesItem.getValue())['101']).toBeUndefined();
  });

  it('openChat clicks an existing Messenger link with exact threadId match when rendered', () => {
    document.body.innerHTML = `<div data-mce-nav>
      <a href="https://www.messenger.com/t/5550/">Other</a>
      <a href="https://www.messenger.com/t/555/">Alice</a>
    </div>`;
    const links = document.querySelectorAll<HTMLAnchorElement>('a');
    const otherSpy = vi.spyOn(links[0]!, 'click');
    const clickSpy = vi.spyOn(links[1]!, 'click');

    openChat('555');
    expect(otherSpy).not.toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('openChat falls back to safe same-origin pushState + popstate, skips duplicate URL, and cancels prior timer', () => {
    vi.useFakeTimers();
    const pushSpy = vi.spyOn(history, 'pushState');
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    const assignSpy = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    document.title = 'Messenger';

    // Unsafe external or protocol-relative paths fall back to canonical /t/<id>/
    openChat('777', '//evil.example/t/777/');
    expect(pushSpy).toHaveBeenCalledWith(history.state, '', `${location.origin}/t/777/`);
    expect(dispatchSpy).toHaveBeenCalledWith(expect.any(PopStateEvent));

    // Clicking the already-active URL is a no-op
    pushSpy.mockClear();
    openChat('777', '/t/777/');
    expect(pushSpy).not.toHaveBeenCalled();

    // Cross-origin URL and invalid URL also fall back to canonical
    openChat('778', 'https://evil.example/t/778/');
    expect(pushSpy).toHaveBeenCalledWith(history.state, '', `${location.origin}/t/778/`);
    openChat('779', 'http://[invalid');
    expect(pushSpy).toHaveBeenCalledWith(history.state, '', `${location.origin}/t/779/`);

    // Simulate title changing -> no full reload
    document.title = 'Alice | Messenger';
    vi.advanceTimersByTime(1500);
    expect(assignSpy).not.toHaveBeenCalled();

    // Simulate title NOT changing -> triggers location.assign
    document.title = 'Messenger';
    openChat('888', '/e2ee/t/888/');
    vi.advanceTimersByTime(1500);
    expect(assignSpy).toHaveBeenCalledWith(`${location.origin}/e2ee/t/888/`);
  });

  it('placePopover ignores disconnected elements, opens, glides when open, clamps to viewport, and hidePopover closes', () => {
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 300, configurable: true });

    const el = document.createElement('div');
    let open = false;
    el.showPopover = vi.fn(() => {
      open = true;
    });
    el.hidePopover = vi.fn(() => {
      open = false;
    });
    vi.spyOn(el, 'matches').mockImplementation((sel) => sel === ':popover-open' && open);
    Object.defineProperty(el, 'offsetWidth', { value: 200, configurable: true });
    Object.defineProperty(el, 'offsetHeight', { value: 150, configurable: true });

    // Undefined or disconnected element is a no-op
    placePopover(undefined, 10, 10);
    placePopover(el, 10, 10);
    expect(el.showPopover).not.toHaveBeenCalled();

    document.body.appendChild(el);

    // Initial open (clamped from near bottom-right)
    placePopover(el, 350, 280);
    expect(el.showPopover).toHaveBeenCalledTimes(1);
    expect(el.style.getPropertyValue('--mce-glide')).toBe('0s');
    expect(el.style.left).toBe('192px');
    expect(el.style.top).toBe('142px');
    expect(el.style.transformOrigin).toBe('158px 138px');

    // Already open: glides and does not call showPopover again
    placePopover(el, 20, 30);
    expect(el.showPopover).toHaveBeenCalledTimes(1);
    expect(el.style.getPropertyValue('--mce-glide')).toBe('0.5s');
    expect(el.style.left).toBe('20px');
    expect(el.style.top).toBe('30px');

    // hidePopover closes when open and is safe when closed or undefined
    hidePopover(el);
    expect(el.hidePopover).toHaveBeenCalledTimes(1);
    hidePopover(el);
    expect(el.hidePopover).toHaveBeenCalledTimes(1);
    hidePopover(undefined);
  });

  it('skips full-page reload fallback when [role=main] mutates even if document.title stays unchanged', async () => {
    document.body.innerHTML = '<div role="main"><div>Old thread</div></div>';
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      openChat('55555', '/t/55555/');
      document.querySelector('[role="main"]')!.appendChild(document.createElement('div'));
      await Promise.resolve();
      vi.advanceTimersByTime(1600);
      expect(assign).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
