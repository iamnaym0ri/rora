// Release 2.2.19g (owner brief B5.1): Verse creation checks its three pictures BEFORE anything is created.
//
// On 16 Nov an iPhone's Verse banner failed the image decoder after the Verse row existed: the Verse was
// created, discarded and its address freed four times, and the person was told the connection dropped. The
// decoder is still the authority (it runs again when the picture is stored); this runs the same limits first,
// on a copy of each picture, so a picture it would refuse is refused here with a sentence that names the picture
// and the limit, and nothing is created.
//
// Order of checks per picture, cheapest first, and the same order as the decoder:
//   1. a type Verse creation takes (JPEG, PNG, WebP, GIF);
//   2. the 12 MB upload limit;
//   3. the bytes really are that type (the non-transforming upload checks);
//   4. the header limits the decoder applies (shared/imageLimits.js), read by a disposable probe process;
//   5. the decoder itself, on a copy, which catches what only a full decode can (a damaged file, a picture that
//      takes too long, or one whose processed copy would exceed the upload limit).
// The original upload object is never modified: the known-content check still sees the bytes as uploaded when
// the picture is stored.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { normalizeMime, mediaEntry, surfaceAllows } from "../../shared/mediaClasses.js";
import { inspectUploadBytes, prepareUploadBytes } from "../../shared/uploadBytes.js";
import { LEGACY_UPLOAD_MAX_BYTES } from "../../shared/uploadByteLimits.js";
import { IMAGE_MAX_SIDE, IMAGE_MAX_PIXELS, IMAGE_MAX_FRAMES, losslessStillFits } from "../../shared/imageLimits.js";
import { isMimeAllowedForType } from "../resources/resourceTypeRegistry.js";

export const CREATION_IMAGE_SLOTS = Object.freeze([
  { slot: "hero", field: "heroImage", label: "The hero image" },
  { slot: "background", field: "backgroundImage", label: "The background image" },
  { slot: "search", field: "searchImage", label: "The Verse banner" },
]);

export const IMAGE_PROBLEM = Object.freeze({
  TYPE: "type",
  SIZE: "size",
  NOT_THAT_TYPE: "not_that_type",
  ANIMATED_PNG: "animated_png",
  SIDE: "side",
  FRAMES: "frames",
  PIXELS: "pixels",
  COLOUR: "colour",
  UNREADABLE: "unreadable",
  UNPROCESSABLE: "unprocessable",
});

