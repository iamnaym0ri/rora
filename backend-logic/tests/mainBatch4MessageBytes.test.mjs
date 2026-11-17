import { test, expect } from 'vitest';
import sharp from 'sharp';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import * as uploads from '../shared/uploadBytes.js';
import { TARGET_BYTES, LEGACY_BYTES, attachment, structuralVideo, structuralPdf, paddedNoisePng } from './helpers/messageAttachmentFixtures.mjs';

const message = (file, surface = 'chat') => uploads.prepareMessageAttachmentBytes(file, { surface });
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

test.each([TARGET_BYTES - 1, TARGET_BYTES])('chat structural video admits %i actual bytes, ignoring supplied size', async size => {
  const file = attachment(structuralVideo(size));
  file.size = 1;
  const output = await message(file);
  expect(output).toBe(file);
  expect(output.size).toBe(size);
  expect(output.buffer.length).toBe(size);
});

test('both message surfaces refuse N+1 before signature/decode work', async () => {
  for (const surface of ['chat', 'channelHub']) {
    await expect(message(attachment(Buffer.alloc(TARGET_BYTES + 1), 'image/png'), surface))
      .rejects.toMatchObject({ code: 'file_too_large', status: 400 });
  }
});

test('Hub permits its existing PDF/text types at the byte boundary; chat still refuses them', async () => {
  for (const file of [attachment(structuralPdf(TARGET_BYTES), 'application/pdf', 'my document.pdf'),
    attachment(Buffer.alloc(TARGET_BYTES, 65), 'text/plain', 'my notes.txt')]) {
    const output = await message(file, 'channelHub');
    expect(output.size).toBe(TARGET_BYTES);
    expect(output.originalname).toBe(file.originalname);
    await expect(message(file, 'chat')).rejects.toMatchObject({ code: 'unsupported_media_type' });
  }
});

test('message policy requires a known surface and retains type boundaries', async () => {
  const file = attachment(structuralVideo(64));
  for (const surface of [undefined, '', 'resource', 'profileImage', 'constructor', 'unknown', 50_000_000]) {
    await expect(uploads.prepareMessageAttachmentBytes(file, { surface }))
      .rejects.toMatchObject({ code: 'unsupported_media_type' });
  }
  await expect(uploads.prepareMessageAttachmentBytes(file)).rejects.toMatchObject({ code: 'unsupported_media_type' });
  await expect(message(file, 'channelHub')).rejects.toMatchObject({ code: 'unsupported_media_type' });
  for (const mimetype of ['image/heic', 'image/svg+xml', 'audio/mpeg', 'text/markdown', 'application/json']) {
    await expect(message(attachment(Buffer.from('synthetic'), mimetype))).rejects.toMatchObject({ code: 'unsupported_media_type' });
  }
});

test('legacy byte limit cannot be widened by file properties or a second argument', async () => {
  const file = { ...attachment(structuralVideo(LEGACY_BYTES + 1)), surface: 'chat', maxBytes: TARGET_BYTES, profile: 'message' };
  await expect(uploads.prepareUploadBytes(file, { surface: 'chat', maxBytes: TARGET_BYTES, profile: 'message' }))
    .rejects.toMatchObject({ code: 'file_too_large', status: 400 });
  await message(file);
  await expect(uploads.prepareUploadBytes(file)).rejects.toMatchObject({ code: 'file_too_large' });
  await expect(uploads.prepareUploadBytes(attachment(structuralVideo(LEGACY_BYTES)))).resolves.toMatchObject({ size: LEGACY_BYTES });
});

test('cached preparation does not bypass a changed MIME or replaced buffer', async () => {
  const file = attachment(structuralPdf(80), 'application/pdf');
  await message(file, 'channelHub');
  file.mimetype = 'video/mp4';
  await expect(message(file)).rejects.toMatchObject({ code: 'invalid_media_bytes' });
  const video = await message(attachment(structuralVideo(64)));
  video.buffer = Buffer.from('not an mp4');
  await expect(message(video)).rejects.toMatchObject({ code: 'invalid_media_bytes' });
});

