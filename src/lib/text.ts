/**
 * Small, DOM-free helpers. Kept pure so they can be unit tested.
 */

/** Colors used for privacy avatars and folders. Picked to sit well on both Messenger themes. */
export const PALETTE = [
  '#0866FF', // Messenger blue
  '#A033FF', // violet
  '#FF5280', // pink
  '#FF7061', // coral
  '#F7B928', // amber
  '#31A24C', // green
  '#00A3A3', // teal
  '#5B6BFF', // indigo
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

/** Stable 32-bit hash (FNV-1a) so a chat keeps the same color between visits. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function colorFor(key: string): string {
  return PALETTE[hash(key) % PALETTE.length]!;
}
