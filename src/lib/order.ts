/**
 * Keeps a best-known order of every chat seen, most recent first.
 *
 * Messenger only renders the rows near the scroll position, so each scan sees
 * one contiguous slice of the full list. The slice is put back where its first
 * chat was before; chats in the slice that moved (a new message brings a chat
 * to the top) take their new place, and everything else keeps its order.
 */
export function mergeOrder(previous: readonly string[], slice: readonly string[]): string[] {
  if (!slice.length) return [...previous];
  const inSlice = new Set(slice);
  const rest = previous.filter((id) => !inSlice.has(id));
  const anchor = previous.indexOf(slice[0]!);
  // Count the chats before the anchor that stay outside the slice: the slice goes right after them.
  const at = anchor < 0 ? 0 : previous.slice(0, anchor).filter((id) => !inSlice.has(id)).length;
  return [...rest.slice(0, at), ...slice, ...rest.slice(at)];
}

/** Sort ids by their place in `order`; ids not in it keep their relative order at the end. */
export function sortByOrder(ids: readonly string[], order: readonly string[]): string[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return ids
    .map((id, i) => ({ id, key: rank.get(id) ?? order.length + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.id);
}
