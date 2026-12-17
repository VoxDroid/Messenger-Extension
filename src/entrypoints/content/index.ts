import { mount, unmount } from 'svelte';
import { foldersOf } from '@/lib/folders';
import {
  activeFolderItem,
  foldersItem,
  normalizeSettings,
  getSettings,
  settingsItem,
  threadNamesItem,
  updateSettings,
} from '@/lib/storage';
import { textOn } from '@/lib/text';
import {
  A,
  applyFilter,
  cloneHeaderButton,
  findHeaderButtons,
  itemAt,
  previewOf,
  scan,
  setButtonIcon,
  setButtonLabel,
  type ScanResult,
} from './dom';
import FolderBar from './FolderBar.svelte';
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
/** How long the pointer rests on a chat before its last message shows. */
const HOVER_DELAY = 450;

export default defineContentScript({
  matches: ['https://www.messenger.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',

  async main(ctx) {
    const style = document.createElement('style');
    style.id = 'messenger-extension-page-style';
    style.textContent = pageCss;
    (document.head ?? document.documentElement).append(style);

    [ui.settings, ui.folders, ui.activeFolder, ui.threadNames] = await Promise.all([
      getSettings(),
      foldersItem.getValue(),
      activeFolderItem.getValue(),
      threadNamesItem.getValue(),
    ]);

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
          updateSettings({ privacy: !ui.settings.privacy }),
        );
        collapseButton = cloneHeaderButton(header.template, 'Collapse chat list', ICON_COLLAPSE, () =>
          updateSettings({ collapsed: !ui.settings.collapsed }),
        );
        buttons.append(privacyButton, collapseButton);
      }
      const { collapsed, privacy } = ui.settings;

      // One icon in both states; when photos are hidden the button lights up, like a selected tab.
      setButtonLabel(privacyButton, privacy ? 'Show chat photos (Alt+Shift+P)' : 'Hide chat photos (Alt+Shift+P)');
      const privacyInner = privacyButton.firstElementChild as HTMLElement;
      privacyInner.toggleAttribute('data-mce-on', privacy);
      privacyInner.setAttribute('aria-pressed', String(privacy));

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
      hideHover();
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

    let hoverTimer = 0;
    let hoverItem: HTMLElement | null = null;

    function hideHover() {
      clearTimeout(hoverTimer);
      hoverItem = null;
      if (ui.hover) ui.hover = null;
    }

    function showHover(item: HTMLElement) {
      const preview = previewOf(item);
      const nav = last?.nav;
      if (!preview || !nav || ui.picker) return;
      const row = item.getBoundingClientRect();
      ui.hover = { ...preview, x: nav.getBoundingClientRect().right + 8, y: row.top };
    }

    const onPointerOver = (e: PointerEvent) => {
      if (!ui.settings.hoverPreview || e.pointerType === 'touch') return;
      const item = itemAt(e.target);
      if (item === hoverItem) return;
      hideHover();
      if (!item) return;
      hoverItem = item;
      hoverTimer = window.setTimeout(() => showHover(item), HOVER_DELAY);
    };

    const onPointerLeave = () => hideHover();

    let listeningOn: HTMLElement | null = null;
    function listen(nav: HTMLElement | null) {
      if (nav === listeningOn) return;
      listeningOn?.removeEventListener('contextmenu', onContextMenu);
      listeningOn?.removeEventListener('pointerover', onPointerOver);
      listeningOn?.removeEventListener('pointerleave', onPointerLeave);
      listeningOn?.removeEventListener('scroll', hideHover, true);
      listeningOn = nav;
      nav?.addEventListener('contextmenu', onContextMenu);
      nav?.addEventListener('pointerover', onPointerOver);
      nav?.addEventListener('pointerleave', onPointerLeave);
      nav?.addEventListener('scroll', hideHover, true);
    }

    // ---------- applying settings to the page ----------

    /** Keep stored names of chats that are in folders up to date. */
    function rememberNames(rows: RowInfo[]) {
      const changed: Record<string, string> = {};
      for (const row of rows) {
        if (row.name && ui.threadNames[row.threadId] !== row.name && foldersOf(ui.folders, row.threadId).length) {
          changed[row.threadId] = row.name;
        }
      }
      if (Object.keys(changed).length) void threadNamesItem.setValue({ ...ui.threadNames, ...changed });
    }

    function setRootProperty(name: string, value: string) {
      const root = document.documentElement;
      if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
    }

    function apply() {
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

      const active = s.showFolders ? ui.folders.find((f) => f.id === ui.activeFolder) : undefined;
      applyFilter(result.rows, active ? new Set(active.threadIds) : null);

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

      if (!ui.picker && menuItem) markMenuItem(null);
      if (hoverItem && !hoverItem.isConnected) hideHover();

      const rows = result.rows.map(({ threadId, name, unread }) => ({ threadId, name, unread }));
      const key = JSON.stringify(rows);
      if (key !== rowsKey) {
        rowsKey = key;
        ui.rows = rows;
        rememberNames(rows);
      }
    }

    let queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        apply();
      });
    }

    const unwatch = [
      settingsItem.watch((v) => {
        ui.settings = normalizeSettings(v);
        hideHover();
        schedule();
      }),
      foldersItem.watch((v) => {
        ui.folders = v ?? [];
        if (ui.activeFolder && !ui.folders.some((f) => f.id === ui.activeFolder)) {
          void activeFolderItem.setValue(null);
        }
        rowsKey = '';
        schedule();
      }),
      activeFolderItem.watch((v) => {
        ui.activeFolder = v;
        schedule();
      }),
      threadNamesItem.watch((v) => {
        ui.threadNames = v ?? {};
      }),
    ];

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    apply();

    ctx.onInvalidated(() => {
      observer.disconnect();
      unwatch.forEach((stop) => stop());
      listen(null);
      hideHover();
      bar.remove();
      style.remove();
      const root = document.documentElement;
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
