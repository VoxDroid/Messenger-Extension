/**
 * Shared reactive state between the content script (index.ts) and the
 * in-page UI (FolderBar.svelte, Menu.svelte). Storage is the source of truth;
 * index.ts copies storage changes in here.
 */
import type { Folder } from '@/lib/folders';
import { DEFAULT_SETTINGS, type Settings } from '@/lib/storage';

export interface RowInfo {
  threadId: string;
  name: string;
  unread: boolean;
}

/** A popover opened from an element on the page, placed at a viewport position. */
export interface Opened {
  x: number;
  y: number;
  anchor: HTMLElement;
}

export interface FolderPicker extends Opened {
  threadId: string;
}

export const ui = $state({
  settings: { ...DEFAULT_SETTINGS } as Settings,
  folders: [] as Folder[],
  activeFolder: null as string | null,
  threadNames: {} as Record<string, string>,
  /** Chats currently loaded in Messenger's list, in list order. */
  rows: [] as RowInfo[],
  /** Folder picker for one chat, opened from the folder button on its row. */
  picker: null as FolderPicker | null,
  /** The ChatDock menu, opened from the header button or the toolbar icon. */
  menu: null as Opened | null,
});
