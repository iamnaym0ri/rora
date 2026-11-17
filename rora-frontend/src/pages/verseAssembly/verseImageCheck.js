// Release 2.2.19g (owner, 16 Nov; the server's finding the same day): a Verse banner GIF the server's image check
// refuses made the whole creation fail, and the person was told the connection dropped. The server stays the
// authority, but the form now checks each picture the moment it is chosen, against the server's own limits
// (backend-logic/shared/imageUploadWorker.mjs and middlewares/multer.js uploadVerseGeneration), and says plainly
// which picture is the problem and what to do about it.

// Release 2.2.19h (owner, 17 Nov: "can i increase it? to 200?", then "if its above 200 then lets set it"): 300
// frames. The pixel cap counts every frame and stays 32 Mi: measured on production, the server needs about 0.29 s
// per million pixels to re-encode a GIF and stops at 8 s, so a doubled cap would let through GIFs the server then
// refuses (release-2219h-2026-11-17.md section 3). Frames therefore say how many SMALLER frames a GIF may have: about
// 400 x 280 reaches all 300, a banner-sized GIF (736 x 414) about 110. Mirrors backend-logic/shared/imageLimits.js.
export const VERSE_IMAGE_LIMITS = Object.freeze({
  maxBytes: 12 * 1024 * 1024,   // multer uploadVerseGeneration fileSize
  maxSide: 8192,                // width and frame height
  maxPixels: 32 * 1024 * 1024,  // limitInputPixels; a GIF counts every frame
  maxFrames: 300,
});

const TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const n = (value) => Number(value).toLocaleString("en-US");
const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** Width, height and frame count of a GIF, from its bytes. Null when it is not a readable GIF. */
export function gifInfo(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 13 || String.fromCharCode(...b.slice(0, 3)) !== "GIF") return null;
  const width = b[6] | (b[7] << 8);
  const height = b[8] | (b[9] << 8);
  let i = 13;
  if (b[10] & 0x80) i += 3 * (2 ** ((b[10] & 0x07) + 1));
  let frames = 0;
  const skipSubBlocks = () => {
    while (i < b.length) {
      const size = b[i];
      i += 1;
      if (size === 0) return true;
      i += size;
    }
    return false;
  };
  while (i < b.length) {
    const marker = b[i];
    if (marker === 0x3b) break;
    if (marker === 0x21) { i += 2; if (!skipSubBlocks()) break; continue; }
    if (marker === 0x2c) {
      frames += 1;
      const packed = b[i + 9];
      i += 10;
      if (packed & 0x80) i += 3 * (2 ** ((packed & 0x07) + 1));
      i += 1; // LZW minimum code size
      if (!skipSubBlocks()) break;
      continue;
    }
    break;
  }
  return { width, height, frames: Math.max(frames, 1) };
}

/** Width, height and whether a PNG is animated (an `acTL` chunk). Null when it is not a PNG. */
export function pngInfo(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || signature.some((value, index) => b[index] !== value)) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  let animated = false;
  let i = 8;
  while (i + 8 <= b.length) {
    const length = view.getUint32(i);
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (type === "acTL") { animated = true; break; }
    if (type === "IDAT" || type === "IEND") break;
    i += 12 + length;
  }
  return { width, height, animated };
}

/**
 * The plain sentence for a picture the server would refuse, or null when it is fine. `info` is
 * { width, height, frames } (frames 1 for a still image); `label` is how the form names the slot.
 */
export function imageProblem({ label, type, size, info }) {
  const name = label || "This image";
  if (type && !TYPES.includes(type)) {
    return `${name} is a file type Rora can't use. Use a JPEG, PNG, WebP or GIF.`;
  }
  if (size > VERSE_IMAGE_LIMITS.maxBytes) {
    return `${name} is ${mb(size)}. Rora takes images up to 12 MB, so try a smaller file.`;
  }
  if (!info) return null;
  if (info.animatedPng) {
    return `${name} is an animated PNG, which Rora can't use. Use a GIF or WebP for animation, or a still image.`;
  }
  const frames = Math.max(1, Number(info.frames) || 1);
  if (info.width > VERSE_IMAGE_LIMITS.maxSide || info.height > VERSE_IMAGE_LIMITS.maxSide) {
    return `${name} is ${n(info.width)} × ${n(info.height)} pixels. Rora takes up to ${n(VERSE_IMAGE_LIMITS.maxSide)} pixels on each side.`;
  }
  if (frames > VERSE_IMAGE_LIMITS.maxFrames) {
    return `${name} has ${n(frames)} frames. Rora takes GIFs with up to ${VERSE_IMAGE_LIMITS.maxFrames} frames, so try a shorter GIF or a still image.`;
  }
  if (info.width * info.height * frames > VERSE_IMAGE_LIMITS.maxPixels) {
    return frames > 1
      ? `${name} is too large to process: ${n(frames)} frames at ${n(info.width)} × ${n(info.height)} pixels. Try a shorter or smaller GIF.`
      : `${name} is too large to process at ${n(info.width)} × ${n(info.height)} pixels. Try a smaller image.`;
  }
  return null;
}

async function stillSize(file) {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close?.();
    return size;
  }
  return null;
}

/**
 * Check a chosen picture in the browser. Resolves to null when it is fine, or the sentence to show. A picture
 * the browser cannot open at all is reported as possibly damaged, which is also what the server would refuse.
 */
export async function checkVerseImage(file, label) {
  if (!file) return null;
  const quick = imageProblem({ label, type: file.type, size: file.size, info: null });
  if (quick) return quick;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let info = null;
    if (file.type === "image/gif") info = gifInfo(bytes);
    if (file.type === "image/png") {
      const png = pngInfo(bytes);
      if (png) info = { width: png.width, height: png.height, frames: 1, animatedPng: png.animated };
    }
    if (!info) {
      const size = await stillSize(file);
      if (size) info = { ...size, frames: 1 };
    }
    return imageProblem({ label, type: file.type, size: file.size, info });
  } catch {
    return `${label || "This image"} couldn't be opened. It may be damaged, so try another file.`;
  }
}
