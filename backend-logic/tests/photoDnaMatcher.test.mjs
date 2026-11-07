// Round 2.2.6 S-02: the PhotoDNA matcher on MOCKS ONLY. The hasher is a STAND-IN written here (it returns the
// base64 of a SHA-256 of the decoded pixels); it is not Microsoft's code and no SDK file is read. Every HTTP answer
// is a mocked response shaped like the public "Match Hash" reference; no request leaves this process. The only
// image bytes are generated solid-colour images. No real hash, test value or evaluation result appears here.
import { test } from "vitest";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const pdna = await import("../mediaArch/knownContent/matchers/photoDna.js");
const { createPhotoDnaMatcher, parsePhotoDnaPins, photoDnaMatchUrl, photoDnaConfig, interpretPhotoDnaResponse, loadPhotoDnaBundle } = pdna;
const { MATCH_STATUS, assertMatcher } = await import("../mediaArch/knownContent/contract.js");
const { createMatcherRegistry } = await import("../mediaArch/knownContent/matchers/index.js");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");

const KEY = "fixture-photodna-SUBSCRIPTION-KEY-must-never-appear";
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const solid = (hex) => sharp({ create: { width: 8, height: 8, channels: 3, background: hex } }).png().toBuffer();
const red = await solid("#cc2222"), blue = await solid("#2222cc"), green = await solid("#22aa66");
const selfcheck = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#777777" } }).jpeg().toBuffer();
// The stand-in hasher: decode() must work, and the "hash" is base64(sha256(pixels)). Not Microsoft's algorithm.
const HASHER = `import crypto from "node:crypto";
export default async function createHasher({ dir }) {
  if (!dir) throw new Error("no dir");
  return { async edgeHash({ bytes, mime, decode }) {
    const { data, width, height, channels } = await decode();
    if (!width || !height || channels !== 3 || data.length !== width * height * 3) throw new Error("decode shape");
    return crypto.createHash("sha256").update(data).digest("base64");
  } };
}`;
const hasherBytes = Buffer.from(HASHER);
const PINS = `hasher.mjs=${sha(hasherBytes)}, selfcheck.jpg=${sha(selfcheck)}`;
const ENV = { PHOTODNA_SUBSCRIPTION_KEY: KEY, PHOTODNA_ENDPOINT: "https://photodna.example.invalid/photodna/v1.0", PHOTODNA_RUNTIME_PINS: PINS,
  RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const standInHash = async (bytes) => {
  const { data } = await sharp(bytes).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return crypto.createHash("sha256").update(data).digest("base64");
};
const selfcheckHash = await standInHash(selfcheck);

function storageWith(files) {
  const downloads = [];
  return { downloads, from(bucket) {
    assert.equal(bucket, "photodna-runtime");
    return { async download(name) {
      downloads.push(name);
      if (!files[name]) return { data: null, error: { message: "not found" } };
      return { data: { arrayBuffer: async () => files[name] }, error: null };
    } };
  } };
}
const ok = (results, trackingId = "fixture-tracking") => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ TrackingId: trackingId, MatchResults: results }) });
const http = (status, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (n) => headers[String(n).toLowerCase()] ?? null }, json: async () => ({}) });
const result = (isMatch, { code = 3000, source = "Fixture", violations = ["A1"], distance = 0 } = {}) => ({
  Status: { Code: code, Description: code === 3000 ? "OK" : "x", Exception: null }, ContentId: null, IsMatch: isMatch,
  MatchDetails: { AdvancedInfo: [], MatchFlags: isMatch ? [{ AdvancedInfo: [{ Key: "MatchId", Value: "fixture-match-1" }], Source: source, Violations: violations, MatchDistance: distance }] : [] },
  XPartnerCustomerId: null, TrackingId: "fixture-item-tracking" });

