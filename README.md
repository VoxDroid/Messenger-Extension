<p align="center">
  <img src="docs/images/icon.png" width="128" height="128" alt="ChatDock icon: a blue chat bubble holding a short chat list">
</p>

<h1 align="center">ChatDock for Messenger</h1>

<p align="center">
  A small browser extension for <a href="https://www.messenger.com">messenger.com</a> that folds the chat list into a column of chat photos,
  hides those photos when people can see your screen, and sorts your chats into folders.
</p>

<p align="center">
  Chrome · Edge · Firefox · other Chromium browsers (Brave, Opera, Vivaldi, Arc)
</p>

---

## Features

**Collapse the chat list.** One click shrinks the chat list to a narrow dock of chat photos, so the conversation gets the room. Unread chats keep Messenger's blue dot, and hovering a photo shows the chat's name. The width of the dock is adjustable (64–120 px).

**Privacy mode.** Replaces every chat photo in the list with the chat's initials on a flat color ("weekend plans" becomes **WP**). Two more switches blur chat names and last-message previews until you hover a chat.

**Folders.** Make folders such as *School* or *Family* and put chats in them. Folder tabs sit above the chat list, styled like Messenger's own tabs; picking one shows only its chats. Unread counts show on each tab.

- Add a chat: hover it and press the folder button, or drag the chat onto a folder tab.
- Manage a folder: right-click its tab to rename, recolor, reorder or delete it.
- A chat can be in several folders. Deleting a folder never touches the chats.
- Folders are backed up and restored from a JSON file.

**Built into the page.** There is no popup. ChatDock adds two buttons to the *Chats* header next to Messenger's own: one opens the ChatDock menu, the other collapses the list. They are copies of Messenger's own header button, so they match it in light and dark mode. The browser toolbar icon opens the same menu.

| Shortcut | Action |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> | Collapse or expand the chat list |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> | Turn privacy mode on or off |

Shortcuts can be changed at `chrome://extensions/shortcuts` (Chrome, Edge) or *Manage Extension Shortcuts* in `about:addons` (Firefox).

## Install

ChatDock is not in the browser stores yet. Build it from source (see [Development](#development)), or download a zip from the [Releases](../../releases) page when one is published.

### Chrome, Edge and other Chromium browsers

1. `pnpm install && pnpm build` (or `pnpm build:edge` for Edge).
2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick `.output/chrome-mv3` (Edge: `.output/edge-mv3`).

### Firefox (125 or newer)

1. `pnpm install && pnpm build:firefox`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `.output/firefox-mv2/manifest.json`.

Temporary add-ons are removed when Firefox closes. For a permanent install, the zip from `pnpm zip:firefox` must be signed through [addons.mozilla.org](https://addons.mozilla.org/developers/).

Then open or reload messenger.com.

## Privacy

ChatDock runs only on `https://www.messenger.com/*` and asks for one permission, `storage`. Settings and folders live in the browser's local extension storage. To list folder members and link chats that Messenger has not loaded yet, it stores the name and id of each chat you put in a folder, on this device only. It makes no network requests, has no analytics, and reads no messages. See [docs/PRIVACY.md](docs/PRIVACY.md).

## Development

Needs [Node.js](https://nodejs.org) 20+ and [pnpm](https://pnpm.io) 10+.

```sh
pnpm install        # also generates WXT types
pnpm dev            # Chrome with hot reload (pnpm dev:firefox, pnpm dev:edge)
pnpm test           # unit and DOM tests (Vitest + happy-dom)
pnpm check          # type-check Svelte and TypeScript
pnpm build:all      # Chrome, Firefox and Edge builds in .output/
pnpm zip:all        # store-ready zips in .output/
pnpm icons          # re-render the icons with Blender (headless)
```

Built with [WXT](https://wxt.dev), [Svelte 5](https://svelte.dev) and TypeScript. More in:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how ChatDock finds Messenger's chat list without class names, and how the pieces fit.
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): project layout, testing, icons and releases.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to report a broken layout and send changes.

## Known limits

- Messenger loads chats as you scroll. A folder can only show chats that are loaded; the rest are listed under the folder tabs as links.
- Messenger changes its page often. ChatDock avoids its generated class names, but a large redesign can still break it. Please [open an issue](../../issues) if something looks off.
- Only messenger.com is supported, not the Messages page on facebook.com.

## License

[MIT](LICENSE). ChatDock is an independent project, not made by or affiliated with Meta. Messenger is a trademark of Meta Platforms, Inc.
