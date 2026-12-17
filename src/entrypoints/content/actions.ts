/** Folder actions used by the folder bar and the right-click folder menu. */
import { addThread, createFolder, toggleThread } from '@/lib/folders';
import { threadNamesItem, updateFolders } from '@/lib/storage';
import { ui } from './state.svelte';

export function nameOf(threadId: string): string {
  return ui.rows.find((r) => r.threadId === threadId)?.name || ui.threadNames[threadId] || 'Chat';
}

export async function rememberName(threadId: string) {
  const name = ui.rows.find((r) => r.threadId === threadId)?.name;
  if (name && ui.threadNames[threadId] !== name) {
    await threadNamesItem.setValue({ ...ui.threadNames, [threadId]: name });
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
  await updateFolders((f) => toggleThread(f, folderId, threadId));
  await rememberName(threadId);
}

/**
 * Open a chat without reloading Messenger. If Messenger rendered the chat's
 * row, its own link is clicked, so Messenger's router handles it. Otherwise
 * the address changes in place and Messenger is told through popstate, the
 * same event the back button sends; if Messenger does not react, the page is
 * loaded at the chat's address.
 */
export function openChat(threadId: string, path = ui.seen[threadId]?.path ?? `/t/${threadId}/`) {
  const link = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-mce-nav] a[href*="/t/"]')).find(
    (a) => a.getAttribute('href')?.includes(`/t/${threadId}/`),
  );
  if (link) {
    link.click();
    return;
  }
  const url = new URL(path, location.origin).href;
  const before = location.href;
  const title = document.title;
  history.pushState(history.state, '', url);
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  window.setTimeout(() => {
    // Still on the address we set, and Messenger did not retitle the page: it ignored the event.
    if (location.href === url && document.title === title && before !== url) location.assign(url);
  }, 1500);
}

/** Show a popover at a viewport position, kept inside the window. */
/**
 * Show a popover at a viewport position, kept inside the window. It grows from
 * the point it was opened at; once open, moving it glides there (see the
 * popover styles in FolderBar and HoverCard).
 */
export function placePopover(el: HTMLElement | undefined, x: number, y: number) {
  if (!el) return;
  const open = el.matches(':popover-open');
  el.style.setProperty('--mce-glide', open ? '0.5s' : '0s');
  if (!open) el.showPopover();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = Math.max(8, Math.min(x, innerWidth - w - 8));
  const top = Math.max(8, Math.min(y, innerHeight - h - 8));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  if (!open) el.style.transformOrigin = `${Math.round(x - left)}px ${Math.round(y - top)}px`;
}

export function hidePopover(el: HTMLElement | undefined) {
  if (el?.matches(':popover-open')) el.hidePopover();
}
