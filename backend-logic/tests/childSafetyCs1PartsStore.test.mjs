// CS-1 chunk 2b (PS-SAFE-API-906, P0; pipeline L2 / D2-L1): the API half. The part images pipeline L1
// cleared are stored as transient owned stages and registered (migration PLATFORM_SWEEP 15), on the
// staged-upload path (posts, DMs, Look Into, Verse resources) and on Channel Hub; slot admissions
// (Verse resources) expand them through the database. Benign generated files only; the matcher is a fake.
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { storeScanParts, scanPartRequestKey, scanPartObjectKey, SCAN_PART_SCANNER } = await import("../mediaArch/knownContent/parts/scanPartStore.js");
const { buildMediaAdmission, coveredByScanParts } = await import("../shared/mediaAdmission.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };

function realStage() {
  const matcher = { id: "arachnid_shield", enabled: true, match: async () => ({ status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null }) };
  return createKnownContentStage({
    env: ENV, log: quiet,
    db: { storage: { getBucket: async () => ({ data: { public: false }, error: null }) },
      rpc: async (name) => ({ data: name === "known_content_evidence_store_ready_v1" ? true : name === "known_content_clearances_v1" ? [] : false, error: null }) },
    registry: { enabled: [matcher], all: [matcher], describe: () => [] },
    handleMatch: async () => {},
    health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }),
  });
}

/** An in-memory Supabase client: the stage RPCs, storage and the registration, all recorded. */
function fakeClient({ failUpload = null, failReserve = null, failRegister = false, priorBytes = null } = {}) {
  const calls = [];
  const stages = new Map();
  const objects = new Map();
  let n = 0;
  const client = {
    calls, stages, objects,
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === "reserve_media_upload_v1") {
        if (failReserve && failReserve(args)) return { data: null, error: { code: "P0001", message: "media_upload_invalid" } };
        const existing = [...stages.values()].find((s) => s.request_key === args.p_request_key);
        if (existing) return { data: existing, error: null };
        const row = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, request_key: args.p_request_key, object_key: args.p_key,
          bucket: args.p_bucket, status: "reserved", sha256: args.p_sha256, intended_use: args.p_intent, intended_audience: args.p_audience, authority: args.p_authority };
        stages.set(row.id, row);
        return { data: row, error: null };
      }
      if (name === "finish_media_upload_v1") {
        const s = stages.get(args.p_id);
        if (!s || s.sha256 !== args.p_sha256 || !objects.has(s.object_key)) return { data: null, error: { message: "media_upload_bytes_missing" } };
        s.status = "stored";
        return { data: null, error: null };
      }
      if (name === "register_media_scan_parts_v1") return failRegister ? { data: null, error: { code: "22023", message: "media_scan_part_unknown" } } : { data: { registered: args.p_parts.length }, error: null };
      return { data: null, error: null };
    },
    storage: {
      getBucket: async () => ({ data: { public: false }, error: null }),
      from: (bucket) => ({
        async upload(key, bytes) {
          calls.push(["upload", { bucket, key }]);
          if (failUpload && failUpload(key)) { if (priorBytes) objects.set(key, priorBytes); return { error: { message: "network" } }; }
          objects.set(key, Buffer.from(bytes));
          return { error: null };
        },
        async download(key) {
          const b = objects.get(key);
          return b ? { data: { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }, error: null } : { data: null, error: { message: "missing" } };
        },
      }),
    },
  };
  return client;
}
const PARENT = { ownerId: 7, bucket: "verse-resources-private", parentKey: "verse/1/resources/doc.pdf", parentSha256: "a".repeat(64), parentClass: "pdf" };
const jpeg = (rgb) => files.square(rgb, 48);
const part = async (rgb, kind, index) => ({ bytes: await jpeg(rgb), mime: "image/jpeg", kind, index });

