import { storage } from '#imports';
import { normalizeFolders, sanitizeThreadNames, type Folder } from './folders';
import { HEX_COLOR } from './text';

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

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Fill in missing keys and pull stored values back into range (older versions stored other ranges). */
export function normalizeSettings(stored: Partial<Settings> | null | undefined): Settings {
  const raw = stored && typeof stored === 'object' ? stored : {};
  const width =
    typeof raw.dockWidth === 'number' && Number.isFinite(raw.dockWidth)
      ? Math.min(DOCK_WIDTH_MAX, Math.max(DOCK_WIDTH_MIN, Math.round(raw.dockWidth)))
      : DEFAULT_SETTINGS.dockWidth;
  const initialsStyle =
    typeof raw.initialsStyle === 'string' && INITIALS_STYLES.includes(raw.initialsStyle as InitialsStyle)
      ? (raw.initialsStyle as InitialsStyle)
      : DEFAULT_SETTINGS.initialsStyle;
  const initialsColor =
    typeof raw.initialsColor === 'string' && HEX_COLOR.test(raw.initialsColor)
      ? raw.initialsColor
      : DEFAULT_SETTINGS.initialsColor;
  return {
    collapsed: bool(raw.collapsed, DEFAULT_SETTINGS.collapsed),
    privacy: bool(raw.privacy, DEFAULT_SETTINGS.privacy),
    initialsStyle,
    initialsColor,
    blurNames: bool(raw.blurNames, DEFAULT_SETTINGS.blurNames),
    blurPreviews: bool(raw.blurPreviews, DEFAULT_SETTINGS.blurPreviews),
    showFolders: bool(raw.showFolders, DEFAULT_SETTINGS.showFolders),
    hoverPreview: bool(raw.hoverPreview, DEFAULT_SETTINGS.hoverPreview),
    dockWidth: width,
  };
}

let settingsQueue: Promise<unknown> = Promise.resolve();
let foldersQueue: Promise<unknown> = Promise.resolve();

async function withCrossContextLock<T>(lockName: string, task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (locks && typeof locks.request === 'function') {
    return (await locks.request(lockName, () => task())) as T;
  }
  return task();
}

function serialize<T>(which: 'settings' | 'folders', task: () => Promise<T>): Promise<T> {
  const prev = which === 'settings' ? settingsQueue : foldersQueue;
  const run = prev.catch(() => {}).then(() => withCrossContextLock(`mce-storage-${which}`, task));
  if (which === 'settings') settingsQueue = run;
  else foldersQueue = run;
  return run;
}

export async function getSettings(): Promise<Settings> {
  return normalizeSettings(await settingsItem.getValue());
}

export async function getFolders(): Promise<Folder[]> {
  return normalizeFolders(await foldersItem.getValue());
}

export function updateSettings(
  patch: Partial<Settings> | ((current: Settings) => Partial<Settings>),
): Promise<Settings> {
  return serialize('settings', async () => {
    const current = await getSettings();
    const rawPatch = typeof patch === 'function' ? patch(current) : patch;
    const defined: Partial<Settings> = {};
    for (const [k, v] of Object.entries(rawPatch)) {
      if (v !== undefined) (defined as Record<string, unknown>)[k] = v;
    }
    const next = normalizeSettings({ ...current, ...defined });
    await settingsItem.setValue(next);
    return next;
  });
}

export function updateFolders(change: (folders: Folder[]) => Folder[]): Promise<Folder[]> {
  return serialize('folders', async () => {
    const current = normalizeFolders(await foldersItem.getValue());
    const next = normalizeFolders(change(current));
    await foldersItem.setValue(next);
    return next;
  });
}

export function updateThreadNames(
  change: (current: Record<string, string>) => Record<string, string>,
): Promise<Record<string, string>> {
  return serialize('folders', async () => {
    const current = sanitizeThreadNames(await threadNamesItem.getValue());
    const next = sanitizeThreadNames(change(current));
    await threadNamesItem.setValue(next);
    return next;
  });
}

/** Drop cached thread names for chats that are no longer in any folder (reads fresh folders under the lock). */
export function pruneThreadNames(folders?: readonly Folder[]): Promise<Record<string, string>> {
  return serialize('folders', async () => {
    const latest = folders ? normalizeFolders(folders) : normalizeFolders(await foldersItem.getValue());
    const keep = new Set(latest.flatMap((f) => f.threadIds));
    const current = sanitizeThreadNames(await threadNamesItem.getValue());
    const next = sanitizeThreadNames(current, keep);
    await threadNamesItem.setValue(next);
    return next;
  });
}

/** Atomically replace folders and merge/prune thread names under the shared storage lock. */
export function importFoldersAndNames(
  imported: readonly Folder[],
  incomingNames: unknown,
): Promise<{ folders: Folder[]; threadNames: Record<string, string> }> {
  return serialize('folders', async () => {
    const saved = normalizeFolders(imported);
    const keep = new Set(saved.flatMap((f) => f.threadIds));
    const existing = sanitizeThreadNames(await threadNamesItem.getValue());
    const cleanIncoming = sanitizeThreadNames(incomingNames, keep);
    const merged = sanitizeThreadNames({ ...existing, ...cleanIncoming }, keep);
    await foldersItem.setValue(saved);
    await threadNamesItem.setValue(merged);
    const activeId = await activeFolderItem.getValue();
    if (activeId && !saved.some((f) => f.id === activeId)) {
      await activeFolderItem.setValue(null);
    }
    return { folders: saved, threadNames: merged };
  });
}
