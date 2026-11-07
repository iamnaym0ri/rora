// Round 2.2.6 S-03: the automated NCMEC CyberTipline reporter on MOCKS ONLY. Every NCMEC answer is a mocked XML
// response shaped from the public documentation (report.cybertip.org/ispws/documentation); no request leaves the
// process and nothing reaches NCMEC. The "file" bytes are a benign generated buffer. The claim/advance functions are a
// small JS model of migration 44 (the SQL itself is proven in ncmecReportState.pgproof.mjs).
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const n = await import("../mediaArch/knownContent/reporters/ncmecCyberTipline.js");
const { activeReporter, reporterMode } = await import("../mediaArch/knownContent/reporters/index.js");
const { deliverKnownContentAlerts } = await import("../mediaArch/knownContent/matchHandling.js");

const USER = "fixture-ncmec-user", PASS = "fixture-ncmec-PASSWORD-must-never-appear";
const ENV = { NCMEC_CYBERTIP_USERNAME: USER, NCMEC_CYBERTIP_PASSWORD: PASS, NCMEC_CYBERTIP_ENVIRONMENT: "test", RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const BASIC = `Basic ${Buffer.from(`${USER}:${PASS}`).toString("base64")}`;
const BYTES = Buffer.from("benign generated fixture bytes, not an image");
const MD5 = crypto.createHash("md5").update(BYTES).digest("hex");
const CASE = "RORA-00000000-0000-4000-8000-000000000001";
const xml = (root, fields) => `<?xml version="1.0" encoding="UTF-8"?><${root}>${Object.entries(fields).map(([k, v]) => `<${k}>${v}</${k}>`).join("")}</${root}>`;
const ok = (fields) => ({ status: 200, text: async () => xml("reportResponse", { responseCode: 0, responseDescription: "Success", ...fields }) });
const code = (c) => ({ status: 200, text: async () => xml("reportResponse", { responseCode: c, responseDescription: "x" }) });
const done = (c = 0) => ({ status: 200, text: async () => xml("reportDoneResponse", { responseCode: c, reportId: "4242" }) });

/** A JS model of migration 44's claim / advance / list_stale (eligibility, lease, transitions, finish recording). */
function stateDb({ cases = { [CASE]: {} }, failAdvance = false } = {}) {
  const rows = Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, { origin: "specialist_match", state: "awaiting_external_report", external_report_status: "not_reported", ncmec_report_state: null, ncmec_detail: {}, ...v }]));
  let clock = 0;
  const live = (r) => r.lease > clock;
  const rpc = async (name, a) => {
    const r = rows[a.p_case];
    if (name === "list_stale_ncmec_reports_v1") return { data: Object.entries(rows).filter(([, x]) => ["claimed", "opened", "uploaded", "described"].includes(x.ncmec_report_state) && !live(x)).map(([k, x]) => ({ case_reference: k, ncmec_report_state: x.ncmec_report_state, ncmec_environment: x.ncmec_environment })), error: null };
    if (name === "claim_ncmec_report_v1") {
      if (!r || r.origin !== "specialist_match") return { data: null, error: null };
      if (r.ncmec_report_state == null && r.external_report_status !== "not_reported") return { data: null, error: null };
      if (["finished", "manual"].includes(r.ncmec_report_state) || (r.ncmec_report_state && (live(r) || r.ncmec_environment !== a.p_environment))) return { data: null, error: null };
      const reclaimed = r.ncmec_report_state != null;
      Object.assign(r, { ncmec_report_state: r.ncmec_report_state || "claimed", ncmec_environment: a.p_environment, token: crypto.randomUUID(), lease: clock + 600 });
      return { data: { token: r.token, state: r.ncmec_report_state, reclaimed, reportId: r.ncmec_report_id ?? null, environment: a.p_environment, detail: r.ncmec_detail }, error: null };
    }
    if (name === "advance_ncmec_report_v1") {
      if (failAdvance) return { data: null, error: { code: "08006" } };
      if (!r || r.token !== a.p_token || !live(r)) return { data: null, error: { message: "ncmec_claim_lost" } };
      const allowed = [["claimed", "opened"], ["opened", "uploaded"], ["uploaded", "described"], ["described", "finished"]].some(([f, t]) => f === r.ncmec_report_state && t === a.p_state)
        || (a.p_state === "manual" && ["claimed", "opened", "uploaded", "described"].includes(r.ncmec_report_state));
      if (!allowed) return { data: null, error: { message: "ncmec_transition_invalid" } };
      if (a.p_state === "opened") r.ncmec_report_id = a.p_report_id;
      r.ncmec_report_state = a.p_state; r.ncmec_detail = { ...r.ncmec_detail, ...a.p_detail };
      if (["finished", "manual"].includes(a.p_state)) { r.token = null; r.lease = null; } else r.lease = clock + 600;
      if (a.p_state === "finished" && r.ncmec_environment === "production" && r.external_report_status === "not_reported") Object.assign(r, { external_report_status: "reported", external_report_reference: r.ncmec_report_id });
      return { data: a.p_state, error: null };
    }
    return { data: null, error: { code: "PGRST202" } };
  };
  const from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { username: "fixture_uploader" }, error: null }) }) }) });
  return { db: { rpc, from }, rows, expire: () => { clock += 10_000; } };
}
function npcFetch(answers) {
  const calls = [];
  const queue = { ...answers };
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname.replace(/^\/ispws/, "");
    calls.push({ url, path, init });
    const next = Array.isArray(queue[path]) ? queue[path].shift() : queue[path];
    if (next instanceof Error) throw next;
    if (typeof next === "function") return next(init);
    if (!next) throw new Error(`unexpected ${path}`);
    return next;
  };
  return { fetchImpl, calls };
}
const happy = () => ({ "/submit": ok({ reportId: "4242" }), "/upload": ok({ reportId: "4242", fileId: "f-77", hash: MD5 }), "/fileinfo": ok({ reportId: "4242" }), "/finish": done(0), "/retract": ok({ reportId: "4242" }) });
function reporter({ answers = happy(), env = ENV, state = stateDb(), alerts = [], logs = [] } = {}) {
  const f = npcFetch(answers);
  const r = n.createNcmecReporter({ env, db: state.db, fetchImpl: f.fetchImpl, background: false, sleepImpl: async () => {},
    manualAlert: async (a) => { alerts.push(a); }, log: { warn: (...a) => logs.push(a), error: (...a) => logs.push(a), info: (...a) => logs.push(a) },
    now: () => new Date("2026-11-07T12:00:00Z") });
  return { r, calls: f.calls, state, alerts, logs };
}
const record = (over = {}) => ({ caseReference: CASE, evidenceId: "e-1", bytes: BYTES, mime: "image/png", uploaderUserId: 77, occurredAt: "2026-11-07T11:59:00.000Z",
  uploadContext: { ip: "203.0.113.9", receivedAt: "2026-11-07T11:58:59.000Z" }, matches: [{ provider: "photodna", matchRef: { matches: [{ violations: ["B1"] }] } }], ...over });

