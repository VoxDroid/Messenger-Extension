// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  A,
  applyFilter,
  cloneHeaderButton,
  ensureFolderButtons,
  findHeaderButtons,
  findThreadList,
  scan,
  setButtonIcon,
} from '../src/entrypoints/content/dom';
import { CHATS, messengerPage } from './fixtures/messenger';

beforeEach(() => {
  document.body.innerHTML = messengerPage(CHATS);
});

describe('scan', () => {
  it('finds the thread list, not the inbox switcher or the conversation', () => {
    expect(findThreadList()?.getAttribute('aria-label')).toBe('Thread list');
  });

  it('reads every chat row with id, name and unread state', () => {
    const { rows } = scan();
    expect(rows.map((r) => r.threadId)).toEqual(['1001', '1002', '2001', '2002']);
    expect(rows.map((r) => r.name)).toEqual(['wonder team🐣', 'Study Group 4B', 'Sam Rivera', 'Lee Park']);
    expect(rows.map((r) => r.unread)).toEqual([false, true, false, true]);
  });

  it('tags the list host, header chrome, columns and preview', () => {
    const { nav, listHost, rows } = scan();
    expect(nav?.hasAttribute(A.nav)).toBe(true);
    expect(listHost?.querySelector('[role="grid"]')).not.toBeNull();
    expect(listHost?.parentElement?.parentElement).toBe(nav);
    const chrome = nav!.querySelectorAll(`[${A.chrome}]`);
    expect(chrome).toHaveLength(3);
    expect(chrome[0]!.querySelector('h1')).not.toBeNull();
    expect(chrome[1]!.querySelector('input')).not.toBeNull();
    const item = rows[1]!.item;
    expect(item.getAttribute(A.thread)).toBe('1002');
    expect(item.hasAttribute(A.unread)).toBe(true);
    expect(item.querySelector(`[${A.avatarCol}] [${A.avatar}]`)).not.toBeNull();
    expect(item.querySelector(`[${A.textCol}] [${A.name}]`)).not.toBeNull();
    expect(item.querySelector(`[${A.preview}]`)?.textContent).toContain('Ana: see you');
    expect(item.querySelector(`[${A.sideCol}]`)).not.toBeNull();
    expect(item.querySelector(`[${A.options}] [aria-label^="More options"]`)).not.toBeNull();
  });

  it('adds one initials badge per row and keeps it on rescans', () => {
    scan();
    scan();
    const badges = document.querySelectorAll(`[${A.initials}]`);
    expect(badges).toHaveLength(4);
    expect(badges[0]!.textContent).toBe('WT');
    expect(badges[3]!.textContent).toBe('LP');
  });

  it('settles: a second scan changes nothing', async () => {
    scan();
    const changes = vi.fn();
    const observer = new MutationObserver(changes);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    scan();
    await new Promise((r) => setTimeout(r, 0));
    observer.disconnect();
    expect(changes).not.toHaveBeenCalled();
  });

  it('keeps chat names free of its own badge text', () => {
    scan();
    expect(scan().rows[0]!.name).toBe('wonder team🐣');
  });
});

describe('applyFilter', () => {
  it('hides rows outside the folder and shows all again with null', () => {
    const { rows } = scan();
    applyFilter(rows, new Set(['2001']));
    expect(rows.filter((r) => !r.item.hasAttribute(A.hidden)).map((r) => r.threadId)).toEqual(['2001']);
    applyFilter(rows, null);
    expect(document.querySelectorAll(`[${A.hidden}]`)).toHaveLength(0);
  });
});

describe('ensureFolderButtons', () => {
  it('adds one button per row and reports the thread id on click', () => {
    const { rows } = scan();
    const onClick = vi.fn();
    ensureFolderButtons(rows, 'Add to folder', onClick);
    ensureFolderButtons(rows, 'Add to folder', onClick);
    const buttons = document.querySelectorAll<HTMLButtonElement>(`[${A.folderBtn}]`);
    expect(buttons).toHaveLength(4);
    buttons[2]!.click();
    expect(onClick).toHaveBeenCalledWith('2001', buttons[2]);
  });
});

describe('header buttons', () => {
  it("finds Messenger's new-message button and its group", () => {
    const { nav } = scan();
    const found = findHeaderButtons(nav!);
    expect(found?.template.querySelector('[aria-label="Start a new message"]')).not.toBeNull();
    expect(found?.group.classList.contains('group')).toBe(true);
  });

  it('copies the button with its classes, a new icon, label and click handler', () => {
    const { nav } = scan();
    const { template } = findHeaderButtons(nav!)!;
    const onClick = vi.fn();
    const copy = cloneHeaderButton(template, 'ChatDock', '<svg viewBox="0 0 20 20"><circle r="2"></circle></svg>', onClick);
    const button = copy.firstElementChild as HTMLElement;
    expect(copy.hasAttribute(A.own)).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('ChatDock');
    expect(button.className).toBe('x1 x2');
    const svg = button.querySelector('svg')!;
    expect(svg.querySelector('circle')).not.toBeNull();
    expect(svg.getAttribute('class')).toBe('icon');
    expect(svg.getAttribute('style')).toContain('--x-color');
    expect(button.querySelector('[role="none"]')).not.toBeNull();
    button.click();
    expect(onClick).toHaveBeenCalledWith(button);

    setButtonIcon(copy, 'expand', '<svg viewBox="0 0 20 20"><rect width="2" height="2"></rect></svg>');
    expect(svg.querySelector('rect')).not.toBeNull();
    expect(svg.getAttribute('data-mce-icon')).toBe('expand');
  });

  it('does not treat the header as part of the chat list', () => {
    const { rows } = scan();
    expect(rows).toHaveLength(4);
  });
});
