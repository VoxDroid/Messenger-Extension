import { describe, expect, it } from 'vitest';
import { mergeOrder, sortByOrder } from '../src/lib/order';

describe('mergeOrder', () => {
  it('starts from the first slice', () => {
    expect(mergeOrder([], ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('puts a slice from further down back in its place', () => {
    expect(mergeOrder(['a', 'b', 'c', 'd'], ['c', 'd', 'e', 'f'])).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('moves a chat with a new message to the top', () => {
    expect(mergeOrder(['a', 'b', 'c', 'd', 'e'], ['d', 'a', 'b', 'c'])).toEqual(['d', 'a', 'b', 'c', 'e']);
  });

  it('puts a slice of unseen chats at the top', () => {
    expect(mergeOrder(['a', 'b'], ['x', 'a'])).toEqual(['x', 'a', 'b']);
  });

  it('keeps everything when the slice is empty', () => {
    expect(mergeOrder(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});

describe('sortByOrder', () => {
  it('sorts known ids by order and keeps unknown ids last', () => {
    expect(sortByOrder(['z', 'c', 'a', 'y'], ['a', 'b', 'c'])).toEqual(['a', 'c', 'z', 'y']);
  });
});