test("configuration: OFF and partial use the manual reporter unchanged; all three set use the automated one", () => {
  assert.equal(activeReporter({ env: {} }).id, "manual-cybertipline");
  assert.equal(activeReporter({ env: { NCMEC_CYBERTIP_USERNAME: "x" }, log: { warn() {} } }).id, "manual-cybertipline");
  assert.equal(activeReporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "staging" }, log: { warn() {} } }).id, "manual-cybertipline");
  const auto = activeReporter({ env: ENV, db: stateDb().db });
  assert.equal(auto.id, "ncmec-cybertipline"); assert.equal(auto.mode, "automated"); assert.equal(auto.environment, "test");
  assert.deepEqual(reporterMode(ENV), { mode: "automated", environment: "test" });
  assert.deepEqual(reporterMode({}), { mode: "manual" });
  assert.equal(n.ncmecConfig({ ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "PRODUCTION" }).base, "https://report.cybertip.org/ispws");
  assert.equal(n.ncmecConfig(ENV).base, "https://exttest.cybertip.org/ispws");
});

test("XML: documented element order, escaping, a past ISO time with Z, nobody viewed the file", () => {
  const report = n.buildReportXml({ incidentDateTime: n.ncmecDateTime("2026-11-07T11:59:00.123Z", new Date("2026-11-07T12:00:00Z")), reported: { espIdentifier: "77", screenName: "a<b&c", ipAddress: "203.0.113.9", ipDateTime: "2026-11-07T11:58:59Z" } });
  assert.match(report, /^<\?xml version="1.0" encoding="UTF-8"\?><report [^>]*xsi:noNamespaceSchemaLocation="https:\/\/report.cybertip.org\/ispws\/xsd">/);
  const order = ["<incidentSummary>", "<incidentType>Child Pornography (possession, manufacture, and distribution)</incidentType>", "<incidentDateTime>2026-11-07T11:59:00Z</incidentDateTime>",
    "<reporter><reportingPerson><email>rora-contact@rorasocial.com</email></reportingPerson></reporter>", "<personOrUserReported><espIdentifier>77</espIdentifier><screenName>a&lt;b&amp;c</screenName>",
    "<ipCaptureEvent><ipAddress>203.0.113.9</ipAddress><eventName>Upload</eventName><dateTime>2026-11-07T11:58:59Z</dateTime></ipCaptureEvent>"];
  let at = -1; for (const piece of order) { const i = report.indexOf(piece); assert.ok(i > at, piece); at = i; }
  assert.equal(n.ncmecDateTime("2099-01-01T00:00:00Z", new Date("2026-11-07T12:00:00Z")), "2026-11-07T12:00:00Z", "never in the future");
  const details = n.buildFileDetailsXml({ reportId: "4242", fileId: "f-77", publiclyAvailable: false, industryClassification: "B1" });
  assert.match(details, /<reportId>4242<\/reportId><fileId>f-77<\/fileId><fileViewedByEsp>false<\/fileViewedByEsp><exifViewedByEsp>false<\/exifViewedByEsp><publiclyAvailable>false<\/publiclyAvailable><industryClassification>B1<\/industryClassification><\/fileDetails>$/);
  assert.doesNotMatch(n.buildFileDetailsXml({ reportId: "1", fileId: "2", industryClassification: "Z9" }), /industryClassification/);
  assert.match(n.buildFileDetailsXml({ reportId: "1", fileId: "2", publiclyAvailable: true }), /<publiclyAvailable>true<\/publiclyAvailable>/);
  assert.deepEqual(n.parseNcmecResponse(xml("reportResponse", { responseCode: 0, reportId: 9, fileId: "x", hash: "AB" })), { responseCode: 0, reportId: "9", fileId: "x", hash: "AB" });
  assert.equal(n.parseNcmecResponse("<html>gateway</html>"), null);
});

