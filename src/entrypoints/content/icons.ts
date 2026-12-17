/**
 * 20x20 icons drawn in the same weight as Messenger's own header icons.
 * They use currentColor so the copied Messenger button colors them.
 */
const svg = (body: string) =>
  `<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">${body}</svg>`;

/** Sidebar with the list folded to the left: "collapse". */
export const ICON_COLLAPSE = svg(
  '<path d="M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 15.5 3zM3.5 5.5a1 1 0 0 1 1-1H7v11H4.5a1 1 0 0 1-1-1zm5 10v-11h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1z"/><path d="M13.53 7.47a.75.75 0 0 1 0 1.06L12.06 10l1.47 1.47a.75.75 0 1 1-1.06 1.06l-2-2a.75.75 0 0 1 0-1.06l2-2a.75.75 0 0 1 1.06 0"/>',
);

/** Same sidebar with the arrow pointing out: "expand". */
export const ICON_EXPAND = svg(
  '<path d="M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 15.5 3zM3.5 5.5a1 1 0 0 1 1-1H7v11H4.5a1 1 0 0 1-1-1zm5 10v-11h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1z"/><path d="M10.47 7.47a.75.75 0 0 1 1.06 0l2 2a.75.75 0 0 1 0 1.06l-2 2a.75.75 0 1 1-1.06-1.06L11.94 10l-1.47-1.47a.75.75 0 0 1 0-1.06"/>',
);

/** The ChatDock mark: a short chat list. Opens the ChatDock menu. */
export const ICON_MENU = svg(
  '<circle cx="5" cy="5.5" r="2"/><circle cx="5" cy="10" r="2"/><circle cx="5" cy="14.5" r="2"/><rect x="8.5" y="4.6" width="9" height="1.8" rx=".9"/><rect x="8.5" y="9.1" width="6.5" height="1.8" rx=".9"/><rect x="8.5" y="13.6" width="4" height="1.8" rx=".9"/>',
);
