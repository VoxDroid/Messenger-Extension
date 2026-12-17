# Contributing

Thanks for helping. Messenger Extension is small on purpose: collapse, privacy, hover previews and folders. Ideas outside that are welcome as issues first. Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). For security or privacy vulnerabilities, see [SECURITY.md](SECURITY.md).

## Reporting a broken layout

Messenger changes its page often, so this is the most useful kind of report. Please include:

- browser and version, and whether Messenger is in light or dark mode;
- what you expected and what happened;
- a screenshot with **privacy mode on and names and previews blurred**, so no one's chats are shown;
- any errors from the browser console on messenger.com.

Do not attach a saved copy of the Messenger page: it contains your conversations.

## Sending a change

1. Fork, then `pnpm install`.
2. Make the change in small commits, each doing one thing.
3. `pnpm test:coverage && pnpm check && pnpm build:all` must pass (100% line coverage across `src/`).
4. Try it on messenger.com in Chrome and Firefox, in light and dark mode, expanded and collapsed.
5. Open a pull request describing what changed and how you tested it.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before touching `dom.ts`: it must not depend on Messenger's class names or on visible text.
