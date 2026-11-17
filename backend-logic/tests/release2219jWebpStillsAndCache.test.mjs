// Release 2.2.19j (owner brief, 17 Nov 2026).
//   J1: Verse setup's catalogue prefix is cached for five minutes (the API's default cache), not an hour.
//   J2: a still WebP keeps its kind of compression. A lossy one is re-encoded lossy at quality 92, as a JPEG still is;
//       a lossless one (or one whose compression can't be read) stays lossless, and one estimated not to finish in the
//       decoder's time is refused at once. Verse creation names that refusal "too large to process". Animated WebP and
//       GIF handling are unchanged. Real images and the real decoder and probe processes.
import { randomBytes } from "node:crypto";
import { describe, expect, test } from "vitest";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { withCatalogue } = await import("../verseArch/translation/core/planner.mjs");
const { buildRequest } = await import("../intelligenceArch/adapters/anthropicAdapter.mjs");
const { textPart } = await import("../intelligenceArch/contract/content.mjs");
const { prepareUploadBytes, prepareMessageAttachmentBytes } = await import("../shared/uploadBytes.js");
const { webpEncoding } = await import("../shared/mediaClasses.js");
const { losslessStillSeconds, losslessStillFits, LOSSLESS_STILL_SECONDS_LIMIT } = await import("../shared/imageLimits.js");
const { judgeImageFacts, probeImageFacts, imageProblemSentence, IMAGE_PROBLEM, CREATION_IMAGE_SLOTS } =
  await import("../verseArch/translation/creationImages.js");

const SCHEMA = { type: "object", additionalProperties: false, required: ["a"], properties: { a: { type: "string" } } };

function photo(width, height, channels = 3) {
  const raw = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels;
    raw[i] = (x * 3 + y) & 255; raw[i + 1] = (y * 5) & 255; raw[i + 2] = ((x ^ y) * 7) & 255;
    if (channels === 4) raw[i + 3] = x < width / 4 ? 0 : x < width / 2 ? 128 : 255;
  }
  return sharp(raw, { raw: { width, height, channels } });
}
// A smooth, photo-like picture (gradients and soft waves), where a high-quality re-encode should be near-invisible.
function smooth(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    raw[i] = (x * 255) / width; raw[i + 1] = (y * 255) / height; raw[i + 2] = 128 + 60 * Math.sin(x / 20) * Math.cos(y / 25);
  }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}
// Three different frames (identical frames are merged by the WebP encoder into a still).
function threeFrames(width, height) {
  const raw = Buffer.alloc(width * height * 3 * 3);
  for (let f = 0; f < 3; f++) for (let i = 0; i < width * height * 3; i++) raw[f * width * height * 3 + i] = (i * 7 + f * 80) & 255;
  return sharp(raw, { raw: { width, height: height * 3, channels: 3, pageHeight: height } });
}
const upload = (buffer, extra = {}) => ({ buffer, mimetype: "image/webp", originalname: "picture.webp", size: buffer.length, ...extra });
const raw = (buffer) => sharp(buffer).raw().toBuffer({ resolveWithObject: true });
function psnr(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return 10 * Math.log10((255 * 255) / (sum / a.length || 1e-9));
}