/** A fetch that answers the self-check (its hash) with a Source "Test" match and other hashes by `decide`. */
function photoFetch(decide = () => result(false), { selfcheckAnswer = () => result(true, { source: "Test", violations: [] }) } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, init, body });
    if (body.length === 1 && body[0].Value === selfcheckHash) return ok([selfcheckAnswer()]);
    const answers = [];
    for (const item of body) answers.push(await decide(item.Value));
    return answers[0]?.status ? answers[0] : ok(answers);
  };
  return { fetchImpl, calls };
}
const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "rora-pdna-test-"));
async function readyMatcher({ decide, fetchOverride, env = ENV, alarms = [], logs = [], sleeps = [], now } = {}) {
  const f = fetchOverride || photoFetch(decide);
  const storage = storageWith({ "hasher.mjs": hasherBytes, "selfcheck.jpg": selfcheck });
  const m = createPhotoDnaMatcher({ env, fetchImpl: f.fetchImpl, storage, tmpRoot: tmpRoot(), autoStart: false,
    alarm: async (a) => { alarms.push(a); }, log: { warn: (...a) => logs.push(a) }, sleepImpl: async (ms) => { sleeps.push(ms); }, ...(now ? { now } : {}) });
  await m.start(); m.stop();
  return { m, calls: f.calls, storage, alarms, logs, sleeps };
}

test("configuration: OFF, partial (each reason) and configured; pins and endpoint are validated", () => {
  assert.deepEqual(photoDnaConfig({}), { state: "off" });
  assert.equal(photoDnaConfig({ PHOTODNA_RUNTIME_PINS: PINS }).reason, "photodna_partial_configuration");
  assert.equal(photoDnaConfig({ ...ENV, PHOTODNA_ENDPOINT: "http://photodna.example.invalid" }).reason, "photodna_endpoint_invalid");
  assert.equal(photoDnaConfig({ ...ENV, PHOTODNA_RUNTIME_PINS: "hasher.mjs=abc" }).reason, "photodna_pins_invalid");
  assert.equal(photoDnaConfig(ENV).state, "configured");
  assert.equal(parsePhotoDnaPins(`hasher.mjs=${"a".repeat(64)}`), null, "selfcheck.jpg is required");
  assert.equal(parsePhotoDnaPins(`../hasher.mjs=${"a".repeat(64)} selfcheck.jpg=${"b".repeat(64)}`), null, "no path names");
  assert.equal(parsePhotoDnaPins(`hasher.mjs=${"a".repeat(64)}\nselfcheck.jpg=${"B".repeat(64)}\nengine.wasm=${"c".repeat(64)}`).size, 3);
  assert.equal(photoDnaMatchUrl("https://api.example.invalid/photodna/v1.0/"), "https://api.example.invalid/photodna/v1.0/MatchHash?enhance=false");
  assert.equal(photoDnaMatchUrl("https://api.example.invalid/photodna/v1.0/MatchHash"), "https://api.example.invalid/photodna/v1.0/MatchHash?enhance=false");
  for (const bad of ["https://u:p@api.example.invalid/x", "https://api.example.invalid/x?k=1", "ftp://api.example.invalid/x", "not a url"]) assert.equal(photoDnaMatchUrl(bad), null, bad);
});

test("ON: the bundle is downloaded by pin, checked, written privately and imported; the self-check makes it ready", async () => {
  const { m, calls, storage } = await readyMatcher();
  assertMatcher(m);
  assert.deepEqual(m.status(), { state: "ready" });
  assert.deepEqual(storage.downloads.sort(), ["hasher.mjs", "selfcheck.jpg"]);
  assert.equal(calls.length, 1, "one self-check request");
  assert.equal(calls[0].url, "https://photodna.example.invalid/photodna/v1.0/MatchHash?enhance=false");
  assert.equal(calls[0].init.method, "POST"); assert.equal(calls[0].init.redirect, "error");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.equal(calls[0].init.headers["Ocp-Apim-Subscription-Key"], KEY);
  assert.deepEqual(calls[0].body, [{ DataRepresentation: "PreHashV2", Value: selfcheckHash }]);
  assert.equal(m.mediaClasses.has("image") && !m.mediaClasses.has("video") && !m.mediaClasses.has("animated_image"), true);
});

