/**
 * Timing for the last-message card. The first card waits until the pointer
 * rests on a chat; once one is showing, moving to the next chat swaps it at
 * once, and the card glides to the new row.
 */
import { ui, type Hover } from './state.svelte';

const REST = 450;
/** A card hidden this recently counts as still showing. */
const LINGER = 250;

let timer = 0;
let key: string | null = null;
let hiddenAt = 0;

export function hoverEnter(id: string, show: () => Hover | null) {
  if (id === key) return;
  clearTimeout(timer);
  key = id;
  const run = () => {
    if (key !== id || ui.picker) return;
    ui.hover = show();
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
  return { x: list.right + 8, y: row.top };
}
