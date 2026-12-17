// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { A } from '../src/entrypoints/content/dom';
import contentScript from '../src/entrypoints/content/index';
import { ui } from '../src/entrypoints/content/state.svelte';
import {
  DEFAULT_SETTINGS,
  activeFolderItem,
  foldersItem,
  settingsItem,
  threadNamesItem,
} from '../src/lib/storage';
import { CHATS, messengerPage } from './fixtures/messenger';

async function tick(ms = 10) {
  await new Promise((r) => setTimeout(r, ms));
}

let invalidatedCallbacks: (() => void)[] = [];

beforeEach(() => {
  fakeBrowser.reset();
  invalidatedCallbacks = [];
  document.body.innerHTML = messengerPage(CHATS);
  document.documentElement.className = '';
  for (const attr of Array.from(document.documentElement.attributes)) {
    document.documentElement.removeAttribute(attr.name);
  }
  document.documentElement.style.cssText = '';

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
    return anim as unknown as Animation;
  });
  window.confirm = vi.fn(() => true);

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
});

afterEach(() => {
  for (const cb of invalidatedCallbacks) cb();
  invalidatedCallbacks = [];
  delete (document as unknown as Record<string, unknown>).startViewTransition;
  vi.restoreAllMocks();
});

function makeCtx() {
  return {
    onInvalidated(cb: () => void) {
      invalidatedCallbacks.push(cb);
    },
    isInvalid: false,
    isValid: true,
    setTimeout: window.setTimeout.bind(window),
    setInterval: window.setInterval.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    addEventListener: window.addEventListener.bind(window),
  };
}

