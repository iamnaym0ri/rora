// CS-1 (PS-SAFE-API-906; pipeline L1 / D2-L5): everything that can carry an
// image is scanned. The REAL admission stage and the REAL isolated parts
// worker, on benign generated files only (solid colour squares). The match
// path is MOCKED: a fake matcher "matches" one marker colour, so no request
// leaves this process and no real or simulated illegal imagery exists anywhere.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/childSafetyCs1Parts.test.mjs
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { SCAN_PLAN, PART_LIMITS, scanPlanFor } = await import("../mediaArch/knownContent/parts/scanPlan.js");
const { extractParts } = await import("../mediaArch/knownContent/parts/extractParts.js");
const { mediaEntry } = await import("../shared/mediaClasses.js");
const { mediaErrorResponse } = await import("../shared/mediaErrors.js");

const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
// Name-aware: only the evidence-store readiness probe answers true; the CS-6 verdict cache knows nothing.
const db = { storage: { getBucket: async () => ({ data: { public: false }, error: null }) },
  rpc: async (name) => ({ data: name === "known_content_evidence_store_ready_v1" ? true : name === "known_content_clearances_v1" ? [] : false, error: null }) };
const log = { warn() {}, error() {}, info() {} };

// The marker colour the fake matcher "matches" (a benign magenta square).
const MARK = { r: 230, g: 20, b: 230 };
const OK1 = { r: 20, g: 160, b: 60 }, OK2 = { r: 30, g: 80, b: 200 }, OK3 = { r: 220, g: 200, b: 40 }, OK4 = { r: 90, g: 90, b: 90 };
async function isMarker(bytes) {
  const { channels } = await sharp(bytes).stats();
  const [r, g, b] = channels.map((c) => c.mean);
  return r > 180 && b > 180 && g < 90;
}

function stage({ answer = "colour", env = ENV, extract } = {}) {
  const calls = [];
  const matches = [];
  const matcher = {
    id: "arachnid_shield", enabled: true,
    match: async (bytes, ctx) => {
      calls.push({ bytes, ...ctx });
      if (answer === "error") return { status: MATCH_STATUS.ERROR, provider: "arachnid_shield", reason: "http_503", matchRef: null };
      if (answer === "colour" && ctx.mediaClass === "image" && await isMarker(bytes)) return { status: MATCH_STATUS.MATCH, provider: "arachnid_shield", matchRef: { classification: "fixture-mock" } };
      return { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null };
    },
  };
  const s = createKnownContentStage({
    env, db, log, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
    handleMatch: async (args) => { matches.push(args); },
    health: createKnownContentHealth({ env, send: async () => ({ sent: true }) }),
    ...(extract ? { extractParts: extract } : {}),
  });
  return { stage: s, calls, matches };
}
const refused = (code) => (e) => e.code === code && e.status === 400 && e.knownContent === "refused";
const isHeld = (e) => e.code === "media_upload_transient" && e.status === 503 && e.knownContent === "held";
const isBlocked = (e) => e.code === "invalid_media_bytes" && e.status === 400 && e.knownContent === "blocked";

describe("the explicit scannable type list", () => {
  test("every type the media-class table admits has a scan plan, and nothing else does", () => {
    for (const mime of Object.keys(SCAN_PLAN)) expect(mediaEntry(mime), mime).toBeTruthy();
    for (const mime of ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm", "audio/mpeg", "audio/wav", "audio/ogg",
      "application/pdf", "text/plain", "text/markdown", "text/csv", "application/json"]) expect(scanPlanFor(mime), mime).toBeTruthy();
  });

  test("archives, office documents and anything off the list are refused before any scan", async () => {
    const { stage: s, calls } = stage();
    for (const mime of ["application/zip", "application/x-7z-compressed", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel", "application/epub+zip", "image/svg+xml", "image/heic", "image/tiff", "application/octet-stream", ""]) {
      await expect(s.admit({ bytes: Buffer.from("[sweep-test]"), mime, mediaClass: "image", uploaderUserId: 7 })).rejects.toSatisfy(refused("unsupported_media_type"));
    }
    expect(calls).toHaveLength(0);
  });

  test("text carries no picture: plain text passes unsent; a data: image URI is refused", async () => {
    const { stage: s, calls } = stage();
    expect(await s.admit({ bytes: Buffer.from("[sweep-test] plain notes"), mime: "text/markdown", mediaClass: "text", uploaderUserId: 7 })).toEqual({ scanned: false, reason: "no_image_content" });
    await expect(s.admit({ bytes: Buffer.from("[sweep-test] ![x](data:image/png;base64,iVBORw0KGgo=)"), mime: "text/markdown", mediaClass: "text", uploaderUserId: 7 }))
      .rejects.toSatisfy(refused("unsupported_media_type"));
    await expect(s.admit({ bytes: Buffer.from('{"a":"DATA : Image/jpeg;base64,/9j/"}'), mime: "application/json", mediaClass: "text", uploaderUserId: 7 }))
      .rejects.toSatisfy(refused("unsupported_media_type"));
    expect(calls).toHaveLength(0);
  });
});