test("bundle refusals: a wrong pin, a missing file, a hasher without the contract; each holds and alarms", async () => {
  for (const [files, reason] of [
    [{ "hasher.mjs": Buffer.from(HASHER + "\n// changed"), "selfcheck.jpg": selfcheck }, "photodna_bundle_pin_mismatch"],
    [{ "hasher.mjs": hasherBytes }, "photodna_bundle_unavailable"],
  ]) {
    const alarms = [];
    const m = createPhotoDnaMatcher({ env: ENV, fetchImpl: photoFetch().fetchImpl, storage: storageWith(files), tmpRoot: tmpRoot(), autoStart: false, alarm: async (a) => { alarms.push(a); } });
    await m.start(); m.stop();
    assert.deepEqual(m.status(), { state: "not_ready", reason });
    const r = await m.match(red, { mime: "image/png", mediaClass: "image" });
    assert.equal(r.status, MATCH_STATUS.ERROR); assert.equal(r.reason, reason);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(alarms.map((a) => a.reason), [reason]);
  }
  const bad = Buffer.from("export default async function () { return {}; }");
  const m = createPhotoDnaMatcher({ env: { ...ENV, PHOTODNA_RUNTIME_PINS: `hasher.mjs=${sha(bad)},selfcheck.jpg=${sha(selfcheck)}` }, fetchImpl: photoFetch().fetchImpl,
    storage: storageWith({ "hasher.mjs": bad, "selfcheck.jpg": selfcheck }), tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {} });
  await m.start(); m.stop();
  assert.equal(m.status().reason, "photodna_hasher_contract");
});

test("the private temp directory is 0700 and every file 0600", async () => {
  const root = tmpRoot();
  const loaded = await loadPhotoDnaBundle({ pins: parsePhotoDnaPins(PINS), storage: storageWith({ "hasher.mjs": hasherBytes, "selfcheck.jpg": selfcheck }), tmpRoot: root });
  assert.equal(fs.statSync(loaded.dir).mode & 0o777, 0o700);
  for (const name of ["hasher.mjs", "selfcheck.jpg"]) assert.equal(fs.statSync(path.join(loaded.dir, name)).mode & 0o777, 0o600);
});

test("a failed self-check (no Test match) is not ready: images hold and the alarm fires", async () => {
  const alarms = [];
  const f = photoFetch(() => result(false), { selfcheckAnswer: () => result(false) });
  const m = createPhotoDnaMatcher({ env: ENV, fetchImpl: f.fetchImpl, storage: storageWith({ "hasher.mjs": hasherBytes, "selfcheck.jpg": selfcheck }), tmpRoot: tmpRoot(), autoStart: false, alarm: async (a) => { alarms.push(a); } });
  await m.start(); m.stop();
  assert.deepEqual(m.status(), { state: "not_ready", reason: "photodna_self_check_failed" });
  assert.equal((await m.match(red, { mime: "image/png", mediaClass: "image" })).status, MATCH_STATUS.ERROR);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(alarms.length, 1);
});

