# Architecture

The extension is a content script on messenger.com, a settings page, a background script for shortcuts and the toolbar icon, and shared code in `src/lib`. There is no popup and no server.

```
src/
├─ entrypoints/
│  ├─ background.ts          shortcuts; toolbar icon opens the settings page
│  ├─ options/               the settings page (App.svelte, app.css with Messenger's theme colors)
│  └─ content/
│     ├─ index.ts            entry: watches the page, applies settings, mounts the UI
│     ├─ dom.ts              finds and tags Messenger's chat list (no Svelte)
│     ├─ page.css            styles for the tagged page elements
│     ├─ icons.ts            SVG icons for the header buttons
│     ├─ state.svelte.ts     reactive state shared by the Svelte components
│     ├─ actions.ts          folder actions and popover helpers
│     ├─ hover.ts            timing of the last-message card
│     ├─ FolderBar.svelte    folder tabs, right-click folder menu, folder options
│     ├─ FolderList.svelte   the open folder's own chat list
│     └─ HoverCard.svelte    the last-message card
├─ components/
│  └─ Switch.svelte          a settings row with a switch
└─ lib/
   ├─ text.ts                thread ids, initials, readable text color (pure)
   ├─ folders.ts             folder operations and backup parsing (pure)
   ├─ order.ts               best-known order of all chats seen (pure)
   ├─ motion.ts              spring curves and reduced-motion helpers
   └─ storage.ts             typed extension storage items and settings normalization
```

## Finding the chat list

Messenger's markup uses generated atomic class names (`x9f619 x1n2onr6 …`) that change with every deploy, so `dom.ts` never uses them. It relies on things that carry meaning and change rarely:

| What | How it is found |
| --- | --- |
| Chat list | the `[role="navigation"]` that holds `[role="row"] a[href*="/t/"]` (the inbox switcher and the open conversation do not) |
| Chat row | each `[role="row"]` with a chat link; the thread id comes from `/t/<id>/` or `/e2ee/t/<id>/` |
| Row item | the child of the rows' closest common container, so hiding it removes the whole row |
| List host | the outermost wrapper of `[role="grid"]` that holds no heading or search box; its siblings are the header |
| Photo | the first `[data-visualcompletion="ignore-dynamic"]` in the link |
| Columns | climbing from the photo until the parent also holds the name gives the photo column; its siblings are the text and side columns |
| Name | the first `span[dir="auto"]`; for group chats the `aria-hidden` copy, with emoji `<img alt>` turned back into text |
| Preview | the last line of the text block; its first `span[dir="auto"]` is the whole last message and its `abbr[aria-label]` the time |
| Unread | the side column holds Messenger's blue dot, an `aria-hidden` `[role="button"]` |
| Header buttons | the last `[role="button"]` with an icon in the header that holds the heading |

None of this depends on the page language.

Everything found is tagged with a `data-mce-*` attribute (`data-mce-item`, `data-mce-avatar`, `data-mce-preview`, …). `page.css` targets only those attributes plus switches on `<html>` (`data-mce-collapsed`, `data-mce-privacy`, `data-mce-initials-style`, `data-mce-blur-names`, `data-mce-blur-previews`, `data-mce-folder-view`, `data-mce-vt` (while `data-mce-folders` marks enabled state on `<html>`)) and the custom properties `--mce-dock-width`, `--mce-initials-bg` and `--mce-initials-fg`. Turning a feature off is removing one attribute.

Messenger's atomic classes use doubled selectors (`.x1abc.x1abc`) for some properties, so rules in `page.css` that override Messenger's own elements use `!important`.

## Keeping up with a live page

Messenger re-renders constantly. `index.ts` scopes its `MutationObserver` to the chat-list navigation landmark once attached (falling back to a structural-only `document.body` observer while waiting for mount) and runs `apply()` at most once per animation frame. `apply()` scans, tags, records what each row shows, and puts the folder bar and header buttons back if Messenger moved them.

