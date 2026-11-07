// PLATFORM-SWEEP release 2.2: THE L1 OBJECT FENCE (coordinator decision on #1630; migration 24; contract
// cs6-recheck-2026-11-01.2). A stored object a known-content re-check matched is refused on every byte path, at
// once and fail-closed; unmatched objects are unchanged. Both ways on each path: the byte streamer, the Verse
// resource signed link, Channel Hub access, and the re-check runner that records the withhold. The database half
// (the withhold written with the outcome, owner-only release, CDN invalidation enqueued) is in
// tests/mediaRecheck.pgproof.mjs. Benign fixtures only; the match is a mocked answer.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const fence = await import("../mediaArch/withheldObjects.js");
const { streamStorageObject, StorageStreamError } = await import("../mediaArch/storageObjectStream.js");
const { MEDIA_ERROR } = await import("../mediaArch/mediaContract.js");
const { createResourceSignedUrl } = await import("../shared/resourceStorage.js");
const { createChannelHubAttachmentService } = await import("../verseArch/channelHub/attachments/attachmentService.js");
const { runMediaRecheck } = await import("../mediaArch/recheck/mediaRecheck.js");

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const BAD = { bucket: "rora-media", objectKey: "matched/bad.jpg" };
const OK = { bucket: "rora-media", objectKey: "clean/ok.jpg" };
// Review R1: the database answers ONE scalar envelope (migration 24 media_object_withholds_v1).
const envelope = (rows, over = {}) => ({ contract: "media-withholds-v1", complete: true, count: rows.length, items: rows.map((r) => [r.bucket, r.object_key]), ...over });
const answering = (data, error = null) => ({ rpc: vi.fn(async (name) => (name === "media_object_withholds_v1" ? { data, error } : { data: null, error: { message: name } })) });
const listing = (rows) => answering(envelope(rows));

afterEach(() => { fence.__resetWithheldObjectsForTests(); fence.__pinWithheldObjectsForTests([]); vi.unstubAllGlobals(); });

