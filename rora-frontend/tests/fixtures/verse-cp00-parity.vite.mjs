// Opt-in proof build, never selected by build:mobile. Reuses the existing
// isolated fixture transport/data; the ordinary entry remains src/main.jsx.
import { mergeConfig } from 'vite';
import { execFileSync } from 'node:child_process';
import device from './verse-b6-de-device.vite.mjs';
export default async context => mergeConfig(await device(context), {
  server: { host: '127.0.0.1', port: 4186, strictPort: true, allowedHosts: ['b6-reader-fixture.local'] },
  plugins: [{
    name: 'cp00-parity-fixture-controls',
    configureServer(server) {
      const files = ['src/verse-reader-phone.css', 'src/verse-showcase-phone.css', 'src/blocks/features/channel-hub/presentation/channelHubPhone.css'];
      server.middlewares.use('/__cp00_baseline', (req, res) => {
        const file = files[Number(new URL(req.url, 'http://fixture.invalid').searchParams.get('file'))];
        if (!file) { res.statusCode = 404; res.end(); return; }
        res.setHeader('Content-Type', 'text/plain');
        res.end(execFileSync('git', ['show', `fbb0411b54865b9437549c80a5d90547cfdb23cb:rora-frontend/${file}`]));
      });
    },
    transform(source, id) {
      if (!id.endsWith('/tests/fixtures/verse-b6-device.js')) return;
      return `import './verse-cp00-parity-controls.js';\n${source}`.replace(
        "if (!publicFixture) history.replaceState(null, '', '/main/verses');",
        "if (!publicFixture) history.replaceState(null, '', '/verse/' + window.__CP00_PARITY_FIXTURE__.selected + (window.__CP00_PARITY_FIXTURE__.work ? '?section=archive&work=9001' : ''));",
      );
    },
  }],
});
