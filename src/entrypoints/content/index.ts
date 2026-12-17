import { flushSync, mount, unmount } from 'svelte';
import { foldersOf, normalizeFolders, sanitizeThreadNames } from '@/lib/folders';
import {
  activeFolderItem,
  DEFAULT_SETTINGS,
  foldersItem,
  getFolders,
  getSettings,
  normalizeSettings,
  settingsItem,
  threadNamesItem,
  updateSettings,
  updateThreadNames,
} from '@/lib/storage';
import { reducedMotion } from '@/lib/motion';
import { mergeOrder } from '@/lib/order';
import { textOn, threadIdFromHref } from '@/lib/text';
import { cancelPendingNav } from './actions';
import {
  A,
  cloneHeaderButton,
  findHeaderButtons,
  findPane,
  findSearchInput,
  itemAt,
  previewOf,
  scan,
  searchInputValue,
  setButtonIcon,
  setButtonLabel,
  type ScanResult,
} from './dom';
import FolderBar from './FolderBar.svelte';
import { cardPosition, hoverEnter, hoverLeave } from './hover';
import { ICON_COLLAPSE, ICON_EXPAND, ICON_EYE_OFF } from './icons';
import pageCss from './page.css?inline';
import { ui, type RowInfo } from './state.svelte';

const ROOT_FLAGS = {
  collapsed: 'data-mce-collapsed',
  privacy: 'data-mce-privacy',
  blurNames: 'data-mce-blur-names',
  blurPreviews: 'data-mce-blur-previews',
  showFolders: 'data-mce-folders',
} as const;

const MENU_OPEN = 'data-mce-menu-open';
const ignore = () => {};
const FOLDER_VIEW = 'data-mce-folder-view';
const VIEW_TRANSITION = 'data-mce-vt';
const MAX_SEEN = 500;

function supportsViewTransition(): boolean {
  if (typeof document.startViewTransition !== 'function') return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('view-transition-class', 'mce-btn');
  }
  return true;
}

function rowsEqual(a: readonly RowInfo[], b: readonly RowInfo[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.threadId !== y.threadId ||
      x.name !== y.name ||
      x.unread !== y.unread ||
      x.text !== y.text ||
      x.time !== y.time ||
      x.ago !== y.ago ||
      x.path !== y.path ||
      x.photos.length !== y.photos.length ||
      x.photos[0] !== y.photos[0] ||
      x.photos[1] !== y.photos[1]
    ) {
      return false;
    }
  }
  return true;
}