describe("withheldObjects (the fence's answer)", () => {
  beforeEach(() => { fence.__pinWithheldObjectsForTests(null); fence.__resetWithheldObjectsForTests(); });

  test("reads the active withholds once per refresh window and answers per object", async () => {
    const db = listing([{ bucket: BAD.bucket, object_key: BAD.objectKey }]);
    let t = 1_000_000;
    const now = () => t;
    expect(await fence.isMediaObjectWithheld(BAD, { db, now })).toBe(true);
    expect(await fence.isMediaObjectWithheld(OK, { db, now })).toBe(false);
    expect(db.rpc).toHaveBeenCalledTimes(1);
    t += fence.REFRESH_MS;
    await fence.isMediaObjectWithheld(OK, { db, now });
    expect(db.rpc).toHaveBeenCalledTimes(2);
  });

  test("fail-closed: never loaded and unreadable = unknown (throws); a failed refresh keeps the last set only up to the stale limit", async () => {
    const down = { rpc: async () => ({ data: null, error: { code: "57014" } }) };
    await expect(fence.isMediaObjectWithheld(OK, { db: down })).rejects.toMatchObject({ code: "media_withhold_unknown" });
    let t = 2_000_000;
    const now = () => t;
    expect(await fence.isMediaObjectWithheld(BAD, { db: listing([{ bucket: BAD.bucket, object_key: BAD.objectKey }]), now })).toBe(true);
    t += fence.REFRESH_MS;
    expect(await fence.isMediaObjectWithheld(BAD, { db: down, now })).toBe(true);
    t += fence.STALE_LIMIT_MS;
    await expect(fence.isMediaObjectWithheld(OK, { db: down, now })).rejects.toMatchObject({ code: "media_withhold_unknown" });
  });

  test("review R1: only a complete, consistent envelope is trusted; truncated, partial, malformed or foreign answers are unknown", async () => {
    const rows = [{ bucket: BAD.bucket, object_key: BAD.objectKey }, { bucket: "rora-media", object_key: "two.jpg" }];
    for (const bad of [
      envelope(rows, { complete: false }),                       // over the cap: never a partial set
      envelope(rows, { count: 3 }),                               // fewer items than the count (a clipped answer)
      { ...envelope(rows), items: rows.slice(0, 1).map((r) => [r.bucket, r.object_key]) },
      envelope(rows, { contract: "something-else" }),
      envelope(rows, { items: [[BAD.bucket], ["rora-media", "two.jpg"]] }),
      envelope([...rows, rows[0]], {}),                           // a duplicate pair: count and set disagree
      rows,                                                       // a bare row array (a TABLE result a gateway can cap)
      null, "complete", 7,
    ]) {
      fence.__resetWithheldObjectsForTests();
      await expect(fence.isMediaObjectWithheld(OK, { db: answering(bad) }), JSON.stringify(bad)?.slice(0, 80)).rejects.toMatchObject({ code: "media_withhold_unknown" });
    }
  });

  test("review R1: a missing function is unknown, at start AND after a known withhold (no compatibility path); the known set is kept only to the stale limit", async () => {
    const missing = answering(null, { code: "PGRST202", message: "Could not find the function" });
    await expect(fence.isMediaObjectWithheld(OK, { db: missing })).rejects.toMatchObject({ code: "media_withhold_unknown" });
    let t = 3_000_000;
    const now = () => t;
    expect(await fence.isMediaObjectWithheld(BAD, { db: listing([{ bucket: BAD.bucket, object_key: BAD.objectKey }]), now })).toBe(true);
    t += fence.REFRESH_MS;
    expect(await fence.isMediaObjectWithheld(BAD, { db: missing, now })).toBe(true, "still withheld: never released by a failed lookup");
    t += fence.STALE_LIMIT_MS;
    await expect(fence.isMediaObjectWithheld(BAD, { db: missing, now })).rejects.toMatchObject({ code: "media_withhold_unknown" });
  });

  test("review R1, real Supabase JS over mocked HTTP: the scalar envelope is read whole; a capped row-set response (206, Content-Range) is unknown", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const items = Array.from({ length: 1001 }, (_, i) => ["rora-media", `fixture-${i}`]);
    const respond = (body, init) => async () => new Response(JSON.stringify(body), { headers: { "content-type": "application/json", ...(init?.headers || {}) }, status: init?.status || 200 });
    const client = (fetchImpl) => createClient("https://fixture.supabase.invalid", "fixture-key", { auth: { persistSession: false }, global: { fetch: fetchImpl } });
    fence.__resetWithheldObjectsForTests();
    const whole = client(respond({ contract: "media-withholds-v1", complete: true, count: 1001, items }));
    expect(await fence.isMediaObjectWithheld({ bucket: "rora-media", objectKey: "fixture-1000" }, { db: whole })).toBe(true);
    fence.__resetWithheldObjectsForTests();
    const capped = client(respond(items.slice(0, 1000).map(([bucket, object_key]) => ({ bucket, object_key })), { status: 206, headers: { "content-range": "0-999/1001" } }));
    await expect(fence.isMediaObjectWithheld({ bucket: "rora-media", objectKey: "fixture-1000" }, { db: capped })).rejects.toMatchObject({ code: "media_withhold_unknown" });
  });

  test("the process that recorded a withhold applies it at once", async () => {
    const db = listing([]);
    expect(await fence.isMediaObjectWithheld(BAD, { db })).toBe(false);
    fence.noteMediaObjectWithheld(BAD);
    expect(await fence.isMediaObjectWithheld(BAD, { db })).toBe(true);
  });

  test("the test seam refuses in production, and no backend source outside tests/ calls it", () => {
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try { expect(() => fence.__pinWithheldObjectsForTests([])).toThrow(/refused in production/); } finally { process.env.NODE_ENV = env; }
    const offenders = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", "tests", "priv-portal-dist"].includes(entry.name) || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(m?js|cjs)$/.test(entry.name) && !full.endsWith(path.join("mediaArch", "withheldObjects.js"))
          && fs.readFileSync(full, "utf8").includes("__pinWithheldObjectsForTests")) offenders.push(full);
      }
    };
    walk(new URL(".", root).pathname);
    expect(offenders).toEqual([]);
  });
});

