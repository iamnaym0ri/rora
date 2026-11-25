// PLATFORM-SWEEP release 2.2, CS6-PRESEND-1 part B (contract cs6-presend; migration 23): the API queues the L2
// prescreen of a stage that is stored and cleared by L1, and nothing about it can fail an upload. The real
// staging function over an in-memory storage client and a fake known-content matcher (benign generated images;
// the match path is a mock). The worker half is proved in embed-worker/proofs/prescreen_contract.py and the queue
// on Postgres in tests/mediaPrescreen.pgproof.mjs.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { stageMessageAttachmentUpload } = await import("../shared/stagedMediaUpload.js");
const { enqueueMediaPrescreen } = await import("../mediaArch/prescreen/enqueuePrescreen.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const EMPTY_PENDING = Object.freeze({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) });
const EXPIRES = "2026-11-02T10:00:00.000Z";
const OWNER = 30;

function knownContentDb() {
  return {
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => EMPTY_PENDING },
    async rpc(name, args) {
      if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
      if (name === "known_content_prior_match_v1") return { data: false, error: null };
      if (name === "known_content_clearances_v1") return { data: [], error: null };
      if (name === "record_known_content_clearances_v1") return { data: args.p_sha256s.length, error: null };
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  };
}
function knownStage({ match = false } = {}) {
  const matcher = { id: "arachnid_shield", enabled: true,
    match: async () => (match ? { status: MATCH_STATUS.MATCH, provider: "arachnid_shield", matchRef: "mock-ref" } : { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null }) };
  return createKnownContentStage({ env: ENV, db: knownContentDb(), log: quiet, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
    handleMatch: async () => ({ handled: true }), health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }) });
}
/** The stage RPCs and storage in memory; `prescreen` decides what enqueue_media_prescreen_v1 answers. */
function storageClient({ prescreen = () => ({ data: "queued", error: null }) } = {}) {
  const calls = [], stages = new Map();
  let n = 0;
  return {
    calls,
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === "reserve_media_upload_v1") {
        const row = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, request_key: args.p_request_key, object_key: args.p_key, object_id: crypto.randomUUID(),
          bucket: args.p_bucket, status: "reserved", owner_user_id: args.p_owner, expires_at: EXPIRES };
        stages.set(row.id, row);
        return { data: row, error: null };
      }
      if (name === "finish_media_upload_v1") { stages.get(args.p_id).status = "stored"; return { data: null, error: null }; }
      if (name === "enqueue_media_prescreen_v1") return prescreen(args);
      return { data: null, error: null };
    },
    storage: {
      getBucket: async () => ({ data: { public: false }, error: null }),
      from: () => ({ async upload() { return { error: null }; } }),
    },
  };
}
const stageChat = (client, bytes) => stageMessageAttachmentUpload({ surface: "chat", file: { buffer: bytes, originalname: "square.jpg", mimetype: "image/jpeg" },
  bucket: "rora-media", folder: `main/messages/t1/${OWNER}/staged-v1/op1`, ownerId: OWNER, requestKey: "slot:0", intendedUse: "main_message:image" }, client);
const enqueues = (client) => client.calls.filter(([name]) => name === "enqueue_media_prescreen_v1").map(([, args]) => args);

describe("CS6-PRESEND-1 part B: the prescreen is queued when a pre-send stage is stored", () => {
  // Owner decision, 25 Nov 2026 (#2834): a DM's media is matched for known child-abuse material only (L1, here at
  // stage); the general classifiers never see it, so a Main DM / Look Into stage queues NO prescreen. A conversation
  // with a 16-17 account is screened at Send by the worker (dm_suitability_skip). Channel Hub stages are unchanged.
  test("a stored, L1-cleared Main DM / Look Into stage queues NO prescreen (L1 only for DMs)", async () => {
    __setKnownContentStageForTests(knownStage());
    try {
      const client = storageClient();
      const out = await stageChat(client, await files.square({ r: 20, g: 120, b: 200 }));
      const finish = client.calls.find(([name]) => name === "finish_media_upload_v1")[1];
      expect(enqueues(client)).toEqual([]);
      expect(out.sha256).toBe(finish.p_sha256);
      expect(out.expiresAt).toBe(EXPIRES);
    } finally { __setKnownContentStageForTests(null); }
  });

  test("an L1 refusal (mocked match) stores nothing and queues nothing", async () => {
    __setKnownContentStageForTests(knownStage({ match: true }));
    try {
      const client = storageClient();
      await expect(stageChat(client, await files.square({ r: 1, g: 2, b: 3 }))).rejects.toBeTruthy();
      expect(client.calls.some(([name]) => name === "finish_media_upload_v1")).toBe(false);
      expect(enqueues(client)).toEqual([]);
    } finally { __setKnownContentStageForTests(null); }
  });

  test("a failing or missing queue never fails the upload", async () => {
    __setKnownContentStageForTests(knownStage());
    try {
      for (const prescreen of [() => ({ data: null, error: { code: "57014", message: "timeout" } }), () => ({ data: null, error: { code: "PGRST202", message: "missing" } }),
        () => { throw new Error("network"); }]) {
        const client = storageClient({ prescreen });
        const out = await stageChat(client, await files.square({ r: 9, g: 99, b: 199 }));
        expect(out.objectKey).toBeTruthy();
        expect(enqueues(client)).toHaveLength(0);
      }
    } finally { __setKnownContentStageForTests(null); }
  });
});

