/**
 * Timing for the last-message card. The first card waits until the pointer
 * rests on a chat; once one is showing, moving to the next chat swaps it at
 * once, and the card glides to the new row.
 */
import { ui, type Hover } from './state.svelte';

const REST = 450;
/** A card hidden this recently counts as still showing. */
const LINGER = 250;
const CARD_WIDTH = 300;

let timer = 0;
let key: string | null = null;
let hiddenAt = -Infinity;

export function hoverEnter(id: string, show: () => Hover | null) {
  if (ui.picker || id === key) return;
  clearTimeout(timer);
  key = id;
  const run = () => {
    if (key !== id || ui.picker) {
      if (key === id) key = null;
      return;
    }
    const next = show();
    ui.hover = next;
    if (!next) key = null;
  };
  if (ui.hover || performance.now() - hiddenAt < LINGER) run();
  else timer = window.setTimeout(run, REST);
}

export function hoverLeave() {
  clearTimeout(timer);
  key = null;
  if (ui.hover) {
    ui.hover = null;
    hiddenAt = performance.now();
  }
}

/** Where the card goes: beside the chat list, level with the row. */
export function cardPosition(row: DOMRect, list: DOMRect) {
  const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
  const x = rtl ? Math.max(8, list.left - CARD_WIDTH - 8) : list.right + 8;
  return { x, y: row.top };
}