describe("every byte path, both ways", () => {
  const req = () => ({ method: "GET", headers: {}, on() {} });
  const res = () => ({ on() {}, setHeader() {}, removeHeader() {}, headersSent: false, writableEnded: false });

  test("the streamer: a withheld object is NOT_FOUND with no storage request; an unmatched object goes to storage", async () => {
    fence.__pinWithheldObjectsForTests([BAD]);
    const fetches = [];
    vi.stubGlobal("fetch", async (url) => { fetches.push(String(url)); throw new Error("storage offline in this test"); });
    await expect(streamStorageObject({ req: req(), res: res(), ...BAD, cacheControl: "no-store" })).rejects.toMatchObject({ code: MEDIA_ERROR.NOT_FOUND });
    expect(fetches).toEqual([]);
    await expect(streamStorageObject({ req: req(), res: res(), ...OK, cacheControl: "no-store" })).rejects.toBeInstanceOf(StorageStreamError);
    expect(fetches.some((u) => u.includes("clean/ok.jpg"))).toBe(true);
  });

  test("the streamer fails closed: when the fence cannot answer, nothing is fetched (unavailable)", async () => {
    fence.__pinWithheldObjectsForTests(null);
    fence.__resetWithheldObjectsForTests();
    const fetches = [];
    vi.stubGlobal("fetch", async (url) => { fetches.push(String(url)); return new Response(JSON.stringify({ message: "down" }), { status: 500, headers: { "content-type": "application/json" } }); });
    await expect(streamStorageObject({ req: req(), res: res(), ...OK, cacheControl: "no-store" })).rejects.toMatchObject({ code: MEDIA_ERROR.UPSTREAM_UNAVAILABLE });
    expect(fetches.every((u) => u.includes("/rest/v1/rpc/media_object_withholds_v1"))).toBe(true);
    expect(fetches.some((u) => u.includes("/storage/"))).toBe(false);
  });

  test("the Verse resource link: no signed URL for a withheld object (answered like a missing file); unmatched objects are signed", async () => {
    fence.__pinWithheldObjectsForTests([BAD]);
    const calls = [];
    const client = { storage: { from: () => ({ async createSignedUrl(key) { calls.push(key); return { data: { signedUrl: `https://storage.test/${key}` }, error: null }; } }) } };
    expect(await createResourceSignedUrl({ ...BAD }, client)).toMatchObject({ ok: false, code: "MEDIA_WITHHELD", url: null });
    expect(calls).toEqual([]);
    expect(await createResourceSignedUrl({ ...OK }, client)).toMatchObject({ ok: true, url: "https://storage.test/clean/ok.jpg" });
    expect(read("verseArch/resources/verseResourceService.js")).toMatch(/if \(signed\.code === "MEDIA_WITHHELD"\) return fail\("FILE_UNAVAILABLE", "this file has no stored object", 404\);/);
  });

  function hub({ objectKey, isWithheld }) {
    const signed = [];
    const service = createChannelHubAttachmentService({
      async resolveAuthority() { return { ok: true }; },
      async getActiveRecipeInstance() { return { id: "r", recipe_key: "channel_hub", status: "active" }; },
      model: {
        async allocateStage() {},
        async getAccessTarget() {
          return { messageId: "m1", attachmentId: "a1", verseId: 140, roomId: 61, channelId: 71, ownerHeld: false,
            bucket: "channel-hub-private", objectKey, message: { id: "m1", user_id: 30, sender_subaccount_id: 900 } };
        },
        async getAttachmentPresentation() { return { mimeType: "image/png", displayName: "a.png", mediaClass: "image", sizeBytes: 3 }; },
      },
      storage: { async upload() {}, async sign(args) { signed.push(args.objectKey); return { url: "https://storage.test/x", expiresInSeconds: 60 }; } },
      async moderationFilter(messages) { return messages.map((m) => ({ ...m, _moderation: { viewerVisibility: "full" } })); },
      isWithheld,
    });
    return { access: () => service.access({ actorUserId: 30, pathVerseId: 140, messageId: "m1", attachmentId: "a1" }), signed };
  }

  test("Channel Hub access: a withheld attachment is NOT_FOUND and nothing is signed; an unknown answer is a retryable 503; unmatched ones are signed", async () => {
    const withheld = hub({ objectKey: "hub-bad.jpg", isWithheld: async ({ objectKey }) => objectKey === "hub-bad.jpg" });
    await expect(withheld.access()).rejects.toMatchObject({ code: "CHANNEL_HUB_ATTACHMENT_NOT_FOUND", httpStatus: 404 });
    expect(withheld.signed).toEqual([]);
    const unknown = hub({ objectKey: "hub-ok.jpg", isWithheld: async () => { throw new fence.MediaWithholdUnknownError(); } });
    await expect(unknown.access()).rejects.toMatchObject({ code: "CHANNEL_HUB_ATTACHMENT_STORAGE_UNAVAILABLE", httpStatus: 503 });
    expect(unknown.signed).toEqual([]);
    const clean = hub({ objectKey: "hub-ok.jpg", isWithheld: async () => false });
    await expect(clean.access()).resolves.toMatchObject({ url: "https://storage.test/x" });
    expect(clean.signed).toEqual(["hub-ok.jpg"]);
  });

  test("every browser byte path goes through the fenced streamer or a fenced signing point (no other storage read for a browser)", () => {
    const stream = read("mediaArch/storageObjectStream.js");
    const at = stream.indexOf("withheld = await isMediaObjectWithheld({ bucket, objectKey })");
    expect(at).toBeGreaterThan(stream.indexOf("export async function streamStorageObject({"));
    expect(at).toBeLessThan(stream.indexOf("const controller = new AbortController();"));
    const signers = ["shared/resourceStorage.js", "verseArch/channelHub/attachments/privateAttachmentStorage.js"];
    const minted = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", "tests", "priv-portal-dist", "scripts"].includes(entry.name) || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(m?js)$/.test(entry.name) && /createSignedUrls?\(/.test(fs.readFileSync(full, "utf8"))) minted.push(path.relative(new URL(".", root).pathname, full));
      }
    };
    walk(new URL(".", root).pathname);
    expect(minted.sort()).toEqual(signers.sort());
    expect(read("verseArch/channelHub/attachments/attachmentService.js").indexOf("withheld = await isWithheld(")).toBeLessThan(read("verseArch/channelHub/attachments/attachmentService.js").indexOf("return storage.sign({"));
  });

  test("review R2: every direct storage download is classified; each one that returns or republishes bytes checks the fence first", () => {
    // Internal reads (never returned to anyone, never republished): evidence records, the re-check, scan parts and
    // stage verification. Byte paths: the moderator blur (returns rendered bytes) and the DM forward (copies bytes
    // into a new message). A new download site fails this test until it is classified.
    const internal = new Set(["mediaArch/knownContent/matchFence.js", "mediaArch/knownContent/matchHandling.js", "mediaArch/recheck/mediaRecheck.js",
      "shared/resourceStorage.js", "mediaArch/knownContent/parts/scanPartStore.js", "shared/stagedMediaUpload.js",
      "verseArch/channelHub/attachments/attachmentService.js", "verseArch/channelHub/attachments/privateAttachmentStorage.js",
      // Round 2.2.6 S-02: the owner's PhotoDNA runtime bundle from the private photodna-runtime bucket (pin-checked,
      // imported in-process; no user media, never returned or republished).
      "mediaArch/knownContent/matchers/photoDna.js",
      // Round 2.2.6 S-04: a Cloudflare CSAM notice reads the object it has ALREADY withheld, only to seal and report it
      // (never returned to anyone, never republished).
      "mediaArch/knownContent/cloudflareNotice.js"]);
    const fenced = { "moderationArch/privilege/subjectMediaReviewService.js": "if (await withheldOrUnknown(object, isWithheld)) return refuse(res);",
      "roraArch/services/messagingService.js": "try { withheld = await isMediaObjectWithheld({ bucket, objectKey }); }" };
    const found = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", "tests", "priv-portal-dist", "scripts"].includes(entry.name) || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(m?js)$/.test(entry.name) && /\.download\(/.test(fs.readFileSync(full, "utf8"))) found.push(path.relative(new URL(".", root).pathname, full));
      }
    };
    walk(new URL(".", root).pathname);
    expect(found.filter((f) => !internal.has(f) && !(f in fenced))).toEqual([]);
    for (const [file, guard] of Object.entries(fenced)) {
      const src = read(file);
      expect(src.indexOf(guard), file).toBeGreaterThan(0);
    }
    const blur = read("moderationArch/privilege/subjectMediaReviewService.js");
    const send = blur.slice(blur.indexOf("async function sendBlurred("), blur.indexOf("function revealAudit("));
    expect(send.indexOf("if (await withheldOrUnknown(object, isWithheld)) return refuse(res);")).toBeLessThan(send.indexOf("await render(await download(object))"));
    expect(send).toMatch(/if \(!\(await stillServable\(\)\) \|\| await withheldOrUnknown\(object, isWithheld\)\) return refuse\(res\);/);
    const forward = read("roraArch/services/messagingService.js");
    expect(forward.indexOf("withheld = await isMediaObjectWithheld({ bucket, objectKey })")).toBeLessThan(forward.indexOf("downloaded = await supabase.storage.from(bucket).download(objectKey);"));
    expect(forward).toMatch(/if \(withheld\) throw mediaError\("invalid_media_bytes", \{ reason: "forward_source_unavailable" \}\);/);
  });
});

