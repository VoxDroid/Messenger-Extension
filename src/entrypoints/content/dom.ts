/**
 * Finds Messenger's chat list and tags its parts with data-mce-* attributes.
 *
 * Messenger's class names are generated and change often, so nothing here
 * relies on them. It uses ARIA roles (navigation > grid > row), chat links
 * (/t/<id> and /e2ee/t/<id>) and the shape of each row instead. The styles in
 * page.css then target only the data-mce-* attributes.
 *
 * Every write is skipped when the value is already right, so running scan()
 * again from a MutationObserver settles after one pass instead of looping.
 */
import { initials, threadIdFromHref } from '@/lib/text';

export const A = {
  nav: 'data-mce-nav',
  chrome: 'data-mce-chrome',
  listHost: 'data-mce-list-host',
  item: 'data-mce-item',
  thread: 'data-mce-thread',
  unread: 'data-mce-unread',
  avatarCol: 'data-mce-avatar-col',
  avatar: 'data-mce-avatar',
  textCol: 'data-mce-text-col',
  sideCol: 'data-mce-side-col',
  options: 'data-mce-options',
  name: 'data-mce-name',
  preview: 'data-mce-preview',
  initials: 'data-mce-initials',
  labelled: 'data-mce-labelled',
  own: 'data-mce-own',
} as const;

const ROW_LINK = '[role="row"] a[href*="/t/"]';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Parse one of the extension's built-in SVG icons (static strings, never page data). */
export function parseSvg(markup: string): SVGSVGElement {
  const withNs = markup.includes('xmlns=') ? markup : markup.replace('<svg', `<svg xmlns="${SVG_NS}"`);
  const doc = new DOMParser().parseFromString(withNs, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    const fallback = document.createElementNS(SVG_NS, 'svg');
    fallback.setAttribute('viewBox', '0 0 20 20');
    return fallback;
  }
  return document.importNode(root, true) as unknown as SVGSVGElement;
}

export interface ChatRow {
  threadId: string;
  name: string;
  unread: boolean;
  /** Whole last-message text, Messenger's time label ("19 hours ago") and its short form ("19h"). */
  text: string;
  time: string;
  ago: string;
  /** The link's path, such as /t/123/ or /e2ee/t/123/. */
  path: string;
  /** Photo URLs drawn in the avatar: one for a person, two for most group chats. */
  photos: string[];
  /** Direct child of the list container: the element that is shown or hidden. */
  item: HTMLElement;
  link: HTMLAnchorElement;
}

export interface ScanResult {
  nav: HTMLElement | null;
  /** Child of the nav that holds the chat grid; the folder bar goes before it. */
  listHost: HTMLElement | null;
  rows: ChatRow[];
}

function setAttr(el: Element, name: string, value: string | null) {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

/** The thread list: the navigation landmark that contains chat rows. */
export function findThreadList(doc: Document = document): HTMLElement | null {
  for (const link of doc.querySelectorAll<HTMLAnchorElement>(ROW_LINK)) {
    const nav = link.closest<HTMLElement>('[role="navigation"]');
    if (nav) return nav;
  }
  return null;
}

/** Text as shown, with emoji images turned back into their alt text. */
export function visibleText(el: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? '';
    } else if (node instanceof HTMLImageElement) {
      out += node.alt;
    } else if (node instanceof Element && !node.hasAttribute(A.own)) {
      node.childNodes.forEach(walk);
    }
  };
  walk(el);
  return out.replace(/\s+/g, ' ').trim();
}

/** The first span[dir=auto] in a chat link holds the chat name. */
function nameElement(link: HTMLAnchorElement): HTMLElement | null {
  return link.querySelector<HTMLElement>('span[dir="auto"]');
}

/** Group chats carry a hidden "Group chat: …" label next to an aria-hidden visible copy. */
export function chatName(link: HTMLAnchorElement): string {
  const el = nameElement(link);
  if (!el) return '';
  const visible = el.querySelector('span[aria-hidden="true"]') ?? el;
  return visibleText(visible);
}

/** Child of `ancestor` on the path down to `el`. */
function childOn(ancestor: Element, el: Element): HTMLElement | null {
  let node: Element | null = el;
  while (node && node.parentElement !== ancestor) node = node.parentElement;
  return node as HTMLElement | null;
}

function commonAncestor(a: Element, b: Element): Element | null {
  const seen = new Set<Element>();
  for (let n: Element | null = a; n; n = n.parentElement) seen.add(n);
  let n: Element | null = b;
  while (n && !seen.has(n)) n = n.parentElement;
  return n;
}