test("happy path: submit, upload (MD5 checked), fileinfo, finish, in order, with Basic auth to the TEST base", async () => {
  const { r, calls, state, alerts } = reporter();
  assert.deepEqual(await r.file(record()), { state: "reporting", provider: "ncmec-cybertipline", environment: "test" });
  assert.deepEqual(calls.map((c) => c.path), ["/submit", "/upload", "/fileinfo", "/finish"]);
  for (const c of calls) { assert.equal(c.url.startsWith("https://exttest.cybertip.org/ispws/"), true); assert.equal(c.init.headers.Authorization, BASIC); assert.equal(c.init.redirect, "error"); }
  assert.equal(calls[0].init.headers["Content-Type"], "text/xml; charset=utf-8"); assert.match(calls[0].init.body, /<screenName>fixture_uploader<\/screenName>/);
  const form = calls[1].init.body; assert.equal(form.get("id"), "4242");
  assert.deepEqual(Buffer.from(await form.get("file").arrayBuffer()), BYTES);
  assert.match(calls[2].init.body, /<reportId>4242<\/reportId><fileId>f-77<\/fileId>.*<fileViewedByEsp>false<\/fileViewedByEsp>/);
  assert.equal(calls[3].init.body, "id=4242");
  assert.equal(state.rows[CASE].ncmec_report_state, "finished"); assert.equal(state.rows[CASE].ncmec_report_id, "4242");
  assert.equal(state.rows[CASE].external_report_status, "not_reported", "a TEST report does not record a real report");
  assert.equal(state.rows[CASE].ncmec_detail.md5, MD5); assert.deepEqual(alerts, []);
});

