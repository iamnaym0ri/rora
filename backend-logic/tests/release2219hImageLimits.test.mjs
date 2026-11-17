// Release 2.2.19h (owner, 17 Nov: "can i increase it? to 200?" ... "if its above 200 then lets set it"; brief H1):
// the decoder takes GIFs of up to 300 frames. The pixel budget, which counts every frame, stays 32 Mi: measured on
// production, the decoder cannot finish a typical GIF beyond it within its 8 s (docs/reports/release-2219h-2026-11-17.md
// section 3). The client's copy of the limits (Create Verse's picture check) must say exactly what the server refuses.
import { describe, expect, test } from "vitest";
import sharp from "sharp";
import { IMAGE_MAX_FRAMES, IMAGE_MAX_PIXELS, IMAGE_MAX_SIDE } from "../shared/imageLimits.js";
import { LEGACY_UPLOAD_MAX_BYTES } from "../shared/uploadByteLimits.js";
import { prepareUploadBytes } from "../shared/uploadBytes.js";
import { checkCreationImages, IMAGE_PROBLEM, judgeImageFacts } from "../verseArch/translation/creationImages.js";
import { VERSE_IMAGE_LIMITS } from "../../rora-frontend/src/pages/verseAssembly/verseImageCheck.js";

async function gif(frames, width = 8, height = 6) {
  const raw = Buffer.alloc(width * height * frames * 3);
  for (let f = 0; f < frames; f++) raw.fill((f * 7) % 251, f * width * height * 3, (f + 1) * width * height * 3);
  return sharp(raw, { raw: { width, height: height * frames, channels: 3, pageHeight: height } }).gif().toBuffer();
}
const upload = (field, buffer) => ({ fieldname: field, originalname: "b.gif", mimetype: "image/gif", size: buffer.length, buffer });

// Release 2.2.19i: 256 frames (the screening limit) within a 48 Mi budget, now that animated GIFs are stored as WebP.
describe("release 2.2.19h/2.2.19i: GIF frames and the pixel budget", () => {
  test("the server's limits, and the client's copy says the same", () => {
    expect(IMAGE_MAX_FRAMES).toBe(256);
    expect(IMAGE_MAX_PIXELS).toBe(48 * 1024 * 1024);
    expect(IMAGE_MAX_SIDE).toBe(8192);
    expect(VERSE_IMAGE_LIMITS).toEqual({
      maxBytes: LEGACY_UPLOAD_MAX_BYTES, maxSide: IMAGE_MAX_SIDE, maxPixels: IMAGE_MAX_PIXELS, maxFrames: IMAGE_MAX_FRAMES,
    });
  });

  test("a 256-frame GIF goes through the decoder; a 257-frame GIF is refused by name before it", async () => {
    const ok = upload("searchImage", await gif(256));
    const prepared = await prepareUploadBytes({ ...ok, buffer: Buffer.from(ok.buffer) });
    expect((await sharp(prepared.buffer, { animated: true }).metadata()).pages).toBe(256);
    expect(await checkCreationImages({ searchImage: [ok] })).toEqual({ ok: true });

    const over = await checkCreationImages({ searchImage: [upload("searchImage", await gif(257))] });
    expect(over).toMatchObject({ ok: false, slot: "search", reason: IMAGE_PROBLEM.FRAMES });
    expect(over.userMessage).toBe(
      "The Verse banner has 257 frames. Rora takes GIFs with up to 256 frames, so try a shorter GIF or a still image.");
    await expect(prepareUploadBytes(upload("searchImage", await gif(257)))).rejects.toMatchObject({ code: "invalid_media_bytes" });
  }, 60_000);

  test("the pixel budget counts every frame: 256 small frames pass, a banner-sized GIF stops at 165", () => {
    const gifFacts = (w, h, frames) => ({ ok: true, format: "gif", width: w, height: h * frames, pageHeight: h, pages: frames });
    expect(judgeImageFacts(gifFacts(320, 180, 256), { expectedFormat: "gif" })).toBeNull();
    expect(judgeImageFacts(gifFacts(440, 440, 256), { expectedFormat: "gif" })).toBeNull();
    expect(judgeImageFacts(gifFacts(736, 414, 165), { expectedFormat: "gif" })).toBeNull();
    expect(judgeImageFacts(gifFacts(736, 414, 166), { expectedFormat: "gif" })).toMatchObject({ reason: IMAGE_PROBLEM.PIXELS, frames: 166 });
    // a still at the full budget (8,192 x 6,144) is within it; one row more is not
    const still = (h) => ({ ok: true, format: "png", width: 8192, height: h, pages: 1 });
    expect(judgeImageFacts(still(6144), { expectedFormat: "png" })).toBeNull();
    expect(judgeImageFacts(still(6145), { expectedFormat: "png" })).toMatchObject({ reason: IMAGE_PROBLEM.PIXELS });
  });
});
