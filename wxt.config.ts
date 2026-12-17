import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  zip: {
    excludeSources: ['coverage/**'],
  },
  manifest: ({ browser }) => ({
    name: 'Messenger Extension',
    short_name: 'Messenger Ext',
    description:
      'Collapse the Messenger chat list into a dock of chat photos, hide photos behind initials, read last messages on hover and sort chats into folders.',
    permissions: ['storage'],
    // No popup: the controls sit on messenger.com, and the toolbar icon opens the settings page (background.ts).
    action: { default_title: 'Messenger Extension settings' },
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
              id: 'messenger-extension@voxdroid',
              // 129: first version with @starting-style, transition-behavior: allow-discrete, and data_collection_permissions.
              strict_min_version: '129.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {
          // 125: first Chromium version with CSS view-transition-class and full Popover API support.
          minimum_chrome_version: '125',
        }),
  }),
});
