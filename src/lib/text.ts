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

/** Thread id from a chat link such as `/t/123/` or `https://www.messenger.com/e2ee/t/123/`. */
export function threadIdFromHref(href: string | null | undefined): string | null {
  if (!href) return null;
  const match = /\/(?:e2ee\/)?t\/([^/?#]+)/.exec(href);
  return match?.[1] ?? null;
}

const LETTER = /[\p{L}\p{N}]/u;

/**
 * Up to two initials for a chat name: "weekend plans" -> "WP", "Alex" -> "A",
 * "Class 4B" -> "C4". Names with no letters or digits (only emoji) keep their
 * first symbol, and an empty name becomes "?".
 */
export function initials(name: string, max = 2): string {
  const words = name
    .normalize('NFKC')
    .split(/[\s\-_/|·•,.()[\]{}:]+/u)
    .filter(Boolean);
  const letters: string[] = [];
  for (const word of words) {
    const first = [...word].find((ch) => LETTER.test(ch));
    if (first) letters.push(first.toLocaleUpperCase());
    if (letters.length >= max) break;
  }
  if (letters.length) return letters.join('');
  const firstSymbol = [...name.trim()][0];
  return firstSymbol ?? '?';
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