const { imageStreams, decodeImageStream } = await import("../mediaArch/knownContent/parts/pdfImageStreams.mjs");
describe("review R1 (iMac #1500): indirect values in an image dictionary never hide an embedded image", () => {
  const reviewer = (name) => readFileSync(new URL(`./fixtures/cs1-r1/${name}.pdf`, import.meta.url));

  test("the reviewer's three PDFs (direct, indirect /Subtype unused, indirect drawn): each inventories its one JPEG, decodable", () => {
    for (const name of ["direct-unused", "indirect-unused", "indirect-drawn"]) {
      const streams = imageStreams(reviewer(name));
      expect(streams, name).toHaveLength(1);
      expect(decodeImageStream(streams[0], { maxPixels: 1e7, maxBytes: 1e7 })?.encoded?.subarray(0, 2), name).toEqual(Buffer.from([0xff, 0xd8]));
    }
  });

  test("a mocked match on an unused image whose /Subtype (and Width, Height, Filter) are references sends the WHOLE ORIGINAL PDF through match handling", async () => {
    for (const keys of [["Subtype"], ["Subtype", "Width", "Height", "Filter"]]) {
      const bytes = await files.pdf({ drawn: OK1, unusedIndirect: { rgb: MARK, keys } });
      const { stage: s, matches } = stage();
      await expect(s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(isBlocked);
      expect(matches, keys.join(",")).toHaveLength(1);
      expect(matches[0].bytes.equals(bytes)).toBe(true);
      expect(matches[0].context.part.kind).toBe("pdf_stream");
    }
    const exact = reviewer("indirect-unused");
    expect(imageStreams(exact)).toHaveLength(1);
  });

  test("clean: the unused indirect image is a part of its own (the page plus the swept stream), so it reaches L2", async () => {
    const bytes = await files.pdf({ unusedIndirect: { rgb: OK2, keys: ["Subtype", "Width", "Height", "Filter"] } });
    const { stage: s, calls, matches } = stage();
    const out = await s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 });
    expect(out).toMatchObject({ scanned: true, parts: 2 });
    expect(calls.map((c) => c.part?.kind ?? c.mediaClass)).toHaveLength(2);
    expect(matches).toHaveLength(0);
  });

  test("a /Subtype reference that can't be followed (a missing object) refuses the whole PDF: nothing is sent", async () => {
    const bytes = await files.pdf({ drawn: OK1, unusedIndirect: { rgb: OK2, missing: true } });
    expect(imageStreams(bytes).filter((x) => x.unresolved)).toHaveLength(1);
    const { stage: s, calls, matches } = stage();
    await expect(s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(refused("unsupported_media_type"));
    expect([calls.length, matches.length]).toEqual([0, 0]);
  });
});

