# Development

## Setup

```sh
pnpm install
```

`postinstall` runs `wxt prepare`, which generates `.wxt/` (types and auto-imports such as `browser`, `defineContentScript`, `storage`).

## Running

```sh
pnpm dev            # opens Chrome with the extension and reloads on save
pnpm dev:firefox
pnpm dev:edge
```

The dev browser uses a fresh profile, so log in to messenger.com there once. To use your own browser profile instead, see WXT's [browser startup](https://wxt.dev/guide/essentials/config/browser-startup.html) options in a `web-ext.config.ts` (ignored by git).

## Checks

```sh
pnpm test           # Vitest: helpers, DOM, background, content script, and Svelte components (happy-dom)
pnpm test:coverage  # Vitest with V8 coverage (enforces 100% line coverage across src/)
pnpm check          # svelte-check over all Svelte and TypeScript files
```

The DOM tests run against `tests/fixtures/messenger.ts`, a made-up chat list with the same roles, nesting and inline styles as messenger.com, but with no real chats and none of Messenger's class names. When Messenger changes its markup:

1. Save the page from the browser (*Save page as… → Webpage, Complete*).
2. Compare the chat list with the fixture and update the fixture to match the new structure.
3. Fix `dom.ts` until the tests pass, then check on the real site.

Never commit a saved Messenger page: it holds your chats.

## Icons

The icon is rendered by Blender in background mode from `scripts/blender/icon.py`, which builds the whole scene in Python (no `.blend` file).

```sh
pnpm icons                        # finds Blender in the usual install folders
BLENDER=/path/to/blender pnpm icons
```

It renders a 1024 px master with a transparent background, then scales it with OpenImageIO (bundled with Blender) to `public/icon/{16,32,48,96,128}.png`, plus `docs/images/icon.png` for the README. The bubble is Messenger's blue `#0866FF`; change `BLUE`, the shapes or the lights in the script and run it again.

## Releasing

Releases are built by GitHub Actions (`.github/workflows/release.yml`):

1. Bump `version` in `package.json` and add a `## <version> (<date>)` entry to `CHANGELOG.md`. Commit and push.
2. Tag the commit and push the tag: `git tag v0.2.0 && git push origin v0.2.0`.
3. The workflow runs the tests and the type check, checks that the tag matches `package.json`, builds the Chrome, Edge and Firefox zips plus the sources zip, and publishes a GitHub release with that version's changelog entry as its notes.

Every push to `main` also refreshes the **Unreleased** pre-release: the same zips built from the latest commit, named `messenger-extension-unreleased-<browser>.zip` so their download links stay the same.

The zips are also what the Chrome Web Store, Microsoft Edge Add-ons and addons.mozilla.org take. Firefox needs the sources zip next to the Firefox one. To build them locally: `pnpm test:coverage && pnpm check && pnpm zip:all`.

## Conventions

- Keep `dom.ts` free of class names and visible text. Use roles, attributes, links and structure.
- Every DOM write must be skipped when the value is already right (see [ARCHITECTURE.md](ARCHITECTURE.md#keeping-up-with-a-live-page)).
- Style the in-page UI with Messenger's CSS variables and keep it flat: no gradients or custom fonts, so it reads as part of Messenger.
- Small commits, each doing one thing.
