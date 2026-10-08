// Local fixture generation only: no credentials, remote APIs, people or images.
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const sharp = require('sharp');
const directory = new URL('./files/', import.meta.url);
await mkdir(directory, { recursive: true });
const fixtures = [];
async function save(name, mime, bytes, description, extra = {}) {
  await writeFile(new URL(name, directory), bytes);
  fixtures.push({ path: `files/${name}`, mime, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), description, ...extra });
}
for (const [name, width, height, background] of [
  ['square.png', 256, 256, '#227977'], ['banner.png', 640, 240, '#325f91'],
  ['background.png', 360, 640, '#d7a744'],
]) {
  const bytes = await sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
  await save(name, 'image/png', bytes, 'Generated single-color raster; no people or external asset.', { width, height });
}
const text = Buffer.from('[8B test] Rora C7 harmless A9 fixture. No personal data.\n');
await save('document.txt', 'text/plain', text, 'Harmless document for DM refusal and separate Resource/Channel Hub human-review policy.');
const stream = 'BT /F1 12 Tf 20 60 Td (Rora C7 harmless fixture) Tj ET\n';
const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
];
let pdf = '%PDF-1.4\n'; const offsets = [0];
for (const [i, object] of objects.entries()) { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; }
const start = Buffer.byteLength(pdf);
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
await save('document.pdf', 'application/pdf', Buffer.from(pdf), 'Generated one-page PDF; no embedded files, scripts or external URLs.');
const samples = 8000, wav = Buffer.alloc(44 + samples * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
await save('silence.wav', 'audio/wav', wav, 'One second of PCM silence, solely for unsupported DM type refusal.', { durationSeconds: 1 });
for (const fixture of fixtures) {
  const bytes = await readFile(new URL(fixture.path, import.meta.url));
  if (bytes.length !== fixture.bytes || createHash('sha256').update(bytes).digest('hex') !== fixture.sha256) throw Error('Fixture verification failed');
}
await writeFile(new URL('./fixture-manifest.json', import.meta.url), JSON.stringify({
  batch: 'RORA-C7-20261008', status: 'PREPARED_LOCAL_ONLY',
  source: 'Generated locally by prepare-fixtures.mjs; no production upload or fixture creation.',
  fixtures,
  use: 'Only selected cases after C7_LIVE and owner-relayed START C7-S; exact original assets/configuration and roles must be pinned first.',
  warning: 'PNG upload normalization may change stored bytes: record server admission digest separately. Do not assert local SHA equals transformed object SHA.',
}, null, 2) + '\n');
process.stdout.write(`Prepared and verified ${fixtures.length} local harmless fixtures.\n`);
