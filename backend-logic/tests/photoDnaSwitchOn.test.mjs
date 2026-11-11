// PhotoDNA switch-on (owner brief, 11 Nov 2026): Part 1 (abstain on images the hasher cannot hash) and Part 1b (also
// check the border-removed hash), plus the per-provider /health window used to verify them after switch-on.
// MOCKS ONLY, like photoDnaMatcher.test.mjs: the hasher is a STAND-IN written here (base64 of a SHA-256 of the decoded
// pixels plus a role tag), not Microsoft's code; no SDK file is read; every HTTP answer is a mocked response shaped like
// the public "Match Hash" reference; no request leaves this process. The only images are generated solid colours.
import { expect, test, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createPhotoDnaMatcher } = await import("../mediaArch/knownContent/matchers/photoDna.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { createMatcherRegistry } = await import("../mediaArch/knownContent/matchers/index.js");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const image = (size, hex) => sharp({ create: { width: size, height: size, channels: 3, background: hex } }).png().toBuffer();
// The stand-in's size rules (the real SDK refuses very small and flat images; size stands in for both here):
//   < 4 px          → throws { code: "photodna_not_hashable" }
//   5 px            → throws another coded failure (must stay an error)
//   6 px            → no border found: edgeHashes answers [whole]
//   otherwise       → edgeHashes answers [whole, borderRemoved]
const STAND_IN = (withEdgeHashes) => `import crypto from "node:crypto";
async function pixels(decode) {
  const { data, width, height, channels } = await decode();
  if (!width || !height || channels !== 3 || data.length !== width * height * 3) throw new Error("decode shape");
  if (width < 4 || height < 4) throw Object.assign(new Error("not hashable"), { code: "photodna_not_hashable" });
  if (width === 5) throw Object.assign(new Error("engine"), { code: "photodna_engine_failed" });
  return { data, width };
}
const hash = (data, role) => crypto.createHash("sha256").update(data).update(role).digest("base64");
export default async function createHasher({ dir }) {
  if (!dir) throw new Error("no dir");
  return {
    async edgeHash({ decode }) { const { data } = await pixels(decode); return hash(data, "whole"); },
    ${withEdgeHashes ? `async edgeHashes({ decode }) {
      const { data, width } = await pixels(decode);
      return width === 6 ? [hash(data, "whole")] : [hash(data, "whole"), hash(data, "border")];
    },` : ""}
  };
}`;
const SINGLE = Buffer.from(STAND_IN(false));
const DOUBLE = Buffer.from(STAND_IN(true));
async function standIn(bytes, role) {
  const { data } = await sharp(bytes).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return crypto.createHash("sha256").update(data).update(role).digest("base64");
}

const KEY = "fixture-photodna-SUBSCRIPTION-KEY-must-never-appear";
const selfcheck = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#777777" } }).jpeg().toBuffer();
const tinySelfcheck = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#777777" } }).jpeg().toBuffer();
const selfcheckWhole = await standIn(selfcheck, "whole");
const envFor = (hasher, check = selfcheck) => ({ PHOTODNA_SUBSCRIPTION_KEY: KEY, PHOTODNA_ENDPOINT: "https://photodna.example.invalid/photodna/v1.0",
  PHOTODNA_RUNTIME_PINS: `hasher.mjs=${sha(hasher)}, selfcheck.jpg=${sha(check)}`, RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" });

function storageWith(files) {
  return { from() { return { async download(name) {
    if (!files[name]) return { data: null, error: { message: "not found" } };
    return { data: { arrayBuffer: async () => files[name] }, error: null };
  } }; } };
}
const ok = (results) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ TrackingId: "fixture-tracking", MatchResults: results }) });
const result = (isMatch, { code = 3000, source = "Fixture" } = {}) => ({
  Status: { Code: code, Description: code === 3000 ? "OK" : "x", Exception: null }, ContentId: null, IsMatch: isMatch,
  MatchDetails: { AdvancedInfo: [], MatchFlags: isMatch ? [{ AdvancedInfo: [{ Key: "MatchId", Value: "fixture-match-1" }], Source: source, Violations: ["A1"], MatchDistance: 0 }] : [] },
  XPartnerCustomerId: null, TrackingId: "fixture-item-tracking" });
