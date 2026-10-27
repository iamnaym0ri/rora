// Explicit CP09 fixture only. Production build never selects this entry.
import { mergeConfig } from 'vite';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import mobile from '../../vite.mobile.config.mjs';
import path from 'node:path';
export default async context => mergeConfig(await mobile(context), {
  resolve: { alias: [
    { find: /^(\.\/|.*\/)roraDevice\.js$/, replacement: path.resolve('tests/fixtures/verse-b6-native-stubs.js') },
    { find: '@capacitor/push-notifications', replacement: path.resolve('tests/fixtures/verse-b6-native-stubs.js') },
    { find: './verse-b6-device-data.json', replacement: path.resolve('tests/fixtures/verse-cp09-data.json') },
  ] },
  plugins: [{ name: 'cp09-isolated', enforce: 'pre',
    load(id) { id=id.replace(/\\/g,'/'); if (id.endsWith('/verse-cp09-data.json')) return gunzipSync(readFileSync('tests/fixtures/verse-cp09-data.json.gz')).toString();
      if (id.endsWith('commandPanelResourcesSection.jsx?cp05Before')) return readFileSync('src/blocks/features/commandPanelResourcesSection.jsx','utf8'); },
    transform(source,id) { if (id.endsWith('/tests/fixtures/verse-b6-device.js')) return source
      .replace('document.body.append(clockControl);', '/* CP09 does not advance time or cover task controls. */')
      .replace("if (!publicFixture) history.replaceState(null, '', '/main/verses');", "if (!publicFixture) history.replaceState(history.state, '', '/verse/' + (new URLSearchParams(location.search).get('verse') || 'reading-room-0') + location.search);")
      .replace("void import('../../src/main.jsx');", "void import('./verse-cp09-fullhost.js').then(() => import('../../src/main.jsx'));"); },
    renderError(error) { process.stderr.write(String(error?.stack || error)+'\n'); },
    transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.jsx','/tests/fixtures/verse-cp09-entry.jsx')
      .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="connect-src \'self\'; img-src \'self\' data: blob:; media-src \'self\' blob:;">') },
    generateBundle() { const data=JSON.parse(gunzipSync(readFileSync('tests/fixtures/verse-cp09-data.json.gz'))); for (const [fileName,source] of Object.entries(data.assets)) this.emitFile({type:'asset',fileName,source}); },
  }],
});