describe("release 2.2.19j J1: the catalogue is cached for five minutes", () => {
  test("the planner marks the catalogue 5m, and the request carries the default cache with no 1-hour ttl", () => {
    const parts = withCatalogue("STEP");
    expect(parts.map((p) => p.cache)).toEqual(["5m", undefined]);
    const body = buildRequest({ model: "claude-opus-5-5", instructions: parts, content: [textPart("x")], schema: SCHEMA,
      reasoning: "high", maxOutputTokens: 100 });
    expect(body.system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(body.system[1]).not.toHaveProperty("cache_control");
  });
});

describe("release 2.2.19j J2: what kind of WebP it is", () => {
  test("lossy, lossy with alpha, lossless, animated, and not a WebP", async () => {
    expect(webpEncoding(await photo(64, 48).webp({ quality: 80 }).toBuffer())).toBe("lossy");
    const lossyAlpha = await photo(64, 48, 4).webp({ quality: 80 }).toBuffer();
    expect(lossyAlpha.toString("ascii", 12, 16)).toBe("VP8X");
    expect(webpEncoding(lossyAlpha)).toBe("lossy");
    expect(webpEncoding(await photo(64, 48).webp({ lossless: true }).toBuffer())).toBe("lossless");
    expect(webpEncoding(await photo(64, 48, 4).webp({ lossless: true }).toBuffer())).toBe("lossless");
    expect(webpEncoding(await threeFrames(8, 6).webp({ quality: 80 }).toBuffer())).toBe("animated");
    expect(webpEncoding(await photo(16, 16).png().toBuffer())).toBeNull();
    expect(webpEncoding(Buffer.from("RIFF\x10\x00\x00\x00WEBPVP8X\xff\xff\xff\xff", "latin1"))).toBeNull();
    expect(webpEncoding(null)).toBeNull();
  });
});

describe("release 2.2.19j J2: still WebPs keep their kind of compression", () => {
  test("a lossy still WebP is stored lossy at high quality, same size, as a WebP", async () => {
    const input = await smooth(640, 480).webp({ quality: 75 }).toBuffer();
    const out = await prepareUploadBytes(upload(input));
    expect([out.mimetype, out.originalname, webpEncoding(out.buffer)]).toEqual(["image/webp", "picture.webp", "lossy"]);
    const [a, b] = [await raw(input), await raw(out.buffer)];
    expect([b.info.width, b.info.height]).toEqual([640, 480]);
    expect(psnr(a.data, b.data)).toBeGreaterThan(35);
  }, 30_000);

  test("a lossy still WebP with transparency keeps its alpha channel exactly", async () => {
    const input = await photo(320, 200, 4).webp({ quality: 80 }).toBuffer();
    const out = await prepareUploadBytes(upload(input));
    expect(webpEncoding(out.buffer)).toBe("lossy");
    const alpha = async (b) => sharp(b).ensureAlpha().extractChannel(3).raw().toBuffer();
    expect((await alpha(out.buffer)).equals(await alpha(input))).toBe(true);
  }, 30_000);

  test("a lossless still WebP stays lossless, with exactly its pixels", async () => {
    const input = await photo(640, 480).webp({ lossless: true }).toBuffer();
    const out = await prepareUploadBytes(upload(input));
    expect(webpEncoding(out.buffer)).toBe("lossless");
    expect((await raw(out.buffer)).data.equals((await raw(input)).data)).toBe(true);
  }, 30_000);

  test("a lossless still WebP that could not finish in time is refused at once, not after the decoder's 8 s", async () => {
    // Incompressible detail: about 29 MB for 9.6 million pixels (a message attachment), estimated well over 6.5 s.
    const width = 3200, height = 3000, noise = randomBytes(width * height * 3);
    const input = await sharp(noise, { raw: { width, height, channels: 3 } }).webp({ lossless: true, effort: 0 }).toBuffer();
    expect(losslessStillFits(width, height, input.length)).toBe(false);
    const started = Date.now();
    await expect(prepareMessageAttachmentBytes(upload(input), { surface: "chat" })).rejects.toMatchObject({ code: "invalid_media_bytes" });
    expect(Date.now() - started).toBeLessThan(3_000);
  }, 60_000);

  test("an animated WebP is handled as before (every frame kept)", async () => {
    const frames = await threeFrames(16, 12).webp({ quality: 80, delay: [100, 100, 100], loop: 0 }).toBuffer();
    const out = await prepareUploadBytes(upload(frames));
    const meta = await sharp(out.buffer, { animated: true }).metadata();
    expect([out.mimetype, meta.pages, webpEncoding(out.buffer)]).toEqual(["image/webp", 3, "animated"]);
  }, 30_000);
});

describe("release 2.2.19j J2: the lossless estimate, as measured in production", () => {
  // [width, height, upload bytes, kept?]: production API container, 17 Nov 2026 (release report section 3).
  test.each([
    ["detailed graphic 4096 x 4096 (3.4 s)", 4096, 4096, 2_189_984, true],
    ["detailed graphic 5000 x 5000 (5.2 s)", 5000, 5000, 3_276_912, true],
    ["lossless photo 2900 x 2900 (4.4 s)", 2900, 2900, 11_190_638, true],
    ["screenshot 8192 x 6144 (1.6 s)", 8192, 6144, 130_952, true],
    ["repeated tile 8192 x 6144 (3.2 s)", 8192, 6144, 79_728, true],
    ["detailed graphic 8192 x 6144 (10.1 s)", 8192, 6144, 6_682_000, false],
    ["lossless photo 4000 x 4000 (6.3-6.7 s, kept out for the margin)", 4000, 4000, 21_305_912, false],
    ["lossless photo 4900 x 4900 (9.1-9.7 s)", 4900, 4900, 31_837_216, false],
  ])("%s", (_name, width, height, bytes, kept) => {
    expect(losslessStillFits(width, height, bytes)).toBe(kept);
    expect(losslessStillSeconds(width, height, bytes) <= LOSSLESS_STILL_SECONDS_LIMIT).toBe(kept);
  });

  test("the limit leaves 1.5 s of the decoder's 8", () => {
    expect(LOSSLESS_STILL_SECONDS_LIMIT).toBe(6.5);
  });
});

describe("release 2.2.19j J2: Verse creation says it plainly, at once", () => {
  const banner = CREATION_IMAGE_SLOTS.find((s) => s.slot === "search").label;
  const facts = { ok: true, format: "webp", width: 8192, height: 6144, pageHeight: null, pages: 1, channels: 3 };

  test("a lossless still WebP over the estimate is refused with the plain too-large sentence", () => {
    const judged = judgeImageFacts({ ...facts, webpLossless: true, bytes: 6_682_000 }, { expectedFormat: "webp" });
    expect(judged).toEqual({ reason: IMAGE_PROBLEM.PIXELS, width: 8192, height: 6144, frames: 1 });
    expect(imageProblemSentence({ label: banner, ...judged }))
      .toBe("The Verse banner is too large to process at 8,192 × 6,144 pixels. Try a smaller image.");
  });

  test("a lossy one of the same size, and a lossless one that fits, pass the check", () => {
    expect(judgeImageFacts({ ...facts, webpLossless: false, bytes: 7_070_944 }, { expectedFormat: "webp" })).toBeNull();
    expect(judgeImageFacts({ ...facts, webpLossless: true, bytes: 130_952 }, { expectedFormat: "webp" })).toBeNull();
  });

  test("the probe reports how a still WebP is compressed, and its size", async () => {
    const lossless = await photo(96, 64).webp({ lossless: true }).toBuffer();
    const lossy = await photo(96, 64).webp({ quality: 80 }).toBuffer();
    expect(await probeImageFacts(lossless)).toMatchObject({ ok: true, format: "webp", webpLossless: true, bytes: lossless.length });
    expect(await probeImageFacts(lossy)).toMatchObject({ ok: true, format: "webp", webpLossless: false, bytes: lossy.length });
  }, 30_000);
});
