import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: ({ browser }) => ({
    name: 'ChatDock for Messenger',
    short_name: 'ChatDock',
    description:
      'Collapse the Messenger chat list into an icon dock, hide chat photos for privacy, and sort chats into folders.',
    permissions: ['storage'],
    // No popup: the toolbar icon opens ChatDock's menu inside Messenger (background.ts).
    action: { default_title: 'ChatDock for Messenger' },
    commands: {
      'toggle-collapse': {
        suggested_key: { default: 'Alt+Shift+C' },
        description: 'Collapse or expand the chat list',
      },
      'toggle-privacy': {
        suggested_key: { default: 'Alt+Shift+P' },
        description: 'Turn privacy mode on or off',
      },
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'chatdock@messenger-extension',
              // 125: first version with the Popover API used by ChatDock's menus.
              strict_min_version: '125.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {}),
  }),
});
