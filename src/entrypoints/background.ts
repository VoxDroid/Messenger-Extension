import { updateSettings } from '@/lib/storage';

export default defineBackground({
  persistent: false,
  main() {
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
      void Promise.resolve(browser.runtime.openOptionsPage()).catch(() => {});
    });
  },
});