test("production: a finished report records the NCMEC report id on the case", async () => {
  const { r, state } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" } });
  await r.file(record());
  assert.equal(state.rows[CASE].external_report_status, "reported"); assert.equal(state.rows[CASE].external_report_reference, "4242");
});

test("exactly one report per case: a second match on the same case starts nothing", async () => {
  const { r, calls } = reporter();
  await r.file(record()); const sent = calls.length;
  assert.equal((await r.file(record())).automated, "not_claimed");
  assert.equal(calls.length, sent);
});

test("failures fall back to manual (the owner files by hand) and retract an opened report", async () => {
  const cases = [
    [{ ...happy(), "/submit": code(4100) }, "submit_refused_4100", []],
    [{ ...happy(), "/submit": new TypeError("fetch failed") }, "submit_unknown", []],
    [{ ...happy(), "/upload": ok({ reportId: "4242", fileId: "f-77", hash: "0".repeat(32) }) }, "upload_hash_mismatch", ["/retract"]],
    [{ ...happy(), "/upload": Object.assign(new Error("aborted"), { name: "AbortError" }) }, "upload_unknown", ["/retract"]],
    [{ ...happy(), "/fileinfo": code(4110) }, "fileinfo_refused_4110", ["/retract"]],
    [{ ...happy(), "/finish": done(1300) }, "finish_refused_1300", ["/retract"]],
  ];
  for (const [answers, reason, after] of cases) {
    const { r, calls, state, alerts } = reporter({ answers });
    await r.file(record());
    assert.equal(state.rows[CASE].ncmec_report_state, "manual", reason);
    assert.equal(state.rows[CASE].ncmec_detail.failure, reason);
    assert.deepEqual(alerts.map((a) => a.reason), [reason]);
    assert.deepEqual(calls.map((c) => c.path).filter((p) => p === "/retract"), after, reason);
  }
});

test("a finish whose outcome is unknown is never handed over as unreported; recovery finishes it (5102 = finished)", async () => {
  const st = stateDb();
  const first = reporter({ answers: { ...happy(), "/finish": [new TypeError("x"), new TypeError("x")] }, state: st });
  await first.r.file(record());
  assert.equal(st.rows[CASE].ncmec_report_state, "described"); assert.deepEqual(first.alerts, []);
  st.expire();
  const later = reporter({ answers: { "/finish": done(5102) }, state: st });
  assert.deepEqual(await later.r.recover(), { finished: 1, manual: 0, pending: 0 });
  assert.equal(st.rows[CASE].ncmec_report_state, "finished");
});

