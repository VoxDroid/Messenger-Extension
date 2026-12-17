// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  A,
  cloneHeaderButton,
  findHeaderButtons,
  findThreadList,
  itemAt,
  previewOf,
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

describe('hover preview', () => {
  it('finds the chat row an event happened on', () => {
    const { rows } = scan();
    const inner = rows[1]!.link.querySelector('span')!;
    expect(itemAt(inner)).toBe(rows[1]!.item);
    expect(itemAt(document.body)).toBeNull();
  });

  it('reads the name, whole last message, time and unread state', () => {
    const { rows } = scan();
    expect(previewOf(rows[1]!.item)).toEqual({
      threadId: '1002',
      name: 'Study Group 4B',
      text: 'Ana: see you',
      time: 'a day ago',
      unread: true,
    });
    expect(previewOf(rows[2]!.item)).toMatchObject({ threadId: '2001', text: 'You: ok', unread: false });
  });

  it('keeps what each row showed for the folder list', () => {
    const { rows } = scan();
    expect(rows[1]).toMatchObject({ text: 'Ana: see you', time: 'a day ago', ago: '1d', path: '/t/1002/' });
    expect(rows[2]!.path).toBe('/e2ee/t/2001/');
  });

  it('reads photo URLs from the avatar', () => {
    const img = document.querySelectorAll<HTMLImageElement>('[role="row"] img[alt=""]')[0]!;
    img.src = 'https://scontent.example/photo.jpg';
    const { rows } = scan();
    expect(rows[0]!.photos).toEqual(['https://scontent.example/photo.jpg']);
    expect(rows[1]!.photos).toEqual([]);
  });

  it('puts chat names in link titles only when asked', () => {
    scan(document, { titles: true });
    const { rows } = scan(document, { titles: true });
    expect(rows[0]!.link.title).toBe(rows[0]!.name);
    scan(document);
    expect(rows[0]!.link.hasAttribute('title')).toBe(false);
  });

  it('names links for screen readers only while asked, and removes only its own labels', () => {
    const { rows } = scan(document, { labels: true });
    expect(rows[0]!.link.getAttribute('aria-label')).toBe(rows[0]!.name);
    rows[1]!.link.setAttribute('aria-label', 'Messenger label');
    rows[1]!.link.removeAttribute(A.labelled);
    scan(document);
    expect(rows[0]!.link.hasAttribute('aria-label')).toBe(false);
    expect(rows[1]!.link.getAttribute('aria-label')).toBe('Messenger label');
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
    const copy = cloneHeaderButton(template, 'Hide chat photos', '<svg viewBox="0 0 20 20"><circle r="2"></circle></svg>', onClick);
    const button = copy.firstElementChild as HTMLElement;
    expect(copy.hasAttribute(A.own)).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Hide chat photos');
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