const n = (value) => Number(value).toLocaleString("en-US");
const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** The sentence for a picture problem, written for the person (the client's verseImageCheck.js wording). */
export function imageProblemSentence({ label, reason, size = 0, width = 0, height = 0, frames = 1 }) {
  const name = label || "This image";
  switch (reason) {
    case IMAGE_PROBLEM.TYPE:
      return `${name} is a file type Rora can't use. Use a JPEG, PNG, WebP or GIF.`;
    case IMAGE_PROBLEM.SIZE:
      return `${name} is ${mb(size)}. Rora takes images up to 12 MB, so try a smaller file.`;
    case IMAGE_PROBLEM.NOT_THAT_TYPE:
      return `${name} couldn't be read as the kind of file it says it is. Save it again as a JPEG, PNG, WebP or GIF and choose it once more.`;
    case IMAGE_PROBLEM.ANIMATED_PNG:
      return `${name} is an animated PNG, which Rora can't use. Use a GIF or WebP for animation, or a still image.`;
    case IMAGE_PROBLEM.SIDE:
      return `${name} is ${n(width)} × ${n(height)} pixels. Rora takes up to ${n(IMAGE_MAX_SIDE)} pixels on each side.`;
    case IMAGE_PROBLEM.FRAMES:
      return `${name} has ${n(frames)} frames. Rora takes GIFs with up to ${IMAGE_MAX_FRAMES} frames, so try a shorter GIF or a still image.`;
    case IMAGE_PROBLEM.PIXELS:
      return frames > 1
        ? `${name} is too large to process: ${n(frames)} frames at ${n(width)} × ${n(height)} pixels. Try a shorter or smaller GIF.`
        : `${name} is too large to process at ${n(width)} × ${n(height)} pixels. Try a smaller image.`;
    case IMAGE_PROBLEM.COLOUR:
      return `${name} uses a colour format Rora can't process. Save it as a regular JPEG or PNG and choose it once more.`;
    case IMAGE_PROBLEM.UNREADABLE:
      return `${name} couldn't be opened. It may be damaged, so try another file.`;
    default:
      return `${name} couldn't be processed. Try a smaller or simpler image, or save it again and choose it once more.`;
  }
}

/** Judge header facts against the decoder's limits. Pure; exported for tests. */
export function judgeImageFacts(facts, { expectedFormat }) {
  // A header that takes longer than the probe allows is a picture the decoder would also give up on.
  if (facts?.timedOut) return { reason: IMAGE_PROBLEM.UNPROCESSABLE };
  if (!facts?.ok) return { reason: IMAGE_PROBLEM.UNREADABLE };
  if (facts.animatedPng) return { reason: IMAGE_PROBLEM.ANIMATED_PNG };
  if (expectedFormat && facts.format !== expectedFormat) return { reason: IMAGE_PROBLEM.NOT_THAT_TYPE };
  const frames = Math.max(1, Number(facts.pages) || 1);
  const width = Number(facts.width) || 0;
  const frameHeight = Number(facts.pageHeight) || Number(facts.height) || 0;
  const stackedHeight = Number(facts.height) || frameHeight;
  if (!width || !frameHeight) return { reason: IMAGE_PROBLEM.UNREADABLE };
  if (width > IMAGE_MAX_SIDE || frameHeight > IMAGE_MAX_SIDE) {
    return { reason: IMAGE_PROBLEM.SIDE, width, height: frameHeight, frames };
  }
  if (frames > IMAGE_MAX_FRAMES) return { reason: IMAGE_PROBLEM.FRAMES, width, height: frameHeight, frames };
  if (width * stackedHeight > IMAGE_MAX_PIXELS) {
    return { reason: IMAGE_PROBLEM.PIXELS, width, height: frameHeight, frames };
  }
  // Release 2.2.19j (owner brief J2): a still WebP the decoder would re-encode lossless, and could not in time, is
  // refused here at once with the same sentence (the decoder's own estimate, imageLimits.js).
  if (facts.webpLossless === true && frames === 1 && !losslessStillFits(width, frameHeight, facts.bytes)) {
    return { reason: IMAGE_PROBLEM.PIXELS, width, height: frameHeight, frames };
  }
  if (Number.isFinite(facts.channels) && facts.channels > 4) return { reason: IMAGE_PROBLEM.COLOUR };
  return null;
}

const PROBE_TIMEOUT_MS = 8_000;
const PROBE_WORKER = fileURLToPath(new URL("../../shared/imageProbeWorker.mjs", import.meta.url));
let probesRunning = 0;
const probeQueue = [];

/** Read a picture's header facts in a disposable process. Resolves `{ ok:false }` on any failure. */
export async function probeImageFacts(bytes) {
  if (probesRunning >= 2) await new Promise((resolve) => probeQueue.push(resolve));
  probesRunning += 1;
  try {
    return await new Promise((resolve) => {
      let out = "";
      let settled = false;
      const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
      const child = spawn(process.execPath, ["--max-old-space-size=128", PROBE_WORKER], {
        stdio: ["pipe", "pipe", "ignore"],
        env: { PATH: process.env.PATH, LANG: "C.UTF-8" },
      });
      const timer = setTimeout(() => { child.kill("SIGKILL"); finish({ ok: false, timedOut: true }); }, PROBE_TIMEOUT_MS);
      child.stdout.on("data", (chunk) => { if (out.length < 4096) out += chunk; });
      child.on("error", () => { clearTimeout(timer); finish({ ok: false }); });
      child.on("close", () => {
        clearTimeout(timer);
        try { finish(JSON.parse(out)); } catch { finish({ ok: false }); }
      });
      child.stdin.on("error", () => {});
      child.stdin.end(bytes);
    });
  } finally {
    probesRunning -= 1;
    const next = probeQueue.shift();
    if (next) next();
  }
}

function copyOf(file) {
  return {
    fieldname: file.fieldname,
    originalname: file.originalname,
    mimetype: file.mimetype,
    size: file.size,
    buffer: Buffer.from(file.buffer),
  };
}

/**
 * Check one picture. Resolves null when it is usable, `{ busy: true }` when the decoder is saturated (a
 * transient answer, not the picture's fault), or `{ reason, ...facts }`.
 */
export async function checkCreationImage(file, { probe = probeImageFacts, prepare = prepareUploadBytes } = {}) {
  const mime = normalizeMime(file?.mimetype);
  const entry = mediaEntry(mime);
  if (!entry?.format || !surfaceAllows("verseGeneration", mime) || !isMimeAllowedForType("image", mime)) {
    return { reason: IMAGE_PROBLEM.TYPE };
  }
  const size = Buffer.isBuffer(file?.buffer) ? file.buffer.length : Number(file?.size) || 0;
  if (!size) return { reason: IMAGE_PROBLEM.UNREADABLE };
  if (size > LEGACY_UPLOAD_MAX_BYTES) return { reason: IMAGE_PROBLEM.SIZE, size };
  try {
    inspectUploadBytes(copyOf(file));
  } catch (error) {
    if (error?.code === "file_too_large") return { reason: IMAGE_PROBLEM.SIZE, size };
    if (error?.code === "unsupported_media_type") return { reason: IMAGE_PROBLEM.TYPE };
    return { reason: IMAGE_PROBLEM.NOT_THAT_TYPE };
  }
  const facts = await probe(file.buffer);
  const judged = judgeImageFacts(facts, { expectedFormat: entry.format });
  if (judged) return judged;
  try {
    await prepare(copyOf(file));
  } catch (error) {
    if (error?.code === "image_processing_busy") return { busy: true };
    return { reason: IMAGE_PROBLEM.UNPROCESSABLE };
  }
  return null;
}

/**
 * Check every picture a creation request carries, in the form's order. Resolves `{ ok: true }`,
 * `{ ok: false, busy: true }`, or `{ ok: false, slot, reason, userMessage }` for the first refused picture.
 */
export async function checkCreationImages(files, deps = {}) {
  for (const { slot, field, label } of CREATION_IMAGE_SLOTS) {
    const file = files?.[field]?.[0];
    if (!file) continue;
    const problem = await checkCreationImage(file, deps);
    if (!problem) continue;
    if (problem.busy) return { ok: false, busy: true, slot };
    return {
      ok: false,
      slot,
      reason: problem.reason,
      userMessage: imageProblemSentence({ label, ...problem }),
    };
  }
  return { ok: true };
}