test("classification: 3000 + IsMatch true is a match with Source, Violations, MatchDistance, MatchId and TrackingId; false is no_match; other codes and shapes are errors", async () => {
  const redHash = await standInHash(red);
  const { m } = await readyMatcher({ decide: (value) => (value === redHash ? result(true, { violations: ["A1", "B2"], distance: 3 }) : result(false)) });
  const hit = await m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(hit.status, MATCH_STATUS.MATCH); assert.equal(hit.provider, "photodna");
  assert.deepEqual(hit.matchRef, { matcher: "photodna", classification: "photodna_match", test: false, trackingId: "fixture-item-tracking",
    matches: [{ source: "Fixture", violations: ["A1", "B2"], matchDistance: 3, matchId: "fixture-match-1" }] });
  assert.equal((await m.match(blue, { mime: "image/png", mediaClass: "image" })).status, MATCH_STATUS.NO_MATCH);
  for (const code of [3002, 3004, 3206, 3208]) assert.equal(interpretPhotoDnaResponse({ MatchResults: [result(false, { code })] }, 1)[0].reason, `status_${code}`);
  assert.equal(interpretPhotoDnaResponse({ MatchResults: [result(true, { source: "Test" })] }, 1)[0].matchRef.test, true, "the vendor test class");
  assert.equal(interpretPhotoDnaResponse({ MatchResults: [] }, 1)[0].reason, "response_count_mismatch");
  assert.equal(interpretPhotoDnaResponse([], 1)[0].reason, "response_not_match_hash");
  assert.equal(interpretPhotoDnaResponse({ MatchResults: [{ Status: { Code: 3000 } }] }, 1)[0].reason, "is_match_missing");
});

test("batching: one upload's images go up to 5 per request, by position; a short answer fails the whole request closed", async () => {
  const { m, calls } = await readyMatcher({ decide: () => result(false) });
  const images = await Promise.all(["#101010", "#202020", "#303030", "#404040", "#505050", "#606060", "#707070"].map(solid));
  const answers = await m.matchMany(images.map((bytes) => ({ bytes, mime: "image/png", mediaClass: "image" })));
  assert.deepEqual(answers.map((a) => a.status), Array(7).fill(MATCH_STATUS.NO_MATCH));
  const work = calls.slice(1);
  assert.deepEqual(work.map((c) => c.body.length), [5, 2]);
  assert.deepEqual(work.flatMap((c) => c.body.map((b) => b.Value)), await Promise.all(images.map(standInHash)), "request order = item order");
  const short = await readyMatcher({ fetchOverride: { calls: [], fetchImpl: async (_u, init) => { const body = JSON.parse(init.body); return body[0].Value === selfcheckHash ? ok([result(true, { source: "Test" })]) : ok([result(false)]); } } });
  const shorted = await short.m.matchMany([red, blue].map((bytes) => ({ bytes, mime: "image/png" })));
  assert.deepEqual(shorted.map((a) => a.reason), ["response_count_mismatch", "response_count_mismatch"]);
});

test("throttle: at most 5 requests start in any rolling second", async () => {
  let t = 0;
  const waits = [], starts = [];
  const base = photoFetch(() => result(false));
  const timed = createPhotoDnaMatcher({ env: ENV, fetchImpl: async (u, init) => { starts.push(t); return base.fetchImpl(u, init); },
    storage: storageWith({ "hasher.mjs": hasherBytes, "selfcheck.jpg": selfcheck }), tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {},
    now: () => t, sleepImpl: async (ms) => { waits.push(ms); t += ms; } });
  await timed.start(); timed.stop(); // the self-check is the first request, at t=0
  const images = await Promise.all(["#111111", "#222222", "#333333", "#444444", "#555555", "#666666"].map(solid));
  // Six separate uploads at the same instant: six more requests.
  await Promise.all(images.map((bytes) => timed.match(bytes, { mime: "image/png", mediaClass: "image" })));
  assert.equal(starts.length, 7);
  for (let i = 0; i + 5 < starts.length; i += 1) assert.equal(starts[i + 5] - starts[i] >= 1000, true, `requests ${i}..${i + 5} span a second`);
  assert.equal(waits.length >= 1 && waits.every((ms) => ms > 0 && ms <= 1000), true);
});