/** Answers the self-check (its whole hash alone) with a Source "Test" match, every other hash by `decide`. */
function photoFetch(decide = () => result(false)) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    if (body.length === 1 && body[0].Value === selfcheckWhole) return ok([result(true, { source: "Test" })]);
    return ok(await Promise.all(body.map((item) => decide(item.Value))));
  };
  return { fetchImpl, calls };
}
const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "rora-pdna-switchon-"));
async function readyMatcher({ hasher = DOUBLE, decide, check = selfcheck } = {}) {
  const f = photoFetch(decide);
  const m = createPhotoDnaMatcher({ env: envFor(hasher, check), fetchImpl: f.fetchImpl, storage: storageWith({ "hasher.mjs": hasher, "selfcheck.jpg": check }),
    tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {}, sleepImpl: async () => {} });
  await m.start(); m.stop();
  return { m, calls: f.calls };
}
const asImage = (bytes) => ({ bytes, mime: "image/png", mediaClass: "image" });
const work = (calls) => calls.filter((c) => !(c.body.length === 1 && c.body[0].Value === selfcheckWhole));

const tiny = await image(2, "#123456"), failing = await image(5, "#654321"), noBorder = await image(6, "#336699");
const [a, b, c, d] = await Promise.all(["#aa1111", "#11aa11", "#1111aa", "#aaaa11"].map((hex) => image(8, hex)));

// ---------------------------------------------------------------------------------------------- Part 1: abstain
test("Part 1: an image the hasher cannot hash answers no_match with reason photodna_not_hashable, and nothing is sent", async () => {
  const { m, calls } = await readyMatcher({ hasher: SINGLE });
  expect(m.status()).toEqual({ state: "ready" });
  const answer = await m.match(tiny, { mime: "image/png", mediaClass: "image" });
  expect(answer).toMatchObject({ status: MATCH_STATUS.NO_MATCH, provider: "photodna", reason: "photodna_not_hashable", matchRef: null, attempts: 0 });
  expect(work(calls)).toHaveLength(0);
});

test("Part 1: a mixed batch (one not hashable, one normal) sends exactly one hash in one request", async () => {
  const { m, calls } = await readyMatcher({ hasher: SINGLE });
  const answers = await m.matchMany([asImage(tiny), asImage(a)]);
  expect(answers.map((x) => [x.status, x.reason ?? null])).toEqual([[MATCH_STATUS.NO_MATCH, "photodna_not_hashable"], [MATCH_STATUS.NO_MATCH, null]]);
  expect(work(calls).map((x) => x.body)).toEqual([[{ DataRepresentation: "PreHashV2", Value: await standIn(a, "whole") }]]);
});

test("Part 1 guard: every other hasher failure stays an error (the upload holds)", async () => {
  for (const hasher of [SINGLE, DOUBLE]) {
    const { m, calls } = await readyMatcher({ hasher });
    const answer = await m.match(failing, { mime: "image/png", mediaClass: "image" });
    expect(answer).toMatchObject({ status: MATCH_STATUS.ERROR, reason: "hash_failed", matchRef: null });
    expect(work(calls)).toHaveLength(0);
  }
  // A code that is not exactly the constant, or the right words without the code, is an ordinary failure.
  for (const thrown of [`Object.assign(new Error("x"), { code: "PHOTODNA_NOT_HASHABLE" })`, `new Error("photodna_not_hashable")`, `"photodna_not_hashable"`]) {
    const near = Buffer.from(`import crypto from "node:crypto";
export default async function () { return { async edgeHash({ decode }) {
  const { data, width } = await decode();
  if (width < 4) throw ${thrown};
  return crypto.createHash("sha256").update(data).update("whole").digest("base64");
} }; }`);
    const f = photoFetch();
    const m = createPhotoDnaMatcher({ env: envFor(near), fetchImpl: f.fetchImpl, storage: storageWith({ "hasher.mjs": near, "selfcheck.jpg": selfcheck }),
      tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {} });
    await m.start(); m.stop();
    expect(m.status()).toEqual({ state: "ready" });
    expect(await m.match(tiny, { mime: "image/png", mediaClass: "image" })).toMatchObject({ status: MATCH_STATUS.ERROR, reason: "hash_failed" });
    expect(work(f.calls)).toHaveLength(0);
  }
});

