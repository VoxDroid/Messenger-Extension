import { PALETTE } from './text';

/** A user-made group of chats. Chats are referenced by their Messenger thread id. */
export interface Folder {
  id: string;
  name: string;
  color: string;
  threadIds: string[];
}

export const MAX_FOLDER_NAME = 32;

export function newFolderId(): string {
  return `f_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_NAME);
}

/** All operations return a new array and never mutate their input. */
export function createFolder(folders: Folder[], name: string, color?: string): Folder[] {
  const clean = cleanName(name);
  if (!clean) return folders;
  const folder: Folder = {
    id: newFolderId(),
    name: clean,
    color: color ?? PALETTE[folders.length % PALETTE.length]!,
    threadIds: [],
  };
  return [...folders, folder];
}

export function renameFolder(folders: Folder[], id: string, name: string): Folder[] {
  const clean = cleanName(name);
  if (!clean) return folders;
  return folders.map((f) => (f.id === id ? { ...f, name: clean } : f));
}

export function recolorFolder(folders: Folder[], id: string, color: string): Folder[] {
  return folders.map((f) => (f.id === id ? { ...f, color } : f));
}

export function deleteFolder(folders: Folder[], id: string): Folder[] {
  return folders.filter((f) => f.id !== id);
}

/** Move a folder one step left (-1) or right (+1). */
export function moveFolder(folders: Folder[], id: string, step: -1 | 1): Folder[] {
  const from = folders.findIndex((f) => f.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= folders.length) return folders;
  const next = [...folders];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export function addThread(folders: Folder[], id: string, threadId: string): Folder[] {
  return folders.map((f) =>
    f.id === id && !f.threadIds.includes(threadId)
      ? { ...f, threadIds: [...f.threadIds, threadId] }
      : f,
  );
}

export function removeThread(folders: Folder[], id: string, threadId: string): Folder[] {
  return folders.map((f) =>
    f.id === id ? { ...f, threadIds: f.threadIds.filter((t) => t !== threadId) } : f,
  );
}

export function toggleThread(folders: Folder[], id: string, threadId: string): Folder[] {
  const folder = folders.find((f) => f.id === id);
  if (!folder) return folders;
  return folder.threadIds.includes(threadId)
    ? removeThread(folders, id, threadId)
    : addThread(folders, id, threadId);
}

export function foldersOf(folders: Folder[], threadId: string): Folder[] {
  return folders.filter((f) => f.threadIds.includes(threadId));
}

/** Validate data from an imported backup file. Throws with a readable message. */
export function parseFolders(value: unknown): Folder[] {
  if (!Array.isArray(value)) throw new Error('Expected a list of folders.');
  return value.map((raw, i) => {
    if (!raw || typeof raw !== 'object') throw new Error(`Folder ${i + 1} is not an object.`);
    const f = raw as Record<string, unknown>;
    const name = typeof f.name === 'string' ? cleanName(f.name) : '';
    if (!name) throw new Error(`Folder ${i + 1} has no name.`);
    const threadIds = Array.isArray(f.threadIds)
      ? [...new Set(f.threadIds.filter((t): t is string => typeof t === 'string' && /^[\w-]+$/.test(t)))]
      : [];
    return {
      id: typeof f.id === 'string' && f.id ? f.id : newFolderId(),
      name,
      color: typeof f.color === 'string' && /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : PALETTE[i % PALETTE.length]!,
      threadIds,
    };
  });
}