describe("PDF: every embedded image and every page", () => {
  test("drawn, Flate-predicted, in a form, in an annotation and never drawn: each image and the rendered page reach the matcher as plain JPEGs (never the PDF)", async () => {
    const bytes = await files.pdf({ drawn: OK1, flate: OK2, inForm: OK3, annot: OK4, unused: { r: 200, g: 100, b: 20 } });
    const { stage: s, calls, matches } = stage();
    const out = await s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 });
    expect(out).toMatchObject({ scanned: true, parts: 6 });
    expect(calls.map((c) => [c.mime, c.mediaClass])).toEqual(Array(6).fill(["image/jpeg", "image"]));
    expect(calls.every((c) => !c.bytes.equals(bytes) && c.bytes[0] === 0xff && c.bytes[1] === 0xd8)).toBe(true);
    expect(matches).toHaveLength(0);
  });

  test("a match on ANY part — drawn, nested in a form, in an annotation, never drawn, or only visible on the rendered page — sends the WHOLE ORIGINAL PDF through match handling, then the generic refusal", async () => {
    for (const placement of ["drawn", "inForm", "annot", "unused", "flate"]) {
      const bytes = await files.pdf({ drawn: OK1, [placement]: MARK });
      const { stage: s, matches } = stage();
      await expect(s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7, context: { folder: "verse/1/resources" } })).rejects.toSatisfy(isBlocked);
      expect(matches, placement).toHaveLength(1);
      expect(matches[0].bytes.equals(bytes), "the sealed bytes are the original PDF").toBe(true);
      expect(matches[0]).toMatchObject({ mime: "application/pdf", uploaderUserId: 7, context: { folder: "verse/1/resources", part: { kind: expect.stringMatching(/^pdf_(image|page|stream)$/) } } });
    }
  });

  test("any part the matcher can't answer holds the whole upload (fail closed)", async () => {
    const { stage: s, matches } = stage({ answer: "error" });
    await expect(s.admit({ bytes: await files.pdf({ drawn: OK1 }), mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(isHeld);
    expect(matches).toHaveLength(0);
  });

  test("over a limit (31 pages), an embedded file, an image that can't be decoded, or a file PDFium can't open: refused, nothing sent", async () => {
    const cases = [
      [await files.pdf({ pages: 31 }), "file_too_large_to_check"],
      [await files.pdf({ drawn: OK1, embedded: true }), "unsupported_media_type"],
      [await files.pdf({ drawn: OK1, unusedJpx: true }), "unsupported_media_type"],
      [Buffer.from("%PDF-1.7\n[sweep-test] not a document\n%%EOF"), "invalid_media_bytes"],
    ];
    for (const [bytes, code] of cases) {
      const { stage: s, calls, matches } = stage();
      await expect(s.admit({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(refused(code));
      expect([calls.length, matches.length], code).toEqual([0, 0]);
    }
    const tooLarge = mediaErrorResponse((await stage().stage.admit({ bytes: await files.pdf({ pages: 31 }), mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 }).catch((e) => e)));
    expect(tooLarge).toMatchObject({ status: 400, body: { code: "file_too_large_to_check", message: "This file is too large to check." } });
  });
});

describe("audio artwork and video cover art", () => {
  test("MP3, WAV and OGG artwork is scanned; a marked picture sends the whole ORIGINAL audio through match handling; audio without artwork sends nothing", async () => {
    for (const [make, mime] of [[files.mp3WithArtwork, "audio/mpeg"], [files.wavWithArtwork, "audio/wav"], [files.oggWithArtwork, "audio/ogg"]]) {
      const clean = await make(OK2);
      let t = stage();
      expect(await t.stage.admit({ bytes: clean, mime, mediaClass: "audio", uploaderUserId: 7 }), mime).toMatchObject({ scanned: true, parts: 1 });
      expect(t.calls.map((c) => c.mime)).toEqual(["image/jpeg"]);
      const marked = await make(MARK);
      t = stage();
      await expect(t.stage.admit({ bytes: marked, mime, mediaClass: "audio", uploaderUserId: 7 })).rejects.toSatisfy(isBlocked);
      expect(t.matches[0].bytes.equals(marked)).toBe(true);
      expect(t.matches[0]).toMatchObject({ mime, context: { part: { kind: "audio_artwork", index: 0 } } });
    }
    const t = stage();
    expect(await t.stage.admit({ bytes: await files.mp3Plain(), mime: "audio/mpeg", mediaClass: "audio", uploaderUserId: 7 })).toMatchObject({ scanned: true, parts: 0 });
    expect(t.calls).toHaveLength(0);
    await expect(stage().stage.admit({ bytes: await files.mp3WithArtwork(OK1, { geob: true }), mime: "audio/mpeg", mediaClass: "audio", uploaderUserId: 7 }))
      .rejects.toSatisfy(refused("unsupported_media_type"));
  });

  test("video: the file AND its cover pictures (MP4 covr, WebM image attachment); a marked cover sends the whole ORIGINAL video through match handling", async () => {
    for (const [make, mime] of [[files.mp4WithCover, "video/mp4"], [() => files.webmWithAttachment({ rgb: OK3 }), "video/webm"]]) {
      const t = stage();
      expect(await t.stage.admit({ bytes: await make(OK3), mime, mediaClass: "video", uploaderUserId: 7 })).toMatchObject({ scanned: true, parts: 1 });
      expect(t.calls.map((c) => [c.mime, c.mediaClass])).toEqual([[mime, "video"], ["image/jpeg", "image"]]);
    }
    const marked = await files.mp4WithCover(MARK);
    const t = stage();
    await expect(t.stage.admit({ bytes: marked, mime: "video/mp4", mediaClass: "video", uploaderUserId: 7 })).rejects.toSatisfy(isBlocked);
    expect(t.matches[0].bytes.equals(marked)).toBe(true);
    expect(t.matches[0].context.part).toEqual({ kind: "video_cover", index: 0 });
  });

  test("artwork outside covr (a QuickTime mdta artwork item, an image typed as binary) is found by the box walk, not by a metadata library", async () => {
    const jpeg = await files.square(MARK);
    const item = files.isoBox("\u0000\u0000\u0000\u0001", files.isoBox("data", Buffer.from([0, 0, 0, 0, 0, 0, 0, 0]), jpeg)); // key 1, binary-typed
    const ilst = files.isoBox("ilst", item);
    const meta = files.isoBox("meta", files.isoBox("hdlr", Buffer.alloc(8), Buffer.from("mdta", "latin1"), Buffer.alloc(12)), files.isoBox("keys", Buffer.alloc(8)), ilst);
    const bytes = Buffer.concat([files.isoBox("ftyp", Buffer.from("qt  ", "latin1"), Buffer.alloc(4)), files.isoBox("moov", files.isoBox("mvhd", Buffer.alloc(100)), meta), files.isoBox("mdat", Buffer.alloc(8))]);
    const t = stage();
    await expect(t.stage.admit({ bytes, mime: "video/quicktime", mediaClass: "video", uploaderUserId: 7 })).rejects.toSatisfy(isBlocked);
    expect(t.matches[0].bytes.equals(bytes)).toBe(true);
  });

  test("still images stored elsewhere in a container (a QuickTime thumbnail, ISO item images) and non-image WebM attachments are refused", async () => {
    for (const [bytes, mime] of [
      [await files.mp4WithCover(OK1, { extraBox: files.isoBox("thmb", Buffer.alloc(16)) }), "video/mp4"],
      [await files.mp4WithCover(OK1, { extraBox: files.isoBox("iloc", Buffer.alloc(16)) }), "video/mp4"],
      [await files.webmWithAttachment({ mediaType: "font/ttf", data: Buffer.from("[sweep-test] font") }), "video/webm"],
      [await files.webmWithAttachment({ mediaType: "application/octet-stream", data: await files.square(OK1) }), "video/webm"],
    ]) {
      const t = stage();
      await expect(t.stage.admit({ bytes, mime, mediaClass: "video", uploaderUserId: 7 })).rejects.toSatisfy(refused("unsupported_media_type"));
      expect(t.calls).toHaveLength(0);
    }
  });
});

describe("the isolated worker and its limits", () => {
  test("readiness is checked before any extraction: not ready holds and no worker starts", async () => {
    let started = 0;
    const t = stage({ env: { RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" }, extract: async () => { started += 1; return { outcome: "parts", parts: [] }; } });
    await expect(t.stage.admit({ bytes: await files.pdf({ drawn: OK1 }), mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(isHeld);
    expect(started).toBe(0);
  });

  test("the worker is a separate Node process with only PATH and LANG in its environment, reading the file on stdin", async () => {
    const seen = [];
    const { spawn } = await import("node:child_process");
    const out = await extractParts({ bytes: await files.pdf({ drawn: OK1 }), kind: "pdf", mime: "application/pdf",
      spawnImpl: (cmd, args, opts) => { seen.push({ cmd, args, env: Object.keys(opts.env).sort() }); return spawn(cmd, args, opts); } });
    expect(out.outcome).toBe("parts");
    expect(seen).toHaveLength(1);
    expect(seen[0].cmd).toBe(process.execPath);
    expect(seen[0].args[1]).toMatch(/partsWorker\.mjs$/);
    expect(seen[0].env).toEqual(["LANG", "PATH"]);
  });

  test("time, memory and output limits kill the worker and answer too_large_to_check; a worker that can't start holds", async () => {
    const pdf = await files.pdf({ drawn: OK1, pages: 3 });
    expect((await extractParts({ bytes: pdf, kind: "pdf", mime: "application/pdf", limits: { ...PART_LIMITS.pdf, timeMs: 1 } })).outcome).toBe("too_large_to_check");
    expect((await extractParts({ bytes: pdf, kind: "pdf", mime: "application/pdf", rss: async () => 4 * 1024 ** 3 })).outcome).toBe("too_large_to_check");
    expect((await extractParts({ bytes: pdf, kind: "pdf", mime: "application/pdf", limits: { ...PART_LIMITS.pdf, maxOutputBytes: 1000 } })).outcome).toBe("too_large_to_check");
    expect((await extractParts({ bytes: Buffer.alloc(PART_LIMITS.pdf.maxInputBytes + 1), kind: "pdf", mime: "application/pdf" })).outcome).toBe("too_large_to_check");
    expect((await extractParts({ bytes: pdf, kind: "pdf", mime: "application/pdf", spawnImpl: () => { throw Object.assign(new Error("EAGAIN"), { code: "EAGAIN" }); } })).outcome).toBe("unavailable");
    const t = stage({ extract: async () => ({ outcome: "unavailable" }) });
    await expect(t.stage.admit({ bytes: pdf, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(isHeld);
  }, 60_000);

  test("one worker at a time, four waiting: a fifth concurrent file holds instead of queueing without bound", async () => {
    const pdf = await files.pdf({ drawn: OK1 });
    const results = await Promise.all(Array.from({ length: 6 }, () => extractParts({ bytes: pdf, kind: "pdf", mime: "application/pdf" })));
    expect(results.filter((r) => r.outcome === "parts")).toHaveLength(5);
    expect(results.filter((r) => r.outcome === "unavailable")).toHaveLength(1);
  }, 60_000);
});

describe("the paths that reach the stage", () => {
  test("L1 before storage: a PDF whose part matches makes NO storage or registry call", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    const t = stage();
    __setKnownContentStageForTests(t.stage);
    try {
      const touched = [];
      const client = { storage: { getBucket: async () => { touched.push("getBucket"); return { data: { public: false } }; }, from: () => ({ upload: async () => { touched.push("upload"); return { error: null }; } }) },
        rpc: async (name) => { touched.push(name); return { data: null, error: null }; } };
      const bytes = await files.pdf({ drawn: OK1, unused: MARK });
      await expect(stageMediaUpload({ file: { buffer: bytes, originalname: "notes.pdf", mimetype: "application/pdf" }, bucket: "verse-resources-private", folder: "verse/1/resources", ownerId: 7, authority: "resource" }, client))
        .rejects.toSatisfy(isBlocked);
      expect(touched).toEqual([]);
      expect(t.matches[0].bytes.equals(bytes)).toBe(true);
    } finally {
      __setKnownContentStageForTests(null);
    }
  });

  test("Channel Hub and Verse resources answer the CS-1 refusals as typed 400s (not a retryable 503 or a 502)", () => {
    const hub = readFileSync(new URL("../verseArch/channelHub/attachments/attachmentService.js", import.meta.url), "utf8");
    expect(hub).toMatch(/error\?\.knownContent === "refused"\) throw new ChannelHubAttachmentError\(error\.code, error\.status \|\| 400, error\.message\)/);
    const resources = readFileSync(new URL("../verseArch/resources/verseResourceService.js", import.meta.url), "utf8");
    expect(resources).toMatch(/err\?\.knownContent === "refused" && Number\(err\.status\) === 400\) return fail\(err\.code, err\.message, 400\)/);
  });
});
