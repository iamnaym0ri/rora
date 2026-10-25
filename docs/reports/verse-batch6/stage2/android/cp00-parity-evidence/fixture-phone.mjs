// Reuse the installed phone skill unchanged except its page-origin selector.
// The ordinary tool only locates https://localhost; the proof APK deliberately
// uses a separate origin. Lock, native input, visibility checks and cleanup stay.
import { readFileSync } from 'node:fs';
const source = readFileSync('C:/Users/Joshua/rora-device-tools/android/phone.mjs', 'utf8');
const selector = "p.url.startsWith('https://localhost')";
if (source.split(selector).length !== 2) throw new Error('Phone tool selector changed; review adapter');
await import('data:text/javascript;base64,' + Buffer.from(source.replace(selector, "new URL(p.url).origin === 'https://b6-reader-fixture.local'")).toString('base64'));
