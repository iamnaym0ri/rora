// Isolated R12 source diagnostic. No device, network upload, product writes or build.
// Blob reads below use Node's local blob: handler, not an HTTP endpoint.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const R = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const file = 'rora-frontend/src/main/messages/lib/messageNormalize.js';
const source = execFileSync('git', ['show', `${R}:${file}`], { encoding: 'utf8' });
const imageMime = source.slice(source.indexOf('export function isImageMime('), source.indexOf('// A video attachment'));
const draftFunctions = source.slice(source.indexOf('export function makeComposerDraft('), source.indexOf('export function toMainMessage('));
assert.ok(imageMime.includes('startsWith("image/")') && draftFunctions.includes('URL.createObjectURL'));
const api = vm.runInNewContext(`${imageMime}\n${draftFunctions}\n({makeComposerDraft,revokeComposerDraft})`.replaceAll('export function', 'function'), { File, URL });
const checks = [];
const verify = (name, action) => { action(); checks.push(name); };
const image = new File([new Uint8Array([1, 2, 3])], 'local-fixture.png', { type: 'image/png' });
const video = new File([new Uint8Array([4, 5, 6])], 'local-fixture.mov', { type: 'video/quicktime' });
const document = new File(['local fixture'], 'Meeting notes.pdf', { type: 'application/pdf' });
const d = [image, video, document].map(api.makeComposerDraft);
try {
  verify('non-File value is refused', () => assert.equal(api.makeComposerDraft({ name: 'not-a-file' }), null));
  verify('image has a local blob URL', () => assert.match(d[0].previewUrl, /^blob:/));
  verify('video has no local preview URL in R12', () => assert.equal(d[1].previewUrl, null));
  verify('document has no media preview URL', () => assert.equal(d[2].previewUrl, null));
  verify('all original filenames and File identities are retained', () => {
    [image, video, document].forEach((f, i) => { assert.equal(d[i].name, f.name); assert.equal(d[i].file, f); });
  });
  const bytes = new Uint8Array(await (await fetch(d[0].previewUrl)).arrayBuffer());
  verify('local image blob reads the original bytes (no image decode claimed)', () => assert.deepEqual(bytes, new Uint8Array([1, 2, 3])));
  api.revokeComposerDraft(d[0]);
  await assert.rejects(fetch(d[0].previewUrl));
  checks.push('revoked image blob no longer resolves in Node');
  const original = new Uint8Array(await image.arrayBuffer());
  verify('revoking a preview preserves original File bytes', () => assert.deepEqual(original, new Uint8Array([1, 2, 3])));
} finally {
  d.forEach(api.revokeComposerDraft);
}
process.stdout.write(JSON.stringify({
  pass: true, checks, count: checks.length, source: R, path: file,
  sourceSha256: createHash('sha256').update(source).digest('hex'),
  method: 'Exact R12 functions isolated in Node VM; synthetic tiny Files; not WebKit, picker delivery, valid media decode or an upload test',
}, null, 2) + '\n');
