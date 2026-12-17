# Privacy policy

Messenger Extension collects nothing and sends nothing to any developer or third-party server.

## What it reads

On `https://www.messenger.com/*` only, the extension reads the chat list in the sidebar, the search input state (to step aside while you search), and the active conversation URL/pane state (to track the selected chat and navigate in place): each chat's link (which holds its id), its name, and whether it is unread. It needs these to collapse the list, draw initials, mark unread chats and list the chats in a folder.

When you rest the pointer on a chat, the hover card shows the last-message text and time that Messenger already put in that row of the list. That text is only displayed; it is never stored or sent. The extension does not open conversations or read message history beyond the visible sidebar previews.

To list a folder's chats, the extension keeps what each row of the list showed (name, last-message text, time, unread, the photo's address and the chat's link) in memory for the open tab, and redraws it in the folder list. It is never written to storage and is gone when the tab closes or reloads. When rendering folder rows, the browser loads avatar images from the same Messenger/Meta URLs already present in the page.

## What it stores

In the browser's local extension storage (`storage.local`), on this device only:

- your settings (collapsed, privacy switches, initials style and color, hover card, folder bar, dock width);
- your folders: name, color and the ids of the chats in them;
- the currently open folder (`activeFolder`), so your selected tab persists across reloads;
- the last seen name of each chat you put in a folder, so the settings page can list folder members.

Removing the extension deletes all of it. *Export folders* writes your folders and saved chat names to a JSON file you choose; settings and the open folder selection are not included.

## What it sends

Nothing. The extension makes no extension-initiated network requests (and sets `connect-src 'none'` on its extension pages), loads no remote code and has no analytics or tracking.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | save settings and folders |
| content script on `https://www.messenger.com/*` | change the chat list on that site |

## Contact

Questions or concerns: open an issue on this repository, or see [SECURITY.md](../SECURITY.md) for reporting security issues privately.
