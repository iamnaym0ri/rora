// Explicit fixture build. Normal build:mobile never imports any of these files.
import path from 'node:path';
import { mergeConfig } from 'vite';
import mobile from '../../vite.mobile.config.mjs';
export default async context => mergeConfig(await mobile(context), {
  resolve: { alias: [
    { find: /^(\.\/|.*\/)roraDevice\.js$/, replacement: path.resolve('tests/fixtures/verse-b6-native-stubs.js') },
    { find: '@capacitor/push-notifications', replacement: path.resolve('tests/fixtures/verse-b6-native-stubs.js') },
  ] },
  plugins: [{ name: 'b6-isolated-device-fixture', transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.jsx', '/tests/fixtures/verse-b6-device.js').replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="connect-src \'self\'; img-src \'self\' data: blob:; media-src \'self\' blob:;">') } }],
});
