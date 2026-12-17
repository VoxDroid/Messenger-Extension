/**
 * Shared reactive state between the content script (index.ts) and the
 * in-page folder bar (FolderBar.svelte). Storage is the source of truth;
 * index.ts copies storage changes in here.
 */
import type { Folder } from '@/lib/folders';
import { DEFAULT_SETTINGS, type Settings } from '@/lib/storage';

export interface RowInfo {
  threadId: string;
  name: string;
  unread: boolean;
}

export interface FolderMenu {
  threadId: string;
  /** Viewport position of the button that opened the menu. */
  x: number;
  y: number;
  anchor: HTMLElement;
}

export const ui = $state({
  settings: { ...DEFAULT_SETTINGS } as Settings,
  folders: [] as Folder[],
  activeFolder: null as string | null,
  threadNames: {} as Record<string, string>,
  /** Chats currently loaded in Messenger's list, in list order. */
  rows: [] as RowInfo[],
  menu: null as FolderMenu | null,
});
