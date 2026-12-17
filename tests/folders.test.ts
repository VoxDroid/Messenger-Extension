import { describe, expect, it } from 'vitest';
import {
  addThread,
  createFolder,
  deleteFolder,
  foldersOf,
  moveFolder,
  parseFolders,
  renameFolder,
  toggleThread,
  type Folder,
} from '../src/lib/folders';

function sample(): Folder[] {
  let f = createFolder([], 'School');
  f = createFolder(f, '  Family   chats ');
  return f;
}

describe('folders', () => {
  it('creates folders with clean names and ignores empty names', () => {
    const f = sample();
    expect(f.map((x) => x.name)).toEqual(['School', 'Family chats']);
    expect(createFolder(f, '   ')).toBe(f);
    expect(new Set(f.map((x) => x.id)).size).toBe(2);
  });

  it('renames and deletes', () => {
    const f = sample();
    const renamed = renameFolder(f, f[0]!.id, 'Uni');
    expect(renamed[0]!.name).toBe('Uni');
    expect(f[0]!.name).toBe('School');
    expect(deleteFolder(f, f[0]!.id)).toHaveLength(1);
  });

  it('adds threads once and toggles them', () => {
    const f = sample();
    const id = f[0]!.id;
    let next = addThread(f, id, '123');
    next = addThread(next, id, '123');
    expect(next[0]!.threadIds).toEqual(['123']);
    next = toggleThread(next, id, '123');
    expect(next[0]!.threadIds).toEqual([]);
    next = toggleThread(next, id, '9');
    expect(foldersOf(next, '9').map((x) => x.id)).toEqual([id]);
  });

  it('moves folders within bounds', () => {
    const f = sample();
    expect(moveFolder(f, f[1]!.id, -1).map((x) => x.name)).toEqual(['Family chats', 'School']);
    expect(moveFolder(f, f[0]!.id, -1)).toBe(f);
  });

  it('parses backups and rejects bad data', () => {
    const parsed = parseFolders([{ name: 'A', color: 'red', threadIds: ['1', '1', 2, '../x'] }]);
    expect(parsed[0]!.threadIds).toEqual(['1']);
    expect(parsed[0]!.color).toMatch(/^#/);
    expect(() => parseFolders({})).toThrow();
    expect(() => parseFolders([{ name: '' }])).toThrow(/no name/);
  });
});