describe("enqueueMediaPrescreen", () => {
  const args = { ownerId: OWNER, sha256: "a".repeat(64), bucket: "rora-media", objectKey: "k", mime: "image/png", mediaClass: "image", surface: "message_stage", stageExpiresAt: EXPIRES };
  const dbAnswering = (answer) => ({ calls: [], async rpc(name, a) { this.calls.push([name, a]); return typeof answer === "function" ? answer() : answer; } });

  test("queued wakes the worker; duplicate and skipped do not", async () => {
    for (const [data, woken] of [["queued", 1], ["duplicate", 0], ["skipped", 0]]) {
      const wake = vi.fn();
      expect(await enqueueMediaPrescreen(args, { db: dbAnswering({ data, error: null }), wake })).toBe(data);
      expect(wake).toHaveBeenCalledTimes(woken);
    }
  });

  test("only image, animated image and video on the two prescreened stage surfaces, with a valid digest and expiry", async () => {
    const db = dbAnswering({ data: "queued", error: null });
    for (const bad of [{ mediaClass: "pdf" }, { mediaClass: "audio" }, { surface: "post" }, { surface: "showcase_work" }, { sha256: "nothex" }, { stageExpiresAt: null }, { ownerId: 0 }, { objectKey: "" }]) {
      expect(await enqueueMediaPrescreen({ ...args, ...bad }, { db, wake: () => {} })).toBe("not_applicable");
    }
    expect(db.calls).toEqual([]);
    for (const cls of ["image", "animated_image", "video"]) expect(await enqueueMediaPrescreen({ ...args, mediaClass: cls }, { db, wake: () => {} })).toBe("queued");
    for (const surface of ["message_stage", "channel_hub"]) expect(await enqueueMediaPrescreen({ ...args, surface }, { db, wake: () => {} })).toBe("queued");
  });

  test("errors are answers, never exceptions", async () => {
    expect(await enqueueMediaPrescreen(args, { db: dbAnswering({ data: null, error: { code: "PGRST202" } }), wake: () => {} })).toBe("unavailable");
    expect(await enqueueMediaPrescreen(args, { db: dbAnswering({ data: null, error: { code: "57014" } }), wake: () => {} })).toBe("error");
    expect(await enqueueMediaPrescreen(args, { db: dbAnswering(() => { throw new Error("down"); }), wake: () => {} })).toBe("error");
    expect(await enqueueMediaPrescreen(args, { db: dbAnswering({ data: "queued", error: null }), wake: () => { throw new Error("wake"); } })).toBe("queued");
  });

  test("the Channel Hub stage queues its prescreen after the stored bytes are verified, with the stored digest, and it is injectable", () => {
    const src = fs.readFileSync(new URL("../verseArch/channelHub/attachments/attachmentService.js", import.meta.url), "utf8");
    expect(src).toMatch(/enqueuePrescreen = enqueueMediaPrescreen,/);
    const verified = src.indexOf("stage = await model.markVerified({");
    const queued = src.indexOf('await enqueuePrescreen({ ownerId: Number(actorId), sha256: storedInspection.sha256, bucket: stage.bucket, objectKey: stage.objectKey,');
    expect(verified).toBeGreaterThan(0);
    expect(queued).toBeGreaterThan(verified);
    expect(src.slice(queued, queued + 300)).toMatch(/surface: "channel_hub", stageExpiresAt: stage\.expiresAt/);
  });
});
