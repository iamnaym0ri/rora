// Release 2.2.19g (brief B5.1): Verse creation's pictures are checked against the decoder's own limits before
// anything is created, and a refusal names the picture and the limit. Real images, real probe and decoder
// processes: the 16 Nov failure was invisible to every mocked test.
import { describe, expect, test } from "vitest";
import sharp from "sharp";
import {
  checkCreationImage,
  checkCreationImages,
  imageProblemSentence,
  judgeImageFacts,
  IMAGE_PROBLEM,
} from "../verseArch/translation/creationImages.js";
import { IMAGE_MAX_FRAMES, IMAGE_MAX_PIXELS, IMAGE_MAX_SIDE } from "../shared/imageLimits.js";

const still = (width, height) => sharp({ create: { width, height, channels: 3, background: { r: 30, g: 120, b: 200 } } })
  .jpeg({ quality: 80 }).toBuffer();
async function gif(frames, width = 24, height = 16) {
  const parts = await Promise.all(Array.from({ length: frames }, (_, i) =>
    sharp({ create: { width, height, channels: 3, background: { r: (i * 37) % 255, g: 80, b: 150 } } }).png().toBuffer()));
  return sharp(parts, { join: { animated: true } }).gif().toBuffer();
}
const upload = (field, buffer, mimetype) => ({ fieldname: field, originalname: "x", mimetype, size: buffer.length, buffer });

describe("release 2.2.19g: Verse creation pictures are checked first", () => {
  test("the limits are the decoder's own numbers", () => {
    // Release 2.2.19h (brief H1): 300 frames (was 100); the pixel budget stays 32 Mi (measured, see imageLimits.js).
    expect(IMAGE_MAX_SIDE).toBe(8192);
    expect(IMAGE_MAX_PIXELS).toBe(32 * 1024 * 1024);
    expect(IMAGE_MAX_FRAMES).toBe(300);
  });

  test("a usable still and a short GIF pass, and the original bytes are untouched", async () => {
    const jpeg = await still(64, 48);
    const file = upload("heroImage", jpeg, "image/jpeg");
    expect(await checkCreationImage(file)).toBeNull();
    expect(file.buffer.equals(jpeg)).toBe(true);
    expect(await checkCreationImage(upload("searchImage", await gif(6), "image/gif"))).toBeNull();
  }, 30_000);

  test("a 310-frame banner GIF is refused with the frame count, naming the banner", async () => {
    const files = { searchImage: [upload("searchImage", await gif(310), "image/gif")] };
    const result = await checkCreationImages(files);
    expect(result).toMatchObject({ ok: false, slot: "search", reason: IMAGE_PROBLEM.FRAMES });
    expect(result.userMessage).toBe(
      "The Verse banner has 310 frames. Rora takes GIFs with up to 300 frames, so try a shorter GIF or a still image.");
  }, 60_000);

  test("every frame counts toward the pixel limit", async () => {
    // 3 frames of 2600 x 4400 = 34.3 million pixels: each frame is fine, the GIF is not.
    const facts = { ok: true, format: "gif", width: 2600, height: 4400 * 3, pageHeight: 4400, pages: 3 };
    expect(judgeImageFacts(facts, { expectedFormat: "gif" })).toMatchObject({ reason: IMAGE_PROBLEM.PIXELS, frames: 3 });
    expect(judgeImageFacts({ ...facts, height: 4400, pageHeight: null, pages: 1 }, { expectedFormat: "gif" })).toBeNull();
  });

  test("a side over 8,192 pixels and an animated PNG are refused by name", async () => {
    const wide = await sharp({ create: { width: 9000, height: 8, channels: 3, background: "#123456" } }).png().toBuffer();
    const result = await checkCreationImages({ backgroundImage: [upload("backgroundImage", wide, "image/png")] });
    expect(result).toMatchObject({ ok: false, slot: "background", reason: IMAGE_PROBLEM.SIDE });
    expect(result.userMessage).toBe("The background image is 9,000 × 8 pixels. Rora takes up to 8,192 pixels on each side.");
    const facts = { ok: true, format: "png", width: 10, height: 10, pages: 1, animatedPng: true };
    expect(judgeImageFacts(facts, { expectedFormat: "png" })).toEqual({ reason: IMAGE_PROBLEM.ANIMATED_PNG });
  }, 30_000);

  test("bytes that are not the type they claim, and a damaged file, are refused before creation", async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const claimed = await checkCreationImage(upload("heroImage", png, "image/jpeg"));
    expect([IMAGE_PROBLEM.NOT_THAT_TYPE, IMAGE_PROBLEM.UNREADABLE]).toContain(claimed.reason);
    const jpeg = await still(300, 200);
    const truncated = jpeg.subarray(0, Math.floor(jpeg.length * 0.6));
    const damaged = await checkCreationImage(upload("heroImage", truncated, "image/jpeg"));
    expect(damaged).not.toBeNull();
  }, 30_000);

  test("a type Verse creation does not take is refused without reading the bytes", async () => {
    const result = await checkCreationImages({ heroImage: [upload("heroImage", Buffer.from("hello"), "text/plain")] });
    expect(result).toMatchObject({ ok: false, slot: "hero", reason: IMAGE_PROBLEM.TYPE });
    expect(result.userMessage).toBe("The hero image is a file type Rora can't use. Use a JPEG, PNG, WebP or GIF.");
  });

  test("a saturated decoder is a busy answer, not the picture's fault", async () => {
    const jpeg = await still(16, 16);
    const busy = await checkCreationImages(
      { heroImage: [upload("heroImage", jpeg, "image/jpeg")] },
      { prepare: async () => { throw Object.assign(new Error("busy"), { code: "image_processing_busy" }); } });
    expect(busy).toEqual({ ok: false, busy: true, slot: "hero" });
  }, 30_000);

  test("sentences never carry internals", () => {
    for (const reason of Object.values(IMAGE_PROBLEM)) {
      const sentence = imageProblemSentence({ label: "The Verse banner", reason, size: 13e6, width: 9000, height: 10, frames: 3 });
      expect(sentence).toMatch(/^The Verse banner /);
      expect(sentence).not.toMatch(/sharp|vips|decoder|worker|limitInput|code|undefined|NaN/i);
    }
  });
});