test("Part 1 guard: a not-hashable self-check image is a failed self-check (not ready, images hold)", async () => {
  for (const hasher of [SINGLE, DOUBLE]) {
    const { m } = await readyMatcher({ hasher, check: tinySelfcheck });
    expect(m.status()).toEqual({ state: "not_ready", reason: "photodna_self_check_failed" });
    expect((await m.match(a, { mime: "image/png", mediaClass: "image" })).status).toBe(MATCH_STATUS.ERROR);
  }
});

// The real admission stage, with Arachnid (mocked) and PhotoDNA (stand-in); clearances as migration 16 keys them.
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
function clearanceDb() {
  const rows = [];
  const rpc = async (name, args) => {
    if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
    if (name === "known_content_prior_matches_v1") return { data: [], error: null };
    if (name === "record_known_content_clearances_v1") { for (const digest of args.p_sha256s) rows.push({ owner: args.p_owner, sha256: digest, matchers: args.p_matchers }); return { data: null, error: null }; }
    if (name === "known_content_clearances_v1") return { data: args.p_sha256s.filter((x) => rows.some((r) => r.owner === args.p_owner && r.sha256 === x && r.matchers === args.p_matchers)), error: null };
    return { data: null, error: { code: "PGRST202" } };
  };
  return { rows, db: { rpc, storage: { getBucket: async () => ({ data: { public: false }, error: null }) } } };
}
async function stageWith({ hasher = DOUBLE, decide = () => result(false), arachnid = () => "no-known-match" } = {}) {
  const env = { ...envFor(hasher), ARACHNID_SHIELD_USERNAME: "fixture-u", ARACHNID_SHIELD_PASSWORD: "fixture-p",
    RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }) };
  const photo = photoFetch(decide);
  const arachnidCalls = [];
  const fetchImpl = async (url, init) => {
    if (String(url).includes("photodna")) return photo.fetchImpl(url, init);
    arachnidCalls.push(url);
    const classification = arachnid();
    if (classification instanceof Error) throw classification;
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ sha1_base32: "FIXTURE", sha256_hex: "00", size_bytes: 1, classification, match_type: null, near_match_details: [] }) };
  };
  const registry = createMatcherRegistry({ env, fetchImpl, sleepImpl: async () => {},
    photoDna: { storage: storageWith({ "hasher.mjs": hasher, "selfcheck.jpg": selfcheck }), tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {} } });
  const photoMatcher = registry.all.find((m) => m.id === "photodna");
  await photoMatcher.start(); photoMatcher.stop();
  const c = clearanceDb();
  const matches = [];
  const stage = createKnownContentStage({ env, db: c.db, registry, reporter: {}, log: { warn() {}, error() {}, info() {} },
    handleMatch: async (args) => { matches.push(args); }, health: createKnownContentHealth({ env, send: async () => ({ sent: true }) }),
    matchFence: { has: () => false, add() {}, refresh: async () => true } });
  return { stage, rows: c.rows, matches, arachnidCalls, photoCalls: photo.calls, photoMatcher };
}

