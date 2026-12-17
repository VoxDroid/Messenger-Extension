import { FOLDER_ID, HEX_COLOR, PALETTE, THREAD_ID, isSafeKey, splitGraphemes, stripUnsafeChars } from './text';

/** A user-made group of chats. Chats are referenced by their Messenger thread id. */
export interface Folder {
  id: string;
  name: string;
  color: string;
  threadIds: string[];
}

export const MAX_FOLDER_NAME = 32;
export const MAX_FOLDERS = 200;
export const MAX_THREADS_PER_FOLDER = 2000;
export const MAX_THREAD_NAME = 128;
export const MAX_THREAD_NAMES = 5000;

export function newFolderId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `f_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `f_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function cleanName(name: string): string {
  const normalized = stripUnsafeChars(name).replace(/\s+/g, ' ').trim();
  return splitGraphemes(normalized).slice(0, MAX_FOLDER_NAME).join('').trim();
}

/** All operations return a new array and never mutate their input. */
export function createFolder(folders: Folder[], name: string, color?: string): Folder[] {
  if (folders.length >= MAX_FOLDERS) return folders;
  const clean = cleanName(name);
  if (!clean) return folders;
  const safeColor = color && HEX_COLOR.test(color) ? color : PALETTE[folders.length % PALETTE.length]!;
  let id = newFolderId();
  while (folders.some((f) => f.id === id)) id = newFolderId();
  const folder: Folder = {
    id,
    name: clean,
    color: safeColor,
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
  if (!HEX_COLOR.test(color)) return folders;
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
  if (!THREAD_ID.test(threadId) || !isSafeKey(threadId)) return folders;
  return folders.map((f) =>
    f.id === id && !f.threadIds.includes(threadId) && f.threadIds.length < MAX_THREADS_PER_FOLDER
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

/** Normalize stored folders without throwing (drops malformed entries, fixes colors/ids, dedupes). */
export function normalizeFolders(value: unknown): Folder[] {
  if (!Array.isArray(value)) return [];
  const usedIds = new Set<string>();
  const out: Folder[] = [];
  for (let i = 0; i < value.length && out.length < MAX_FOLDERS; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const f = raw as Record<string, unknown>;
    const name = typeof f.name === 'string' ? cleanName(f.name) : '';
    if (!name) continue;
    const threadIds = Array.isArray(f.threadIds)
      ? [
          ...new Set(
            f.threadIds.filter(
              (t): t is string => typeof t === 'string' && THREAD_ID.test(t) && isSafeKey(t),
            ),
          ),
        ].slice(0, MAX_THREADS_PER_FOLDER)
      : [];
    let id = typeof f.id === 'string' && FOLDER_ID.test(f.id) && isSafeKey(f.id) ? f.id : newFolderId();
    while (usedIds.has(id)) id = newFolderId();
    usedIds.add(id);
    out.push({
      id,
      name,
      color: typeof f.color === 'string' && HEX_COLOR.test(f.color) ? f.color : PALETTE[out.length % PALETTE.length]!,
      threadIds,
    });
  }
  return out;
}

/** Validate data from an imported backup file. Throws with a readable message. */
export function parseFolders(value: unknown): Folder[] {
  if (!Array.isArray(value)) throw new Error('Expected a list of folders.');
  if (value.length > MAX_FOLDERS) throw new Error(`Too many folders (max ${MAX_FOLDERS}).`);
  const usedIds = new Set<string>();
  return value.map((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Folder ${i + 1} is not an object.`);
    }
    const f = raw as Record<string, unknown>;
    const name = typeof f.name === 'string' ? cleanName(f.name) : '';
    if (!name) throw new Error(`Folder ${i + 1} has no name.`);
    const threadIds = Array.isArray(f.threadIds)
      ? [
          ...new Set(
            f.threadIds.filter(
              (t): t is string => typeof t === 'string' && THREAD_ID.test(t) && isSafeKey(t),
            ),
          ),
        ].slice(0, MAX_THREADS_PER_FOLDER)
      : [];
    let id = typeof f.id === 'string' && FOLDER_ID.test(f.id) && isSafeKey(f.id) ? f.id : newFolderId();
    while (usedIds.has(id)) id = newFolderId();
    usedIds.add(id);
    return {
      id,
      name,
      color: typeof f.color === 'string' && HEX_COLOR.test(f.color) ? f.color : PALETTE[i % PALETTE.length]!,
      threadIds,
    };
  });
}

/** Filter a thread-name record to safe, valid keys (and optionally to threads still in a folder). */
export function sanitizeThreadNames(
  value: unknown,
  allowedIds?: ReadonlySet<string>,
): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (count >= MAX_THREAD_NAMES) break;
    if (!THREAD_ID.test(k) || !isSafeKey(k)) continue;
    if (allowedIds && !allowedIds.has(k)) continue;
    if (typeof v !== 'string') continue;
    const trimmed = splitGraphemes(stripUnsafeChars(v).replace(/\s+/g, ' ').trim())
      .slice(0, MAX_THREAD_NAME)
      .join('')
      .trim();
    if (trimmed) {
      clean[k] = trimmed;
      count++;
    }
  }
  return clean;
}
