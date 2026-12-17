import { describe, expect, it } from 'vitest';
import {
  MAX_FOLDERS,
  newFolderId,
  normalizeFolders,
  addThread,
  createFolder,
  deleteFolder,
  foldersOf,
  MAX_FOLDER_NAME,
  moveFolder,
  parseFolders,
  recolorFolder,
  removeThread,
  renameFolder,
  sanitizeThreadNames,
  toggleThread,
  type Folder,
} from '../src/lib/folders';

function sample(): Folder[] {
  let f = createFolder([], 'School');
  f = createFolder(f, '  Family   chats ');
  return f;
}

describe('folders', () => {
  it('creates folders with clean names, enforces max length, and ignores empty names', () => {
    const f = sample();
    expect(f.map((x) => x.name)).toEqual(['School', 'Family chats']);
    expect(createFolder(f, '   ')).toBe(f);
    expect(new Set(f.map((x) => x.id)).size).toBe(2);

    const longName = 'A'.repeat(MAX_FOLDER_NAME + 10);
    const withLong = createFolder(f, longName, '#123456');
    expect(withLong.at(-1)!.name).toHaveLength(MAX_FOLDER_NAME);
    expect(withLong.at(-1)!.color).toBe('#123456');

    // Invalid color falls back to palette color; emoji names aren't split mid-surrogate
    const withBadColor = createFolder(f, '🎉'.repeat(MAX_FOLDER_NAME + 2), 'not-a-color');
    expect(withBadColor.at(-1)!.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(Array.from(withBadColor.at(-1)!.name)).toHaveLength(MAX_FOLDER_NAME);
  });

  it('renames, recolors, and deletes folders', () => {
    const f = sample();
    const renamed = renameFolder(f, f[0]!.id, 'Uni');
    expect(renamed[0]!.name).toBe('Uni');
    expect(f[0]!.name).toBe('School');
    expect(renameFolder(f, f[0]!.id, '   ')).toBe(f);

    const recolored = recolorFolder(f, f[0]!.id, '#00A400');
    expect(recolored[0]!.color).toBe('#00A400');
    expect(recolored[1]!.color).toBe(f[1]!.color);
    expect(recolorFolder(f, f[0]!.id, 'invalid-color')).toBe(f);

    expect(deleteFolder(f, f[0]!.id)).toHaveLength(1);
  });

  it('adds, removes, and toggles threads', () => {
    const f = sample();
    const id = f[0]!.id;
    let next = addThread(f, id, '123');
    next = addThread(next, id, '123');
    expect(next[0]!.threadIds).toEqual(['123']);
    next = toggleThread(next, id, '123');
    expect(next[0]!.threadIds).toEqual([]);
    next = toggleThread(next, id, '9');
    expect(foldersOf(next, '9').map((x) => x.id)).toEqual([id]);
    next = removeThread(next, id, '9');
    expect(next[0]!.threadIds).toEqual([]);
  });

  it('moves folders within bounds and ignores unknown ids', () => {
    const f = sample();
    expect(moveFolder(f, f[1]!.id, -1).map((x) => x.name)).toEqual(['Family chats', 'School']);
    expect(moveFolder(f, f[0]!.id, 1).map((x) => x.name)).toEqual(['Family chats', 'School']);
    expect(moveFolder(f, f[0]!.id, -1)).toBe(f);
    expect(moveFolder(f, f[1]!.id, 1)).toBe(f);
    expect(moveFolder(f, 'nonexistent', 1)).toBe(f);
  });

  it('parses backups, deduplicates ids, strips unsafe keys, and rejects bad data', () => {
    const parsed = parseFolders([
      { name: 'A', color: 'red', threadIds: ['1', '1', 2, '../x', '__proto__'] },
      { id: 'custom-id', name: 'B', color: '#0866FF', threadIds: ['42'] },
      { id: 'custom-id', name: 'DupId', color: '#0866FF', threadIds: [] },
      { id: '__proto__', name: 'UnsafeId' },
      { name: 'C' },
    ]);
    expect(parsed[0]!.threadIds).toEqual(['1']);
    expect(parsed[0]!.color).toMatch(/^#/);
    expect(parsed[1]!.id).toBe('custom-id');
    expect(parsed[1]!.color).toBe('#0866FF');
    expect(parsed[2]!.id).not.toBe('custom-id');
    expect(parsed[3]!.id).not.toBe('__proto__');
    expect(parsed[4]!.threadIds).toEqual([]);

    expect(() => parseFolders({})).toThrow(/Expected a list of folders/);
    expect(() => parseFolders([null])).toThrow(/not an object/);
    expect(() => parseFolders([[]])).toThrow(/not an object/);
    expect(() => parseFolders([{ name: '' }])).toThrow(/no name/);
  });

  it('sanitizes threadNames maps safely', () => {
    expect(sanitizeThreadNames(null)).toEqual({});
    expect(sanitizeThreadNames([])).toEqual({});
    const clean = sanitizeThreadNames(
      { '100': '  Alice  ', '200': '   ', '300': 42, '../bad': 'Hack', __proto__: 'Pollute' },
      new Set(['100', '200']),
    );
    expect(clean).toEqual({ '100': 'Alice' });
    expect(sanitizeThreadNames({ '100': 'Alice', '200': 'Bob' })).toEqual({ '100': 'Alice', '200': 'Bob' });
  });

  it('falls back when crypto.randomUUID is unavailable and enforces quotas and threadId safety', () => {
    const origCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(newFolderId()).toMatch(/^f_[a-z0-9]+$/);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: origCrypto, configurable: true });
    }

    // Rejects invalid / unsafe threadIds in addThread
    const base = createFolder([], 'Work');
    expect(addThread(base, base[0]!.id, '../bad')).toBe(base);
    expect(addThread(base, base[0]!.id, '__proto__')).toBe(base);
    expect(addThread(base, 'missing', '1001')).toEqual(base);

    // Enforces MAX_FOLDERS cap
    const full = Array.from({ length: MAX_FOLDERS }, (_, i) => ({
      id: `f_${i}`,
      name: `F${i}`,
      color: '#0866FF',
      threadIds: [],
    }));
    expect(createFolder(full, 'Overflow')).toBe(full);

    // normalizeFolders strips corrupt entries and deduplicates ids
    expect(normalizeFolders(null)).toEqual([]);
    const norm = normalizeFolders([
      { id: 'f1', name: 'A\u202E', color: 'bad', threadIds: ['100', '100', '../x'] },
      { id: 'f1', name: 'Dup', color: '#0866FF', threadIds: [] },
      { id: 'f2', name: '   ', color: '#0866FF', threadIds: [] },
      null,
    ]);
    expect(norm).toHaveLength(2);
    expect(norm[0]!.id).not.toBe(norm[1]!.id);
    expect(norm[0]!.name).toBe('A');
    expect(norm[0]!.threadIds).toEqual(['100']);
  });
});