test("errors: 429 Retry-After within budget retries; a long one holds now; 5xx retries then errors; timeouts and network errors hold", async () => {
  let n = 0;
  const seq = (answers) => ({ calls: [], fetchImpl: async (_u, init) => {
    const body = JSON.parse(init.body);
    if (body.length === 1 && body[0].Value === selfcheckHash) return ok([result(true, { source: "Test" })]);
    const next = answers[Math.min(n++, answers.length - 1)];
    if (next instanceof Error) throw next;
    return next;
  } });
  n = 0; let r = await (await readyMatcher({ fetchOverride: seq([http(429, { "retry-after": "1" }), ok([result(false)])]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.status, MATCH_STATUS.NO_MATCH); assert.equal(r.attempts, 2);
  n = 0; r = await (await readyMatcher({ fetchOverride: seq([http(429, { "retry-after": "30" })]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.reason, "rate_limited"); assert.equal(r.attempts, 1);
  n = 0; r = await (await readyMatcher({ fetchOverride: seq([http(503)]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.reason, "http_503"); assert.equal(r.attempts, 3);
  n = 0; r = await (await readyMatcher({ fetchOverride: seq([http(401)]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.reason, "http_401"); assert.equal(r.attempts, 1);
  n = 0; r = await (await readyMatcher({ fetchOverride: seq([Object.assign(new Error("aborted"), { name: "AbortError" })]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.reason, "timeout");
  n = 0; r = await (await readyMatcher({ fetchOverride: seq([new TypeError("fetch failed")]) })).m.match(red, { mime: "image/png", mediaClass: "image" });
  assert.equal(r.reason, "network_error");
});

// The stage: Arachnid (mocked) plus PhotoDNA (ready stand-in) on the real admission stage.
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const STAGE_ENV = { ...ENV, ARACHNID_SHIELD_USERNAME: "fixture-u", ARACHNID_SHIELD_PASSWORD: "fixture-p", RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }) };
const bucketDb = () => ({ storage: { getBucket: async () => ({ data: { public: false }, error: null }) },
  rpc: async (name) => ({ data: name === "known_content_evidence_store_ready_v1" ? true : null, error: null }) });
async function stageWith({ decide = () => result(false), selfcheckAnswer, extractParts } = {}) {
  const arachnidCalls = [];
  const photo = photoFetch(decide, selfcheckAnswer ? { selfcheckAnswer } : {});
  const fetchImpl = async (url, init) => {
    if (String(url).includes("photodna")) return photo.fetchImpl(url, init);
    arachnidCalls.push({ url, mime: init.headers["Content-Type"] });
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ sha1_base32: "FIXTURE", sha256_hex: "00", size_bytes: 1, classification: "no-known-match", match_type: null, near_match_details: [] }) };
  };
  const registry = createMatcherRegistry({ env: STAGE_ENV, fetchImpl, sleepImpl: async () => {},
    photoDna: { storage: storageWith({ "hasher.mjs": hasherBytes, "selfcheck.jpg": selfcheck }), tmpRoot: tmpRoot(), autoStart: false, alarm: async () => {} } });
  const photoMatcher = registry.all.find((m) => m.id === "photodna");
  await photoMatcher.start(); photoMatcher.stop();
  const matches = [];
  const stage = createKnownContentStage({ env: STAGE_ENV, db: bucketDb(), registry, log: { warn() {}, error() {}, info() {} }, verdictCache: false,
    handleMatch: async (args) => { matches.push(args); }, health: createKnownContentHealth({ env: STAGE_ENV, send: async () => ({ sent: true }) }),
    ...(extractParts ? { extractParts } : {}) });
  return { stage, matches, arachnidCalls, photoCalls: photo.calls, registry };
}

test("stage: a still image goes to Arachnid AND PhotoDNA; a PhotoDNA match blocks with its details; health shows its state", async () => {
  const redHash = await standInHash(red);
  const { stage, matches, arachnidCalls, photoCalls, registry } = await stageWith({ decide: (v) => (v === redHash ? result(true) : result(false)) });
  assert.deepEqual(registry.enabled.map((m) => m.id), ["arachnid_shield", "photodna"]);
  assert.deepEqual(registry.describe().find((d) => d.provider === "photodna"), { provider: "photodna", enabled: true, state: "ready" });
  const clean = await stage.admit({ bytes: blue, mime: "image/png", mediaClass: "image", uploaderUserId: 7 });
  assert.deepEqual(clean.providers, ["arachnid_shield", "photodna"]);
  assert.equal(arachnidCalls.length, 1); assert.equal(photoCalls.length, 2);
  await assert.rejects(stage.admit({ bytes: red, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), (e) => e.knownContent === "blocked");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].matches[0].provider, "photodna");
  assert.deepEqual(matches[0].matches[0].matchRef.matches[0], { source: "Fixture", violations: ["A1"], matchDistance: 0, matchId: "fixture-match-1" });
});

test("stage: a video stays on Arachnid only; its cover image goes to both", async () => {
  const { stage, arachnidCalls, photoCalls } = await stageWith({ extractParts: async () => ({ outcome: "parts", parts: [{ bytes: green, mime: "image/png", kind: "cover", index: 0 }] }) });
  const before = photoCalls.length;
  await stage.admit({ bytes: Buffer.from("fixture-video-bytes"), mime: "video/mp4", mediaClass: "video", uploaderUserId: 7 });
  assert.deepEqual(arachnidCalls.map((c) => c.mime), ["video/mp4", "image/png"]);
  assert.equal(photoCalls.length - before, 1, "only the cover went to PhotoDNA");
  assert.equal(photoCalls.at(-1).body.length, 1);
});

test("stage: PhotoDNA not ready holds an image but not a cover-less video (fail closed for images)", async () => {
  const { stage } = await stageWith({ selfcheckAnswer: () => result(false), extractParts: async () => ({ outcome: "parts", parts: [] }) });
  await assert.rejects(stage.admit({ bytes: red, mime: "image/png", mediaClass: "image", uploaderUserId: 7 }), (e) => e.knownContent === "held");
  const video = await stage.admit({ bytes: Buffer.from("fixture-video-bytes"), mime: "video/mp4", mediaClass: "video", uploaderUserId: 7 });
  assert.equal(video.scanned, true);
});

test("the subscription key never appears in a log, an answer, an alarm or the matcher's description", async () => {
  const { m, logs, alarms } = await readyMatcher({ decide: () => result(false) });
  const answers = [await m.match(red, { mime: "image/png", mediaClass: "image" })];
  const bad = createPhotoDnaMatcher({ env: { ...ENV, PHOTODNA_RUNTIME_PINS: "broken" }, autoStart: false, alarm: async (a) => { alarms.push(a); }, log: { warn: (...a) => logs.push(a) } });
  answers.push(await bad.match(red, { mime: "image/png", mediaClass: "image" }));
  await new Promise((resolve) => setImmediate(resolve));
  const text = JSON.stringify({ logs, alarms, answers, d1: m.describe(), d2: bad.describe(), s: m.status() });
  assert.equal(text.includes(KEY), false);
});

test("pins tool: prints one name=sha256 line for the files in a folder (benign generated files)", async () => {
  const dir = tmpRoot();
  fs.writeFileSync(path.join(dir, "hasher.mjs"), "fixture");
  fs.writeFileSync(path.join(dir, "selfcheck.jpg"), selfcheck);
  const { execFileSync } = await import("node:child_process");
  const out = execFileSync(process.execPath, [path.join(import.meta.dirname, "../scripts/photodna-pins.mjs"), dir], { encoding: "utf8" }).trim();
  assert.equal(out, `PHOTODNA_RUNTIME_PINS=hasher.mjs=${sha(Buffer.from("fixture"))},selfcheck.jpg=${sha(selfcheck)}`);
  assert.notEqual(parsePhotoDnaPins(out.slice("PHOTODNA_RUNTIME_PINS=".length)), null);
});
