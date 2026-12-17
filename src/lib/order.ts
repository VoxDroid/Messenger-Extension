/**
 * Keeps a best-known order of every chat seen, most recent first.
 *
 * Messenger only renders the rows near the scroll position, so each scan sees
 * one contiguous slice of the full list. The slice is placed at the earliest
 * known position of any chat inside it; chats that moved (a new message brings
 * a chat to the top) take their new place, and everything else keeps its order.
 */
export function mergeOrder(previous: readonly string[], slice: readonly string[]): string[] {
  if (!slice.length) return [...previous];
  const uniqueSlice = [...new Set(slice)];
  const inSlice = new Set(uniqueSlice);
  const rest = previous.filter((id) => !inSlice.has(id));
  let anchor = Infinity;
  for (const id of uniqueSlice) {
    const idx = previous.indexOf(id);
    if (idx >= 0 && idx < anchor) anchor = idx;
  }
  // Count the chats before the anchor that stay outside the slice: the slice goes right after them.
  const at = Number.isFinite(anchor)
    ? previous.slice(0, anchor).filter((id) => !inSlice.has(id)).length
    : 0;
  return [...rest.slice(0, at), ...uniqueSlice, ...rest.slice(at)];
}

/** Sort ids by their place in `order`; ids not in it keep their relative order at the end. */
export function sortByOrder(ids: readonly string[], order: readonly string[]): string[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return ids
    .map((id, i) => ({ id, key: rank.get(id) ?? order.length + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.id);
}
