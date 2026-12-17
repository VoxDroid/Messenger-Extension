# Security Policy

## Supported Versions

Security fixes are released for the latest minor/patch version on `main`:

| Version | Supported |
| --- | --- |
| `0.1.x` (latest) | Yes |
| `< 0.1.0` | No |

## Reporting a Vulnerability

If you discover a security or privacy issue in Messenger Extension (for example, unintended data exposure, cross-site scripting in injected UI, or manifest permission creep), please report it privately rather than opening a public issue:

- Use [GitHub Private Vulnerability Reporting](https://github.com/VoxDroid/Messenger-Extension/security/advisories/new) on this repository.

Please include:

- a description of the issue and its impact;
- steps to reproduce, including browser and version;
- any suggested fix, if you have one.

Do **not** attach a saved copy of `messenger.com` or unredacted screenshots of your chats.

## Scope & Security Model

- Messenger Extension runs only on `https://www.messenger.com/*` and requests only the `storage` permission.
- Extension pages enforce `connect-src 'none'`; the extension makes no extension-initiated network requests, loads no remote code, and uses no `eval` or `innerHTML` with untrusted chat content.
- All settings, folders, and cached folder-member names stay in the browser's `storage.local` on your device.
- See [docs/PRIVACY.md](docs/PRIVACY.md) for the complete data handling policy.
