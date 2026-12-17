import { flushSync, mount, unmount } from 'svelte';
import { foldersOf, sanitizeThreadNames } from '@/lib/folders';
import {
  activeFolderItem,
  foldersItem,
  normalizeSettings,
  getSettings,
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
const FOLDER_VIEW = 'data-mce-folder-view';
const VIEW_TRANSITION = 'data-mce-vt';

function supportsViewTransition(): boolean {
  if (typeof document.startViewTransition !== 'function') return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('view-transition-class', 'mce-btn');
  }
  return true;
}

export default defineContentScript({
  matches: ['https://www.messenger.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',

  async main(ctx) {
    const [initialSettings, initialFolders, initialActiveFolder, initialThreadNames] = await Promise.all([
      getSettings(),
      foldersItem.getValue(),
      activeFolderItem.getValue(),
      threadNamesItem.getValue(),
    ]);
    if (ctx.isInvalid) return;

    ui.settings = initialSettings;
    ui.folders = initialFolders ?? [];
    ui.activeFolder = initialActiveFolder;
    ui.threadNames = sanitizeThreadNames(initialThreadNames);

    let latestSettings = ui.settings;
    let latestActiveFolder = ui.activeFolder;
    let last: ScanResult | null = null;
    let rowsKey = '';

    // ---------- folder bar, folder menu and hover card (Svelte, in a shadow root) ----------

    const bar = await createShadowRootUi(ctx, {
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

    const style = document.createElement('style');
    style.id = 'messenger-extension-page-style';
    style.textContent = pageCss;
    (document.head ?? document.documentElement).append(style);

    bar.shadowHost.setAttribute(A.own, '');
    let barMounted = false;

    // ---------- buttons in the "Chats" header, copied from Messenger's own ----------

    const buttons = document.createElement('div');
    buttons.setAttribute(A.own, '');
    buttons.setAttribute('data-mce-buttons', '');
    let privacyButton: HTMLElement | null = null;
    let collapseButton: HTMLElement | null = null;

    function placeButtons(result: ScanResult) {
      const header = result.nav ? findHeaderButtons(result.nav) : null;
      if (!header) return;
      if (!privacyButton || !collapseButton) {
        privacyButton = cloneHeaderButton(header.template, 'Hide chat photos', ICON_EYE_OFF, () =>
          updateSettings((s) => ({ privacy: !s.privacy })),
        );
        collapseButton = cloneHeaderButton(header.template, 'Collapse chat list', ICON_COLLAPSE, () =>
          updateSettings((s) => ({ collapsed: !s.collapsed })),
        );
        buttons.append(privacyButton, collapseButton);
      }
      const { collapsed, privacy } = ui.settings;

      // One icon in both states; when photos are hidden the button lights up, like a selected tab.
      setButtonLabel(privacyButton, privacy ? 'Show chat photos (Alt+Shift+P)' : 'Hide chat photos (Alt+Shift+P)');
      const privacyInner = privacyButton.firstElementChild as HTMLElement | null;
      if (privacyInner) {
        privacyInner.toggleAttribute('data-mce-on', privacy);
        privacyInner.setAttribute('aria-pressed', String(privacy));
      }

      setButtonLabel(collapseButton, collapsed ? 'Expand chat list (Alt+Shift+C)' : 'Collapse chat list (Alt+Shift+C)');
      setButtonIcon(collapseButton, collapsed ? 'expand' : 'collapse', collapsed ? ICON_EXPAND : ICON_COLLAPSE);

      // Expanded: before Messenger's own buttons. Collapsed: the header is hidden, so on top of the dock.
      if (collapsed) {
        const before = barMounted ? bar.shadowHost : result.listHost;
        if (before && buttons.nextElementSibling !== before) before.before(buttons);
      } else if (buttons.parentElement !== header.group || header.group.firstElementChild !== buttons) {
        header.group.prepend(buttons);
      }
    }

    // ---------- right-click a chat: folder menu ----------

    let menuItem: HTMLElement | null = null;

    function markMenuItem(item: HTMLElement | null) {
      menuItem?.removeAttribute(MENU_OPEN);
      menuItem = item;
      menuItem?.setAttribute(MENU_OPEN, '');
    }

    const onContextMenu = (e: MouseEvent) => {
      // Shift + right-click keeps the browser's own menu.
      if (e.shiftKey || !ui.settings.showFolders) return;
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

    // ---------- hover a chat: its whole last message ----------

    const onPointerOver = (e: PointerEvent) => {
      if (!ui.settings.hoverPreview || e.pointerType === 'touch') return;
      const item = itemAt(e.target);
      const id = item?.getAttribute(A.thread);
      if (!item || !id) return hoverLeave();
      hoverEnter(id, () => {
        const preview = previewOf(item);
        const nav = last?.nav;
        if (!preview || !nav || !item.isConnected) return null;
        return { ...preview, ...cardPosition(item.getBoundingClientRect(), nav.getBoundingClientRect()) };
      });
    };

    // Messenger's search results replace the list; the folder list steps aside while searching.
    const onSearchChange = () => schedule();

    let listeningOn: HTMLElement | null = null;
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
    }

    /** The folder list is drawn over Messenger's list; size changes move it along. */
    const resizes = new ResizeObserver(() => schedule());

    function searching(nav: HTMLElement | null): boolean {
      const input = nav ? findSearchInput(nav) : null;
      return !!input && (document.activeElement === input || !!input.value);
    }

    function updatePanel(result: ScanResult) {
      const listHost = result.listHost;
      if (!ui.folderView || !listHost || !barMounted) {
        if (ui.panel) ui.panel = null;
        return;
      }
      const host = bar.shadowHost.getBoundingClientRect();
      const list = listHost.getBoundingClientRect();
      // Messenger's rows are inset from the list (and leave room for its scrollbar); keep the last known inset.
      const link = result.rows[0]?.link.getBoundingClientRect();
      const box = {
        x: Math.round(list.left - host.left),
        y: Math.round(list.top - host.top),
        width: Math.round(list.width),
        height: Math.round(list.height),
        start: link?.width ? Math.round(link.left - list.left) : (ui.panel?.start ?? 8),
        end: link?.width ? Math.round(list.right - link.right) : (ui.panel?.end ?? 8),
      };
      const p = ui.panel;
      if (!p || (Object.keys(box) as (keyof typeof box)[]).some((k) => p[k] !== box[k])) ui.panel = box;
    }

    // ---------- animated layout changes ----------

    /**
     * Run a layout change inside a view transition (see page.css). To collapse
     * or expand, the chat list, conversation pane, header buttons and the
     * photos in view are named so each morphs on its own; a swap crossfades.
     */
    async function transition(update: () => void, kind: 'collapse' | 'expand' | 'swap') {
      const root = document.documentElement;
      // Messenger's own header buttons (Facebook, new message) only exist while expanded.
      // They fold into the collapse button and unfold out of it, so all four move as one set.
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
        // Collapse: from each button to where the collapse button lands. Expand: from where it was to each button.
        fold = folding.map((el, i) => {
          const [ax, ay] = center(kind === 'collapse' ? after : before.anchor!);
          const [bx, by] = center(kind === 'collapse' ? before.folding[i]! : el.getBoundingClientRect());
          return { x: Math.round(ax - bx), y: Math.round(ay - by) };
        });
      };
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
          // A named element is drawn above the page without its ancestors' clipping, so only
          // photos wholly inside the list's scroll area may glide; the rest move with the list.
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
        void vt.ready.then(() => animateFold(fold, kind)).catch(() => {});
        await vt.finished;
      } catch {
        if (!ran) run();
      } finally {
        for (const el of named) {
          el.style.removeProperty('view-transition-name');
          el.style.removeProperty('view-transition-class');
        }
        root.removeAttribute(VIEW_TRANSITION);
      }
    }

    /** The part of the viewport where `el` can show: its clipping ancestors up to `stop`, intersected. */
    function visibleArea(el: Element, stop: Element) {
      let top = 0;
      let left = 0;
      let bottom = innerHeight;
      let right = innerWidth;
      for (let n = el.parentElement; n; n = n.parentElement) {
        const style = getComputedStyle(n);
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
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

    /** Fold Messenger's header buttons into the collapse button, or unfold them out of it. */
    function animateFold(fold: { x: number; y: number }[], kind: 'collapse' | 'expand' | 'swap') {
      if (ctx.isInvalid) return;
      const style = getComputedStyle(document.documentElement);
      const spring = style.getPropertyValue('--mce-spring').trim() || 'ease';
      const smooth = style.getPropertyValue('--mce-smooth').trim() || 'ease';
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

    function folderViewFor(activeFolder: string | null, nav: HTMLElement | null) {
      return Boolean(
        ui.settings.showFolders && activeFolder && ui.folders.some((f) => f.id === activeFolder) && !searching(nav),
      );
    }

    // ---------- applying settings to the page ----------

    /** Keep stored names of chats that are in folders up to date. */
    function rememberNames(rows: RowInfo[]) {
      const changed: Record<string, string> = {};
      for (const row of rows) {
        const existing = Object.hasOwn(ui.threadNames, row.threadId) ? ui.threadNames[row.threadId] : undefined;
        if (row.name && existing !== row.name && foldersOf(ui.folders, row.threadId).length) {
          changed[row.threadId] = row.name;
        }
      }
      if (Object.keys(changed).length) {
        void updateThreadNames((current) => ({ ...current, ...changed }));
      }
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

      // With the hover card off, a collapsed dock still names each chat in a native tooltip.
      const result = scan(document, { titles: s.collapsed && !s.hoverPreview, labels: s.collapsed });
      last = result;
      listen(result.nav);

      const folderView = folderViewFor(ui.activeFolder, result.nav);
      if (ui.folderView !== folderView) ui.folderView = folderView;
      root.toggleAttribute(FOLDER_VIEW, folderView);
      const current = threadIdFromHref(location.pathname);
      if (ui.current !== current) ui.current = current;

      if (result.listHost) {
        if (!barMounted) {
          bar.mount();
          barMounted = true;
        } else if (bar.shadowHost.nextElementSibling !== result.listHost) {
          // Messenger re-rendered the sidebar: move the bar (and its live state) back into place.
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
      const key = JSON.stringify(rows);
      if (key !== rowsKey) {
        rowsKey = key;
        ui.rows = rows;
        // Remember every chat seen, so a folder can list chats Messenger has stopped rendering.
        const seen = { ...ui.seen };
        for (const row of rows) seen[row.threadId] = row;
        ui.seen = seen;
        ui.order = mergeOrder(ui.order, rows.map((r) => r.threadId));
        rememberNames(rows);
      }
    }

    let rafId = 0;
    function schedule() {
      if (rafId || ctx.isInvalid) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        apply();
      });
    }

    const syncLatest = () => {
      ui.settings = latestSettings;
      ui.activeFolder = latestActiveFolder;
      apply();
    };

    const unwatch = [
      settingsItem.watch((v) => {
        const next = normalizeSettings(v);
        const layout = next.collapsed !== latestSettings.collapsed;
        latestSettings = next;
        hoverLeave();
        if (layout) void transition(syncLatest, next.collapsed ? 'collapse' : 'expand');
        else syncLatest();
      }),
      foldersItem.watch((v) => {
        ui.folders = v ?? [];
        if (ui.activeFolder && !ui.folders.some((f) => f.id === ui.activeFolder)) {
          latestActiveFolder = null;
          void activeFolderItem.setValue(null);
        }
        rowsKey = '';
        schedule();
      }),
      activeFolderItem.watch((v) => {
        // Between "All" and a folder the lists swap, so the page crossfades; between folders the rows move themselves.
        const swaps = folderViewFor(v, last?.nav ?? null) !== ui.folderView;
        latestActiveFolder = v;
        if (swaps) void transition(syncLatest, 'swap');
        else syncLatest();
      }),
      threadNamesItem.watch((v) => {
        ui.threadNames = sanitizeThreadNames(v);
      }),
    ];

    // ---------- typing in the extension's own text fields ----------

    /*
     * Messenger has single-key shortcuts. Its handlers see a keypress in a shadow
     * root as coming from the shadow host, not from a text field, so they take
     * letters as shortcuts and cancel them. The window's capture phase runs before
     * any of Messenger's listeners: key events from our fields stop there, so the
     * browser still types the character, and a copy that stays inside the shadow
     * root (composed: false) is sent to the field for our own handlers (Enter to
     * save). Escape is left alone so it still closes our menus.
     */
    const KEY_EVENTS = ['keydown', 'keypress', 'keyup'] as const;
    const guardKeys = (e: KeyboardEvent) => {
      if (!e.isTrusted || e.key === 'Escape') return;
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
      // A handler that cancels the copy (say, Enter in a form) cancels the real key too.
      if (!field.dispatchEvent(copy)) e.preventDefault();
    };
    for (const type of KEY_EVENTS) window.addEventListener(type, guardKeys, true);

    const observer = new MutationObserver(schedule);
    observer.observe(document.body ?? document.documentElement, { childList: true, subtree: true, characterData: true });
    apply();

    ctx.onInvalidated(() => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      cancelPendingNav();
      observer.disconnect();
      for (const type of KEY_EVENTS) window.removeEventListener(type, guardKeys, true);
      unwatch.forEach((stop) => stop());
      listen(null);
      hoverLeave();
      markMenuItem(null);
      ui.picker = null;
      ui.panel = null;
      barMounted = false;
      const root = document.documentElement;
      root.removeAttribute(FOLDER_VIEW);
      root.removeAttribute(VIEW_TRANSITION);
      bar.remove();
      style.remove();
      for (const attr of [...Object.values(ROOT_FLAGS), 'data-mce-initials-style']) root.removeAttribute(attr);
      for (const prop of ['--mce-dock-width', '--mce-initials-bg', '--mce-initials-fg']) root.style.removeProperty(prop);
      document.querySelectorAll(`[${MENU_OPEN}]`).forEach((el) => el.removeAttribute(MENU_OPEN));
      document.querySelectorAll(`[${A.labelled}]`).forEach((el) => {
        el.removeAttribute('aria-label');
        el.removeAttribute(A.labelled);
      });
      document.querySelectorAll(`[${A.own}]`).forEach((el) => el.remove());
    });
  },
});
