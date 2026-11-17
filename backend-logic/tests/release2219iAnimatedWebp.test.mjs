// Release 2.2.19i (owner brief I2): an uploaded ANIMATED GIF is stored and served as animated WebP, lossless, so every
// frame keeps exactly the pixels the GIF decodes to. The decoder keeps today's GIF when the WebP would be larger than
// the upload; still GIFs, GIPHY/Tenor picker GIFs and server-marked files stay GIF. Downstream, a stage declared
// image/gif stored as animated WebP is the same upload, and an animated item stays a GIF in the discovery facet.
import { describe, expect, test } from "vitest";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { prepareUploadBytes, prepareMessageAttachmentBytes } = await import("../shared/uploadBytes.js");
const { admissionClassFor, storedMimeMatches } = await import("../shared/mediaClasses.js");
const { fetchVerifiedProviderGif } = await import("../shared/externalMediaImport.js");
const { IMAGE_MAX_FRAMES } = await import("../shared/imageLimits.js");
const { deriveDiscoveryLoopMediaType } = await import("../verseArch/recipes/discoveryLoopMetadata.js");

async function animatedGif(frames = 12, width = 48, height = 32) {
  const raw = Buffer.alloc(width * height * frames * 3);
  for (let f = 0; f < frames; f++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = ((f * height + y) * width + x) * 3;
    raw[i] = (x * 5 + f * 9) & 255; raw[i + 1] = (y * 7) & 255; raw[i + 2] = (f * 20) & 255;
  }
  return sharp(raw, { raw: { width, height: height * frames, channels: 3, pageHeight: height } })
    .gif({ delay: Array(frames).fill(80), loop: 0 }).toBuffer();
}
const upload = (buffer, extra = {}) => ({ buffer, mimetype: "image/gif", originalname: "clip.gif", size: buffer.length, ...extra });
const pixels = (buffer) => sharp(buffer, { animated: true }).flatten({ background: "#000000" }).removeAlpha().raw().toBuffer();
const isWebp = (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";

describe("release 2.2.19i: animated GIFs are stored as lossless animated WebP", () => {
  test("an uploaded animated GIF becomes animated WebP: same frames, delays and pixels, no larger, still animated", async () => {
    const gif = await animatedGif();
    const out = await prepareUploadBytes(upload(Buffer.from(gif)));
    expect(isWebp(out.buffer)).toBe(true);
    expect(out.mimetype).toBe("image/webp");
    expect(out.originalname).toBe("clip.webp");
    expect(out.buffer.length).toBeLessThanOrEqual(gif.length);
    const meta = await sharp(out.buffer, { animated: true }).metadata();
    expect([meta.format, meta.pages, meta.delay, meta.loop]).toEqual(["webp", 12, Array(12).fill(80), 0]);
    expect((await pixels(out.buffer)).equals(await pixels(gif))).toBe(true);
    expect(admissionClassFor({ mime: out.mimetype, buffer: out.buffer })).toBe("animated_image");
  }, 30_000);

  test("message attachments convert the same way", async () => {
    const out = await prepareMessageAttachmentBytes(upload(await animatedGif()), { surface: "chat" });
    expect([out.mimetype, out.originalname, isWebp(out.buffer)]).toEqual(["image/webp", "clip.webp", true]);
  }, 30_000);

  test("a still GIF stays GIF", async () => {
    const still = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#336699" } }).gif().toBuffer();
    const out = await prepareUploadBytes(upload(still));
    expect([out.mimetype, out.originalname, out.buffer.toString("ascii", 0, 3)]).toEqual(["image/gif", "clip.gif", "GIF"]);
  });

  test("when the WebP would be larger than the upload, today's GIF is kept", async () => {
    // Tiny frames: WebP's per-frame headers outweigh the GIF's, so lossless WebP is the larger file.
    const tiny = await sharp(Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255]), { raw: { width: 1, height: 3, channels: 3, pageHeight: 1 } })
      .gif({ delay: [100, 200, 300], loop: 0 }).toBuffer();
    const webp = await sharp(tiny, { animated: true }).webp({ lossless: true, effort: 0 }).toBuffer();
    expect(webp.length).toBeGreaterThan(tiny.length); // the premise
    const out = await prepareUploadBytes(upload(tiny));
    expect([out.mimetype, out.buffer.toString("ascii", 0, 3)]).toEqual(["image/gif", "GIF"]);
    const meta = await sharp(out.buffer, { animated: true }).metadata();
    expect([meta.pages, meta.delay]).toEqual([3, [100, 200, 300]]);
  });

  test("a GIPHY picker GIF and a server-marked file keep their format", async () => {
    const gif = await animatedGif(6);
    const descriptor = { provider: "giphy", providerId: "fixture1", url: "https://media.giphy.com/media/fixture1/giphy.gif" };
    const picker = await fetchVerifiedProviderGif(descriptor, {
      resolveGif: async () => ({ id: descriptor.providerId, url: descriptor.url }),
      fetchAsset: async () => ({ status: 200, arrayBuffer: async () => gif }),
    });
    const fromPicker = await prepareUploadBytes(picker);
    expect([fromPicker.mimetype, fromPicker.buffer.toString("ascii", 0, 3)]).toEqual(["image/gif", "GIF"]);
    const marked = await prepareUploadBytes(upload(Buffer.from(gif), { roraKeepFormat: true }));
    expect([marked.mimetype, marked.buffer.toString("ascii", 0, 3)]).toEqual(["image/gif", "GIF"]);
  }, 30_000);

  test("a prepared upload is not re-encoded a second time", async () => {
    const file = upload(await animatedGif(4));
    const once = await prepareUploadBytes(file);
    const bytes = once.buffer;
    const twice = await prepareUploadBytes(once);
    expect(twice.buffer).toBe(bytes);
    expect(twice.mimetype).toBe("image/webp");
  }, 30_000);
});

describe("release 2.2.19i: the stored type and the declared type", () => {
  test.each([
    ["image/webp", "image/gif", "animated_image", true],
    ["image/webp", "image/gif", "image", false],
    ["image/webp", "image/png", "animated_image", false],
    ["image/gif", "image/gif", "animated_image", true],
    ["image/png", "image/png", "image", true],
    ["image/jpeg", "image/png", "image", false],
    ["", "", "image", false],
  ])("stored %s for declared %s (%s) matches: %s", (stored, declared, mediaClass, expected) => {
    expect(storedMimeMatches(stored, declared, mediaClass)).toBe(expected);
  });

  test("Main DM and Look Into stages use the same rule as the composer", async () => {
    const fs = await import("node:fs");
    for (const file of ["../roraArch/services/mainMessageAttachments.js", "../roraArch/services/lookIntoMessageAttachments.js", "../shared/composerStagedMedia.js"]) {
      const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).toContain("!storedMimeMatches(row.mime_type, source.type, mediaClass)");
      expect(source).not.toContain("normalizeMime(row.mime_type) !== source.type");
    }
  });
});

describe("release 2.2.19i: an animated upload stays a GIF where Rora labels one", () => {
  test("the discovery facet reads the `animated` mark", () => {
    expect(deriveDiscoveryLoopMediaType({ media: [{ url: "https://api.rora.test/media/v1/o/x.webp", kind: "image", animated: true }] })).toBe("gif");
    expect(deriveDiscoveryLoopMediaType({ media: [{ url: "https://api.rora.test/media/v1/o/x.webp", kind: "image" }] })).toBe("image");
  });

  test("frames: up to 256, the screening worker's limit", () => {
    expect(IMAGE_MAX_FRAMES).toBe(256);
  });
});
