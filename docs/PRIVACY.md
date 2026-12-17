# Privacy policy

ChatDock for Messenger collects nothing and sends nothing.

## What it reads

On `https://www.messenger.com/*` only, ChatDock reads the chat list in the sidebar: each chat's link (which holds its id), its name, and whether it is unread. It needs these to collapse the list, draw initials, mark unread chats and filter by folder. It does not read messages or anything else on the page.

## What it stores

In the browser's local extension storage (`storage.local`), on this device only:

- your settings (collapsed, privacy switches, folder bar, dock width);
- your folders: name, color and the ids of the chats in them;
- the last seen name of each chat you put in a folder, so the menu can list folder members.

Removing the extension deletes all of it. *Export folders* writes the same data to a file you choose.

## What it sends

Nothing. ChatDock makes no network requests, loads no remote code and has no analytics or tracking.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | save settings and folders |
| content script on `https://www.messenger.com/*` | change the chat list on that site |

## Contact

Questions or concerns: open an issue on this repository.
