// PLATFORM-SWEEP release 2.2, CS-6 item 5 (contract cs6-recheck; migration 24): the rolling re-check of stored
// media. The real L1 stage with a fake matcher (the match path is a mock; benign generated images only), the real
// runner over an in-memory database and storage, and the on-view note. The queue itself is proved on Postgres in
// tests/mediaRecheck.pgproof.mjs.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { EVIDENCE_BUCKET } = await import("../mediaArch/knownContent/matchHandling.js");
const { runMediaRecheck, recheckBuckets, mimeForRecheck } = await import("../mediaArch/recheck/mediaRecheck.js");
const { noteMediaViewed, observeRecheckMode, EVIDENCE_BUCKET_NAME, __resetMediaViewNotesForTests } = await import("../mediaArch/recheck/viewNote.js");
const { essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const contract = JSON.parse(fs.readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-recheck-contract.json", import.meta.url), "utf8"));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const EMPTY_PENDING = Object.freeze({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) });

function knownContentDb({ cleared = [] } = {}) {
  return {
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => EMPTY_PENDING },
    async rpc(name, args) {
      if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
      if (name === "known_content_prior_match_v1") return { data: false, error: null };
      if (name === "known_content_prior_matches_v1") return { data: [], error: null };
      if (name === "known_content_clearances_v1") return { data: args.p_sha256s.filter((d) => cleared.includes(d)), error: null };
      if (name === "record_known_content_clearances_v1") return { data: args.p_sha256s.length, error: null };
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  };
}
function stageWith({ answer = MATCH_STATUS.NO_MATCH, cleared = [], enabled = true } = {}) {
  const calls = [], handled = [];
  const matcher = { id: "arachnid_shield", enabled: true,
    match: async () => { calls.push(1); return answer === MATCH_STATUS.ERROR ? { status: MATCH_STATUS.ERROR, provider: "arachnid_shield", reason: "http_503", matchRef: null }
      : { status: answer, provider: "arachnid_shield", matchRef: answer === MATCH_STATUS.MATCH ? { classification: "mock" } : null }; } };
  const stage = createKnownContentStage({ env: ENV, db: knownContentDb({ cleared }), log: quiet,
    registry: { enabled: enabled ? [matcher] : [], all: [matcher], describe: () => [] },
    handleMatch: async (args) => { handled.push(args); return { handled: true }; }, health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }) });
  return { stage, calls, handled };
}

describe("the L1 stage's re-check of stored bytes", () => {
  test("asks every matcher even when a clearance for these bytes exists (a re-check never reuses one); an upload still does", async () => {
    const bytes = await files.square({ r: 10, g: 20, b: 30 });
    const fresh = stageWith({ cleared: [sha(bytes)] });
    expect(await fresh.stage.recheck({ bytes, mime: "image/jpeg", ownerUserId: 30 })).toBe("clear");
    expect(fresh.calls).toHaveLength(1);
    const upload = stageWith({ cleared: [sha(bytes)] });
    await upload.stage.admit({ bytes, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 30 });
    expect(upload.calls).toHaveLength(0);
  });

  test("a (mocked) match goes through the normal match handling for the object's owner, marked as a re-check", async () => {
    const { stage, handled } = stageWith({ answer: MATCH_STATUS.MATCH });
    const out = await stage.recheck({ bytes: await files.square({ r: 1, g: 2, b: 3 }), mime: "image/jpeg", ownerUserId: 28, context: { folder: "main/messages/t", surface: "main_messages" } });
    expect(out).toBe("match");
    expect(handled).toHaveLength(1);
    expect(handled[0].uploaderUserId).toBe(28);
    expect(handled[0].context).toMatchObject({ recheck: true, surface: "main_messages", folder: "main/messages/t" });
  });

  test("errors and refusals are answers: matcher error or no enabled matcher = held (retry), an unscannable type = refused", async () => {
    const bytes = await files.square({ r: 5, g: 5, b: 5 });
    expect(await stageWith({ answer: MATCH_STATUS.ERROR }).stage.recheck({ bytes, mime: "image/jpeg", ownerUserId: 30 })).toBe("held");
    expect(await stageWith({ enabled: false }).stage.recheck({ bytes, mime: "image/jpeg", ownerUserId: 30 })).toBe("held");
    expect(await stageWith().stage.recheck({ bytes, mime: "application/x-unknown", ownerUserId: 30 })).toBe("refused");
    expect(await stageWith().stage.recheck({ bytes: Buffer.alloc(0), mime: "image/jpeg", ownerUserId: 30 })).toBe("held");
  });
});

