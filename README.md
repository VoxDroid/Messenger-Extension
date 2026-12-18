<p align="center">
  <img src="docs/images/icon.png" width="128" height="128" alt="Messenger Extension icon: a blue chat bubble holding a short chat list">
</p>

<h1 align="center">Messenger Extension</h1>

<p align="center">
  A small browser extension for <a href="https://www.messenger.com">messenger.com</a> that folds the chat list into a column of chat photos,
  hides those photos when people can see your screen, shows a chat's whole last message on hover, and sorts your chats into folders.
</p>

<p align="center">
  Chrome · Edge · Firefox · other Chromium browsers (Brave, Opera, Vivaldi, Arc)
</p>

---

## Screenshots

### Without vs. with Messenger Extension

| Without extension | With extension (header controls + folder bar) |
| :---: | :---: |
| ![Messenger without extension](docs/images/before-messenger.png) | ![Messenger with extension showing header controls and folder bar](docs/images/after-folders.png) |

### Collapsed dock & privacy mode

| Collapsed dock with hover preview | Privacy mode (glass initials + blurred names & previews) |
| :---: | :---: |
| ![Messenger collapsed chat dock with hover preview card](docs/images/after-collapsed.png) | ![Messenger privacy mode with frosted glass initials and blurred text](docs/images/after-privacy.png) |

### Settings page

<p align="center">
  <img src="docs/images/settings.png" width="680" alt="Messenger Extension settings page showing chat list, privacy, folders, backup, keyboard shortcuts, and About section">
</p>

## Features

**Controls on the chat list itself.** There is no popup. Two buttons join Messenger's own in the *Chats* header, 12 px apart like Messenger's: the eye hides chat photos (it lights up while they are hidden) and the panel button collapses the list. They are copies of Messenger's own header button, so they match it in light and dark mode. When the list is collapsed, they stack at the top of the dock.

**Collapse the chat list.** One click shrinks the chat list to a narrow dock of chat photos, so the conversation gets the room. Unread chats keep Messenger's blue dot. The width of the dock is adjustable (72–120 px).

**Hide chat photos.** Replaces every chat photo with the chat's initials ("weekend plans" becomes **WP**), in Messenger's own font. Every chat uses the same style, picked in the settings:

| Style | Looks like |
| --- | --- |
| Glass (default) | frosted glass over the photo; only its colors show through |
| Grey | Messenger's default profile picture |
| Blue | Messenger's selected-tab blue |
| Custom | any one color; the initials switch to black or white to stay readable |

Two more switches blur chat names and last-message previews until you hover a chat.

**Last message on hover.** Rest the pointer on a chat and a card beside the list shows its name, time and whole last message, which Messenger cuts short in the list. It is especially handy in the collapsed dock. The text is read from the row Messenger already loaded; nothing is fetched.

**Folders.** Make folders such as *School* or *Family* and put chats in them. Folder tabs sit above the chat list, styled like Messenger's own tabs; picking one shows every chat in it, however far down Messenger's list it is. Unread counts show on each tab.

- Add a chat: right-click it and tick a folder, or drag the chat onto a folder tab. <kbd>Shift</kbd> + right-click still opens the browser's own menu.
- Manage a folder: right-click its tab to rename, recolor, reorder or delete it, or use the settings page.
- A chat can be in several folders. Deleting a folder never touches the chats.
- Folders are backed up and restored from a JSON file.

Messenger only draws the chats near where you have scrolled and loads older ones later, so hiding the other rows would leave a folder half empty. Instead, an open folder gets its own list, drawn in Messenger's row layout over Messenger's: each chat shows its photo, name, last message and unread dot as Messenger last showed them, and stays current while Messenger updates. Chats you have not scrolled past since opening Messenger show their saved name until they appear. Clicking a chat opens it in place, without reloading. Searching hands the list back to Messenger.

**Motion.** Collapsing and expanding morph the list, the conversation and each photo into place. Menus grow from where you clicked, the hover card glides between chats, the selected folder tab slides, rows reorder when a new message moves a chat up, and the initials fade in as frosted glass. Everything runs on spring curves on the compositor, and turns off when the system asks for reduced motion.

