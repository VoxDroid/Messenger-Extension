import { storage } from '#imports';
import type { Folder } from './folders';

export interface Settings {
  /** Chat list shrunk to a column of chat photos. */
  collapsed: boolean;
  /** Chat photos replaced by colored initials. */
  privacy: boolean;
  /** Chat names blurred until hovered. */
  blurNames: boolean;
  /** Last-message previews blurred until hovered. */
  blurPreviews: boolean;
  /** Show the folder bar above the chat list. */
  showFolders: boolean;
  /** Width of the collapsed dock in pixels. */
  dockWidth: number;
}

export const DEFAULT_SETTINGS: Settings = {
  collapsed: false,
  privacy: false,
  blurNames: false,
  blurPreviews: false,
  showFolders: true,
  dockWidth: 80,
};

export const DOCK_WIDTH_MIN = 64;
export const DOCK_WIDTH_MAX = 120;

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const foldersItem = storage.defineItem<Folder[]>('local:folders', {
  fallback: [],
});

/** The folder the chat list is filtered to; null shows every chat. */
export const activeFolderItem = storage.defineItem<string | null>('local:activeFolder', {
  fallback: null,
});

/**
 * Last seen name for each thread id that is in a folder, so the popup can list
 * folder members and the folder view can link chats Messenger has not loaded yet.
 * Stays in this browser's local extension storage.
 */
export const threadNamesItem = storage.defineItem<Record<string, string>>('local:threadNames', {
  fallback: {},
});

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await settingsItem.setValue(next);
  return next;
}

export async function updateFolders(change: (folders: Folder[]) => Folder[]): Promise<Folder[]> {
  const next = change(await foldersItem.getValue());
  await foldersItem.setValue(next);
  return next;
}
