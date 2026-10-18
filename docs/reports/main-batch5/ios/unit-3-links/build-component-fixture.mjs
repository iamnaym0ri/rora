import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [checkout, output] = process.argv.slice(2);
if (!checkout || !output) throw Error('Pass isolated development checkout and output JS path');
const frontend = resolve(checkout, 'rora-frontend');
const { build } = await import(pathToFileURL(resolve(frontend, 'node_modules/esbuild/lib/main.js')));
await build({ entryPoints: [new URL('./component-fixture.jsx', import.meta.url).pathname], outfile: output,
  bundle: true, minify: true, format: 'iife', platform: 'browser', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: [resolve(frontend, 'node_modules')],
  alias: { 'b5/AttachmentPicker': resolve(frontend, 'src/main/messages/components/AttachmentPicker.jsx'),
    'b5/reorderAttachments': resolve(frontend, 'src/main/messages/lib/reorderAttachments.js') } });