function recheckDb({ tick, objects = {} } = {}) {
  const calls = [], finished = [];
  return {
    calls, finished,
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === "media_recheck_tick_v1") return typeof tick === "function" ? tick(args) : tick;
      if (name === "finish_media_recheck_v1") { finished.push([args.p_key, args.p_outcome, args.p_cycle]); return { data: "recorded", error: null }; }
      return { data: null, error: { message: `unexpected ${name}` } };
    },
    storage: { from: (bucket) => ({ async download(key) {
      calls.push(["download", bucket, key]);
      const bytes = objects[`${bucket}/${key}`];
      return bytes ? { data: new Blob([bytes]), error: null } : { data: null, error: { message: "not found" } };
    } }) },
  };
}
const item = (objectKey, extra = {}) => ({ bucket: "rora-media", objectKey, cycle: 1, ownerUserId: 30, surface: "rora_posts", mime: "image/jpeg", size: 10, viewed: false, attempt: 1, ...extra });

describe("runMediaRecheck (the essential job)", () => {
  test("OFF: one tick call, nothing read, nothing checked, nothing recorded, no counts", async () => {
    const db = recheckDb({ tick: { data: { mode: "off" }, error: null } });
    const recheck = vi.fn();
    expect(await runMediaRecheck({ db, recheck, worker: "w" })).toEqual({});
    expect(db.calls.map(([n]) => n)).toEqual(["media_recheck_tick_v1"]);
    expect(recheck).not.toHaveBeenCalled();
  });

  test("without migration 24 it idles; any other tick error fails the job (the scheduler retries and alerts)", async () => {
    expect(await runMediaRecheck({ db: recheckDb({ tick: { data: null, error: { code: "PGRST202" } } }), recheck: vi.fn(), worker: "w" })).toEqual({});
    await expect(runMediaRecheck({ db: recheckDb({ tick: { data: null, error: { code: "57014" } } }), recheck: vi.fn(), worker: "w" })).rejects.toMatchObject({ code: "media_recheck_tick_failed" });
  });

  test("ON: each claimed object's stored bytes are re-checked with its type and owner and the outcome recorded; 'held' ends the batch", async () => {
    const a = await files.square({ r: 9, g: 9, b: 9 }), b = await files.square({ r: 8, g: 8, b: 8 });
    const db = recheckDb({ tick: { data: { mode: "on", cycle: 2, items: [item("a.jpg"), item("b.png", { mime: null, ownerUserId: null }), item("c.jpg"), item("d.jpg")] }, error: null },
      objects: { "rora-media/a.jpg": a, "rora-media/b.png": b, "rora-media/c.jpg": a, "rora-media/d.jpg": a } });
    const seen = [];
    const recheck = vi.fn(async (args) => { seen.push([args.mime, args.ownerUserId]); return ["clear", "match", "held", "clear"][seen.length - 1]; });
    expect(await runMediaRecheck({ db, recheck, worker: "w" })).toEqual({});
    expect(seen).toEqual([["image/jpeg", 30], ["image/png", null], ["image/jpeg", 30]]);
    expect(db.finished).toEqual([["a.jpg", "clear", 2], ["b.png", "match", 2], ["c.jpg", "held", 2]]);
  });

  test("a missing object is held (retried; the queue forgets it once storage does); an unscannable type is refused without a matcher call", async () => {
    const db = recheckDb({ tick: { data: { mode: "on", cycle: 1, items: [item("gone.jpg"), item("blob.bin", { mime: null })] }, error: null },
      objects: { "rora-media/blob.bin": Buffer.from("not media") } });
    const recheck = vi.fn(async () => "clear");
    await runMediaRecheck({ db, recheck, worker: "w" });
    expect(db.finished).toEqual([["gone.jpg", "held", 1]]);
    const db2 = recheckDb({ tick: { data: { mode: "on", cycle: 1, items: [item("blob.bin", { mime: null })] }, error: null }, objects: { "rora-media/blob.bin": Buffer.from("not media") } });
    await runMediaRecheck({ db: db2, recheck, worker: "w" });
    expect(db2.finished).toEqual([["blob.bin", "refused", 1]]);
    expect(recheck).not.toHaveBeenCalled();
  });

  test("the tick is given the API's media buckets only, never the evidence bucket; the stored type wins over the extension", () => {
    expect(recheckBuckets()).toContain("rora-media");
    expect(recheckBuckets()).not.toContain(EVIDENCE_BUCKET);
    expect(mimeForRecheck({ mime: "image/png", objectKey: "x.jpg" })).toBe("image/png");
    expect(mimeForRecheck({ mime: null, objectKey: "x.mp4" })).toBe("video/mp4");
    expect(mimeForRecheck({ mime: "", objectKey: "x" })).toBe(null);
  });

  test("registered as essential.media_recheck with an operator alert hint", () => {
    expect(essentialJobs().map((j) => j.name)).toContain("media_recheck");
    expect(read("roraArch/services/maintenanceOperatorAlert.js")).toMatch(/"essential\.media_recheck":/);
  });
});