Every write in `dom.ts` first checks whether the value is already right. A second scan therefore changes nothing, the observer sees no new mutations, and the loop stops. A test (`settles: a second scan changes nothing`) guards this.

## Native-looking buttons

The extension does not draw its own header buttons. `cloneHeaderButton()` deep-copies Messenger's new-message button, swaps the SVG and label, and adds click and keyboard handlers. The copy keeps Messenger's classes, so it picks up Messenger's size, hover state and theme, and follows Messenger's restyles. `cloneNode` does not copy React's internal properties, so React never handles events on the copy.

The copied wrapper is `display: contents`, so the 12 px gap goes on the button itself, the same way Messenger spaces its Facebook button. When the list is collapsed the header is hidden, so the same button group moves to the top of the dock. The privacy button keeps one icon and lights up with Messenger's selected-tab colors (`data-mce-on`, `aria-pressed`) while photos are hidden.

## Right-click menu and hover card

One set of listeners on the chat list (`contextmenu`, `pointerover`, `pointerleave`, `scroll`) drives both. Right-clicking a row opens the folder menu at the pointer and marks the row with `data-mce-menu-open`, so it keeps its hover color; <kbd>Shift</kbd> + right-click is left to the browser. Resting the pointer on a row for 450 ms reads it with `previewOf()` and shows the card beside the list; once a card is showing, moving to another chat swaps it at once (`hover.ts`). Leaving the list, scrolling or a settings change hides it. The folder list uses the same timing.

## Folder list

Messenger's chat list is virtualized: only rows near the scroll position are rendered (`div[data-virtualized="false"]`), the rest are empty 72 px placeholders, and older chats load when a "Loading..." status at the end scrolls into view. Filtering Messenger's rows would therefore miss folder members and leave gaps.

So an open folder gets its own list, `FolderList.svelte`:

- Each scan records every rendered row (name, last message, time, unread, photo URLs, link path) in `ui.seen`, in memory only. `mergeOrder()` in `lib/order.ts` splices each scan's slice of ids into `ui.order`, the best-known recency order of every chat seen, so a chat that gets a new message moves to the top while the rest keep their places.
- The folder's members are sorted by that order. Members not seen yet come last, with the name saved in `threadNames`.
- `index.ts` measures Messenger's list host and passes its box, and the inset of Messenger's rows, to the list, which is positioned over it inside the folder bar's shadow host. Its rows copy Messenger's metrics (72 px, 56 px photo, 15/13 px text, 3 px above center) and line up to the pixel.
- Messenger's list stays laid out underneath with `visibility: hidden; opacity: 0`, so its virtualizer keeps rendering and the cache keeps updating.
- A click on a row clicks Messenger's own link for that chat when it is rendered, so Messenger's router opens it. Otherwise the address is changed with `history.pushState` and Messenger is told with a `popstate` event; if the page title has not changed 1.5 s later, the page is loaded at the chat's address.
- While Messenger's search box has focus or text, the folder list steps aside so search results show.

## Motion

Two curves are shared everywhere: `--mce-spring` for moves (a damped spring with a 0.5 % settle) and `--mce-smooth` for fades (critically damped). Both are sampled into CSS `linear()` easings, and `lib/motion.ts` has the same springs as functions for Svelte transitions.

