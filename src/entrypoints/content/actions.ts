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

/** Show a popover at a viewport position, kept inside the window. */
export function placePopover(el: HTMLElement | undefined, x: number, y: number) {
  if (!el) return;
  if (!el.matches(':popover-open')) el.showPopover();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  el.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
  el.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
}

export function hidePopover(el: HTMLElement | undefined) {
  if (el?.matches(':popover-open')) el.hidePopover();
}
