/**
 * Small, DOM-free helpers. Kept pure so they can be unit tested.
 */

/**
 * Folder colors. Taken from Messenger's chat themes and toned to read on both
 * light and dark backgrounds; used only as small markers.
 */
export const PALETTE = [
  '#0866FF', // blue
  '#7B61FF', // purple
  '#E4405F', // red
  '#F5793A', // orange
  '#E0A800', // yellow
  '#2E9E58', // green
  '#0097A7', // teal
  '#8A8D91', // grey
] as const;

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const THREAD_ID = /^[\w-]+$/;
export const FOLDER_ID = /^[\w-]{1,64}$/;

const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
]);

export function isSafeKey(key: string): boolean {
  return !FORBIDDEN_KEYS.has(key);
}

const MESSENGER_HOSTS = new Set([
  'messenger.com',
  'www.messenger.com',
  'm.messenger.com',
  'facebook.com',
  'www.facebook.com',
  'web.facebook.com',
]);

/** Thread id from a chat link such as `/t/123/` or `https://www.messenger.com/e2ee/t/123/`. */
export function threadIdFromHref(href: string | null | undefined): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;
  let url: URL;
  try {
    url = new URL(trimmed, 'https://www.messenger.com');
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!MESSENGER_HOSTS.has(url.hostname.toLowerCase())) return null;
  const match = /^\/(?:messages\/)?(?:e2ee\/)?t\/([\w-]+)(?:\/|$)/.exec(url.pathname);
  const id = match?.[1] ?? null;
  return id && isSafeKey(id) ? id : null;
}

const LETTER = /[\p{L}\p{N}]/u;

function firstGrapheme(text: string): string | undefined {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const part of seg.segment(text)) return part.segment;
  }
  return [...text][0];
}

/**
 * Up to two initials for a chat name: "weekend plans" -> "WP", "Alex" -> "A",
 * "Class 4B" -> "C4". Names with no letters or digits (only emoji) keep their
 * first symbol, and an empty name becomes "?".
 */
export function initials(name: string, max = 2): string {
  if (!Number.isFinite(max) || max <= 0) return '';
  const limit = Math.floor(max);
  const words = name
    .normalize('NFKC')
    .split(/[\s\-_/|·•,.()[\]{}:]+/u)
    .filter(Boolean);
  const letters: string[] = [];
  for (const word of words) {
    const first = [...word].find((ch) => LETTER.test(ch));
    if (first) letters.push(first.toLocaleUpperCase());
    if (letters.length >= limit) break;
  }
  if (letters.length) return letters.join('');
  const trimmed = name.trim();
  return trimmed ? (firstGrapheme(trimmed) ?? '?') : '?';
}

/** Black or white, whichever reads better on a #rrggbb background. */
export function textOn(hex: string): '#000000' | '#ffffff' {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return '#ffffff';
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white vs. black; pick the larger.
  return (1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05) ? '#ffffff' : '#000000';
}
