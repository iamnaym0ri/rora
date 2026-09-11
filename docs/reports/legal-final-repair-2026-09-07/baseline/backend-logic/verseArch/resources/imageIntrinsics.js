// Intrinsic image dimensions read straight out of the uploaded bytes.
//
// Pure, dependency-free header parsing for the four still-image formats the
// Resource Core MIME allowlist accepts (PNG, JPEG, WEBP, GIF). It exists so a
// managed image Resource can persist `width`/`height` at intake time, which lets
// a gallery surface reserve the correct box before the picture arrives instead
// of reflowing the wall once every image decodes.
//
// It never decodes pixels, never allocates a second copy of the buffer, and
// returns null for anything it cannot read with certainty — a missing dimension
// is always better than a guessed one.

function readUInt16BE(buffer, offset) {
  return (buffer[offset] << 8) | buffer[offset + 1];
}

function parsePng(buffer) {
  // 8-byte signature, then the IHDR chunk: 4 length + 4 type + width + height.
  if (buffer.length < 24) return null;
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function parseGif(buffer) {
  if (buffer.length < 10) return null;
  return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
}

function parseJpeg(buffer) {
  // Walk the marker chain to the first frame header (SOF0..SOF15, excluding the
  // non-frame DHT/JPG/DAC markers) and read its 16-bit height/width pair.
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = readUInt16BE(buffer, offset + 2);
    if (length < 2) return null;
    const isFrame = marker >= 0xc0 && marker <= 0xcf
      && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return { height: readUInt16BE(buffer, offset + 5), width: readUInt16BE(buffer, offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

function parseWebp(buffer) {
  if (buffer.length < 30) return null;
  const chunk = buffer.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    // 24-bit little-endian "canvas size minus one" pair.
    const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
    const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
    return { width, height };
  }
  if (chunk === "VP8 ") {
    // Key-frame header: 3-byte tag, 3-byte start code, then the 14-bit pair.
    if (buffer.length < 30) return null;
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const bits = buffer.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  return null;
}

/**
 * Intrinsic pixel dimensions of an uploaded still image.
 *
 * @param {Buffer|Uint8Array|null} bytes raw uploaded bytes
 * @returns {{width:number, height:number}|null} null when unreadable
 */
export function readImageIntrinsics(bytes) {
  if (!bytes || typeof bytes.length !== "number" || bytes.length < 10) return null;
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  let parsed = null;
  if (buffer[0] === 0x89 && buffer.toString("ascii", 1, 4) === "PNG") {
    parsed = parsePng(buffer);
  } else if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    parsed = parseJpeg(buffer);
  } else if (buffer.toString("ascii", 0, 3) === "GIF") {
    parsed = parseGif(buffer);
  } else if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    parsed = parseWebp(buffer);
  }
  if (!parsed) return null;
  const width = Number(parsed.width);
  const height = Number(parsed.height);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) return null;
  if (width <= 0 || height <= 0 || width > 100000 || height > 100000) return null;
  return { width, height };
}