const HEADER_PARTS = 'h1, h2, [role="heading"], input, [role="combobox"], [role="search"]';

function findListHost(nav: HTMLElement, grid: Element): HTMLElement {
  if (!nav.contains(grid)) return nav;
  let node = grid as HTMLElement;
  while (node.parentElement && node.parentElement !== nav) {
    const parent = node.parentElement;
    const holdsHeader = Array.from(parent.children).some(
      (sib) => sib !== node && !sib.hasAttribute(A.own) && (sib.matches(HEADER_PARTS) || sib.querySelector(HEADER_PARTS)),
    );
    if (holdsHeader) break;
    node = parent;
  }
  return node;
}

export function safeThreadPath(href: string | null, threadId: string): string {
  if (href) {
    const trimmed = href.trim();
    if (trimmed && !trimmed.startsWith('//')) {
      try {
        const parsed = new URL(trimmed, 'https://www.messenger.com');
        if (parsed.pathname.startsWith('/') && !parsed.pathname.startsWith('//')) {
          return parsed.pathname;
        }
      } catch {
        // Fall through to canonical thread path.
      }
    }
  }
  return `/t/${threadId}/`;
}

/** Tag the avatar, text and side columns of one row. Returns whether the row is unread. */
function tagColumns(link: HTMLAnchorElement, name: string): boolean {
  const avatar = link.querySelector<HTMLElement>('[data-visualcompletion="ignore-dynamic"]');
  const nameEl = nameElement(link);
  if (!avatar || !nameEl) return false;

  // Climb from the avatar until the next parent also holds the name: that parent is the row's flex line.
  let avatarCol: HTMLElement = avatar;
  while (avatarCol.parentElement && avatarCol.parentElement !== link && !avatarCol.parentElement.contains(nameEl)) {
    avatarCol = avatarCol.parentElement;
  }
  const line = avatarCol.parentElement;
  if (!line) return false;

  setAttr(avatar, A.avatar, '');
  setAttr(avatarCol, A.avatarCol, '');
  let unread = false;
  for (const col of Array.from(line.children)) {
    if (col === avatarCol || col.hasAttribute(A.own)) continue;
    if (col.contains(nameEl)) {
      setAttr(col, A.textCol, '');
    } else {
      setAttr(col, A.sideCol, '');
      // The blue unread dot is an aria-hidden button in the side column.
      if (col.querySelector('[role="button"][aria-hidden="true"]')) unread = true;
    }
  }

  // Name, then a spacer, then the preview line ("Sam: see you there · 19h").
  setAttr(nameEl, A.name, '');
  const block = nameEl.parentElement;
  const preview = block?.lastElementChild;
  if (preview && preview !== nameEl && !preview.contains(nameEl)) setAttr(preview, A.preview, '');

  // Initials badge used by privacy mode (hidden by CSS otherwise).
  let badge = avatar.querySelector<HTMLElement>(`:scope > [${A.initials}]`);
  if (!badge) {
    badge = document.createElement('span');
    badge.setAttribute(A.initials, '');
    badge.setAttribute(A.own, '');
    badge.setAttribute('aria-hidden', 'true');
    avatar.append(badge);
  }
  const text = initials(name);
  if (badge.textContent !== text) badge.textContent = text;

  return unread;
}

export interface ScanOptions {
  /** Put the chat name in each link's title (a native tooltip). */
  titles?: boolean;
  /** Name each link for screen readers; needed while the dock hides the visible name. */
  labels?: boolean;
}