**Settings page.** Everything else (initials style and color, blur switches, hover card, folder management, backup, shortcuts and repository/developer details) is on the extension's settings page. Click the extension's toolbar icon to open it.

| Shortcut | Action |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> on macOS) | Collapse or expand the chat list |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on macOS) | Turn privacy mode on or off |

Shortcuts can be changed at `chrome://extensions/shortcuts` (Chrome), `edge://extensions/shortcuts` (Edge), or *Manage Extension Shortcuts* in `about:addons` (Firefox).

## Install

Messenger Extension is not in the browser stores yet. Download a zip from the [latest release](https://github.com/VoxDroid/Messenger-Extension/releases/latest), or try the newest changes from the [Unreleased](https://github.com/VoxDroid/Messenger-Extension/releases/tag/unreleased) builds, which are refreshed on every push to `main`. You can also build it from source (see [Development](#development)).

Use the folder steps below with an unzipped download instead of `.output/…`; Firefox takes the zip as it is.

### Chrome, Edge and other Chromium browsers (130 or newer)

1. `pnpm install && pnpm build` (or `pnpm build:edge` for Edge).
2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick `.output/chrome-mv3` (Edge: `.output/edge-mv3`).

### Firefox (129 or newer)

1. `pnpm install && pnpm build:firefox`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `.output/firefox-mv2/manifest.json`.

Temporary add-ons are removed when Firefox closes. For a permanent install, the zip from `pnpm zip:firefox` must be signed through [addons.mozilla.org](https://addons.mozilla.org/developers/).

Then open or reload messenger.com.

## Privacy

Messenger Extension runs only on `https://www.messenger.com/*` and asks for one permission, `storage`. Settings and folders live in the browser's local extension storage. To list folder members and link chats that Messenger has not loaded yet, it stores the name and id of each chat you put in a folder, on this device only. What the folder list shows from other chats (last message, photo address) is kept in memory for the open tab and never stored. It makes no extension-initiated network requests (the browser still loads Messenger's own avatar images when rendering folder rows), has no analytics, and reads no message history (only the visible chat list previews already rendered on the page). See [docs/PRIVACY.md](docs/PRIVACY.md).

## Development

Needs [Node.js](https://nodejs.org) 22.12+ and [pnpm](https://pnpm.io) 10+.

```sh
pnpm install        # also generates WXT types
pnpm dev            # Chrome with hot reload (pnpm dev:firefox, pnpm dev:edge)
pnpm test           # unit and DOM tests (Vitest + happy-dom)
pnpm test:coverage  # run tests with V8 coverage thresholds
pnpm check          # type-check Svelte and TypeScript
pnpm build:all      # Chrome, Firefox and Edge builds in .output/
pnpm zip:all        # store-ready zips in .output/
pnpm verify:zips    # verify zip archives and manifest constraints
pnpm icons          # re-render the icons with Blender (headless)
```

Built with [WXT](https://wxt.dev), [Svelte 5](https://svelte.dev) and TypeScript. More in:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the extension finds Messenger's chat list without class names, and how the pieces fit.
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): project layout, testing, icons and releases.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to report a broken layout and send changes.

## Known limits

- A folder chat that Messenger has not drawn since the page opened shows its saved name and no preview until you scroll past it once or it gets a new message. Its photo, preview and unread dot then fill in.
- The collapse animation needs the View Transitions API with `view-transition-class` (Chrome and Edge 125+, Firefox 144+). Older browsers switch instantly.
- Messenger changes its page often. The extension avoids its generated class names, but a large redesign can still break it. Please [open an issue](https://github.com/VoxDroid/Messenger-Extension/issues) if something looks off.
- The hover card shows what Messenger put in the row. For a very long message Messenger may already have shortened it.
- Only messenger.com is supported, not the Messages page on facebook.com.

## License

[MIT](LICENSE). Messenger Extension is an independent project, not made by or affiliated with Meta. Messenger is a trademark of Meta Platforms, Inc.
