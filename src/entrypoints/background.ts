import { getFolders, getSettings, pruneThreadNames, settingsItem, foldersItem, updateSettings } from '@/lib/storage';

export default defineBackground({
  persistent: false,
  main() {
    // Normalize legacy storage and prune orphaned thread names after extension updates (e.g. v0.1.0 -> v0.1.2).
    browser.runtime?.onInstalled?.addListener((details) => {
      if (details.reason !== 'update') return;
      void (async () => {
        try {
          const [settings, folders] = await Promise.all([getSettings(), getFolders()]);
          await settingsItem.setValue(settings);
          await foldersItem.setValue(folders);
          await pruneThreadNames();
        } catch {
          // Storage can fail transiently during extension reload or shutdown.
        }
      })();
    });

    // Keyboard shortcuts (see `commands` in wxt.config.ts). Content scripts follow storage changes.
    browser.commands?.onCommand?.addListener(async (command) => {
      try {
        if (command === 'toggle-collapse') {
          await updateSettings((s) => ({ collapsed: !s.collapsed }));
        } else if (command === 'toggle-privacy') {
          await updateSettings((s) => ({ privacy: !s.privacy }));
        }
      } catch {
        // Storage can fail transiently during extension reload or shutdown.
      }
    });

    // The toolbar icon opens the settings page; the everyday controls live on messenger.com.
    // Chrome and Edge (MV3) call it `action`, Firefox (MV2) `browserAction`.
    const action = browser.action ?? browser.browserAction;
    action?.onClicked?.addListener(() => {
      void Promise.resolve()
        .then(() => browser.runtime.openOptionsPage())
        .catch(() => {});
    });
  },
});