/** Find the chat list and tag everything. Safe to call as often as needed. */
export function scan(doc: Document = document, options: ScanOptions = {}): ScanResult {
  const nav = findThreadList(doc);
  if (!nav) return { nav: null, listHost: null, rows: [] };
  setAttr(nav, A.nav, '');

  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>(ROW_LINK));
  const rowEls = links.map((l) => l.closest<HTMLElement>('[role="row"]')!);

  // The list container is the closest element holding every row; its children are the items.
  let container: Element | null = rowEls[0]?.parentElement ?? null;
  if (rowEls.length > 1) {
    container = rowEls.slice(1).reduce<Element | null>((acc, el) => (acc ? commonAncestor(acc, el) : null), rowEls[0]!);
  }

  // The list host is the outermost wrapper of the grid that holds no header parts (title, search).
  // Its siblings are the header chrome that the collapsed dock hides.
  const rawGrid = links[0]?.closest('[role="grid"]');
  const grid = (rawGrid && nav.contains(rawGrid) ? rawGrid : null) ?? container;
  const listHost = grid ? findListHost(nav, grid) : null;
  if (listHost?.parentElement) {
    for (const child of Array.from(listHost.parentElement.children)) {
      if (child.hasAttribute(A.own) || child.tagName === 'STYLE') continue;
      setAttr(child, A.chrome, child === listHost ? null : '');
      setAttr(child, A.listHost, child === listHost ? '' : null);
    }
  }

  const rows: ChatRow[] = [];
  links.forEach((link, i) => {
    const threadId = threadIdFromHref(link.getAttribute('href'));
    const rowEl = rowEls[i]!;
    const item = (container && container !== rowEl && childOn(container, rowEl)) || rowEl;
    if (!threadId) return;

    // If a wrapper became the item after a second row appeared, clear stale attributes on the inner rowEl.
    if (item !== rowEl) {
      setAttr(rowEl, A.item, null);
      setAttr(rowEl, A.thread, null);
      setAttr(rowEl, A.unread, null);
    }

    const name = chatName(link);
    setAttr(item, A.item, '');
    setAttr(item, A.thread, threadId);
    if (options.labels && name) {
      setAttr(link, 'aria-label', name);
      setAttr(link, A.labelled, '');
    } else if (link.hasAttribute(A.labelled)) {
      link.removeAttribute('aria-label');
      link.removeAttribute(A.labelled);
    }
    const title = options.titles ? name : '';
    if (link.title !== title) {
      if (title) link.title = title;
      else link.removeAttribute('title');
    }

    // The second gridcell holds Messenger's "More options" button.
    const cells = rowEl.querySelectorAll(':scope > [role="gridcell"], :scope > * > [role="gridcell"]');
    for (const cell of Array.from(cells).slice(1)) setAttr(cell, A.options, '');

    const unread = tagColumns(link, name);
    setAttr(item, A.unread, unread ? '' : null);
    const { text, time, ago } = lastMessage(item);
    const path = safeThreadPath(link.getAttribute('href'), threadId);
    rows.push({ threadId, name, unread, text, time, ago, path, photos: photosOf(link), item, link });
  });

  return { nav, listHost, rows };
}

/**
 * The round button next to "Chats" (Messenger's new-message button) and the
 * group it sits in. The extension copies that button so its own buttons get exactly
 * Messenger's look, in both themes, even after Messenger restyles it.
 */
export function findHeaderButtons(nav: HTMLElement): { group: HTMLElement; template: HTMLElement } | null {
  const heading = nav.querySelector('h1, [role="heading"]');
  const header = heading && Array.from(nav.querySelectorAll<HTMLElement>(`[${A.chrome}]`)).find((c) => c.contains(heading));
  if (!header) return null;
  const buttons = Array.from(header.querySelectorAll<HTMLElement>('[role="button"], a[role="link"]')).filter(
    (b) => !heading.contains(b) && !b.closest(`[${A.own}]`) && b.querySelector('svg'),
  );
  const last = buttons.filter((b) => b.getAttribute('role') === 'button').at(-1) ?? buttons.at(-1);
  // The button sits in a wrapper (a span) inside the group that lines the buttons up.
  const wrapper = last?.parentElement;
  const group = wrapper?.parentElement;
  if (!last || !wrapper || !group || wrapper.children.length !== 1) return null;
  return { group, template: wrapper };
}

/**
 * A copy of Messenger's header button with a new icon and label. The copy has
 * no React wiring, so only the handlers added here run.
 */
