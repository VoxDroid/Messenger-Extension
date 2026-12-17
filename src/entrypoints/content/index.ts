import { mount, unmount } from 'svelte';
import { foldersOf } from '@/lib/folders';
import {
  activeFolderItem,
  DEFAULT_SETTINGS,
  foldersItem,
  getSettings,
  settingsItem,
  threadNamesItem,
} from '@/lib/storage';
import { A, applyFilter, ensureFolderButtons, scan, type ScanResult } from './dom';
import FolderBar from './FolderBar.svelte';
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

    const bar = await createShadowRootUi(ctx, {
      name: 'chatdock-bar',
      position: 'inline',
      anchor: () => last?.listHost ?? null,
      append: 'before',
      onMount: (container) => mount(FolderBar, { target: container }),
      onRemove: (app) => {
        if (app) unmount(app);
      },
    });
    bar.shadowHost.setAttribute(A.own, '');
    let barMounted = false;
    let last: ScanResult | null = null;
    let rowsKey = '';

    function openMenu(threadId: string, button: HTMLElement) {
      // A button opened by keyboard or script may be hidden; fall back to its row's box.
      let rect = button.getBoundingClientRect();
      if (!rect.width) rect = button.closest(`[${A.item}]`)?.getBoundingClientRect() ?? rect;
      ui.menu?.anchor.removeAttribute('aria-expanded');
      button.setAttribute('aria-expanded', 'true');
      ui.menu = { threadId, x: rect.right, y: rect.bottom + 4, anchor: button };
    }

    /** Keep stored names of chats that are in folders up to date. */
    function rememberNames(rows: RowInfo[]) {
      const changed: Record<string, string> = {};
      for (const row of rows) {
        if (row.name && ui.threadNames[row.threadId] !== row.name && foldersOf(ui.folders, row.threadId).length) {
          changed[row.threadId] = row.name;
        }
      }
      if (Object.keys(changed).length) {
        void threadNamesItem.setValue({ ...ui.threadNames, ...changed });
      }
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
      if (s.showFolders) ensureFolderButtons(result.rows, 'Add to folder', openMenu);

      if (result.listHost) {
        if (!barMounted) {
          bar.mount();
          barMounted = true;
        } else if (bar.shadowHost.nextElementSibling !== result.listHost) {
          // Messenger re-rendered the sidebar: move the bar (and its live state) back into place.
          result.listHost.before(bar.shadowHost);
        }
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
        ui.settings = { ...DEFAULT_SETTINGS, ...v };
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
      bar.remove();
      style.remove();
      for (const attr of Object.values(ROOT_FLAGS)) document.documentElement.removeAttribute(attr);
      document.querySelectorAll(`[${A.own}]`).forEach((el) => el.remove());
    });
  },
});
