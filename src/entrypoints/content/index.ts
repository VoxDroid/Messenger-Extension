import { mount, unmount } from 'svelte';
import { foldersOf } from '@/lib/folders';
import { OPEN_MENU_MESSAGE } from '@/lib/messages';
import {
  activeFolderItem,
  DEFAULT_SETTINGS,
  foldersItem,
  getSettings,
  settingsItem,
  threadNamesItem,
  updateSettings,
} from '@/lib/storage';
import {
  A,
  applyFilter,
  cloneHeaderButton,
  ensureFolderButtons,
  findHeaderButtons,
  scan,
  setButtonIcon,
  setButtonLabel,
  type ScanResult,
} from './dom';
import FolderBar from './FolderBar.svelte';
import { ICON_COLLAPSE, ICON_EXPAND, ICON_MENU } from './icons';
import pageCss from './page.css?inline';
import { ui, type RowInfo } from './state.svelte';

const ROOT_FLAGS = {
  collapsed: 'data-mce-collapsed',
  privacy: 'data-mce-privacy',
  blurNames: 'data-mce-blur-names',
  blurPreviews: 'data-mce-blur-previews',
  showFolders: 'data-mce-folders',
} as const;

export default defineContentScript({
  matches: ['https://www.messenger.com/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',

  async main(ctx) {
    const style = document.createElement('style');
    style.id = 'chatdock-page-style';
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

    // ---------- folder bar and popovers (Svelte, in a shadow root) ----------

    const bar = await createShadowRootUi(ctx, {
      name: 'chatdock-bar',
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

    // ---------- ChatDock's buttons, copied from Messenger's header button ----------

    const buttons = document.createElement('div');
    buttons.setAttribute(A.own, '');
    buttons.setAttribute('data-mce-buttons', '');
    let collapseButton: HTMLElement | null = null;
    let menuButton: HTMLElement | null = null;

    function anchorBelow(el: HTMLElement) {
      const r = el.getBoundingClientRect();
      return ui.settings.collapsed ? { x: r.right + 8, y: r.top } : { x: r.right - 360, y: r.bottom + 8 };
    }

    function openMenu(anchor: HTMLElement) {
      if (ui.menu) {
        ui.menu.anchor.removeAttribute('aria-expanded');
        ui.menu = null;
        return;
      }
      anchor.setAttribute('aria-expanded', 'true');
      ui.menu = { ...anchorBelow(anchor), anchor };
    }

    function placeButtons(result: ScanResult) {
      const header = result.nav ? findHeaderButtons(result.nav) : null;
      if (!header) return;
      if (!collapseButton || !menuButton) {
        collapseButton = cloneHeaderButton(header.template, 'Collapse chat list', ICON_COLLAPSE, () =>
          updateSettings({ collapsed: !ui.settings.collapsed }),
        );
        menuButton = cloneHeaderButton(header.template, 'ChatDock', ICON_MENU, (el) => openMenu(el));
        buttons.append(menuButton, collapseButton);
      }
      const collapsed = ui.settings.collapsed;
      setButtonLabel(collapseButton, collapsed ? 'Expand chat list (Alt+Shift+C)' : 'Collapse chat list (Alt+Shift+C)');
      setButtonIcon(collapseButton, collapsed ? 'expand' : 'collapse', collapsed ? ICON_EXPAND : ICON_COLLAPSE);
      setButtonLabel(menuButton, 'ChatDock');

      // Expanded: next to Messenger's own buttons. Collapsed: the header is hidden, so on top of the dock.
      if (collapsed) {
        if (result.listHost && buttons.nextElementSibling !== (barMounted ? bar.shadowHost : result.listHost)) {
          (barMounted ? bar.shadowHost : result.listHost).before(buttons);
        }
      } else if (buttons.parentElement !== header.group || header.group.firstElementChild !== buttons) {
        header.group.prepend(buttons);
      }
    }

    // ---------- chat rows ----------

    function openPicker(threadId: string, button: HTMLElement) {
      // A button opened by keyboard or script may be hidden; fall back to its row's box.
      let rect = button.getBoundingClientRect();
      if (!rect.width) rect = button.closest(`[${A.item}]`)?.getBoundingClientRect() ?? rect;
      ui.picker?.anchor.removeAttribute('aria-expanded');
      button.setAttribute('aria-expanded', 'true');
      ui.picker = { threadId, x: rect.right, y: rect.bottom + 4, anchor: button };
    }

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

    function apply() {
      const root = document.documentElement;
      const s = ui.settings;
      for (const [key, attr] of Object.entries(ROOT_FLAGS)) {
        root.toggleAttribute(attr, Boolean(s[key as keyof typeof ROOT_FLAGS]));
      }
      root.style.setProperty('--mce-dock-width', `${s.dockWidth}px`);

      const result = scan();
      last = result;

      const active = s.showFolders ? ui.folders.find((f) => f.id === ui.activeFolder) : undefined;
      applyFilter(result.rows, active ? new Set(active.threadIds) : null);
      if (s.showFolders) ensureFolderButtons(result.rows, 'Add to folder', openPicker);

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
        const wasCollapsed = ui.settings.collapsed;
        ui.settings = { ...DEFAULT_SETTINGS, ...v };
        // The menu is placed against its button, which moves when the list collapses.
        if (ui.menu && wasCollapsed !== ui.settings.collapsed) {
          requestAnimationFrame(() => {
            if (ui.menu && menuButton) ui.menu = { ...anchorBelow(ui.menu.anchor), anchor: ui.menu.anchor };
          });
        }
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

    // The browser toolbar icon opens the menu (see background.ts).
    const onMessage = (message: unknown) => {
      if ((message as { type?: string })?.type !== OPEN_MENU_MESSAGE) return;
      if (menuButton?.firstElementChild && !ui.menu) openMenu(menuButton.firstElementChild as HTMLElement);
      return Promise.resolve(true);
    };
    browser.runtime.onMessage.addListener(onMessage);

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    apply();

    ctx.onInvalidated(() => {
      observer.disconnect();
      unwatch.forEach((stop) => stop());
      browser.runtime.onMessage.removeListener(onMessage);
      bar.remove();
      style.remove();
      for (const attr of Object.values(ROOT_FLAGS)) document.documentElement.removeAttribute(attr);
      document.querySelectorAll(`[${A.own}]`).forEach((el) => el.remove());
    });
  },
});