describe("storeScanParts: stored as transient owned stages, then registered", () => {
  test("each part: an owned, owner-only image/jpeg stage for this parent, uploaded and finished; the set registered in order", async () => {
    const client = fakeClient();
    const parts = [await part({ r: 10, g: 200, b: 30 }, "pdf_page", 0), await part({ r: 30, g: 30, b: 200 }, "pdf_image", 0), await part({ r: 200, g: 200, b: 30 }, "pdf_image", 1)];
    const out = await storeScanParts({ client, ...PARENT, parts, log: quiet });
    expect(out).toEqual({ registered: 3 });
    const reserves = client.calls.filter(([n]) => n === "reserve_media_upload_v1").map(([, a]) => a);
    expect(reserves).toHaveLength(3);
    for (const [i, r] of reserves.entries()) {
      expect(r).toMatchObject({ p_owner: 7, p_bucket: PARENT.bucket, p_authority: "owned", p_audience: "owner", p_mime: "image/jpeg", p_intent: `scan_part:${PARENT.parentSha256}`, p_sha256: sha(parts[i].bytes) });
      expect(r.p_key).toMatch(/^scan-parts\/7\/a{16}\/[0-9a-f]{16}\/\d+-[0-9a-f]{16}\.jpg$/);
    }
    const register = client.calls.find(([n]) => n === "register_media_scan_parts_v1")[1];
    expect(register).toMatchObject({ p_owner: 7, p_parent_bucket: PARENT.bucket, p_parent_key: PARENT.parentKey, p_parent_sha256: PARENT.parentSha256, p_parent_class: "pdf", p_scanner: SCAN_PART_SCANNER });
    expect(register.p_parts.map((p) => p.kind)).toEqual(["pdf_page", "pdf_image", "pdf_image"]);
    expect(register.p_parts.map((p) => p.sha256)).toEqual(parts.map((p) => sha(p.bytes)));
    expect(new Set(register.p_parts.map((p) => p.stageId)).size).toBe(3);
    expect([...client.stages.values()].every((s) => s.status === "stored")).toBe(true);
  });

  test("a retry reuses the same stages (request key from the parent and the part's own digest) and registers again", async () => {
    const client = fakeClient();
    const parts = [await part({ r: 10, g: 200, b: 30 }, "pdf_page", 0)];
    await storeScanParts({ client, ...PARENT, parts, log: quiet });
    await storeScanParts({ client, ...PARENT, parts, log: quiet });
    expect(client.stages.size).toBe(1);
    expect(client.calls.filter(([n]) => n === "upload")).toHaveLength(1);
    expect(client.calls.filter(([n]) => n === "register_media_scan_parts_v1")).toHaveLength(2);
    expect(scanPartRequestKey({ ...PARENT, index: 0, digest: sha(parts[0].bytes) })).toMatch(/^[0-9a-f]{64}$/);
  });

  test("never fails the upload: a reservation, upload, finish or registration failure registers nothing and returns store_failed", async () => {
    const parts = [await part({ r: 10, g: 200, b: 30 }, "pdf_page", 0), await part({ r: 30, g: 30, b: 200 }, "pdf_image", 0)];
    const warned = [];
    const log = { warn: (fields) => warned.push(fields) };
    for (const client of [fakeClient({ failReserve: (a) => a.p_key.includes("/1-") }), fakeClient({ failUpload: () => true }), fakeClient({ failRegister: true })]) {
      await expect(storeScanParts({ client, ...PARENT, parts, log })).resolves.toEqual({ registered: 0, reason: "store_failed" });
      if (!client.calls.some(([n, a]) => n === "register_media_scan_parts_v1" && a)) expect(client.calls.some(([n]) => n === "register_media_scan_parts_v1")).toBe(false);
    }
    const text = JSON.stringify(warned);
    expect(text).not.toContain(PARENT.parentKey); expect(text).not.toContain(PARENT.parentSha256); expect(text).not.toContain(PARENT.bucket);
    expect(warned.map((w) => w.code)).toEqual(["scan_part_reserve_failed", "scan_part_upload_failed", "scan_part_register_failed"]);
  });

  test("a lost upload response is accepted only when the stored object holds exactly these bytes", async () => {
    const p = await part({ r: 10, g: 200, b: 30 }, "pdf_page", 0);
    await expect(storeScanParts({ client: fakeClient({ failUpload: () => true, priorBytes: p.bytes }), ...PARENT, parts: [p], log: quiet })).resolves.toEqual({ registered: 1 });
    await expect(storeScanParts({ client: fakeClient({ failUpload: () => true, priorBytes: Buffer.from("other") }), ...PARENT, parts: [p], log: quiet })).resolves.toEqual({ registered: 0, reason: "store_failed" });
  });

  test("only PDF, audio and video parents with cleared jpeg parts; anything else stores nothing", async () => {
    const client = fakeClient();
    const p = await part({ r: 10, g: 200, b: 30 }, "pdf_page", 0);
    expect(await storeScanParts({ client, ...PARENT, parentClass: "image", parts: [p], log: quiet })).toEqual({ registered: 0, reason: "no_parts" });
    expect(await storeScanParts({ client, ...PARENT, parts: [], log: quiet })).toEqual({ registered: 0, reason: "no_parts" });
    expect(await storeScanParts({ client, ...PARENT, parentSha256: "nope", parts: [p], log: quiet })).toEqual({ registered: 0, reason: "invalid_parent" });
    expect(await storeScanParts({ client, ...PARENT, parts: [{ ...p, mime: "image/png" }], log: quiet })).toEqual({ registered: 0, reason: "store_failed" });
    expect(await storeScanParts({ client, ...PARENT, parts: [{ ...p, kind: "page" }], log: quiet })).toEqual({ registered: 0, reason: "store_failed" });
    expect(client.calls.filter(([n]) => n === "register_media_scan_parts_v1")).toHaveLength(0);
  });
});

