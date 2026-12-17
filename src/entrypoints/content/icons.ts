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

/** A crossed-out eye: hide chat photos. The button lights up while they are hidden. */
export const ICON_EYE_OFF = svg(
  '<path d="M2.22 2.22a.75.75 0 0 1 1.06 0l14.5 14.5a.75.75 0 1 1-1.06 1.06l-2.4-2.4A8.6 8.6 0 0 1 10 16.5c-4.1 0-7.06-2.8-8.33-5.6a2.1 2.1 0 0 1 0-1.8 10 10 0 0 1 2.85-3.7L2.22 3.28a.75.75 0 0 1 0-1.06m3.37 4.43a8.5 8.5 0 0 0-2.55 3.08.6.6 0 0 0 0 .54C4.1 12.6 6.6 15 10 15a7 7 0 0 0 3.25-.79l-1.6-1.6A3 3 0 0 1 7.4 8.35zM10 3.5c4.1 0 7.06 2.8 8.33 5.6a2.1 2.1 0 0 1 0 1.8 10 10 0 0 1-1.7 2.47l-1.06-1.06a8.4 8.4 0 0 0 1.39-2.04.6.6 0 0 0 0-.54C15.9 7.4 13.4 5 10 5q-.9 0-1.73.2L7.06 3.98A8.7 8.7 0 0 1 10 3.5"/>',
);
