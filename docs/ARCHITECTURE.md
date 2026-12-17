# Architecture

ChatDock is a content script on messenger.com, a background script for shortcuts and the toolbar icon, and shared code in `src/lib`. There is no popup and no server.

```
src/
├─ entrypoints/
│  ├─ background.ts          shortcuts and toolbar icon
│  └─ content/
│     ├─ index.ts            entry: watches the page, applies settings, mounts the UI
│     ├─ dom.ts              finds and tags Messenger's chat list (no Svelte)
│     ├─ page.css            styles for the tagged page elements
│     ├─ icons.ts            SVG icons for the header buttons
│     ├─ state.svelte.ts     reactive state shared by the Svelte components
│     ├─ actions.ts          folder actions and popover helpers
│     ├─ FolderBar.svelte    folder tabs, folder picker, folder options
│     ├─ Menu.svelte         the ChatDock menu (settings, folders, backup)
│     └─ Switch.svelte       a settings row with a switch
└─ lib/
   ├─ text.ts                thread ids, initials, colors (pure)
   ├─ folders.ts             folder operations and backup parsing (pure)
   ├─ storage.ts             typed extension storage items
   └─ messages.ts            message names between scripts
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
| Preview | the last line of the text block |
| Unread | the side column holds Messenger's blue dot, an `aria-hidden` `[role="button"]` |
| Header buttons | the last `[role="button"]` with an icon in the header that holds the heading |

None of this depends on the page language.

Everything found is tagged with a `data-mce-*` attribute (`data-mce-item`, `data-mce-avatar`, `data-mce-preview`, …). `page.css` targets only those attributes plus switches on `<html>` (`data-mce-collapsed`, `data-mce-privacy`, `data-mce-blur-names`, `data-mce-blur-previews`, `data-mce-folders`). Turning a feature off is removing one attribute.

## Keeping up with a live page

Messenger re-renders constantly. `index.ts` watches `document.body` with a `MutationObserver` and runs `apply()` at most once per animation frame. `apply()` scans, tags, filters rows for the open folder, adds the per-row folder buttons, and puts the folder bar and header buttons back if Messenger moved them.

Every write in `dom.ts` first checks whether the value is already right. A second scan therefore changes nothing, the observer sees no new mutations, and the loop stops. A test (`settles: a second scan changes nothing`) guards this.

## Native-looking buttons

ChatDock does not draw its own header buttons. `cloneHeaderButton()` deep-copies Messenger's new-message button, swaps the SVG and label, and adds click and keyboard handlers. The copy keeps Messenger's classes, so it picks up Messenger's size, hover state and theme, and follows Messenger's restyles. `cloneNode` does not copy React's internal properties, so React never handles events on the copy.

When the list is collapsed the header is hidden, so the same button group moves to the top of the dock.

## Svelte UI in a shadow root

The folder tabs, the folder picker, the folder options and the ChatDock menu are Svelte 5 components mounted with WXT's `createShadowRootUi`, with `inheritStyles: true` so they inherit Messenger's font. Messenger's CSS cannot leak in, and its CSS custom properties (`--primary-text`, `--card-background`, `--hover-overlay`, `--primary-deemphasized-button-background`, …) still inherit through the shadow boundary, which is how the UI follows the light and dark themes with no theme code.

Menus use the [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API) (`popover="manual"`), so they render in the top layer and Messenger's `overflow: hidden` containers cannot clip them. Outside clicks are detected on the page with `event.composedPath()`.

## State and storage

`src/lib/storage.ts` defines four WXT storage items in `storage.local`:

| Key | Holds |
| --- | --- |
| `settings` | `collapsed`, `privacy`, `blurNames`, `blurPreviews`, `showFolders`, `dockWidth` |
| `folders` | `{ id, name, color, threadIds[] }[]` |
| `activeFolder` | the open folder's id, or `null` |
| `threadNames` | last seen name of each chat that is in a folder |

Storage is the source of truth. The content script copies it into the `ui` rune state and re-applies on every change, so the keyboard shortcuts (handled in the background script) and several open Messenger tabs stay in sync.

`storage.local` is used instead of `storage.sync` because folder lists can outgrow sync's 8 KB-per-item quota.

## Browsers

WXT builds Manifest V3 for Chrome and Edge and Manifest V2 for Firefox from the same source. The background script uses `browser.action ?? browser.browserAction` for the toolbar icon. Firefox needs version 125 or newer for the Popover API.
