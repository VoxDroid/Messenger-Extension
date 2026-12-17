# Changelog

## 0.1.1 (2026-12-17)

- Fix: some letters could not be typed in folder names. Messenger's single-key shortcuts took them, because they saw the key coming from the extension's container rather than a text field.
- Fix: collapsing or expanding a list scrolled far down showed chat photos floating over the header.
- Glass initials blur the photo itself instead of using a background blur per chat, which is much lighter on the graphics card.
- The header buttons move as one set when collapsing and expanding.
- Security & privacy hardening: strict origin and allowlist checks on chat links and navigation, prototype-key guards across folders and saved chat names, 1 MB backup import limit, automatic pruning of orphaned saved chat names, and SVG parser validation.
- Reliability & UI fixes: serialized storage writes and atomic shortcut toggles, async view-transition race fix, full content-script invalidation cleanup, IME/Escape/collapsed-state inline editing fixes, child-safe drag-and-drop highlighting, orphaned popover auto-close, RTL hover card positioning, and accessibility/reduced-motion improvements.
- Cross-browser & packaging: aligned minimum versions to Firefox 129+ and Chromium 125+, gated view transitions on `view-transition-class` support, set MV2 background `persistent: false`, and excluded coverage artifacts from the Firefox sources zip.
- Repository & testing: achieved 100% line coverage across all source files (71 tests), added `SECURITY.md`, `CODE_OF_CONDUCT.md`, and issue/PR templates, and hardened CI/release workflows.

## 0.1.0 (2026-12-17)

First version.

- Collapse the chat list into a dock of chat photos, with unread dots and adjustable width.
- Hide chat photos behind initials in Messenger's font, in one style for every chat: glass, grey, blue or a custom color. Optional blur of chat names and message previews.
- Hover card with a chat's name, time and whole last message.
- Folders: tabs above the chat list, add chats by right-click or drag and drop, rename, recolor, reorder, delete, unread counts. An open folder lists every chat in it with its own list in Messenger's row layout, including chats Messenger has scrolled out of its list.
- Spring-based motion: collapse and expand morph with view transitions; menus, the hover card, folder tabs, rows, initials and unread dots animate; all of it respects reduced motion.
- Privacy and collapse buttons inside Messenger's *Chats* header, copied from Messenger's own button.
- Settings page for everything else, opened from the toolbar icon.
- Keyboard shortcuts <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> and <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>.
- Folder backup to and from a JSON file.
- Builds for Chrome, Edge and Firefox.
