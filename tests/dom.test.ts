// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  A,
  findNav,
  searchInputValue,
  cloneHeaderButton,
  findHeaderButtons,
  findPane,
  findSearchInput,
  findThreadList,
  itemAt,
  photosOf,
  previewOf,
  parseSvg,
  safeThreadPath,
  scan,
  setButtonIcon,
  setButtonLabel,
} from '../src/entrypoints/content/dom';
import { CHATS, messengerPage } from './fixtures/messenger';

beforeEach(() => {
  document.body.innerHTML = messengerPage(CHATS);
});

describe('scan', () => {
  it('finds the thread list, not the inbox switcher or the conversation', () => {
    expect(findThreadList()?.getAttribute('aria-label')).toBe('Thread list');
  });

  it('returns empty scan when no thread list exists', () => {
    document.body.innerHTML = '<div>nothing here</div>';
    expect(findThreadList()).toBeNull();
    expect(scan()).toEqual({ nav: null, listHost: null, rows: [] });
  });

  it('handles a nav with no rows gracefully', () => {
    document.body.innerHTML = `<div role="navigation"><div role="grid"></div></div>`;
    expect(findThreadList()).toBeNull();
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

  it('handles rows with missing preview, empty name, and unread cleared on rescan', () => {
    const { rows } = scan();
    // Remove unread dot from row 1 and rescan
    rows[1]!.item.querySelector('[aria-hidden="true"][role="button"]')?.remove();
    const second = scan();
    expect(second.rows[1]!.unread).toBe(false);
    expect(second.rows[1]!.item.hasAttribute(A.unread)).toBe(false);
  });
});

describe('hover preview, search input, pane, and photos', () => {
  it('finds the chat row an event happened on', () => {
    const { rows } = scan();
    const inner = rows[1]!.link.querySelector('span')!;
    expect(itemAt(inner)).toBe(rows[1]!.item);
    expect(itemAt(document.body)).toBeNull();
    expect(itemAt(null)).toBeNull();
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

    // Missing thread attribute or link returns null
    const orphan = document.createElement('div');
    expect(previewOf(orphan)).toBeNull();
  });

  it('keeps what each row showed for the folder list', () => {
    const { rows } = scan();
    expect(rows[1]).toMatchObject({ text: 'Ana: see you', time: 'a day ago', ago: '1d', path: '/t/1002/' });
    expect(rows[2]!.path).toBe('/e2ee/t/2001/');
  });

  it('reads photo URLs from img and SVG image elements, and returns empty when no avatar', () => {
    const img = document.querySelectorAll<HTMLImageElement>('[role="row"] img[alt=""]')[0]!;
    img.src = 'https://scontent.example/photo.jpg';
    const svgImg = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    svgImg.setAttribute('href', 'https://scontent.example/photo2.jpg');
    img.parentElement!.appendChild(svgImg);

    const { rows } = scan();
    expect(rows[0]!.photos).toEqual(['https://scontent.example/photo.jpg', 'https://scontent.example/photo2.jpg']);
    expect(rows[1]!.photos).toEqual([]);
    expect(photosOf(document.createElement('div'))).toEqual([]);
  });

  it('finds the search input and conversation pane', () => {
    const { nav } = scan();
    expect(findSearchInput(nav!)?.getAttribute('role')).toBe('combobox');
    expect(findPane(nav!)?.getAttribute('role')).toBe('main');

    document.querySelector('[role="main"]')?.remove();
    expect(findPane(nav!)).toBeNull();

    // Detached nav without common ancestor
    const detached = document.createElement('div');
    document.body.innerHTML = '<div role="main"></div>';
    expect(findPane(detached)).toBeNull();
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
  it("finds Messenger's new-message button and its group, or returns null when missing", () => {
    const { nav } = scan();
    const found = findHeaderButtons(nav!);
    expect(found?.template.querySelector('[aria-label="Start a new message"]')).not.toBeNull();
    expect(found?.group.classList.contains('group')).toBe(true);

    expect(findHeaderButtons(document.createElement('div'))).toBeNull();
  });

  it('copies the button with its classes, a new icon, label, click and keyboard handlers', () => {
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
    expect(onClick).toHaveBeenCalledTimes(1);

    // Keyboard activation (Enter and Space)
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(onClick).toHaveBeenCalledTimes(3);

    setButtonLabel(copy, 'New label');
    setButtonLabel(copy, 'New label'); // idempotent
    expect(button.getAttribute('aria-label')).toBe('New label');

    setButtonIcon(copy, 'expand', '<svg viewBox="0 0 20 20"><rect width="2" height="2"></rect></svg>');
    setButtonIcon(copy, 'expand', '<svg viewBox="0 0 20 20"><path></path></svg>'); // same name no-op
    expect(svg.querySelector('rect')).not.toBeNull();
    expect(svg.getAttribute('data-mce-icon')).toBe('expand');
  });

  it('clones anchor-based button templates with wrapped SVG and notification badges, or templates without SVG', () => {
    const { nav } = scan();
    const fbWrap = nav!.querySelector<HTMLElement>('.btn-wrap')!; // Facebook <a> with wrapped svg + notifications div
    const onClick = vi.fn();
    const copy = cloneHeaderButton(fbWrap, 'Custom', '<svg viewBox="0 0 20 20"><circle r="1"></circle></svg>', onClick);
    const btn = copy.firstElementChild as HTMLElement;
    expect(btn.hasAttribute('href')).toBe(false);
    expect(btn.textContent).not.toContain('notifications');

    // Template with no SVG inside
    const bare = document.createElement('span');
    bare.innerHTML = '<div role="button"><span>extra</span></div>';
    const bareCopy = cloneHeaderButton(bare, 'Bare', '<svg viewBox="0 0 20 20"><circle r="1"></circle></svg>', onClick);
    expect(bareCopy.querySelector('svg')).not.toBeNull();
  });

  it('does not treat the header as part of the chat list', () => {
    const { rows } = scan();
    expect(rows).toHaveLength(4);
  });
});

describe("parseSvg and safeThreadPath fallbacks", () => {
  it("returns a safe fallback svg when markup is malformed or non-svg", () => {
    const bad = parseSvg("<div>not svg</div>");
    expect(bad.tagName.toLowerCase()).toBe("svg");
    expect(bad.getAttribute("viewBox")).toBe("0 0 20 20");
  });

  it("falls back to canonical /t/<id>/ for unsafe or malformed hrefs", () => {
    expect(safeThreadPath("/e2ee/t/42/", "42")).toBe("/e2ee/t/42/");
    expect(safeThreadPath("//evil.example/t/42/", "42")).toBe("/t/42/");
    expect(safeThreadPath("http://[invalid", "42")).toBe("/t/42/");
    expect(safeThreadPath(null, "42")).toBe("/t/42/");
  });
});

describe('dom resilience & accessibility fallbacks', () => {
  it('finds nav via search box when zero chat rows exist, reads contenteditable combobox, and strips descendant ids on clone', () => {
    document.body.innerHTML = `
      <div role="navigation" aria-label="Chats">
        <div role="combobox" contenteditable="true">  query text  </div>
      </div>
    `;
    const nav = findNav(document);
    expect(nav).not.toBeNull();
    expect(searchInputValue(nav!)).toBe('query text');

    // Clone header button strips descendant ids and ignores key repeat
    document.body.innerHTML = messengerPage(CHATS);
    const { nav: nav2 } = scan(document);
    const { template } = findHeaderButtons(nav2!)!;
    const inner = template.querySelector('svg')!;
    inner.setAttribute('id', 'dup-id');
    const onClick = vi.fn();
    const copy = cloneHeaderButton(template, '<svg><circle r="1"/></svg>', 'Label', onClick);
    expect(copy.querySelector('[id]')).toBeNull();
    const btn = copy.querySelector<HTMLElement>('[role="button"]')!;
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('uses structural avatar fallback when telemetry attribute is absent and ignores inline aria-hidden badges in chatName', () => {
    document.body.innerHTML = `
      <div role="navigation">
        <div role="grid">
          <div role="row">
            <a href="https://www.messenger.com/t/777/">
              <div>
                <div class="avatar-col"><div class="avatar-wrap"><div><img src="https://scontent.example/a.jpg" alt="" /></div></div><span class="status"></span></div>
                <div class="text-col">
                  <span dir="auto"><span>Alice <span aria-hidden="true">✓</span></span></span>
                  <div><span>Hello</span></div>
                </div>
              </div>
            </a>
          </div>
        </div>
      </div>
    `;
    const { rows } = scan(document);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.name).toBe('Alice ✓');
    expect(document.querySelector(`[${A.avatar}]`)).not.toBeNull();
  });
});