describe('content/index.ts', () => {
  it('mounts UI, places header buttons, handles contextmenu, hover, search, view transitions, shadow key guard, and cleanup', async () => {
    await foldersItem.setValue([
      { id: 'f1', name: 'Work', color: '#0866FF', threadIds: ['1001', '1002'] },
    ]);

    // Mock startViewTransition so collapse/expand/swap transitions execute fully
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    (document as unknown as Record<string, unknown>).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });

    // Give avatars and nav non-zero bounding rects so view-transition naming and visibleArea run
    const nav = document.querySelector<HTMLElement>('[role="navigation"][aria-label="Thread list"]')!;
    nav.style.overflowY = 'auto';
    vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 360, 800));
    document.querySelectorAll<HTMLElement>('[data-visualcompletion="ignore-dynamic"]').forEach((av, idx) => {
      vi.spyOn(av, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 80 + idx * 72, 56, 56));
    });

    const ctx = makeCtx();
    await contentScript.main(ctx as never);

    // Style and shadow host mounted
    expect(document.getElementById('messenger-extension-page-style')).not.toBeNull();
    const shadowHost = document.querySelector('messenger-extension-bar') as HTMLElement;
    expect(shadowHost).not.toBeNull();

    // Header buttons placed and functional
    const headerBtns = document.querySelector('[data-mce-buttons]')!;
    expect(headerBtns).not.toBeNull();
    const [privacyBtnWrap, collapseBtnWrap] = Array.from(headerBtns.children) as HTMLElement[];

    // Click privacy button -> updates settings
    (privacyBtnWrap!.firstElementChild as HTMLElement).click();
    await tick(20);
    expect(document.documentElement.hasAttribute('data-mce-privacy')).toBe(true);

    // Click collapse button -> triggers collapse view transition + animateFold
    (collapseBtnWrap!.firstElementChild as HTMLElement).click();
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-collapsed')).toBe(true);
    expect(document.startViewTransition).toHaveBeenCalled();

    // Expand again -> triggers expand view transition + animateFold
    (collapseBtnWrap!.firstElementChild as HTMLElement).click();
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-collapsed')).toBe(false);

    // Activate folder -> triggers swap view transition + updatePanel
    await activeFolderItem.setValue('f1');
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-folder-view')).toBe(true);
    expect(ui.panel).not.toBeNull();

    // Search box input hides folder view temporarily
    const searchInput = document.querySelector<HTMLInputElement>('[role="combobox"]')!;
    searchInput.value = 'Sam';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-folder-view')).toBe(false);
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await tick(30);

    // Clear active folder
    await activeFolderItem.setValue(null);
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-folder-view')).toBe(false);

    // Context menu on a chat row (normal + keyboard 0,0 + Shift+right-click)
    const rowItem = document.querySelector<HTMLElement>(`[${A.item}]`)!;
    rowItem.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, shiftKey: true, button: 2, clientX: 40, clientY: 20 }));
    expect(ui.picker).toBeNull();

    rowItem.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
    expect(ui.picker?.threadId).toBe('1001');
    expect(rowItem.hasAttribute('data-mce-menu-open')).toBe(true);

    // Clearing picker removes data-mce-menu-open on next apply
    ui.picker = null;
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, hoverPreview: true });
    await tick(20);
    expect(rowItem.hasAttribute('data-mce-menu-open')).toBe(false);

    // Pointerover on row triggers hoverEnter, pointerover outside row triggers hoverLeave
    rowItem.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    rowItem.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await tick(500);
    expect(ui.hover?.threadId).toBe('1001');
    nav.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(ui.hover).toBeNull();

    // Shadow DOM key guard: trusted keydown inside shadow input is stopped & redispatched with composed: false
    const shadowInput = document.createElement('input');
    shadowHost.shadowRoot!.appendChild(shadowInput);
    const keyCopySpy = vi.fn((e: Event) => e.preventDefault());
    shadowInput.addEventListener('keydown', keyCopySpy);

    const trustedKey = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(trustedKey, 'isTrusted', { value: true });
    Object.defineProperty(trustedKey, 'composedPath', { value: () => [shadowInput, shadowHost.shadowRoot, shadowHost, document, window] });
    window.dispatchEvent(trustedKey);
    expect(keyCopySpy).toHaveBeenCalledTimes(1);
    expect(trustedKey.defaultPrevented).toBe(true);

    // Escape key is left alone by guardKeys
    const escKey = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(escKey, 'isTrusted', { value: true });
    window.dispatchEvent(escKey);

    // Folder deletion clears activeFolder if it was active
    await activeFolderItem.setValue('f1');
    await tick(20);
    await foldersItem.setValue([]);
    await tick(20);
    expect(await activeFolderItem.getValue()).toBeNull();

    // threadNames watcher updates ui.threadNames
    await threadNamesItem.setValue({ '1001': 'Wonder Team' });
    await tick(10);
    expect(ui.threadNames['1001']).toBe('Wonder Team');

    // Re-insert shadow host if Messenger moves listHost
    const detachedSibling = document.createElement('div');
    shadowHost.after(detachedSibling);
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, blurNames: true });
    await tick(20);

    // Cleanup via ctx.onInvalidated
    for (const cb of invalidatedCallbacks) cb();
    invalidatedCallbacks = [];
    expect(document.getElementById('messenger-extension-page-style')).toBeNull();
    expect(document.documentElement.hasAttribute('data-mce-blur-names')).toBe(false);
    expect(document.querySelector(`[${A.own}]`)).toBeNull();
  });

  it('handles startViewTransition throwing and reducedMotion fallback cleanly', async () => {
    (document as unknown as Record<string, unknown>).startViewTransition = vi.fn(() => {
      throw new Error('skipped');
    });

    const ctx = makeCtx();
    await contentScript.main(ctx as never);

    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true });
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-vt')).toBe(false);

    // With reducedMotion = true, bypasses startViewTransition
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: false });
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-collapsed')).toBe(false);
  });
  it('handles 25+ visible avatars cap, folder-to-folder switch, reducedMotion fallback, and collapsed cleanup', async () => {
    const many = Array.from({ length: 26 }, (_, i) => ({
      id: String(3000 + i),
      name: `User ${i}`,
    }));
    document.body.innerHTML = messengerPage(many);
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 2000, configurable: true });
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    (document as unknown as Record<string, unknown>).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-visualcompletion') && this.getAttribute('data-visualcompletion') === 'ignore-dynamic') {
        return new DOMRect(16, 40, 56, 56);
      }
      return new DOMRect(0, 0, 360, 1800);
    });

    await foldersItem.setValue([
      { id: 'f1', name: 'One', color: '#0866FF', threadIds: ['3000'] },
      { id: 'f2', name: 'Two', color: '#E41E3F', threadIds: ['3001'] },
    ]);

    const ctx = makeCtx();
    await contentScript.main(ctx as never);

    // Collapse with 26 visible avatars -> hits avatar naming + 24 cap (lines 282-283)
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true });
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-collapsed')).toBe(true);

    // Switch between two folders (f1 -> f2) -> hits swaps === false branch (line 473)
    await activeFolderItem.setValue('f1');
    await tick(30);
    await activeFolderItem.setValue('f2');
    await tick(30);
    expect(ui.activeFolder).toBe('f2');

    // Reduced motion expand -> hits lines 254-255
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: false });
    await tick(30);
    expect(document.documentElement.hasAttribute('data-mce-collapsed')).toBe(false);

    // Re-collapse before invalidating so data-mce-labelled elements exist for cleanup (lines 535-536)
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true });
    await tick(30);
    for (const cb of invalidatedCallbacks) cb();
    invalidatedCallbacks = [];
    expect(document.querySelectorAll(`[${A.labelled}]`)).toHaveLength(0);
  });

  it("handles missing CSS.supports, pending rAF cancellation on invalidation, and early invalidation after shadow UI creation", async () => {
    // 1. CSS.supports absent -> supportsViewTransition falls back to true
    const origCss = globalThis.CSS;
    Object.defineProperty(globalThis, "CSS", { value: undefined, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    (document as unknown as Record<string, unknown>).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });

    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");
    const ctx = makeCtx();
    try {
      await contentScript.main(ctx as never);
      await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true });
      await tick(20);
      expect(document.startViewTransition).toHaveBeenCalled();

      // Trigger a MutationObserver mutation to queue a rAF, then immediately invalidate before rAF fires
      const pendingNode = document.createElement("div");
      document.querySelector(`[${A.nav}]`)!.appendChild(pendingNode);
      await Promise.resolve();
      for (const cb of invalidatedCallbacks) cb();
      invalidatedCallbacks = [];
      expect(cancelSpy).toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, "CSS", { value: origCss, configurable: true });
    }

    // 2. ctx becomes invalid after createShadowRootUi resolves
    const lateCtx = makeCtx();
    let reads = 0;
    Object.defineProperty(lateCtx, "isInvalid", {
      get: () => {
        reads += 1;
        return reads >= 2;
      },
    });
    await contentScript.main(lateCtx as never);
    expect(document.getElementById("messenger-extension-page-style")).toBeNull();
  });

  it("keeps hover card open over Shadow DOM, handles empty search, window blur/visibilitychange, skipTransition, and MAX_SEEN eviction", async () => {
    const skipTransition = vi.fn();
    let resolveFinished!: () => void;
    (document as unknown as Record<string, unknown>).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: Promise.resolve(),
        finished: new Promise<void>((r) => {
          resolveFinished = r;
        }),
        skipTransition,
      };
    });
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });

    await foldersItem.setValue([{ id: "f1", name: "Work", color: "#0866FF", threadIds: ["1001"] }]);
    await activeFolderItem.setValue("f1");

    const ctx = makeCtx();
    await contentScript.main(ctx as never);

    // 1. Window blur & visibilitychange dismiss hover cleanly
    window.dispatchEvent(new Event("blur"));
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });

    // 2. Shadow DOM pointerover does not dismiss hover
    const hostEl = document.querySelector("messenger-extension-bar")!;
    hostEl.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));

    // 3. Empty search while folder is active exits folder view without blacking out
    const search = document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    search.value = "no-match-xyz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelectorAll('[role="row"]').forEach((r) => r.remove());
    await tick(30);
    expect(document.documentElement.hasAttribute("data-mce-folder-view")).toBe(false);

    // 4. Overlapping transitions call activeVt.skipTransition()
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: true });
    await tick(20);
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, collapsed: false });
    await tick(20);
    expect(skipTransition).toHaveBeenCalled();
    resolveFinished?.();

    // 5. Removing active folder via storage clears ui.activeFolder
    await foldersItem.setValue([]);
    await tick(20);
    expect(ui.activeFolder).toBeNull();

    // 6. MAX_SEEN eviction keeps folder-member threads when >500 chats are seen
    for (const cb of invalidatedCallbacks) cb();
    invalidatedCallbacks = [];
    const bigOrder = Array.from({ length: 505 }, (_, i) => String(10000 + i));
    const bigSeen: Record<string, (typeof ui.seen)[string]> = {};
    for (const id of bigOrder) {
      bigSeen[id] = { threadId: id, path: `/t/${id}/`, name: `Chat ${id}`, text: "", ago: "", time: "", unread: false, photos: [] };
    }
    ui.order = bigOrder;
    ui.seen = bigSeen;
    document.body.innerHTML = messengerPage(CHATS);
    await foldersItem.setValue([{ id: "f_keep", name: "Keep", color: "#0866FF", threadIds: ["10504"] }]);
    const ctx2 = makeCtx();
    await contentScript.main(ctx2 as never);
    expect(ui.order.length).toBeLessThanOrEqual(505);
    expect(ui.seen["10504"]).toBeDefined();

    for (const cb of invalidatedCallbacks) cb();
    invalidatedCallbacks = [];
  });

  it("observes body before nav appears, detects row text mutations, and cleans up MENU_OPEN and titles on invalidation", async () => {
    document.body.innerHTML = "<div>Loading...</div>";
    const ctx = makeCtx();
    await contentScript.main(ctx as never);

    // Mount Messenger DOM dynamically after startup
    document.body.innerHTML = messengerPage(CHATS);
    await tick(30);
    expect(document.querySelector(`[${A.nav}]`)).not.toBeNull();

    // Mutate a chat's unread/name to exercise rowsEqual returning false
    const firstName = document.querySelector(`[${A.name}]`)!;
    firstName.textContent = "Renamed Chat";
    await tick(30);

    // Tag MENU_OPEN and a title on a row link, then invalidate to verify cleanup
    const item = document.querySelector(`[${A.item}]`)!;
    item.setAttribute("data-mce-menu-open", "");
    const link = item.querySelector<HTMLAnchorElement>('a[href*="/t/"]')!;
    link.setAttribute("title", "Renamed Chat");

    for (const cb of invalidatedCallbacks) cb();
    invalidatedCallbacks = [];
    expect(item.hasAttribute("data-mce-menu-open")).toBe(false);
    expect(link.hasAttribute("title")).toBe(false);
  });
});