test("Part 1: admission and the clearance cache accept a no_match that carries a reason (Arachnid decides)", async () => {
  const s = await stageWith({ hasher: SINGLE });
  const first = await s.stage.admit({ bytes: tiny, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  expect(first).toMatchObject({ scanned: true, providers: ["arachnid_shield", "photodna"] });
  expect(first.reused).toBeUndefined();
  expect(s.arachnidCalls).toHaveLength(1);
  expect(work(s.photoCalls)).toHaveLength(0);
  expect(s.rows).toEqual([{ owner: 7, sha256: sha(tiny), matchers: `v1:arachnid_shield,photodna@${s.photoMatcher.generation()}` }]);
  const again = await s.stage.admit({ bytes: tiny, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  expect(again.reused).toBe(1);
  expect(s.arachnidCalls).toHaveLength(1);
  // Arachnid still decides: its error holds the not-hashable image, its match blocks it.
  const held = await stageWith({ hasher: SINGLE, arachnid: () => new TypeError("fetch failed") });
  await expect(held.stage.admit({ bytes: tiny, mime: "image/png", mediaClass: "image", uploaderUserId: 7 })).rejects.toMatchObject({ knownContent: "held" });
  expect(held.rows).toEqual([]);
  const blocked = await stageWith({ hasher: SINGLE, arachnid: () => "csam" });
  await expect(blocked.stage.admit({ bytes: tiny, mime: "image/png", mediaClass: "image", uploaderUserId: 7 })).rejects.toMatchObject({ knownContent: "blocked" });
  expect(blocked.matches).toHaveLength(1);
  expect(blocked.matches[0].matches.map((x) => x.provider)).toEqual(["arachnid_shield"]);
});

// ---------------------------------------------------------------------------------------------- Part 1b: border
test("Part 1b: two hashes where only the border-removed one matches → match, recording which hash matched", async () => {
  const border = await standIn(a, "border");
  const { m, calls } = await readyMatcher({ decide: (value) => (value === border ? result(true) : result(false)) });
  const answer = await m.match(a, { mime: "image/png", mediaClass: "image" });
  expect(answer.status).toBe(MATCH_STATUS.MATCH);
  expect(answer.matchRef).toMatchObject({ matcher: "photodna", classification: "photodna_match", test: false, hash: "border_removed", matchedHashes: ["border_removed"] });
  expect(answer.matchRef.matches).toEqual([{ source: "Fixture", violations: ["A1"], matchDistance: 0, matchId: "fixture-match-1", hash: "border_removed" }]);
  expect(work(calls).map((x) => x.body.map((v) => v.Value))).toEqual([[await standIn(a, "whole"), border]]);
});

test("Part 1b: a hasher without edgeHashes keeps 2.2.13's single whole-image hash", async () => {
  const border = await standIn(a, "border");
  const { m, calls } = await readyMatcher({ hasher: SINGLE, decide: (value) => (value === border ? result(true) : result(false)) });
  expect((await m.match(a, { mime: "image/png", mediaClass: "image" })).status).toBe(MATCH_STATUS.NO_MATCH);
  expect(work(calls).map((x) => x.body.map((v) => v.Value))).toEqual([[await standIn(a, "whole")]]);
});

test("Part 1b: batches count every hash (≤ 5 per request) and split only between images", async () => {
  const { m, calls } = await readyMatcher();
  const items = [a, b, noBorder, c, d, tiny];
  const answers = await m.matchMany(items.map(asImage));
  expect(answers.map((x) => x.status)).toEqual(Array(6).fill(MATCH_STATUS.NO_MATCH));
  expect(answers[5].reason).toBe("photodna_not_hashable");
  const sent = work(calls).map((x) => x.body.map((v) => v.Value));
  // a(2) + b(2) + noBorder(1) = 5 | c(2) + d(2) = 4; the not-hashable image sends nothing.
  expect(sent).toEqual([
    [await standIn(a, "whole"), await standIn(a, "border"), await standIn(b, "whole"), await standIn(b, "border"), await standIn(noBorder, "whole")],
    [await standIn(c, "whole"), await standIn(c, "border"), await standIn(d, "whole"), await standIn(d, "border")],
  ]);
  const three = await readyMatcher();
  await three.m.matchMany([a, b, c].map(asImage));
  expect(work(three.calls).map((x) => x.body.length)).toEqual([4, 2]);
});

test("Part 1b: each image's answer — any match wins (and records every matching hash), else any error holds, else no_match", async () => {
  const wholeA = await standIn(a, "whole"), borderA = await standIn(a, "border");
  const wholeB = await standIn(b, "whole"), borderB = await standIn(b, "border");
  const wholeC = await standIn(c, "whole"), borderC = await standIn(c, "border");
  const decide = (value) => ({
    [wholeA]: result(false), [borderA]: result(false, { code: 3208 }),             // no match + error → error
    [wholeB]: result(true), [borderB]: result(false, { code: 3004 }),              // match + error → match
    [wholeC]: result(true, { source: "Test" }), [borderC]: result(true),           // test + real → a real match
  })[value] || result(false);
  const { m } = await readyMatcher({ decide });
  const [ra, rb, rc] = await m.matchMany([a, b, c].map(asImage));
  expect(ra).toMatchObject({ status: MATCH_STATUS.ERROR, reason: "status_3208", matchRef: null });
  expect(rb.status).toBe(MATCH_STATUS.MATCH);
  expect(rb.matchRef).toMatchObject({ hash: "whole", matchedHashes: ["whole"], test: false });
  expect(rc.status).toBe(MATCH_STATUS.MATCH);
  expect(rc.matchRef).toMatchObject({ classification: "photodna_match", test: false, hash: "border_removed", matchedHashes: ["whole", "border_removed"] });
  expect(rc.matchRef.matches.map((x) => [x.source, x.hash])).toEqual([["Test", "whole"], ["Fixture", "border_removed"]]);
  // Both hashes the vendor's test image: still the TEST classification (blocked, no suspension, no report).
  const bothTest = await readyMatcher({ decide: () => result(true, { source: "Test" }) });
  const rt = await bothTest.m.match(d, { mime: "image/png", mediaClass: "image" });
  expect(rt.matchRef).toMatchObject({ classification: "test", test: true, matchedHashes: ["whole", "border_removed"] });
});

test("Part 1b: an edgeHashes answer that is not one or two valid hashes is a hash failure (the upload holds)", async () => {
  for (const body of ["return [];", "return ['a', 'b', 'c'];", "return ['not base64!'];", "return 'AAAA';"]) {
    const hasher = Buffer.from(`export default async function () { return { async edgeHash() { return "AAAA"; }, async edgeHashes() { ${body} } }; }`);
    const f = photoFetch();
    const check = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#777777" } }).jpeg().toBuffer();
    const m = createPhotoDnaMatcher({ env: envFor(hasher, check), fetchImpl: async (u, init) => { const x = JSON.parse(init.body); f.calls.push({ body: x }); return ok(x.map((v) => (v.Value === "AAAA" ? result(true, { source: "Test" }) : result(false)))); },
      storage: storageWith({ "hasher.mjs": hasher, "selfcheck.jpg": check }), tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {} });
    await m.start(); m.stop();
    expect(m.status()).toEqual({ state: "ready" }); // the self-check uses edgeHash, the whole-image hash
    const answer = await m.match(a, { mime: "image/png", mediaClass: "image" });
    expect(answer).toMatchObject({ status: MATCH_STATUS.ERROR, reason: "hash_failed" });
    expect(f.calls).toHaveLength(1);
  }
});

test("Part 1b: the self-check stays on the whole-image hash; not-hashable still wins before any request", async () => {
  const { m, calls } = await readyMatcher();
  expect(calls[0].body).toEqual([{ DataRepresentation: "PreHashV2", Value: selfcheckWhole }]);
  expect((await m.match(tiny, { mime: "image/png", mediaClass: "image" }))).toMatchObject({ status: MATCH_STATUS.NO_MATCH, reason: "photodna_not_hashable" });
  expect(work(calls)).toHaveLength(0);
});

// ---------------------------------------------------------------------------------------------- /health window
test("health: each provider's batch latency window, errors by reason and abstentions (no match counts)", async () => {
  const border = await standIn(b, "border");
  const s = await stageWith({ decide: (value) => (value === border ? result(false, { code: 3004 }) : result(false)) });
  await s.stage.admit({ bytes: a, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  await s.stage.admit({ bytes: tiny, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  await expect(s.stage.admit({ bytes: b, mime: "image/png", mediaClass: "image", uploaderUserId: 7 })).rejects.toMatchObject({ knownContent: "held" });
  const providers = s.stage.healthSnapshot().providers;
  expect(Object.keys(providers).sort()).toEqual(["arachnid_shield", "photodna"]);
  expect(providers.photodna).toMatchObject({ window: { batches: 3 }, abstained: { photodna_not_hashable: 1 }, errors: { status_3004: 1 } });
  expect(providers.arachnid_shield).toMatchObject({ window: { batches: 3 }, abstained: {}, errors: {} });
  for (const p of Object.values(providers)) {
    expect(Number.isFinite(p.window.p50Ms) && Number.isFinite(p.window.p95Ms)).toBe(true);
    expect(JSON.stringify(p)).not.toMatch(/match"|matches|classification/);
  }
});
