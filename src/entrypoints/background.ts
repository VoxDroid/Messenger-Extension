import { OPEN_MENU_MESSAGE } from '@/lib/messages';
import { getSettings, updateSettings } from '@/lib/storage';

export default defineBackground(() => {
  // Keyboard shortcuts (see `commands` in wxt.config.ts). Content scripts follow storage changes.
  browser.commands.onCommand.addListener(async (command) => {
    const settings = await getSettings();
    if (command === 'toggle-collapse') await updateSettings({ collapsed: !settings.collapsed });
    if (command === 'toggle-privacy') await updateSettings({ privacy: !settings.privacy });
  });

  // The toolbar icon opens the ChatDock menu inside Messenger, or opens Messenger.
  // Chrome and Edge (MV3) call it `action`, Firefox (MV2) `browserAction`.
  const action = browser.action ?? browser.browserAction;
  action.onClicked.addListener(async (tab) => {
    if (tab.id !== undefined) {
      try {
        if (await browser.tabs.sendMessage(tab.id, { type: OPEN_MENU_MESSAGE })) return;
      } catch {
        // No ChatDock content script in this tab: it is not Messenger.
      }
    }
    await browser.tabs.create({ url: 'https://www.messenger.com/' });
  });
});
