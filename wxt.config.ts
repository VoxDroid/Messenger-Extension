import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  zip: {
    excludeSources: [
      'coverage/**',
      'logs/**',
      '*.log',
      'stats.html',
      'stats-*.json',
      '.env',
      '.env.*',
      'web-ext.config.*',
      '*.html',
    ],
  },
  manifest: ({ browser }) => ({
    name: 'Messenger Extension',
    short_name: 'Messenger+',
    description:
      'Collapse Messenger chats into a photo dock, hide photos behind initials, preview messages on hover, and sort chats into folders.',
    permissions: ['storage'],
    // No popup: the controls sit on messenger.com, and the toolbar icon opens the settings page (background.ts).
    action: { default_title: 'Messenger Extension settings' },
    commands: {
      'toggle-collapse': {
        suggested_key: {
          default: 'Alt+Shift+C',
          mac: 'MacCtrl+Shift+C',
        },
        description: 'Collapse or expand the chat list',
      },
      'toggle-privacy': {
        suggested_key: {
          default: 'Alt+Shift+P',
          mac: 'MacCtrl+Shift+P',
        },
        description: 'Turn privacy mode on or off',
      },
    },
    ...(browser === 'firefox'
      ? {
          content_security_policy: "script-src 'self'; object-src 'none'; connect-src 'none'",
          browser_specific_settings: {
            gecko: {
              id: 'messenger-extension@voxdroid',
              // 129: first version with @starting-style and transition-behavior: allow-discrete.
              // data_collection_permissions is supported from Firefox 140+ (safely ignored on 129-139).
              strict_min_version: '129.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {
          content_security_policy: {
            extension_pages: "script-src 'self'; object-src 'none'; connect-src 'none'",
          },
          // 130: matches WXT MV3 dynamic web_accessible_resources (use_dynamic_url: true) + view-transition-class.
          minimum_chrome_version: '130',
        }),
  }),
});