describe("the re-check runner records the withhold", () => {
  const bytes = Buffer.from("benign fixture bytes");
  function db({ finishError = null } = {}) {
    const finished = [];
    return {
      finished,
      async rpc(name, args) {
        if (name === "media_recheck_tick_v1") return { data: { mode: "on", cycle: 3, items: [{ ...BAD, cycle: 3, ownerUserId: null, surface: "rora_posts", mime: "image/jpeg" }] }, error: null };
        if (name === "finish_media_recheck_v1") { finished.push(args); return finishError ? { data: null, error: finishError } : { data: "recorded", error: null }; }
        if (name === "media_object_withholds_v1") return { data: envelope([]), error: null };
        return { data: null, error: { message: name } };
      },
      storage: { from: () => ({ async download() { return { data: new Blob([bytes]), error: null }; } }) },
    };
  }

  test("a match: the digest of the re-checked bytes goes with the outcome, the object is withheld here at once, and the CDN purge is dispatched", async () => {
    fence.__pinWithheldObjectsForTests(null);
    fence.__resetWithheldObjectsForTests();
    const d = db();
    expect(await fence.isMediaObjectWithheld(BAD, { db: d })).toBe(false);
    const invalidate = vi.fn(async () => {});
    await runMediaRecheck({ db: d, recheck: async () => "match", worker: "w", invalidate });
    expect(d.finished).toEqual([{ p_bucket: BAD.bucket, p_key: BAD.objectKey, p_worker: "w", p_cycle: 3, p_outcome: "match",
      p_sha256: crypto.createHash("sha256").update(bytes).digest("hex") }]);
    expect(await fence.isMediaObjectWithheld(BAD, { db: d })).toBe(true);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  test("a clear outcome withholds nothing and purges nothing; an unrecorded match fails the job (retried, then the operator is alerted)", async () => {
    const d = db();
    const invalidate = vi.fn(async () => {});
    await runMediaRecheck({ db: d, recheck: async () => "clear", worker: "w", invalidate });
    expect(d.finished[0]).not.toHaveProperty("p_sha256");
    expect(invalidate).not.toHaveBeenCalled();
    await expect(runMediaRecheck({ db: db({ finishError: { code: "57014" } }), recheck: async () => "match", worker: "w", invalidate }))
      .rejects.toMatchObject({ code: "media_recheck_withhold_unrecorded" });
  });
});