test("recovery: claimed (submit unknown) → manual; opened (no bytes after a crash) → retract and manual; uploaded → fileinfo and finish", async () => {
  const C2 = "RORA-00000000-0000-4000-8000-000000000002", C3 = "RORA-00000000-0000-4000-8000-000000000003";
  const st = stateDb({ cases: { [CASE]: { ncmec_report_state: "claimed", ncmec_environment: "test", token: "t", lease: -1 },
    [C2]: { ncmec_report_state: "opened", ncmec_environment: "test", ncmec_report_id: "5", token: "t", lease: -1 },
    [C3]: { ncmec_report_state: "uploaded", ncmec_environment: "test", ncmec_report_id: "6", ncmec_detail: { fileId: "f-6", publiclyAvailable: false }, token: "t", lease: -1 } } });
  const { r, calls, alerts } = reporter({ state: st, answers: { "/retract": ok({ reportId: "5" }), "/fileinfo": ok({ reportId: "6" }), "/finish": done(0) } });
  assert.deepEqual(await r.recover(), { finished: 1, manual: 2, pending: 0 });
  assert.equal(st.rows[CASE].ncmec_detail.failure, "recovered_submit_unknown");
  assert.equal(st.rows[C2].ncmec_detail.failure, "recovered_without_bytes"); assert.equal(st.rows[C2].ncmec_detail.retract, "retracted");
  assert.equal(st.rows[C3].ncmec_report_state, "finished");
  assert.deepEqual(calls.map((c) => c.path), ["/retract", "/fileinfo", "/finish"]);
  assert.equal(alerts.length, 2);
});

test("not eligible, no bytes or a state write failure: nothing is filed twice, the manual path stands", async () => {
  const none = reporter({ state: stateDb({ cases: {} }) });
  assert.equal((await none.r.file(record())).automated, "not_claimed"); assert.equal(none.calls.length, 0);
  const nobytes = reporter();
  assert.equal((await nobytes.r.file(record({ bytes: null }))).automated, "not_started"); assert.equal(nobytes.calls.length, 0);
  const st = stateDb(); const broken = reporter({ state: { ...st, db: { ...st.db, rpc: async (name, a) => (name === "advance_ncmec_report_v1" ? { data: null, error: { code: "08006" } } : st.db.rpc(name, a)) } } });
  await broken.r.file(record());
  assert.deepEqual(broken.calls.map((c) => c.path), ["/submit"], "a report whose id could not be stored is not continued (recovery hands the case to manual; NCMEC deletes the unfinished report)");
});

test("credentials and the evidence never appear in a log, an alert or a returned value", async () => {
  const logs = [], alerts = [];
  const { r } = reporter({ answers: { ...happy(), "/upload": code(1111) }, logs, alerts });
  const out = await r.file(record());
  const text = JSON.stringify({ logs, alerts, out });
  for (const secret of [PASS, BASIC, BYTES.toString("base64"), "203.0.113.9"]) assert.equal(text.includes(secret), false, secret.slice(0, 12));
});

test("the owner alert says an automated report is in progress (check the portal before filing by hand)", async () => {
  const sent = [];
  const db = { rpc: async (name) => (name === "claim_known_content_alerts_v1"
    ? { data: [{ alert_id: 1, kind: "match", case_reference: CASE, evidence_id: "e-1", detected_at: "t", provider: "photodna", suspended: true, bytes_preserved: true }], error: null }
    : { data: null, error: null }) };
  await deliverKnownContentAlerts({ db, env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, send: async (m) => { sent.push(m); return { sent: true }; }, log: { warn() {}, error() {} } });
  assert.match(sent[0].text, /An automated CyberTipline report is being filed \(NCMEC production\)\. Check the case in the portal before filing by hand/);
  sent.length = 0;
  await deliverKnownContentAlerts({ db, env: { RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" }, send: async (m) => { sent.push(m); return { sent: true }; }, log: { warn() {}, error() {} } });
  assert.match(sent[0].text, /A CyberTipline report is required\. File it, then record the NCMEC report ID/);
});

test("match handling hands the automated reporter the in-memory bytes and facts (source)", () => {
  const src = fs.readFileSync(new URL("../mediaArch/knownContent/matchHandling.js", import.meta.url), "utf8");
  assert.match(src, /reporter\.file\(\{ caseReference, evidenceId, bytes, mime, uploaderUserId, occurredAt, matches,/);
  const portal = fs.readFileSync(new URL("../../rora-admin-portal/src/screens/SafetyScreen.jsx", import.meta.url), "utf8");
  assert.match(portal, /selected\.ncmec_report_state/);
});
