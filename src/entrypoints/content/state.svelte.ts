/**
 * Shared reactive state between the content script (index.ts) and the
 * in-page UI (FolderBar.svelte, HoverCard.svelte). Storage is the source of
 * truth; index.ts copies storage changes in here.
 */
import type { Folder } from '@/lib/folders';
import { DEFAULT_SETTINGS, type Settings } from '@/lib/storage';
import type { Preview } from './dom';

export interface RowInfo {
  threadId: string;
  name: string;
  unread: boolean;
}

/** Folder menu for one chat, opened by right-clicking it, at a viewport position. */
export interface FolderPicker {
  threadId: string;
  x: number;
  y: number;
}

/** Card with a chat's whole last message, placed beside the chat list. */
export interface Hover extends Preview {
  x: number;
  y: number;
}

export const ui = $state({
  settings: { ...DEFAULT_SETTINGS } as Settings,
  folders: [] as Folder[],
  activeFolder: null as string | null,
  threadNames: {} as Record<string, string>,
  /** Chats currently loaded in Messenger's list, in list order. */
  rows: [] as RowInfo[],
  picker: null as FolderPicker | null,
  hover: null as Hover | null,
});
