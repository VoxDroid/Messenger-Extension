import { getSettings, updateSettings } from '@/lib/storage';

/** Keyboard shortcuts (see `commands` in wxt.config.ts). Content scripts follow storage changes. */
export default defineBackground(() => {
  browser.commands.onCommand.addListener(async (command) => {
    const settings = await getSettings();
    if (command === 'toggle-collapse') await updateSettings({ collapsed: !settings.collapsed });
    if (command === 'toggle-privacy') await updateSettings({ privacy: !settings.privacy });
  });
});