export default defineContentScript({
  matches: ['https://www.messenger.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',

  async main(ctx) {
    let latestSettings = { ...DEFAULT_SETTINGS };
    let latestActiveFolder: string | null = null;
    let last: ScanResult | null = null;
    let prevRows: RowInfo[] = [];
    let forceRowSync = false;
    let barMounted = false;
    let bar: Awaited<ReturnType<typeof createShadowRootUi>> | null = null;
    let style: HTMLStyleElement | null = null;
    let activeVt: ViewTransition | null = null;
    let rafId = 0;
    let listeningOn: HTMLElement | null = null;
    let observingTarget: Node | null = null;
    let observingNav = false;
    let menuItem: HTMLElement | null = null;
    let settingsWatched = false;
    let foldersWatched = false;
    let activeWatched = false;
    let namesWatched = false;

    const buttons = document.createElement('div');
    buttons.setAttribute(A.own, '');
    buttons.setAttribute('data-mce-buttons', '');
    let privacyButton: HTMLElement | null = null;
    let collapseButton: HTMLElement | null = null;

    const onWindowDismiss = () => hoverLeave();
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') hoverLeave();
    };
    const onSearchChange = () => schedule();
    const resizes = new ResizeObserver(() => schedule());
    const observer = new MutationObserver(schedule);
    const KEY_EVENTS = ['keydown', 'keypress', 'keyup'] as const;

    const unwatch: (() => void)[] = [];

    function markMenuItem(item: HTMLElement | null) {
      menuItem?.removeAttribute(MENU_OPEN);
      menuItem = item;
      menuItem?.setAttribute(MENU_OPEN, '');
    }

    const onContextMenu = (e: MouseEvent) => {
      // Shift + right-click keeps the browser's own menu; keyboard Shift+F10 (button !== 2) still opens ours.
      if ((e.shiftKey && e.button === 2) || !ui.settings.showFolders) return;
      const item = itemAt(e.target);
      const threadId = item?.getAttribute(A.thread);
      if (!item || !threadId) return;
      e.preventDefault();
      hoverLeave();
      // Opened by keyboard (menu key, Shift+F10) there is no pointer position; use the row.
      let { clientX: x, clientY: y } = e;
      if (!x && !y) {
        const r = item.getBoundingClientRect();
        x = r.left + 24;
        y = r.bottom;
      }
      markMenuItem(item);
      ui.picker = { threadId, x, y };
    };

    const onPointerOver = (e: PointerEvent) => {
      if (!ui.settings.hoverPreview || e.pointerType === 'touch') return;
      // Ignore composed pointerover events bubbling out of the FolderBar/FolderList shadow host.
      if (bar && (e.target === bar.shadowHost || (e.target instanceof Node && bar.shadowHost.contains(e.target)))) {
        return;
      }
      const item = itemAt(e.target);
      const id = item?.getAttribute(A.thread);
      if (!item || !id) return hoverLeave();
      hoverEnter(id, () => {
        const preview = previewOf(item);
        const nav = last?.nav;
        if (!preview || !nav || !nav.isConnected || !item.isConnected) return null;
        return { ...preview, ...cardPosition(item.getBoundingClientRect(), nav.getBoundingClientRect()) };
      });
    };

    const guardKeys = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.key === 'Escape' || !bar) return;
      const field = e.composedPath()[0];
      if (!(field instanceof HTMLElement) || !bar.shadowHost.shadowRoot?.contains(field)) return;
      if (!field.matches('input, textarea, [contenteditable=""], [contenteditable="true"]')) return;
      e.stopImmediatePropagation();
      const copy = new KeyboardEvent(e.type, {
        key: e.key,
        code: e.code,
        location: e.location,
        repeat: e.repeat,
        isComposing: e.isComposing,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        bubbles: true,
        cancelable: true,
        composed: false,
      });
      if (!field.dispatchEvent(copy)) e.preventDefault();
    };

    function listen(nav: HTMLElement | null) {
      if (nav === listeningOn) return;
      listeningOn?.removeEventListener('contextmenu', onContextMenu);
      listeningOn?.removeEventListener('pointerover', onPointerOver);
      listeningOn?.removeEventListener('pointerleave', hoverLeave);
      listeningOn?.removeEventListener('scroll', hoverLeave, true);
      for (const type of ['focusin', 'focusout', 'input'] as const) listeningOn?.removeEventListener(type, onSearchChange);
      resizes.disconnect();
      listeningOn = nav;
      nav?.addEventListener('contextmenu', onContextMenu);
      nav?.addEventListener('pointerover', onPointerOver);
      nav?.addEventListener('pointerleave', hoverLeave);
      nav?.addEventListener('scroll', hoverLeave, true);
      for (const type of ['focusin', 'focusout', 'input'] as const) nav?.addEventListener(type, onSearchChange);
      if (nav) resizes.observe(nav);
      if (barMounted && bar) resizes.observe(bar.shadowHost);
    }

    function updateObserver(nav: HTMLElement | null) {
      const target = nav && nav.isConnected ? nav : (document.body ?? document.documentElement);
      const isNav = target === nav;
      if (observingTarget === target && observingNav === isNav) return;
      observer.disconnect();
      observingTarget = target;
      observingNav = isNav;
      if (isNav) {
        observer.observe(target, { childList: true, subtree: true, characterData: true });
      } else {
        // Only watch structural additions when nav is missing so typing in the composer does not trigger scans.
        observer.observe(target, { childList: true, subtree: true });
      }
    }

    // Register teardown immediately before any await so startup failures or early invalidation cannot leak.
    ctx.onInvalidated(() => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      activeVt?.skipTransition?.();
      activeVt = null;
      cancelPendingNav();
      observer.disconnect();
      observingTarget = null;
      for (const type of KEY_EVENTS) window.removeEventListener(type, guardKeys, true);
      window.removeEventListener('blur', onWindowDismiss);
      window.removeEventListener('resize', onWindowDismiss);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unwatch.forEach((stop) => stop());
      listen(null);
      hoverLeave();
      markMenuItem(null);
      barMounted = false;
      bar?.remove();
      style?.remove();
      const root = document.documentElement;
      root.removeAttribute(FOLDER_VIEW);
      root.removeAttribute(VIEW_TRANSITION);
      for (const attr of [...Object.values(ROOT_FLAGS), 'data-mce-initials-style']) root.removeAttribute(attr);
      for (const prop of ['--mce-dock-width', '--mce-initials-bg', '--mce-initials-fg']) root.style.removeProperty(prop);
      document.querySelectorAll(`[${MENU_OPEN}]`).forEach((el) => el.removeAttribute(MENU_OPEN));
      document.querySelectorAll(`[${A.labelled}]`).forEach((el) => {
        el.removeAttribute('aria-label');
        el.removeAttribute(A.labelled);
      });
      document.querySelectorAll(`[${A.item}] a[href*="/t/"][title]`).forEach((el) => el.removeAttribute('title'));
      for (const attr of Object.values(A)) {
        if (attr === A.own) continue;
        document.querySelectorAll(`[${attr}]`).forEach((el) => el.removeAttribute(attr));
      }
      document.querySelectorAll(`[${A.own}]`).forEach((el) => el.remove());
      ui.settings = { ...DEFAULT_SETTINGS };
      ui.folders = [];
      ui.activeFolder = null;
      ui.threadNames = {};
      ui.rows = [];
      ui.seen = {};
      ui.order = [];
      ui.current = null;
      ui.folderView = false;
      ui.panel = null;
      ui.picker = null;
      ui.hover = null;
    });

    // Subscribe before initial storage read so updates during startup are never dropped.
    const syncLatest = () => {
      ui.settings = latestSettings;
      ui.activeFolder = latestActiveFolder;
      apply();
    };

    unwatch.push(
      settingsItem.watch((v) => {
        settingsWatched = true;
        const next = normalizeSettings(v);
        const layout = next.collapsed !== latestSettings.collapsed;
        latestSettings = next;
        hoverLeave();
        if (layout) void transition(syncLatest, next.collapsed ? 'collapse' : 'expand');
        else syncLatest();
      }),
      foldersItem.watch((v) => {
        foldersWatched = true;
        ui.folders = normalizeFolders(v);
        if (ui.activeFolder && !ui.folders.some((f) => f.id === ui.activeFolder)) {
          latestActiveFolder = null;
          void activeFolderItem.setValue(null).catch(ignore);
        }
        forceRowSync = true;
        schedule();
      }),
      activeFolderItem.watch((v) => {
        activeWatched = true;
        hoverLeave();
        const swaps = folderViewFor(v, last?.nav ?? null, last?.listHost ?? null) !== ui.folderView;
        latestActiveFolder = v;
        if (swaps) void transition(syncLatest, 'swap');
        else syncLatest();
      }),
      threadNamesItem.watch((v) => {
        namesWatched = true;
        ui.threadNames = sanitizeThreadNames(v);
      }),
    );

    const [initialSettings, initialFolders, initialActiveFolder, initialThreadNames] = await Promise.all([
      getSettings(),
      getFolders(),
      activeFolderItem.getValue(),
      threadNamesItem.getValue(),
    ]);
    if (ctx.isInvalid) return;

    if (!settingsWatched) {
      ui.settings = initialSettings;
      latestSettings = initialSettings;
    }
    if (!foldersWatched) ui.folders = initialFolders;
    if (!activeWatched) {
      ui.activeFolder = initialActiveFolder;
      latestActiveFolder = initialActiveFolder;
    }
    if (!namesWatched) ui.threadNames = sanitizeThreadNames(initialThreadNames);

    bar = await createShadowRootUi(ctx, {
      name: 'messenger-extension-bar',
      position: 'inline',
      inheritStyles: true,
      anchor: () => last?.listHost ?? null,
      append: 'before',
      onMount: (container) => mount(FolderBar, { target: container }),
      onRemove: (app) => {
        if (app) unmount(app);
      },
    });
    if (ctx.isInvalid) {
      bar.remove();
      return;
    }

    style = document.createElement('style');
    style.id = 'messenger-extension-page-style';
    style.textContent = pageCss;
    (document.head ?? document.documentElement).append(style);
    bar.shadowHost.setAttribute(A.own, '');

    function placeButtons(result: ScanResult) {
      const header = result.nav ? findHeaderButtons(result.nav) : null;
      if (header && (!privacyButton || !collapseButton)) {
        privacyButton = cloneHeaderButton(header.template, 'Hide chat photos', ICON_EYE_OFF, () => {
          void updateSettings((s) => ({ privacy: !s.privacy })).catch(ignore);
        });
        collapseButton = cloneHeaderButton(header.template, 'Collapse chat list', ICON_COLLAPSE, () => {
          void updateSettings((s) => ({ collapsed: !s.collapsed })).catch(ignore);
        });
        buttons.append(privacyButton, collapseButton);
      }
      if (!privacyButton || !collapseButton) return;
      const { collapsed, privacy } = ui.settings;

      setButtonLabel(privacyButton, privacy ? 'Show chat photos' : 'Hide chat photos');
      const privacyInner = privacyButton.firstElementChild as HTMLElement | null;
      if (privacyInner) {
        privacyInner.toggleAttribute('data-mce-on', privacy);
        privacyInner.setAttribute('aria-pressed', String(privacy));
      }

      setButtonLabel(collapseButton, collapsed ? 'Expand chat list' : 'Collapse chat list');
      setButtonIcon(collapseButton, collapsed ? 'expand' : 'collapse', collapsed ? ICON_EXPAND : ICON_COLLAPSE);

      // Expanded: before Messenger's own buttons. Collapsed: keep buttons on top of the dock even if header is hidden/unmounted.
      if (collapsed) {
        const before = barMounted && bar ? bar.shadowHost : result.listHost;
        if (before && buttons.nextElementSibling !== before) before.before(buttons);
      } else if (header && (buttons.parentElement !== header.group || header.group.firstElementChild !== buttons)) {
        header.group.prepend(buttons);
      }
    }

    function searching(nav: HTMLElement | null): boolean {
      const input = nav ? findSearchInput(nav) : null;
      return !!input && (document.activeElement === input || !!searchInputValue(input));
    }

    function updatePanel(result: ScanResult) {
      const listHost = result.listHost;
      if (!ui.folderView || !listHost || !barMounted || !bar) {
        if (ui.panel) ui.panel = null;
        return;
      }
      const host = bar.shadowHost.getBoundingClientRect();
      const list = listHost.getBoundingClientRect();
      const link = result.rows[0]?.link.getBoundingClientRect();
      const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
      const leftInset = link?.width ? Math.round(link.left - list.left) : undefined;
      const rightInset = link?.width ? Math.round(list.right - link.right) : undefined;
      const box = {
        x: Math.round(list.left - host.left),
        y: Math.round(list.top - host.top),
        width: Math.round(list.width),
        height: Math.round(list.height),
        start: (rtl ? rightInset : leftInset) ?? ui.panel?.start ?? 8,
        end: (rtl ? leftInset : rightInset) ?? ui.panel?.end ?? 8,
      };
      const p = ui.panel;
      if (!p || (Object.keys(box) as (keyof typeof box)[]).some((k) => p[k] !== box[k])) ui.panel = box;
    }

    async function transition(update: () => void, kind: 'collapse' | 'expand' | 'swap') {
      const root = document.documentElement;
      const anchor = collapseButton?.firstElementChild ?? null;
      const header = kind !== 'swap' && last?.nav ? findHeaderButtons(last.nav) : null;
      const folding = header
        ? Array.from(header.group.children)
            .filter((c) => c !== buttons)
            .map((c) => c.firstElementChild)
            .filter((el): el is HTMLElement => el instanceof HTMLElement)
            .slice(0, 4)
        : [];
      const center = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;
      const before = { anchor: anchor?.getBoundingClientRect(), folding: folding.map((el) => el.getBoundingClientRect()) };
      let fold: { x: number; y: number }[] = [];
      let ran = false;
      const run = () => {
        ran = true;
        if (ctx.isInvalid) return;
        update();
        flushSync();
        const after = anchor?.getBoundingClientRect();
        if (!before.anchor || !after) return;
        fold = folding.map((el, i) => {
          const [ax, ay] = center(kind === 'collapse' ? after : before.anchor!);
          const [bx, by] = center(kind === 'collapse' ? before.folding[i]! : el.getBoundingClientRect());
          return { x: Math.round(ax - bx), y: Math.round(ay - by) };
        });
      };
      if (activeVt) {
        activeVt.skipTransition?.();
        activeVt = null;
      }
      if (!supportsViewTransition() || reducedMotion() || document.visibilityState !== 'visible' || root.hasAttribute(VIEW_TRANSITION)) {
        run();
        return;
      }
      const named: HTMLElement[] = [];
      const name = (el: Element | null | undefined, value: string, cls?: string) => {
        if (!(el instanceof HTMLElement)) return;
        el.style.setProperty('view-transition-name', value);
        if (cls) el.style.setProperty('view-transition-class', cls);
        named.push(el);
      };
      if (kind !== 'swap' && last?.nav) {
        name(last.nav, 'mce-list');
        name(findPane(last.nav), 'mce-pane');
        name(privacyButton?.firstElementChild, 'mce-btn-0', 'mce-btn');
        name(collapseButton?.firstElementChild, 'mce-btn-1', 'mce-btn');
        folding.forEach((el, i) => name(el, `mce-fold-${i}`, 'mce-fold'));
        if (!ui.folderView && last.rows.length) {
          const nav = last.nav;
          const list = nav.getBoundingClientRect();
          let i = 0;
          for (const row of last.rows) {
            const avatar = row.link.querySelector(`[${A.avatar}]`);
            const r = avatar?.getBoundingClientRect();
            if (!avatar || !r || !r.width || r.bottom < list.top || r.top > list.bottom) continue;
            const view = visibleArea(avatar, nav);
            if (r.top < view.top || r.bottom > view.bottom || r.left < view.left || r.right > view.right) continue;
            name(avatar, `mce-av-${i++}`, 'mce-glide');
            if (i >= 24) break;
          }
        }
      }
      root.setAttribute(VIEW_TRANSITION, kind);
      try {
        const vt = document.startViewTransition(run);
        activeVt = vt;
        void vt.ready.then(() => animateFold(fold, kind)).catch(ignore);
        await vt.finished;
      } catch {
        if (!ran) run();
      } finally {
        activeVt = null;
        for (const el of named) {
          el.style.removeProperty('view-transition-name');
          el.style.removeProperty('view-transition-class');
        }
        root.removeAttribute(VIEW_TRANSITION);
      }
    }

    function visibleArea(el: Element, stop: Element) {
      let top = 0;
      let left = 0;
      let bottom = innerHeight;
      let right = innerWidth;
      for (let n = el.parentElement; n; n = n.parentElement) {
        const computed = getComputedStyle(n);
        if (computed.overflowX !== 'visible' || computed.overflowY !== 'visible') {
          const r = n.getBoundingClientRect();
          top = Math.max(top, r.top);
          left = Math.max(left, r.left);
          bottom = Math.min(bottom, r.bottom);
          right = Math.min(right, r.right);
        }
        if (n === stop) break;
      }
      return { top, left, bottom, right };
    }

    function animateFold(fold: { x: number; y: number }[], kind: 'collapse' | 'expand' | 'swap') {
      if (ctx.isInvalid) return;
      const computed = getComputedStyle(document.documentElement);
      const spring = computed.getPropertyValue('--mce-spring').trim() || 'ease';
      const smooth = computed.getPropertyValue('--mce-smooth').trim() || 'ease';
      fold.forEach(({ x, y }, i) => {
        const away = `translate(${x}px, ${y}px) scale(0.5)`;
        const animate = (pseudo: string, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
          try {
            document.documentElement.animate(keyframes, { ...options, pseudoElement: pseudo, fill: 'both' });
          } catch {
            // Browsers that cannot animate view-transition pseudo-elements keep the plain fade.
          }
        };
        const delay = i * 28;
        if (kind === 'collapse') {
          const pseudo = `::view-transition-old(mce-fold-${i})`;
          animate(pseudo, [{ transform: 'none' }, { transform: away }], { duration: 620, easing: spring, delay });
          animate(pseudo, [{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: smooth, delay: delay + 60 });
        } else if (kind === 'expand') {
          const pseudo = `::view-transition-new(mce-fold-${i})`;
          animate(pseudo, [{ transform: away }, { transform: 'none' }], { duration: 620, easing: spring, delay });
          animate(pseudo, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: smooth, delay: delay + 80 });
        }
      });
    }

    function folderViewFor(activeFolder: string | null, nav: HTMLElement | null, listHost: HTMLElement | null) {
      return Boolean(
        listHost &&
          ui.settings.showFolders &&
          activeFolder &&
          ui.folders.some((f) => f.id === activeFolder) &&
          !searching(nav),
      );
    }

    function rememberNames(rows: RowInfo[]) {
      const changed: Record<string, string> = {};
      for (const row of rows) {
        const existing = Object.hasOwn(ui.threadNames, row.threadId) ? ui.threadNames[row.threadId] : undefined;
        if (row.name && existing !== row.name && foldersOf(ui.folders, row.threadId).length) {
          changed[row.threadId] = row.name;
        }
      }
      if (Object.keys(changed).length) {
        void updateThreadNames((current) => ({ ...current, ...changed })).catch(ignore);
      }
    }

    function pruneSeenCache(order: string[], seen: Record<string, RowInfo>): { order: string[]; seen: Record<string, RowInfo> } {
      if (order.length <= MAX_SEEN) return { order, seen };
      const protectedIds = new Set(ui.folders.flatMap((f) => f.threadIds));
      const nextOrder: string[] = [];
      for (const id of order) {
        if (nextOrder.length < MAX_SEEN || protectedIds.has(id)) nextOrder.push(id);
      }
      const keep = new Set(nextOrder);
      const nextSeen: Record<string, RowInfo> = {};
      for (const [id, info] of Object.entries(seen)) {
        if (keep.has(id)) nextSeen[id] = info;
      }
      return { order: nextOrder, seen: nextSeen };
    }

    function setRootProperty(name: string, value: string) {
      const root = document.documentElement;
      if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
    }

    function apply() {
      if (ctx.isInvalid) return;
      const root = document.documentElement;
      const s = ui.settings;
      for (const [key, attr] of Object.entries(ROOT_FLAGS)) {
        root.toggleAttribute(attr, Boolean(s[key as keyof typeof ROOT_FLAGS]));
      }
      if (root.getAttribute('data-mce-initials-style') !== s.initialsStyle) {
        root.setAttribute('data-mce-initials-style', s.initialsStyle);
      }
      setRootProperty('--mce-dock-width', `${s.dockWidth}px`);
      setRootProperty('--mce-initials-bg', s.initialsColor);
      setRootProperty('--mce-initials-fg', textOn(s.initialsColor));

      const result = scan(document, { titles: s.collapsed && !s.hoverPreview, labels: s.collapsed });
      last = result;
      listen(result.nav);
      updateObserver(result.nav);

      const folderView = folderViewFor(ui.activeFolder, result.nav, result.listHost);
      if (ui.folderView !== folderView) ui.folderView = folderView;
      root.toggleAttribute(FOLDER_VIEW, folderView);
      const current = threadIdFromHref(location.pathname);
      if (ui.current !== current) ui.current = current;

      if (result.listHost && bar) {
        if (!barMounted) {
          bar.mount();
          barMounted = true;
          resizes.observe(bar.shadowHost);
        } else if (bar.shadowHost.nextElementSibling !== result.listHost) {
          result.listHost.before(bar.shadowHost);
        }
        placeButtons(result);
      }
      updatePanel(result);

      if (!ui.picker && menuItem) markMenuItem(null);

      const rows: RowInfo[] = result.rows.map(({ threadId, name, unread, text, time, ago, photos, path }) => ({
        threadId,
        name,
        unread,
        text,
        time,
        ago,
        photos,
        path,
      }));
      if (forceRowSync || !rowsEqual(rows, prevRows)) {
        forceRowSync = false;
        prevRows = rows;
        ui.rows = rows;
        const nextSeen = { ...ui.seen };
        for (const row of rows) nextSeen[row.threadId] = row;
        const nextOrder = mergeOrder(ui.order, rows.map((r) => r.threadId));
        const pruned = pruneSeenCache(nextOrder, nextSeen);
        ui.seen = pruned.seen;
        ui.order = pruned.order;
        rememberNames(rows);
      }
    }

    function schedule() {
      if (rafId || ctx.isInvalid) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        apply();
      });
    }

    for (const type of KEY_EVENTS) window.addEventListener(type, guardKeys, true);
    window.addEventListener('blur', onWindowDismiss);
    window.addEventListener('resize', onWindowDismiss);
    document.addEventListener('visibilitychange', onVisibilityChange);

    apply();
  },
});
