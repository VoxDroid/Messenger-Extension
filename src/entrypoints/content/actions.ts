/** Folder actions used by the folder bar and the right-click folder menu. */
import { addThread, createFolder, foldersOf, toggleThread } from '@/lib/folders';
import { pruneThreadNames, updateFolders, updateThreadNames } from '@/lib/storage';
import { threadIdFromHref } from '@/lib/text';
import { ui } from './state.svelte';

let navTimer = 0;
let navObserver: MutationObserver | null = null;

export function cancelPendingNav() {
  clearTimeout(navTimer);
  navTimer = 0;
  navObserver?.disconnect();
  navObserver = null;
}

export function nameOf(threadId: string): string {
  const fromRow = ui.rows.find((r) => r.threadId === threadId)?.name;
  const fromSeen = Object.hasOwn(ui.seen, threadId) ? ui.seen[threadId]?.name : undefined;
  const fromStored = Object.hasOwn(ui.threadNames, threadId) ? ui.threadNames[threadId] : undefined;
  return fromRow || fromSeen || fromStored || 'Chat';
}

export async function rememberName(threadId: string) {
  const name =
    ui.rows.find((r) => r.threadId === threadId)?.name ||
    (Object.hasOwn(ui.seen, threadId) ? ui.seen[threadId]?.name : undefined);
  const existing = Object.hasOwn(ui.threadNames, threadId) ? ui.threadNames[threadId] : undefined;
  if (name && existing !== name) {
    await updateThreadNames((current) => ({ ...current, [threadId]: name }));
  }
}

export async function createFolderWith(name: string, threadId: string | null = null) {
  await updateFolders((folders) => {
    const next = createFolder(folders, name);
    const made = next.length > folders.length ? next.at(-1) : undefined;
    return made && threadId ? addThread(next, made.id, threadId) : next;
  });
  if (threadId) await rememberName(threadId);
}

export async function addToFolder(folderId: string, threadId: string) {
  await updateFolders((f) => addThread(f, folderId, threadId));
  await rememberName(threadId);
}

export async function toggleInFolder(folderId: string, threadId: string) {
  const next = await updateFolders((f) => toggleThread(f, folderId, threadId));
  if (foldersOf(next, threadId).length) await rememberName(threadId);
  else await pruneThreadNames();
}

export function safeChatUrl(threadId: string, path: string): string {
  const canonical = new URL(`/t/${encodeURIComponent(threadId)}/`, location.origin).href;
  const trimmed = path.trim();
  if (!trimmed || trimmed.startsWith('//')) return canonical;
  try {
    const parsed = new URL(trimmed, location.origin);
    if (parsed.origin !== location.origin || threadIdFromHref(parsed.pathname) !== threadId) {
      return canonical;
    }
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return canonical;
  }
}

/**
 * Open a chat without reloading Messenger. If Messenger rendered the chat's
 * row, its own link is clicked, so Messenger's router handles it. Otherwise
 * the address changes in place and Messenger is told through popstate, the
 * same event the back button sends; if Messenger does not react (neither title
 * nor main pane updates), the page is loaded at the chat's address.
 */
export function openChat(
  threadId: string,
  path = (Object.hasOwn(ui.seen, threadId) ? ui.seen[threadId]?.path : undefined) ?? `/t/${encodeURIComponent(threadId)}/`,
) {
  cancelPendingNav();
  const link = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-mce-nav] a[href*="/t/"]')).find(
    (a) => threadIdFromHref(a.getAttribute('href')) === threadId,
  );
  if (link) {
    link.click();
    return;
  }
  const url = safeChatUrl(threadId, path);
  const before = location.href;
  if (before === url) return;
  const title = document.title;
  let paneUpdated = false;
  const mainPane = document.querySelector('[role="main"]');
  if (mainPane && typeof MutationObserver === 'function') {
    navObserver = new MutationObserver(() => {
      paneUpdated = true;
      navObserver?.disconnect();
      navObserver = null;
    });
    navObserver.observe(mainPane, { childList: true, subtree: true });
  }
  history.pushState(history.state, '', url);
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  navTimer = window.setTimeout(() => {
    navTimer = 0;
    navObserver?.disconnect();
    navObserver = null;
    // Still on the address we set, and Messenger neither retitled nor updated the main pane: fall back to full load.
    if (location.href === url && document.title === title && !paneUpdated) location.assign(url);
  }, 1500);
}

/**
 * Show a popover at a viewport position, kept inside the window. It grows from
 * the point it was opened at; once open, moving it glides there (see the
 * popover styles in FolderBar and HoverCard).
 */
export function placePopover(el: HTMLElement | undefined, x: number, y: number) {
  if (!el || !el.isConnected) return;
  const open = el.matches(':popover-open');
  el.style.setProperty('--mce-glide', open ? '0.5s' : '0s');
  if (!open) el.showPopover();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const vw = document.documentElement.clientWidth || innerWidth;
  const vh = document.documentElement.clientHeight || innerHeight;
  const left = Math.max(8, Math.min(x, vw - w - 8));
  const top = Math.max(8, Math.min(y, vh - h - 8));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  if (!open) el.style.transformOrigin = `${Math.round(x - left)}px ${Math.round(y - top)}px`;
}

export function hidePopover(el: HTMLElement | undefined) {
  if (el?.matches(':popover-open')) el.hidePopover();
}
