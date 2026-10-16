import sharp from 'sharp';

export const TARGET_BYTES = 50_000_000;
export const LEGACY_BYTES = 12 * 1024 * 1024;
export const attachment = (buffer, mimetype = 'video/mp4', originalname = 'local recording.mp4') => ({
  buffer, mimetype, originalname, size: buffer.length,
});

// Byte/container-boundary fixture only; this is not playable video evidence.
export function structuralVideo(size) {
  const bytes = Buffer.alloc(size);
  bytes.writeUInt32BE(24, 0);
  bytes.write('ftypisom', 4);
  bytes.write('isommp42', 16);
  bytes.writeUInt32BE(size - 24, 24);
  bytes.write('mdat', 28);
  return bytes;
}

export function structuralPdf(size) {
  const bytes = Buffer.alloc(size, 32);
  bytes.write('%PDF-1.7\n');
  bytes.write('\n%%EOF', size - 6);
  return bytes;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = (n & 1) ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let n = 0xffffffff;
  for (const byte of bytes) n = crcTable[(n ^ byte) & 255] ^ (n >>> 8);
  return (n ^ 0xffffffff) >>> 0;
}

// Reproducible pixels with enough entropy that the normalized output itself
// exceeds 12 MiB. A valid ancillary PNG chunk pads the input to the exact limit.
export async function paddedNoisePng(size = TARGET_BYTES) {
  const width = 3072, height = 2048;
  const raw = Buffer.alloc(width * height * 3);
  let state = 0x5a17b4;
  for (let i = 0; i < raw.length; i++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    raw[i] = state & 255;
  }
  const png = await sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
  const chunk = Buffer.alloc(size - png.length);
  if (chunk.length < 12) throw new Error('fixture padding too small');
  chunk.writeUInt32BE(chunk.length - 12, 0);
  chunk.write('raNd', 4);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return { raw, width, height, buffer: Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)]) };
}