- **Collapse and expand** run inside `document.startViewTransition()`. The chat list, the conversation pane, the two header buttons and the photos in view get a `view-transition-name`, so each morphs from its old box to its new one on the compositor while Messenger lays out the final state once. Only photos wholly inside the list's scroll area are named, because a named element is drawn above the page without its ancestors' clipping: a photo scrolled under the header would otherwise float over it. The list and pane are clipped to their moving edges with `object-fit: none`, so text slides instead of stretching; the pane shows the wider of its two snapshots (`data-mce-vt="collapse"` or `"expand"`) so there is never a double edge. The header buttons move as one set: the eye and collapse buttons glide to their new place, and Messenger's own Facebook and new-message buttons, which exist only while expanded, fold into the collapse button or unfold out of it. Each of those travels its own distance, so `index.ts` measures it and animates its snapshot with the Web Animations API (`pseudoElement: '::view-transition-old(mce-fold-0)'`).
- **Switching between All and a folder** crossfades the page in a view transition; between folders the rows animate with `animate:flip` and fade in staggered.
- **Popovers** animate with `@starting-style` and `transition-behavior: allow-discrete`, growing from the point they were opened at (`placePopover` sets `transform-origin`). Once open, a move glides (`--mce-glide`), which is how the hover card follows the pointer from chat to chat.
- **Smaller pieces**: a pill slides under the selected folder tab (a ring in the dock), unread dots and counts pop in, the initials fade in while the glass blur thickens, and buttons press in.

`prefers-reduced-motion: reduce` disables movement animations: `ms()` returns 0 for Svelte transitions, view transitions are skipped, and CSS motion transitions are removed (popovers keep a brief 120 ms opacity fade).

## Initials

Each photo gets one `span[data-mce-initials]` badge, invisible until privacy mode is on, when it fades in. The badge inherits Messenger's font and is drawn at 20 px / 600 for the 56 px avatar. The glass style keeps the photo but blurs the photo itself (`filter: blur(12px)`, scaled 1.3× so the soft edge falls outside Messenger's round clip) under a light tint. It used `backdrop-filter` at first, but that gave every chat its own compositor layer, which is heavy across a long list. The other styles hide the photo and fill the badge. Grey is mixed from Messenger's own `--primary-text` and card background, so it suits either theme.

While collapsed, the visible name is hidden, so each chat link gets `aria-label` with the chat name (marked `data-mce-labelled`, so only those labels are removed again).

## Svelte UI in a shadow root

The folder tabs, the folder menu, the folder options and the hover card are Svelte 5 components mounted with WXT's `createShadowRootUi`, with `inheritStyles: true` so they inherit Messenger's font. Messenger's CSS cannot leak in, and its CSS custom properties (`--primary-text`, `--card-background`, `--hover-overlay`, `--primary-deemphasized-button-background`, …) still inherit through the shadow boundary, which is how the UI follows the light and dark themes with no theme code.

Menus use the [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API) (`popover="manual"`), so they render in the top layer and Messenger's `overflow: hidden` containers cannot clip them. Outside clicks are detected on the page with `event.composedPath()`.

## State and storage

`src/lib/storage.ts` defines four WXT storage items in `storage.local`:

| Key | Holds |
| --- | --- |
| `settings` | `collapsed`, `privacy`, `initialsStyle`, `initialsColor`, `blurNames`, `blurPreviews`, `showFolders`, `hoverPreview`, `dockWidth` |
| `folders` | `{ id, name, color, threadIds[] }[]` |
| `activeFolder` | the open folder's id, or `null` |
| `threadNames` | last seen name of each chat that is in a folder |

`normalizeSettings()` fills in missing keys and pulls stored values back into range, so settings written by older versions still load. Storage is the source of truth. The content script copies it into the `ui` rune state and re-applies on every change, so the keyboard shortcuts (handled in the background script), the settings page and several open Messenger tabs stay in sync.

`storage.local` is used instead of `storage.sync` because folder lists can outgrow sync's 8 KB-per-item quota.

## Browsers

WXT builds Manifest V3 for Chrome and Edge and Manifest V2 for Firefox from the same source. The background script uses `browser.action ?? browser.browserAction` for the toolbar icon, which calls `runtime.openOptionsPage()`. The settings page is not on messenger.com, so `app.css` defines Messenger's light and dark theme colors itself under the same variable names. Firefox needs version 129 or newer for the Popover API and `@starting-style`.
