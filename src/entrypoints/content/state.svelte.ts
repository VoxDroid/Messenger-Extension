/**
 * Shared reactive state between the content script (index.ts) and the
 * in-page UI (FolderBar, FolderList, HoverCard). Storage is the source of
 * truth for settings and folders; index.ts copies storage changes in here.
 */
import type { Folder } from '@/lib/folders';
import { DEFAULT_SETTINGS, type Settings } from '@/lib/storage';
import type { Preview } from './dom';

/** What a chat row showed the last time it was rendered. Kept in memory only. */
export interface RowInfo {
  threadId: string;
  name: string;
  unread: boolean;
  /** Whole last message, Messenger's time label ("19 hours ago") and its short form ("19h"). */
  text: string;
  time: string;
  ago: string;
  photos: string[];
  /** The row's link path, such as /t/123/ or /e2ee/t/123/. */
  path: string;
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

/** Where the folder list covers Messenger's list, relative to the folder bar's host. */
export interface PanelBox {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Space Messenger leaves beside its rows, so the folder list's rows line up with them. */
  start: number;
  end: number;
}

export const ui = $state({
  settings: { ...DEFAULT_SETTINGS } as Settings,
  folders: [] as Folder[],
  activeFolder: null as string | null,
  threadNames: {} as Record<string, string>,
  /** Chats rendered in Messenger's list right now, in list order. */
  rows: [] as RowInfo[],
  /** Every chat seen since the page loaded, by thread id. */
  seen: {} as Record<string, RowInfo>,
  /** Best-known order of all seen chats, most recent first (see lib/order.ts). */
  order: [] as string[],
  /** Thread id of the open conversation. */
  current: null as string | null,
  /** The folder list replaces Messenger's list while a folder is open and nobody is searching. */
  folderView: false,
  panel: null as PanelBox | null,
  picker: null as FolderPicker | null,
  hover: null as Hover | null,
});
