/**
 * Keeps a best-known order of every chat seen, most recent first.
 *
 * Messenger only renders the rows near the scroll position, so each scan sees
 * one contiguous slice of the full list. The slice is anchored to the earliest
 * index of its longest order-preserving match in `previous`, so a newly active
 * chat moves up while a single demoted chat cannot hoist a lower scrolled slice
 * to the top. Disjoint scrolled-down slices append to the end.
 */
function anchorFromMatches(indices: number[]): number {
  const n = indices.length;
  const bestLen = new Array<number>(n).fill(1);
  const startIdx = indices.slice();
  let maxLen = 1;
  let anchor = indices[0]!;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (indices[j]! < indices[i]!) {
        const candidateLen = bestLen[j]! + 1;
        if (
          candidateLen > bestLen[i]! ||
          (candidateLen === bestLen[i]! && startIdx[j]! < startIdx[i]!)
        ) {
          bestLen[i] = candidateLen;
          startIdx[i] = startIdx[j]!;
        }
      }
    }
    if (bestLen[i]! > maxLen || (bestLen[i]! === maxLen && startIdx[i]! < anchor)) {
      maxLen = bestLen[i]!;
      anchor = startIdx[i]!;
    }
  }
  return anchor;
}

export function mergeOrder(previous: readonly string[], slice: readonly string[]): string[] {
  if (!slice.length) return [...previous];
  const uniqueSlice = [...new Set(slice)];
  const inSlice = new Set(uniqueSlice);
  const prevIndex = new Map<string, number>();
  const rest: string[] = [];

  for (let i = 0; i < previous.length; i++) {
    const id = previous[i]!;
    if (!prevIndex.has(id)) prevIndex.set(id, i);
    if (!inSlice.has(id)) rest.push(id);
  }

  const matched: number[] = [];
  for (const id of uniqueSlice) {
    const idx = prevIndex.get(id);
    if (idx !== undefined) matched.push(idx);
  }

  if (!matched.length) {
    // Disjoint scrolled-down slice: append after previously seen chats.
    return [...rest, ...uniqueSlice];
  }

  const anchor = anchorFromMatches(matched);
  let at = 0;
  for (let i = 0; i < anchor; i++) {
    if (!inSlice.has(previous[i]!)) at++;
  }
  return [...rest.slice(0, at), ...uniqueSlice, ...rest.slice(at)];
}

/** Sort ids by their place in `order`; ids not in it keep their relative order at the end. */
export function sortByOrder(ids: readonly string[], order: readonly string[]): string[] {
  const rank = new Map<string, number>();
  for (let i = 0; i < order.length; i++) {
    const id = order[i]!;
    if (!rank.has(id)) rank.set(id, i);
  }
  return ids
    .map((id, i) => ({ id, key: rank.get(id) ?? order.length + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.id);
}
