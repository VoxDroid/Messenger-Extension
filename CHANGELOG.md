# Changelog

## 0.1.2 (2026-12-17)

- Fix (Store compliance): shortened `manifest.short_name` to `Messenger+` (10 chars) and `manifest.description` to 128 chars to satisfy Chrome Web Store and Edge Add-ons limits; aligned `minimum_chrome_version` to 130 and added macOS shortcut overrides (`MacCtrl+Shift+C`/`P`) and strict `connect-src 'none'` CSP.
- Fix (HoverCard & Shadow DOM): prevented composed `pointerover` events bubbling from `FolderList` inside the shadow host from immediately dismissing `HoverCard`; added `Escape`, `blur`, `resize`, `visibilitychange`, and folder-switch dismissal plus `max-height` capping and live same-thread refresh.
- Fix (Search & DOM scanning): preserved navigation tracking and prevented empty search results from triggering a folder-view blackout; filtered chat links before row grouping so sectioned lists stay intact; restricted `chatName()` to direct `aria-hidden` spans; added structural avatar fallbacks for privacy mode and non-`<input>` combobox support.
- Fix (Virtualization & Navigation): fixed `mergeOrder()` for disjoint scrolled slices and demoted chats using longest-increasing-subsequence anchoring; prevented `openChat()` false-positive full reloads via main-pane mutation detection and tightened `safeThreadPath()`/`safeChatUrl()` origin and exact-ID verification.
- Fix (Storage & Lifecycle): serialized writes across contexts via `navigator.locks`, added read/write normalization for folders and thread names, added atomic `importFoldersAndNames()`, registered `onInstalled` upgrade migration, subscribed to watchers before initial reads, scoped `MutationObserver` to the nav container, bounded `ui.seen`/`ui.order`, and completed full invalidation teardown.
- Fix (UI, RTL & Accessibility): fixed light-mode `glass` initials fallback without photos, WCAG AA contrast for danger buttons and dark placeholders, `Switch` duplicate screen-reader hints, `FolderBar` ARIA `tablist`/`dialog` semantics and roving `tabindex` keyboard nav, inline delete/import confirmations, debounced Options range/color commits, RTL layout/view-transition mirroring, and reduced-motion specificity.
- Build, CI & Docs: bumped Node engine to `>=22.12.0`, hardened Firefox `sources.zip` exclusions, fixed Blender icon script exit codes and portability, pinned CI/Release actions to Node 24 SHAs with least-privilege jobs, `SHA256SUMS.txt`, build provenance attestations, and `unreleased` tag ref updates.

## 0.1.1 (2026-12-17)

- Fix: some letters could not be typed in folder names. Messenger's single-key shortcuts took them, because they saw the key coming from the extension's container rather than a text field.
- Fix: collapsing or expanding a list scrolled far down showed chat photos floating over the header.
- Glass initials blur the photo itself instead of using a background blur per chat, which is much lighter on the graphics card.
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
- Privacy and collapse buttons inside Messenger's *Chats* header, copied from Messenger's own button, moving as one set when collapsing and expanding.
- Settings page for everything else, opened from the toolbar icon.
- Keyboard shortcuts <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> and <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>.
- Folder backup to and from a JSON file.
- Builds for Chrome, Edge and Firefox.