describe("re-check on view", () => {
  test("the streamer notes every served object in the background, before the request, without awaiting it", () => {
    const src = read("mediaArch/storageObjectStream.js");
    const note = src.indexOf("void noteMediaViewed({ bucket, objectKey });");
    expect(note).toBeGreaterThan(src.indexOf("export async function streamStorageObject({"));
    expect(note).toBeLessThan(src.indexOf("let headerTimer = setTimeout("));
    expect(EVIDENCE_BUCKET_NAME).toBe(EVIDENCE_BUCKET);
  });

  test("silent unless this process's tick saw the switch ON recently; throttled per object; an 'off' answer silences it; the evidence bucket is never noted", async () => {
    __resetMediaViewNotesForTests();
    let t = 1_000_000;
    const now = () => t;
    const answers = [];
    const db = { rpc: vi.fn(async (name, args) => { answers.push(args.p_key); return { data: args.p_key === "off.jpg" ? "off" : "queued", error: null }; }) };
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "a.jpg" }, { db, now })).toBeUndefined();
    observeRecheckMode("off", t);
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "a.jpg" }, { db, now })).toBeUndefined();
    observeRecheckMode("on", t);
    expect(await noteMediaViewed({ bucket: "rora-media", objectKey: "a.jpg" }, { db, now })).toBe("queued");
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "a.jpg" }, { db, now })).toBeUndefined();
    expect(noteMediaViewed({ bucket: EVIDENCE_BUCKET, objectKey: "x.seal" }, { db, now })).toBeUndefined();
    expect(await noteMediaViewed({ bucket: "rora-media", objectKey: "off.jpg" }, { db, now })).toBe("off");
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "b.jpg" }, { db, now })).toBeUndefined();
    observeRecheckMode("on", t);
    expect(await noteMediaViewed({ bucket: "rora-media", objectKey: "b.jpg" }, { db, now })).toBe("queued");
    t += 6 * 60_000;
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "c.jpg" }, { db, now })).toBeUndefined();
    expect(answers).toEqual(["a.jpg", "off.jpg", "b.jpg"]);
    observeRecheckMode("on", t);
    const failing = { rpc: async () => { throw new Error("down"); } };
    expect(await noteMediaViewed({ bucket: "rora-media", objectKey: "d.jpg" }, { db: failing, now })).toBe(null);
    __resetMediaViewNotesForTests();
  });

  test("the job reports each tick's mode to the view note: OFF or a failed tick turns noting off", async () => {
    __resetMediaViewNotesForTests();
    const db = { rpc: vi.fn(async () => ({ data: "queued", error: null })) };
    await runMediaRecheck({ db: recheckDb({ tick: { data: { mode: "on", cycle: 1, items: [] }, error: null } }), recheck: vi.fn(), worker: "w" });
    expect(await noteMediaViewed({ bucket: "rora-media", objectKey: "e.jpg" }, { db })).toBe("queued");
    await runMediaRecheck({ db: recheckDb({ tick: { data: { mode: "off" }, error: null } }), recheck: vi.fn(), worker: "w" });
    expect(noteMediaViewed({ bucket: "rora-media", objectKey: "f.jpg" }, { db })).toBeUndefined();
    __resetMediaViewNotesForTests();
  });
});

describe("cs6-recheck contract pins", () => {
  const migration = read("scripts/sql/PLATFORM_SWEEP_2026-11-01_24_media_recheck.sql");
  test("version, the OFF default, the exact switch and its defaults", () => {
    expect(contract.version).toBe("cs6-recheck-2026-11-01.1");
    expect(contract.switch.on).toBe("SELECT public.set_media_recheck_mode_v1('on', '<grant reference: first full pass approved, covers PS-U.05>');");
    expect(migration).toContain(contract.switch.on);
    expect(migration).toMatch(/mode text NOT NULL DEFAULT 'off'/);
    expect(migration).toMatch(/batch_size integer NOT NULL DEFAULT 4/);
    expect(migration).toMatch(/min_cycle_interval interval NOT NULL DEFAULT interval '7 days'/);
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.set_media_recheck_mode_v1\(text, text, integer, interval\) FROM anon, authenticated, service_role;/);
  });

  test("the priority tables and exclusions the contract names are the ones the claim uses", () => {
    for (const table of contract.order.othersCanSee) expect(migration).toContain(`'${table}'`);
    for (const exclusion of ["media_storage_fences", "owned_media_objects m WHERE m.bucket = item.bucket AND m.object_key = item.object_key AND m.deleted_at IS NOT NULL", "child_safety_preserved_media"]) {
      expect(migration).toContain(exclusion);
    }
    expect(migration).toMatch(/AND i\.outcome IS DISTINCT FROM 'match'/);
  });
});
