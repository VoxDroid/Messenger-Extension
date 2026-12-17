import { storage } from '#imports';
import type { Folder } from './folders';

/**
 * How privacy mode draws initials in place of chat photos:
 * glass  - the photo blurred beyond recognition behind frosted initials
 * neutral - Messenger's grey, like a default profile picture
 * accent - Messenger blue
 * custom - one color the user picks
 */
export type InitialsStyle = 'glass' | 'neutral' | 'accent' | 'custom';

export interface Settings {
  /** Chat list shrunk to a column of chat photos. */
  collapsed: boolean;
  /** Chat photos replaced by initials. */
  privacy: boolean;
  initialsStyle: InitialsStyle;
  /** Background of the initials when initialsStyle is "custom". */
  initialsColor: string;
  /** Chat names blurred until hovered. */
  blurNames: boolean;
  /** Last-message previews blurred until hovered. */
  blurPreviews: boolean;
  /** Show the folder bar above the chat list. */
  showFolders: boolean;
  /** Show a card with the chat name and the whole last message when hovering a chat. */
  hoverPreview: boolean;
  /** Width of the collapsed dock in pixels. */
  dockWidth: number;
}

export const DEFAULT_SETTINGS: Settings = {
  collapsed: false,
  privacy: false,
  initialsStyle: 'glass',
  initialsColor: '#0866FF',
  blurNames: false,
  blurPreviews: false,
  showFolders: true,
  hoverPreview: true,
  dockWidth: 80,
};

export const DOCK_WIDTH_MIN = 72;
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
 * Last seen name for each thread id that is in a folder, so the settings page can list
 * folder members and the folder view can link chats Messenger has not loaded yet.
 * Stays in this browser's local extension storage.
 */
export const threadNamesItem = storage.defineItem<Record<string, string>>('local:threadNames', {
  fallback: {},
});

const INITIALS_STYLES: readonly InitialsStyle[] = ['glass', 'neutral', 'accent', 'custom'];

/** Fill in missing keys and pull stored values back into range (older versions stored other ranges). */
export function normalizeSettings(stored: Partial<Settings> | null | undefined): Settings {
  const s = { ...DEFAULT_SETTINGS, ...stored };
  const width = Number(s.dockWidth);
  s.dockWidth = Number.isFinite(width) ? Math.min(DOCK_WIDTH_MAX, Math.max(DOCK_WIDTH_MIN, width)) : DEFAULT_SETTINGS.dockWidth;
  if (!INITIALS_STYLES.includes(s.initialsStyle)) s.initialsStyle = DEFAULT_SETTINGS.initialsStyle;
  if (!/^#[0-9a-f]{6}$/i.test(s.initialsColor)) s.initialsColor = DEFAULT_SETTINGS.initialsColor;
  return s;
}

export async function getSettings(): Promise<Settings> {
  return normalizeSettings(await settingsItem.getValue());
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