test('decodes an exact 50 MB valid PNG; normalized output exceeds 12 MiB and preserves every pixel', async () => {
  const fixture = await paddedNoisePng();
  const file = attachment(fixture.buffer, 'image/png', 'local picture.png');
  const output = await message(file);
  expect(output.size).toBeGreaterThan(LEGACY_BYTES);
  expect(output.size).toBeLessThanOrEqual(TARGET_BYTES);
  const { data, info } = await sharp(output.buffer).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height, info.channels]).toEqual([fixture.width, fixture.height, 3]);
  expect(sha(data)).toBe(sha(fixture.raw));
  expect(output.buffer.includes(Buffer.from('raNd'))).toBe(false);
  expect(output.originalname).toBe('local picture.png');
  await expect(uploads.prepareUploadBytes(file)).rejects.toMatchObject({ code: 'file_too_large' });
}, 30_000);

test('message re-encoding still applies orientation, strips private EXIF, preserves alpha and GIF timing', async () => {
  const jpeg = await sharp({ create: { width: 3, height: 2, channels: 3, background: 'red' } })
    .withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Make: 'PRIVATE_SENTINEL' } }).jpeg().toBuffer();
  const output = await message(attachment(jpeg, 'IMAGE/JPG; charset=binary', 'my image.jpeg'));
  const meta = await sharp(output.buffer).metadata();
  expect([meta.width, meta.height]).toEqual([2, 3]);
  expect(meta.exif).toBeUndefined();
  expect(meta.icc).toBeTruthy();
  expect(output.mimetype).toBe('image/jpeg');
  expect(output.buffer.includes(Buffer.from('PRIVATE_SENTINEL'))).toBe(false);
  const transparent = await sharp({ create: { width: 2, height: 2, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } } }).png().toBuffer();
  const alpha = await message(attachment(transparent, 'image/png'), 'channelHub');
  expect((await sharp(alpha.buffer).raw().toBuffer())[3]).toBe(128);
  const gif = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), { raw: { width: 1, height: 2, channels: 3, pageHeight: 1 } }).gif({ delay: [100, 200], loop: 0 }).toBuffer();
  const animated = await message(attachment(gif, 'image/gif'));
  const animatedMeta = await sharp(animated.buffer, { animated: true }).metadata();
  expect(animatedMeta.pages).toBe(2);
  expect(animatedMeta.delay).toEqual([100, 200]);
});

test('message profile preserves dimension, pixel, frame and malformed-image refusals', async () => {
  const axis = await sharp({ create: { width: 8193, height: 1, channels: 3, background: 'red' } }).png().toBuffer();
  const pixels = await sharp({ create: { width: 8192, height: 6145, channels: 3, background: 'red' } }).png().toBuffer();
  // Release 2.2.19i: the frame limit is 256 and the pixel budget 48 Mi (shared/imageLimits.js); one more is refused.
  const rawFrames = Buffer.alloc(257 * 3);
  for (let i = 0; i < 257; i++) rawFrames[i * 3 + i % 2] = 255;
  const frames = await sharp(rawFrames, { raw: { width: 1, height: 257, channels: 3, pageHeight: 1 } }).gif({ delay: Array(257).fill(100), reuse: false }).toBuffer();
  expect((await sharp(frames, { animated: true }).metadata()).pages).toBe(257);
  for (const file of [attachment(axis, 'image/png'), attachment(pixels, 'image/png'), attachment(frames, 'image/gif')]) {
    await expect(message(file)).rejects.toMatchObject({ code: 'invalid_media_bytes' });
  }
  await expect(message(attachment(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png')))
    .rejects.toMatchObject({ code: 'invalid_media_bytes' });
});

test('decoder refuses unrecognized profile instead of accepting an arbitrary byte budget', async () => {
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer();
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [new URL('../shared/imageUploadWorker.mjs', import.meta.url).pathname, 'png', '50000000'], { stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: process.env.PATH } });
    let bytes = 0;
    child.stdout.on('data', chunk => { bytes += chunk.length; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, bytes }));
    child.stdin.on('error', () => {});
    child.stdin.end(png);
  });
  expect(result).toEqual({ code: 1, bytes: 0 });
});