export function cloneHeaderButton(template: HTMLElement, label: string, iconSvg: string, onClick: (el: HTMLElement) => void) {
  const wrapper = template.cloneNode(true) as HTMLElement;
  wrapper.setAttribute(A.own, '');
  const button = wrapper.firstElementChild as HTMLElement | null;
  if (!button) return wrapper;
  for (const attr of ['aria-label', 'aria-current', 'href', 'aria-describedby', 'aria-expanded', 'aria-pressed', 'id']) {
    button.removeAttribute(attr);
  }
  if (button.tagName === 'A') button.removeAttribute('href');
  button.setAttribute('role', 'button');
  button.setAttribute('tabindex', '0');
  // Drop extra content such as notification badges or hidden labels, keep the hover overlay.
  for (const child of Array.from(button.children)) {
    if (child.tagName.toLowerCase() === 'svg') continue;
    if (child.getAttribute('role') === 'none') continue;
    if (child.querySelector('svg')) {
      // The icon may sit in a wrapper (like the Facebook link); keep the wrapper, drop siblings of the svg.
      continue;
    }
    child.remove();
  }
  const oldSvg = button.querySelector('svg');
  const newSvg = parseSvg(iconSvg);
  if (oldSvg) {
    for (const attr of ['class', 'style', 'width', 'height']) {
      const v = oldSvg.getAttribute(attr);
      if (v !== null) newSvg.setAttribute(attr, v);
    }
    oldSvg.replaceWith(newSvg);
  } else {
    button.prepend(newSvg);
  }
  setButtonLabel(wrapper, label);
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(button);
  });
  button.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick(button);
    }
  });
  return wrapper;
}

export function setButtonLabel(wrapper: HTMLElement, label: string) {
  const button = wrapper.firstElementChild as HTMLElement | null;
  if (!button) return;
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}

/** Swap the icon drawn in a cloned button; `name` keeps repeated calls from touching the DOM. */
export function setButtonIcon(wrapper: HTMLElement, name: string, iconSvg: string) {
  const svg = wrapper.querySelector('svg');
  if (!svg || svg.getAttribute('data-mce-icon') === name) return;
  const next = parseSvg(iconSvg);
  svg.replaceChildren(...Array.from(next.childNodes));
  svg.setAttribute('viewBox', next.getAttribute('viewBox') ?? '0 0 20 20');
  svg.setAttribute('data-mce-icon', name);
}

/** The chat row an event happened on, if any. */
export function itemAt(target: EventTarget | null): HTMLElement | null {
  const el = target instanceof Element ? target : null;
  const item = el?.closest<HTMLElement>(`[${A.item}]`);
  return item?.hasAttribute(A.thread) ? item : null;
}

/** Image URLs inside a row's avatar (img or SVG image), in paint order. */
export function photosOf(link: Element): string[] {
  const avatar = link.querySelector(`[${A.avatar}]`);
  if (!avatar) return [];
  const urls: string[] = [];
  for (const el of Array.from(avatar.querySelectorAll('img, image'))) {
    const url = el instanceof HTMLImageElement ? el.currentSrc || el.src : el.getAttribute('href') || el.getAttribute('xlink:href');
    if (url && /^https?:\/\//.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls.slice(0, 2);
}

function lastMessage(item: Element): { text: string; time: string; ago: string } {
  const line = item.querySelector(`[${A.preview}]`);
  // The message is the first span[dir=auto] of the line; screen-reader labels such as "Unread message:" sit outside it.
  const message = line?.querySelector('span[dir="auto"]');
  const abbr = line?.querySelector('abbr');
  return {
    text: message ? visibleText(message) : '',
    time: abbr?.getAttribute('aria-label') ?? abbr?.textContent ?? '',
    ago: abbr?.textContent?.trim() ?? '',
  };
}

/** Messenger's search box in the chat list header. */
export function findSearchInput(nav: HTMLElement): HTMLInputElement | null {
  return nav.querySelector<HTMLInputElement>('input[type="search"], [role="combobox"]');
}

/**
 * The conversation pane: the child of the nav's and main's closest common
 * ancestor that holds [role=main]. Used to animate it alongside the chat list.
 */
export function findPane(nav: HTMLElement, doc: Document = document): HTMLElement | null {
  const main = doc.querySelector('[role="main"]');
  if (!main) return null;
  let node: Element | null = nav;
  while (node && !node.contains(main)) {
    const parent: HTMLElement | null = node.parentElement;
    if (parent?.contains(main)) return childOn(parent, main);
    node = parent;
  }
  return null;
}

export interface Preview {
  threadId: string;
  name: string;
  /** The whole last-message text Messenger put in the row (it only cuts it short with CSS). */
  text: string;
  /** Messenger's own label for the time, such as "19 hours ago". */
  time: string;
  unread: boolean;
}

export function previewOf(item: HTMLElement): Preview | null {
  const threadId = item.getAttribute(A.thread);
  const link = item.querySelector<HTMLAnchorElement>('a[href*="/t/"]');
  if (!threadId || !link) return null;
  const { text, time } = lastMessage(item);
  return { threadId, name: chatName(link), text, time, unread: item.hasAttribute(A.unread) };
}
