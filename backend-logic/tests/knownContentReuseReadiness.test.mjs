// PS-SAFE-API-759 (iMac #2152 R4): a remembered clearance (the owner's own, or a forward's source) is reused only
// while every enabled matcher that scans the item is ready, and only under the same runtime generation (PhotoDNA:
// the pinned hasher bundle). Stand-in matchers and the real PhotoDNA adapter in its partial configuration; no
// provider, no SDK, no licensed file, no real image (the "image" is a benign text buffer).
import { expect, test, vi } from "vitest";
import crypto from "node:crypto";
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {} }));
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createPhotoDnaMatcher, photoDnaGeneration, parsePhotoDnaPins } = await import("../mediaArch/knownContent/matchers/photoDna.js");

const log = { info() {}, warn() {}, error() {} };
const bytes = Buffer.from("benign generated text, not an image");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "fixture@example.invalid" };

/** Clearances as migration 16 keys them: (owner, sha256, matcher set). */
function clearanceDb() {
  const rows = [];
  const rpc = async (name, a) => {
    if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
    if (name === "known_content_prior_matches_v1") return { data: [], error: null };
    if (name === "record_known_content_clearances_v1") { for (const d of a.p_sha256s) rows.push({ owner: a.p_owner, sha256: d, matchers: a.p_matchers }); return { data: null, error: null }; }
    if (name === "known_content_clearances_v1") return { data: a.p_sha256s.filter((d) => rows.some((r) => r.owner === a.p_owner && r.sha256 === d && r.matchers === a.p_matchers)), error: null };
    return { data: null, error: { code: "PGRST202" } };
  };
  return { rows, db: { rpc, storage: { getBucket: async () => ({ data: { public: false }, error: null }) } } };
}
/** A stand-in image matcher with a readiness state and a runtime generation. */
function standIn({ id = "photodna", state = "ready", generation = "aaaaaaaaaaaaaaaa", classes = ["image"] } = {}) {
  const m = { id, enabled: true, mediaClasses: new Set(classes), state, gen: generation, calls: 0,
    status() { return { state: m.state }; }, generation() { return m.gen; },
    async match() { m.calls += 1; return m.state === "ready" ? { status: "no_match", provider: id } : { status: "error", provider: id, reason: "photodna_not_ready" }; } };
  return m;
}
const shield = () => { const m = { id: "arachnid_shield", enabled: true, calls: 0, async match() { m.calls += 1; return { status: "no_match", provider: "arachnid_shield" }; } }; return m; };
function stage(matchers, db) {
  return createKnownContentStage({ env: ENV, registry: { enabled: matchers, describe: () => [] }, reporter: {}, handleMatch: vi.fn(), log, db,
    matchFence: { has: () => false, add() {}, refresh: async () => true } });
}
const image = (over = {}) => ({ bytes, mime: "image/png", mediaClass: "image", uploaderUserId: 77, ...over });

test("ready → not ready: a clearance recorded while ready is not reused once the matcher is not ready (scan, then held)", async () => {
  const c = clearanceDb(), a = shield(), p = standIn();
  const s = stage([a, p], c.db);
  expect((await s.admit(image())).reused).toBeUndefined();
  expect((await s.admit(image())).reused).toBe(1);
  expect([a.calls, p.calls]).toEqual([1, 1]);
  p.state = "not_ready";
  await expect(s.admit(image())).rejects.toMatchObject({ knownContent: "held" });
  expect([a.calls, p.calls]).toEqual([2, 2]);
  p.state = "ready";
  expect((await s.admit(image())).reused).toBe(1);
});

test("partial restart (the iMac's fixture): the real PhotoDNA adapter is not_ready, so an earlier clearance is NOT reused", async () => {
  const c = clearanceDb();
  const photo = createPhotoDnaMatcher({ env: { PHOTODNA_SUBSCRIPTION_KEY: "fixture-only" }, alarm: async () => {}, autoStart: false });
  expect(photo.status().state).toBe("not_ready");
  const a = shield();
  // A clearance recorded by an earlier healthy configuration, under every matcher name this configuration could use.
  for (const matchers of ["v1:arachnid_shield,photodna@unpinned", "v1:arachnid_shield,photodna", "v1:arachnid_shield"]) c.rows.push({ owner: 77, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), matchers });
  await expect(stage([a, photo], c.db).admit(image())).rejects.toMatchObject({ knownContent: "held" });
  expect(a.calls).toBe(1);
});

test("stale pins: a clearance recorded under one hasher bundle is not reused under replaced pins", async () => {
  const c = clearanceDb(), a = shield(), p = standIn({ generation: "1111111111111111" });
  const s = stage([a, p], c.db);
  await s.admit(image());
  expect(c.rows.map((r) => r.matchers)).toEqual(["v1:arachnid_shield,photodna@1111111111111111"]);
  p.gen = "2222222222222222";
  expect((await s.admit(image())).reused).toBeUndefined();
  expect(p.calls).toBe(2);
  // The generation is the pinned bundle's identity: the same pins give the same value, a changed file another one.
  const pins = (d) => parsePhotoDnaPins(`hasher.mjs=${d.repeat(64)},selfcheck.jpg=${"1".repeat(64)}`);
  const one = pins("a"), two = pins("b");
  expect(one).toBeTruthy(); expect(two).toBeTruthy();
  expect(photoDnaGeneration(one)).toMatch(/^[0-9a-f]{16}$/);
  expect(photoDnaGeneration(one)).toBe(photoDnaGeneration(pins("a")));
  expect(photoDnaGeneration(one)).not.toBe(photoDnaGeneration(two));
  expect(photoDnaGeneration(null)).toBeNull();
});

test("forward reuse: a source clearance is not reused while an image matcher is not ready", async () => {
  const c = clearanceDb(), a = shield(), p = standIn();
  const s = stage([a, p], c.db);
  await s.admit(image({ uploaderUserId: 501 }));
  expect((await s.admit(image({ uploaderUserId: 77, reuseFrom: { ownerId: 501 } }))).reusedFrom).toBe("released_source");
  p.state = "loading";
  await expect(s.admit(image({ uploaderUserId: 78, reuseFrom: { ownerId: 501 } }))).rejects.toMatchObject({ knownContent: "held" });
});

test("class routing unchanged: a not-ready matcher that does not scan the item's class does not stop its reuse; Arachnid's matcher set is unchanged", async () => {
  const c = clearanceDb(), a = shield(), videoOnly = standIn({ id: "video_only", classes: ["video"], state: "not_ready", generation: null });
  const s = stage([a, videoOnly], c.db);
  await s.admit(image());
  expect((await s.admit(image())).reused).toBe(1);
  expect(videoOnly.calls).toBe(0);
  expect(c.rows[0].matchers).toBe("v1:arachnid_shield,video_only");
  const only = clearanceDb();
  await stage([shield()], only.db).admit(image());
  expect(only.rows[0].matchers).toBe("v1:arachnid_shield");
});