describe("the upload paths store the cleared parts", () => {
  test("stageMediaUpload: a benign PDF Resource clears L1 (real stage and parts worker), then its parts are stored and registered against the stored parent", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    __setKnownContentStageForTests(realStage());
    try {
      const client = fakeClient();
      const bytes = await files.pdf({ drawn: { r: 20, g: 160, b: 60 }, pages: 2 });
      const out = await stageMediaUpload({ file: { buffer: bytes, originalname: "notes.pdf", mimetype: "application/pdf" }, bucket: "verse-resources-private", folder: "verse/1/resources", ownerId: 7, authority: "resource", audience: "private" }, client);
      expect(out).toMatchObject({ bucket: "verse-resources-private", sha256: sha(bytes), mediaClass: "pdf" });
      const names = client.calls.map(([n]) => n);
      const parentFinish = names.indexOf("finish_media_upload_v1");
      const register = client.calls.find(([n]) => n === "register_media_scan_parts_v1")[1];
      expect(names.indexOf("register_media_scan_parts_v1")).toBeGreaterThan(parentFinish);
      expect(register).toMatchObject({ p_owner: 7, p_parent_bucket: "verse-resources-private", p_parent_key: out.objectKey, p_parent_sha256: sha(bytes), p_parent_class: "pdf" });
      const kinds = register.p_parts.map((p) => p.kind);
      expect(kinds.filter((k) => k === "pdf_page")).toHaveLength(2);
      expect(kinds).toContain("pdf_image");
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);

  test("review R1: an unused image whose /Subtype is a reference clears L1 and is stored as a part, so it reaches L2", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    __setKnownContentStageForTests(realStage());
    try {
      const client = fakeClient();
      const bytes = await files.pdf({ unusedIndirect: { rgb: { r: 30, g: 80, b: 200 }, keys: ["Subtype"] } });
      await stageMediaUpload({ file: { buffer: bytes, originalname: "notes.pdf", mimetype: "application/pdf" }, bucket: "verse-resources-private", folder: "verse/1/resources", ownerId: 7, authority: "resource", audience: "private" }, client);
      const register = client.calls.find(([n]) => n === "register_media_scan_parts_v1")[1];
      expect(register.p_parts.map((p) => p.kind).sort()).toEqual(["pdf_page", "pdf_stream"]);
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);

  test("stageMediaUpload: when the parts can't be stored, the upload still succeeds (the file then waits for a person)", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    __setKnownContentStageForTests(realStage());
    try {
      const client = fakeClient({ failUpload: (key) => key.startsWith("scan-parts/") });
      const bytes = await files.pdf({ drawn: { r: 20, g: 160, b: 60 } });
      const out = await stageMediaUpload({ file: { buffer: bytes, originalname: "notes.pdf", mimetype: "application/pdf" }, bucket: "verse-resources-private", folder: "verse/1/resources", ownerId: 7, authority: "resource", audience: "private" }, client);
      expect(out.sha256).toBe(sha(bytes));
      expect(client.calls.some(([n]) => n === "register_media_scan_parts_v1")).toBe(false);
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);

  test("stageMediaUpload: an image stores no parts; a video with a cover registers its cover", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    __setKnownContentStageForTests(realStage());
    try {
      const image = fakeClient();
      await stageMediaUpload({ file: { buffer: await files.square({ r: 1, g: 2, b: 3 }), originalname: "a.jpg", mimetype: "image/jpeg" }, bucket: "main-private", folder: "main/messages", ownerId: 7 }, image);
      expect(image.calls.filter(([n]) => n === "reserve_media_upload_v1")).toHaveLength(1);
      const video = fakeClient();
      const mp4 = await files.mp4WithCover();
      const out = await stageMediaUpload({ file: { buffer: mp4, originalname: "clip.mp4", mimetype: "video/mp4" }, bucket: "main-private", folder: "main/messages", ownerId: 7 }, video);
      const register = video.calls.find(([n]) => n === "register_media_scan_parts_v1")?.[1];
      expect(register).toMatchObject({ p_parent_key: out.objectKey, p_parent_class: "video" });
      expect(register.p_parts.map((p) => p.kind)).toEqual(["video_cover"]);
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);

  test("Channel Hub: after the stored bytes are verified, the parts are registered against the Channel Hub stage (class pdf from MIME); a part-store failure never fails the attachment", async () => {
    process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET = "rora-channel-private";
    const { createChannelHubAttachmentService } = await import("../verseArch/channelHub/attachments/attachmentService.js");
    __setKnownContentStageForTests(realStage());
    try {
      const bytes = await files.pdf({ drawn: { r: 20, g: 160, b: 60 } });
      for (const failing of [false, true]) {
        const stored = [], order = [];
        let allocated = null;
        const service = createChannelHubAttachmentService({
          resolveAuthority: async () => ({ channel: { id: 9, room_id: 7, verse_id: 41, status: "active", recipe_instance_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }, senderSubaccount: { id: 88, user_id: 5 } }),
          getActiveRecipeInstance: async () => ({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", recipe_key: "channel_hub", status: "active" }),
          model: {
            async allocateStage(args) { allocated = { ...args, stageId: args.stageId, status: "initiated", expiresAt: "2026-11-01T00:00:00.000Z", replayed: false }; return allocated; },
            async markUploaded() { order.push("uploaded"); return { ...allocated, status: "uploaded" }; },
            async markVerified() { order.push("verified"); allocated = { ...allocated, status: "verified" }; return allocated; },
            async recordFailure() { return allocated; },
          },
          storage: { async upload(a) { stored.push(a.bytes); }, async download() { return stored[0]; }, async remove() {} },
          scanParts: async (args) => { order.push(["scanParts", args]); if (failing) throw new Error("boom"); return { registered: args.parts.length }; },
        });
        const result = await service.stage({ actorUserId: 5, pathVerseId: 41, request: { version: 1, actionKey: "11111111-1111-4111-8111-111111111111", roomId: 7, channelId: 9, ordinal: 0 },
          file: { buffer: bytes, size: bytes.length, mimetype: "application/pdf", originalname: "notes.pdf" } });
        expect(result.attachment).toBeTruthy();
        const call = order.find((o) => Array.isArray(o) && o[0] === "scanParts")[1];
        expect(order.indexOf("verified")).toBeLessThan(order.findIndex((o) => Array.isArray(o)));
        expect(call).toMatchObject({ ownerId: 5, bucket: "rora-channel-private", parentKey: allocated.objectKey, parentSha256: sha(bytes), parentClass: "pdf" });
        expect(call.parts.map((p) => p.kind)).toContain("pdf_page");
      }
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);
});

describe("slot admissions (Verse resources) expand the parts through the database", () => {
  const parent = { objectId: null, bucket: "verse-resources-private", objectKey: "verse/1/resources/doc.pdf", sha256: "a".repeat(64), mime: "application/pdf", class: "pdf", bytes: 4000 };
  const partObj = (i) => ({ partBucket: "verse-resources-private", partKey: `scan-parts/7/x/${i}.jpg`, sha256: String(i).repeat(64).slice(0, 64), mime: "image/jpeg", class: "image", bytes: 900, partOf: parent.sha256, partKind: i ? "pdf_image" : "pdf_page", partOrdinal: i });

  test("buildMediaAdmission: a covered PDF needs suitability.image and no human hold; parts keep their own location and never get an objectKey", () => {
    const a = buildMediaAdmission({ objects: [{ ...parent, coveredByParts: 2 }, partObj(1), partObj(2)] });
    expect(a.hold).toBeNull();
    expect(a.requiredCapabilities).toEqual(["suitability.image"]);
    expect(a.unsupportedClasses).toEqual([]);
    expect(a.objects[1]).toMatchObject({ partBucket: "verse-resources-private", partKey: "scan-parts/7/x/1.jpg", partOf: parent.sha256, partOrdinal: 1 });
    expect(a.objects[1].objectKey).toBeUndefined();
    expect(a.objects[0].coveredByParts).toBe(2);
  });

  test("buildMediaAdmission fails closed: a missing part, a part without its location or no mark keeps the human hold", () => {
    for (const objects of [[{ ...parent, coveredByParts: 2 }, partObj(1)], [{ ...parent, coveredByParts: 2 }, partObj(1), { ...partObj(2), partKey: null }], [parent, partObj(1)]]) {
      const a = buildMediaAdmission({ objects });
      expect(a.hold).toEqual({ stage: "human", reason: "unsupported_media_class" });
    }
    expect(coveredByScanParts({ ...parent, coveredByParts: 1 }, [partObj(1)].map((p) => ({ ...p, class: "pdf" })))).toBe(false);
  });

  test("admitResourceMedia: expands through media_safety_expand_parts_v1, writes a checking admission with the parts, and stamps the Resource location on the Resource only", async () => {
    const { admitResourceMedia } = await import("../verseArch/resources/resourceMediaAdmission.js");
    const bytes = Buffer.from("%PDF-1.4\n...\n%%EOF");
    const digest = sha(bytes);
    const expandedParts = [1, 2].map((i) => ({ ...partObj(i), partOf: digest }));
    for (const [answer, expected] of [["expanded", "checking"], ["error", "awaiting_review"]]) {
      const inserted = [];
      const rpcs = [];
      const db = {
        rpc: async (name, args) => {
          rpcs.push([name, args]);
          if (answer === "error") return { data: null, error: { code: "PGRST202" } };
          return { data: [{ ...args.p_objects[0], coveredByParts: 2 }, ...expandedParts], error: null };
        },
        from: () => ({ insert: (row) => { inserted.push(row); return { select: () => ({ single: async () => ({ data: { ...row, id: "adm-1", admitted_at: "2026-10-30T00:00:00Z" }, error: null }) }) }; } }),
      };
      await admitResourceMedia({ resourceId: "11111111-1111-4111-8111-111111111111", ownerUserId: 7, file: { buffer: bytes, mimetype: "application/pdf" },
        storage: { mime_type: "application/pdf", storage_bucket: "verse-resources-private", storage_object_key: "verse/1/resources/doc.pdf", size_bytes: bytes.length }, db });
      expect(rpcs[0][0]).toBe("media_safety_expand_parts_v1");
      expect(rpcs[0][1]).toMatchObject({ p_owner: 7 });
      const row = inserted[0];
      expect(row.state).toBe(expected);
      if (answer === "expanded") {
        expect(row.required_capabilities).toEqual(["suitability.image"]);
        expect(row.hold_reason).toBeNull();
        expect(row.objects[0]).toMatchObject({ bucket: "verse-resources-private", objectKey: "verse/1/resources/doc.pdf", coveredByParts: 2 });
        for (const p of row.objects.slice(1)) { expect(p.objectKey).toBeUndefined(); expect(p.bucket).toBeUndefined(); expect(p.partKey).toMatch(/^scan-parts\//); }
      } else {
        expect(row.hold_reason).toBe("unsupported_media_class");
        expect(row.objects).toHaveLength(1);
      }
    }
  });
});

describe("the portal's held-media summary", () => {
  test("counts the uploaded files only, never the scanned part images", async () => {
    const { projectHeldItem } = await import("../moderationArch/mediaSafety/heldMediaService.js");
    const row = { id: "a1", revision: "r", subject_type: "verse_resource", subject_id: "s1", owner_user_id: 7, state: "awaiting_review", admitted_at: "2026-10-30T00:00:00Z",
      objects: [{ class: "pdf", sha256: "a".repeat(64), coveredByParts: 2 }, { class: "image", partOf: "a".repeat(64), partKey: "scan-parts/7/x/1.jpg" }, { class: "image", partOf: "a".repeat(64), partKey: "scan-parts/7/x/2.jpg" }] };
    expect(projectHeldItem(row, { now: Date.parse("2026-10-30T01:00:00Z") }).objects).toEqual({ count: 1, classes: ["pdf"] });
  });
});

describe("chunk 2c: a video whose covers could not be stored is held, never delivered with covers unchecked by L2", () => {
  test("stageMediaUpload: an MP4 with a cover whose part storage fails answers the retryable hold (503); a PDF in the same situation still uploads (it waits for a person)", async () => {
    const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
    __setKnownContentStageForTests(realStage());
    try {
      const video = fakeClient({ failUpload: (key) => key.startsWith("scan-parts/") });
      const mp4 = await files.mp4WithCover();
      await expect(stageMediaUpload({ file: { buffer: mp4, originalname: "clip.mp4", mimetype: "video/mp4" }, bucket: "main-private", folder: "main/messages", ownerId: 7 }, video))
        .rejects.toMatchObject({ code: "media_upload_transient", status: 503 });
      expect(video.calls.some(([n]) => n === "register_media_scan_parts_v1")).toBe(false);
      const plain = fakeClient({ failUpload: (key) => key.startsWith("scan-parts/") });
      await expect(stageMediaUpload({ file: { buffer: await files.mp4Plain(), originalname: "plain.mp4", mimetype: "video/mp4" }, bucket: "main-private", folder: "main/messages", ownerId: 7 }, plain))
        .resolves.toMatchObject({ mediaClass: "video" });
    } finally {
      __setKnownContentStageForTests(null);
    }
  }, 60_000);
});

// Release 2.1 F2 (PS-SAFE-API-906 follow-up, P2): the database keeps UNIQUE(bucket, object_key) on both
// owned_media_objects and media_upload_stages (2026-09-06 / 2026-09-10 migrations), which the base fake above
// does not model. This fake does, so a part object key reused by a second upload is refused exactly as live.
function uniqueKeyClient() {
  const client = fakeClient();
  const reserve = client.rpc.bind(client);
  client.rpc = async (name, args) => {
    if (name === "reserve_media_upload_v1") {
      const sameRequest = [...client.stages.values()].find((s) => s.request_key === args.p_request_key);
      const sameObject = [...client.stages.values()].find((s) => s.bucket === args.p_bucket && s.object_key === args.p_key);
      if (!sameRequest && sameObject) {
        client.calls.push([name, args]);
        return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
      }
    }
    return reserve(name, args);
  };
  return client;
}

describe("release 2.1 F2: the same bytes uploaded again keep their own parts (never shared across uploads or owners)", () => {
  const VIDEO = { ownerId: 7, bucket: "user-media-private", parentSha256: "b".repeat(64), parentClass: "video" };
  test("a second upload of the same video bytes (a new parent object key) within the stage lifetime registers its own cover", async () => {
    const client = uniqueKeyClient();
    const parts = [await part({ r: 120, g: 60, b: 200 }, "video_cover", 0)];
    const first = await storeScanParts({ client, ...VIDEO, parentKey: "posts/7/one.mp4", parts, log: quiet });
    const second = await storeScanParts({ client, ...VIDEO, parentKey: "posts/7/two.mp4", parts, log: quiet });
    expect(first).toEqual({ registered: 1 });
    expect(second).toEqual({ registered: 1 });
    const stages = [...client.stages.values()];
    expect(stages).toHaveLength(2);
    expect(new Set(stages.map((x) => x.object_key)).size).toBe(2);
    for (const st of stages) expect(st.object_key.startsWith("scan-parts/7/")).toBe(true);
    const registers = client.calls.filter(([n]) => n === "register_media_scan_parts_v1").map(([, a]) => a);
    expect(registers.map((r) => r.p_parent_key)).toEqual(["posts/7/one.mp4", "posts/7/two.mp4"]);
    expect(registers[0].p_parts[0].stageId).not.toBe(registers[1].p_parts[0].stageId);
  });

  test("a retry of the SAME upload (same parent object key) reuses its own stage: one stage, one object, registered again", async () => {
    const client = uniqueKeyClient();
    const parts = [await part({ r: 120, g: 60, b: 200 }, "video_cover", 0)];
    await storeScanParts({ client, ...VIDEO, parentKey: "posts/7/one.mp4", parts, log: quiet });
    await expect(storeScanParts({ client, ...VIDEO, parentKey: "posts/7/one.mp4", parts, log: quiet })).resolves.toEqual({ registered: 1 });
    expect(client.stages.size).toBe(1);
    expect(client.calls.filter(([n]) => n === "upload")).toHaveLength(1);
  });

  test("two owners uploading the same bytes never share a request key, an object key or a stage", async () => {
    const client = uniqueKeyClient();
    const parts = [await part({ r: 120, g: 60, b: 200 }, "video_cover", 0)];
    await storeScanParts({ client, ...VIDEO, ownerId: 7, parentKey: "posts/x.mp4", parts, log: quiet });
    await storeScanParts({ client, ...VIDEO, ownerId: 8, parentKey: "posts/x.mp4", parts, log: quiet });
    const stages = [...client.stages.values()];
    expect(stages).toHaveLength(2);
    expect(stages.map((x) => x.object_key.split("/")[1]).sort()).toEqual(["7", "8"]);
    const digest = sha(parts[0].bytes);
    const keyOf = (ownerId) => scanPartObjectKey({ ownerId, bucket: VIDEO.bucket, parentKey: "posts/x.mp4", parentSha256: VIDEO.parentSha256, index: 0, digest });
    expect(keyOf(7)).not.toBe(keyOf(8));
    expect(scanPartRequestKey({ ownerId: 7, bucket: VIDEO.bucket, parentKey: "posts/x.mp4", parentSha256: VIDEO.parentSha256, index: 0, digest }))
      .not.toBe(scanPartRequestKey({ ownerId: 8, bucket: VIDEO.bucket, parentKey: "posts/x.mp4", parentSha256: VIDEO.parentSha256, index: 0, digest }));
  });

  test("the unique-key model is real: the same object key under a different request key is refused (what F2 hit live)", async () => {
    const client = uniqueKeyClient();
    const a = await client.rpc("reserve_media_upload_v1", { p_request_key: "1".repeat(64), p_bucket: "b", p_key: "k", p_sha256: "c".repeat(64) });
    const b = await client.rpc("reserve_media_upload_v1", { p_request_key: "2".repeat(64), p_bucket: "b", p_key: "k", p_sha256: "c".repeat(64) });
    expect(a.error).toBeNull(); expect(b.error?.code).toBe("23505");
  });
});
