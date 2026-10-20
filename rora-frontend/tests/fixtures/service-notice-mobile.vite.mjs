// Opt-in dev artifact only: never used by build or build:mobile.
import { mergeConfig } from 'vite';
import mobile from '../../vite.mobile.config.mjs';

export default async context => mergeConfig(await mobile(context), {
  plugins: [{
    name: 'main-b5-r4-development-notice-fixture',
    transformIndexHtml: {
      order: 'pre',
      handler: () => [{
        tag: 'script',
        attrs: { type: 'module', src: '/tests/fixtures/service-notice-controls.js' },
        injectTo: 'body',
      }],
    },
  }],
});
