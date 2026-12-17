import { getSettings, updateSettings } from '@/lib/storage';

export default defineBackground(() => {
  // Keyboard shortcuts (see `commands` in wxt.config.ts). Content scripts follow storage changes.
  browser.commands.onCommand.addListener(async (command) => {
    const settings = await getSettings();
    if (command === 'toggle-collapse') await updateSettings({ collapsed: !settings.collapsed });
    if (command === 'toggle-privacy') await updateSettings({ privacy: !settings.privacy });
  });

  // The toolbar icon opens the settings page; the everyday controls live on messenger.com.
  // Chrome and Edge (MV3) call it `action`, Firefox (MV2) `browserAction`.
  const action = browser.action ?? browser.browserAction;
  action.onClicked.addListener(() => browser.runtime.openOptionsPage());
});
