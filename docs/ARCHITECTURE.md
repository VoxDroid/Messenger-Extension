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
│     ├─ FolderBar.svelte    folder tabs, right-click folder menu, folder options
│     └─ HoverCard.svelte    the last-message card
├─ components/
│  └─ Switch.svelte          a settings row with a switch
└─ lib/
   ├─ text.ts                thread ids, initials, readable text color (pure)
   ├─ folders.ts             folder operations and backup parsing (pure)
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

Everything found is tagged with a `data-mce-*` attribute (`data-mce-item`, `data-mce-avatar`, `data-mce-preview`, …). `page.css` targets only those attributes plus switches on `<html>` (`data-mce-collapsed`, `data-mce-privacy`, `data-mce-initials-style`, `data-mce-blur-names`, `data-mce-blur-previews`, `data-mce-folders`) and the custom properties `--mce-dock-width`, `--mce-initials-bg` and `--mce-initials-fg`. Turning a feature off is removing one attribute.

Messenger's atomic classes use doubled selectors (`.x1abc.x1abc`) for some properties, so rules in `page.css` that override Messenger's own elements use `!important`.

## Keeping up with a live page

Messenger re-renders constantly. `index.ts` watches `document.body` with a `MutationObserver` and runs `apply()` at most once per animation frame. `apply()` scans, tags, filters rows for the open folder, and puts the folder bar and header buttons back if Messenger moved them.

Every write in `dom.ts` first checks whether the value is already right. A second scan therefore changes nothing, the observer sees no new mutations, and the loop stops. A test (`settles: a second scan changes nothing`) guards this.

## Native-looking buttons

The extension does not draw its own header buttons. `cloneHeaderButton()` deep-copies Messenger's new-message button, swaps the SVG and label, and adds click and keyboard handlers. The copy keeps Messenger's classes, so it picks up Messenger's size, hover state and theme, and follows Messenger's restyles. `cloneNode` does not copy React's internal properties, so React never handles events on the copy.

The copied wrapper is `display: contents`, so the 12 px gap goes on the button itself, the same way Messenger spaces its Facebook button. When the list is collapsed the header is hidden, so the same button group moves to the top of the dock. The privacy button keeps one icon and lights up with Messenger's selected-tab colors (`data-mce-on`, `aria-pressed`) while photos are hidden.

## Right-click menu and hover card

One set of listeners on the chat list (`contextmenu`, `pointerover`, `pointerleave`, `scroll`) drives both. Right-clicking a row opens the folder menu at the pointer and marks the row with `data-mce-menu-open`, so it keeps its hover color; <kbd>Shift</kbd> + right-click is left to the browser. Resting the pointer on a row for 450 ms reads it with `previewOf()` and shows the card beside the list; leaving the list, scrolling or a settings change hides it.

## Initials

Each photo gets one `span[data-mce-initials]` badge, hidden until privacy mode is on. The badge inherits Messenger's font and is drawn at 20 px / 600 for the 56 px avatar. The glass style keeps the photo and frosts it with `backdrop-filter: blur(16px)`; the other styles hide the photo and fill the badge. Grey is mixed from Messenger's own `--primary-text` and card background, so it suits either theme.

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

WXT builds Manifest V3 for Chrome and Edge and Manifest V2 for Firefox from the same source. The background script uses `browser.action ?? browser.browserAction` for the toolbar icon, which calls `runtime.openOptionsPage()`. The settings page is not on messenger.com, so `app.css` defines Messenger's light and dark theme colors itself under the same variable names. Firefox needs version 125 or newer for the Popover API.
