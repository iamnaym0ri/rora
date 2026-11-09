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
  const order = ["<incidentSummary>", "<incidentType>Child Pornography (possession, manufacture, and distribution)</incidentType>", "<platform>Rora</platform>", "<incidentDateTime>2026-11-07T11:59:00Z</incidentDateTime>",
    "<reporter><reportingPerson><email>rora-contact@rorasocial.com</email></reportingPerson></reporter>", "<personOrUserReported><espIdentifier>77</espIdentifier><espService>Rora</espService><screenName>a&lt;b&amp;c</screenName>",
    "<ipCaptureEvent><ipAddress>203.0.113.9</ipAddress><eventName>Upload</eventName><dateTime>2026-11-07T11:58:59Z</dateTime></ipCaptureEvent>", "</personOrUserReported></report>"];
  let at = -1; for (const piece of order) { const i = report.indexOf(piece); assert.ok(i > at, piece); at = i; }
  assert.doesNotMatch(report, /additionalInfo/, "a production report carries no additional note");
  assert.match(n.buildReportXml({ incidentDateTime: "2026-11-07T11:59:00Z", additionalInfo: "TEST <only>" }), /<\/reporter><additionalInfo>TEST &lt;only&gt;<\/additionalInfo><\/report>$/);
  // Docs §7.3 + "must be in the past": whole seconds, Z, and at least NCMEC_PAST_MARGIN_MS behind Rora's clock.
  assert.equal(n.ncmecDateTime("2099-01-01T00:00:00Z", new Date("2026-11-07T12:00:00Z")), "2026-11-07T11:59:55Z", "never in the future");
  assert.equal(n.ncmecDateTime("2026-11-07T11:59:58.500Z", new Date("2026-11-07T12:00:00Z")), "2026-11-07T11:59:55Z", "a moment ago is kept safely in the past");
  assert.equal(n.ncmecDateTime("not a date", new Date("2026-11-07T12:00:00Z")), "2026-11-07T11:59:55Z");
  const details = n.buildFileDetailsXml({ reportId: "4242", fileId: "f-77", publiclyAvailable: false, industryClassification: "B1" });
  assert.match(details, /<reportId>4242<\/reportId><fileId>f-77<\/fileId><fileViewedByEsp>false<\/fileViewedByEsp><exifViewedByEsp>false<\/exifViewedByEsp><publiclyAvailable>false<\/publiclyAvailable><industryClassification>B1<\/industryClassification><\/fileDetails>$/);
  assert.doesNotMatch(n.buildFileDetailsXml({ reportId: "1", fileId: "2", industryClassification: "Z9" }), /industryClassification/);
  assert.match(n.buildFileDetailsXml({ reportId: "1", fileId: "2", publiclyAvailable: true }), /<publiclyAvailable>true<\/publiclyAvailable>/);
  assert.deepEqual(n.parseNcmecResponse(xml("reportResponse", { responseCode: 0, reportId: 9, fileId: "x", hash: "AB" })), { root: "reportResponse", responseCode: 0, reportId: "9", fileId: "x", hash: "AB" });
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
  assert.match(calls[2].init.body, /<uploadedToEspTimestamp>2026-11-07T11:58:59Z<\/uploadedToEspTimestamp>/, "the upload time in the same format as every other time");
  // Docs §6.4: /finish takes the id as a multipart form field (curl --form), like /upload; fetch sets the boundary.
  assert.ok(calls[3].init.body instanceof FormData); assert.equal(calls[3].init.body.get("id"), "4242");
  assert.equal(calls[3].init.headers["Content-Type"], undefined);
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
  const { r, calls, alerts } = reporter({ state: st, answers: { "/retract": ok({ reportId: "5" }), "/fileinfo": ok({ reportId: "6" }),
    "/finish": { status: 200, text: async () => xml("reportDoneResponse", { responseCode: 0, reportId: "6" }) } } });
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

test("the owner alert says an automated report is in progress when the case's report is claimed (check the portal before filing by hand)", async () => {
  const sent = [];
  const caseState = { ncmec_report_state: "claimed", ncmec_environment: "production" };
  const db = { rpc: async (name) => (name === "claim_known_content_alerts_v1"
    ? { data: [{ alert_id: 1, kind: "match", case_reference: CASE, evidence_id: "e-1", detected_at: "t", provider: "photodna", suspended: true, bytes_preserved: true }], error: null }
    : { data: null, error: null }),
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: caseState, error: null }) }) }) }) };
  await deliverKnownContentAlerts({ db, env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, send: async (m) => { sent.push(m); return { sent: true }; }, log: { warn() {}, error() {} } });
  assert.match(sent[0].text, /An automated CyberTipline report is being filed \(NCMEC production\)\. Check the case in the portal before filing by hand/);
  sent.length = 0;
  caseState.ncmec_report_state = null; caseState.ncmec_environment = null;
  await deliverKnownContentAlerts({ db, env: { RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" }, send: async (m) => { sent.push(m); return { sent: true }; }, log: { warn() {}, error() {} } });
  assert.match(sent[0].text, /A CyberTipline report is required\. File it, then record the NCMEC report ID/);
});

test("match handling hands the automated reporter the in-memory bytes and facts (source)", () => {
  const src = fs.readFileSync(new URL("../mediaArch/knownContent/matchHandling.js", import.meta.url), "utf8");
  assert.match(src, /reporter\.file\(\{ caseReference, evidenceId, bytes, mime, uploaderUserId, occurredAt, matches,/);
  const portal = fs.readFileSync(new URL("../../rora-admin-portal/src/screens/SafetyScreen.jsx", import.meta.url), "utf8");
  assert.match(portal, /selected\.ncmec_report_state/);
});

// ── iMac #2152 R2 (PS-SAFE-API-757): a malformed or failed answer is never success ───────────────────────────────
test("R2: an absent or empty responseCode, a truncated document or another root is not a response", () => {
  for (const body of ["<reportDoneResponse></reportDoneResponse>", "<reportDoneResponse><responseCode></responseCode></reportDoneResponse>",
    "<reportResponse><responseCode>0</responseCode>", "<reportResponse><responseCode> 0x1 </responseCode></reportResponse>", "<html><reportResponse><responseCode>0</responseCode></reportResponse></html>"]) {
    assert.equal(n.parseNcmecResponse(body), null, body);
  }
  assert.equal(n.parseNcmecResponse(xml("reportDoneResponse", { responseCode: 0, reportId: 4242 })).root, "reportDoneResponse");
});

test("R2: the real client answers success only for HTTP 2xx + the operation's root + code 0 + the same report id", async () => {
  const client = (answer) => n.createNcmecClient({ base: "https://fixture.invalid", authorization: "fixture", fetchImpl: async () => answer });
  const txt = (status, body) => ({ status, text: async () => body });
  // The iMac's fixtures: HTTP 503 with an empty or absent code used to read as finished.
  for (const body of ["<reportDoneResponse></reportDoneResponse>", "<reportDoneResponse><responseCode></responseCode></reportDoneResponse>"]) {
    const r = await client(txt(503, body)).finish("4242"); assert.equal(r.ok, undefined); assert.equal(r.unknown, true);
  }
  assert.equal((await client(txt(503, xml("reportDoneResponse", { responseCode: 0, reportId: 4242 }))).finish("4242")).unknown, true, "code 0 on a 5xx is ambiguous");
  assert.equal((await client(txt(200, xml("reportResponse", { responseCode: 0, reportId: 4242 }))).finish("4242")).reason, "response_root_mismatch");
  assert.equal((await client(txt(200, xml("reportDoneResponse", { responseCode: 0, reportId: 9999 }))).finish("4242")).reason, "report_identity_mismatch");
  assert.equal((await client(txt(200, xml("reportDoneResponse", { responseCode: 0 }))).finish("4242")).reason, "report_identity_missing");
  assert.equal((await client(txt(200, "<reportResponse><responseCode>0</responseCode>")).submit("<report/>")).reason, "response_malformed");
  assert.equal((await client(txt(200, xml("reportResponse", { responseCode: 0 }))).submit("<report/>")).reason, "report_identity_missing");
  assert.equal((await client(txt(200, xml("reportResponse", { responseCode: 0, reportId: 4242, fileId: "f-77" }))).upload("4242", BYTES)).reason, "upload_answer_incomplete");
  assert.equal((await client(txt(200, xml("reportResponse", { responseCode: 0, reportId: 4242 }))).fileinfo("<fileDetails/>", "4242")).ok, true);
  assert.deepEqual([(await client(txt(400, xml("reportResponse", { responseCode: 4100 }))).submit("<report/>")).ok, (await client(txt(400, "")).submit("<report/>")).ok], [false, false], "a 4xx is a definite refusal");
  const done5102 = await client(txt(200, xml("reportDoneResponse", { responseCode: 5102, reportId: 4242 }))).finish("4242");
  assert.deepEqual([done5102.ok, done5102.code], [false, 5102]);
  assert.deepEqual((await client(txt(200, xml("reportDoneResponse", { responseCode: 0, reportId: 4242 }))).finish("4242")).ok, true);
});

test("R2: a malformed finish keeps the case recoverable (described, no alert); recovery finishes it on a valid answer", async () => {
  const bad = { status: 503, text: async () => "<reportDoneResponse></reportDoneResponse>" };
  const st = stateDb();
  const first = reporter({ answers: { ...happy(), "/finish": [bad, bad] }, state: st });
  await first.r.file(record());
  assert.equal(st.rows[CASE].ncmec_report_state, "described", "never recorded as finished");
  assert.equal(st.rows[CASE].external_report_status, "not_reported"); assert.deepEqual(first.alerts, []);
  st.expire();
  const later = reporter({ answers: { "/finish": done(0) }, state: st });
  assert.deepEqual(await later.r.recover(), { finished: 1, manual: 0, pending: 0 });
  assert.equal(st.rows[CASE].ncmec_report_state, "finished");
});

test("R2: production finish with another report's id is not recorded as the case's external report", async () => {
  const st = stateDb();
  const other = { status: 200, text: async () => xml("reportDoneResponse", { responseCode: 0, reportId: "9999" }) };
  const { r } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, answers: { ...happy(), "/finish": [other, other] }, state: st });
  await r.file(record());
  assert.equal(st.rows[CASE].ncmec_report_state, "described"); assert.equal(st.rows[CASE].external_report_status, "not_reported");
});

test("R2: a submit answer without a report id, or an upload answer for another report, hands over (retracting what was opened)", async () => {
  const noId = reporter({ answers: { ...happy(), "/submit": { status: 200, text: async () => xml("reportResponse", { responseCode: 0 }) } } });
  await noId.r.file(record());
  assert.equal(noId.state.rows[CASE].ncmec_report_state, "manual"); assert.equal(noId.state.rows[CASE].ncmec_detail.failure, "submit_unknown");
  const wrong = reporter({ answers: { ...happy(), "/upload": ok({ reportId: "9999", fileId: "f-77", hash: MD5 }) } });
  await wrong.r.file(record());
  assert.equal(wrong.state.rows[CASE].ncmec_detail.failure, "upload_unknown");
  assert.deepEqual(wrong.calls.map((c) => c.path), ["/submit", "/upload", "/retract"]);
});

// ── iMac #2152 R3 (PS-SAFE-API-758): a failed initial claim is retried, then handed to the owner, truthfully ──────
test("R3: a claim the database cannot answer is retried; a later answer continues the report", async () => {
  const st = stateDb(); let fails = 2;
  const flaky = { ...st, db: { ...st.db, rpc: async (name, a) => (name === "claim_ncmec_report_v1" && fails-- > 0 ? { data: null, error: { code: "08006" } } : st.db.rpc(name, a)) } };
  const { r, calls, alerts } = reporter({ state: flaky });
  assert.equal((await r.file(record())).state, "reporting");
  assert.deepEqual(calls.map((c) => c.path), ["/submit", "/upload", "/fileinfo", "/finish"]);
  assert.equal(st.rows[CASE].ncmec_report_state, "finished"); assert.deepEqual(alerts, []);
});

test("R3: a claim that stays unavailable is handed to the owner (alert, retried) and never started later", async () => {
  // The iMac's fixture: claim RPC unavailable, then a healthy empty stale recovery.
  const st = stateDb();
  const down = { ...st, db: { ...st.db, rpc: async (name, a) => (name === "claim_ncmec_report_v1" ? { data: null, error: { code: "08006" } } : st.db.rpc(name, a)) } };
  const alerts = []; let tries = 0;
  const f = npcFetch(happy());
  const r = n.createNcmecReporter({ env: ENV, db: down.db, fetchImpl: f.fetchImpl, background: false, sleepImpl: async () => {},
    manualAlert: async (a) => { tries += 1; if (tries === 1) throw new Error("smtp down"); alerts.push(a); return { sent: true }; }, log: { warn() {}, error() {}, info() {} } });
  assert.deepEqual(await r.file(record()), { state: "report_pending", provider: "ncmec-cybertipline", automated: "claim_unavailable", handedOff: true });
  assert.deepEqual(alerts.map((a) => [a.caseReference, a.reason]), [[CASE, "claim_unavailable"]]); assert.equal(tries, 2, "the hand-off alert is retried");
  assert.equal(f.calls.length, 0, "nothing reaches NCMEC");
  assert.equal(st.rows[CASE].ncmec_report_state, null, "the case stays unstarted: the owner's to file");
  assert.deepEqual(await r.recover(), { finished: 0, manual: 0, pending: 0 }); assert.equal(f.calls.length, 0, "recovery never starts it behind the owner's back");
  // An ineligible case is told apart from a database error: no hand-off, no alert.
  const ineligible = reporter({ state: stateDb({ cases: { [CASE]: { external_report_status: "reported" } } }) });
  assert.equal((await ineligible.r.file(record())).automated, "not_claimed"); assert.deepEqual(ineligible.alerts, []);
});

test("R3: the owner alert follows the CASE's report state, not the configuration (incl. a case recorded by recovery later)", async () => {
  const { reportStatusLine } = await import("../mediaArch/knownContent/matchHandling.js");
  const auto = { mode: "automated", environment: "production" }, manual = { mode: "manual" };
  assert.match(reportStatusLine(auto, { state: null }), /^No automated report was started for this case\. A CyberTipline report is required\. File it/);
  assert.match(reportStatusLine(auto, { state: "claimed", environment: "production" }), /being filed \(NCMEC production\)/);
  assert.match(reportStatusLine(auto, { state: "manual", environment: "production" }), /did not complete\. File it by hand/);
  assert.match(reportStatusLine(auto, { state: "finished", environment: "production" }), /was filed \(NCMEC production\)\. Its NCMEC report ID is on the case/);
  assert.match(reportStatusLine(auto, { state: "finished", environment: "test" }), /TEST environment only\. A CyberTipline report is required/);
  assert.match(reportStatusLine(auto, { unreadable: true }), /could not be read\. Check the case in the portal before filing/);
  assert.equal(reportStatusLine(manual, { unreadable: true }), "A CyberTipline report is required. File it, then record the NCMEC report ID on the case in the portal.");
  // Delivered alert for a case recovery recorded after the bytes were gone (state NULL) under an automated configuration.
  const sent = [];
  const db = { rpc: async (name) => (name === "claim_known_content_alerts_v1"
    ? { data: [{ alert_id: 2, kind: "match", case_reference: CASE, evidence_id: "e-2", detected_at: "t", provider: "arachnid_shield", suspended: true, bytes_preserved: true }], error: null }
    : { data: null, error: null }),
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ncmec_report_state: null, ncmec_environment: null }, error: null }) }) }) }) };
  await deliverKnownContentAlerts({ db, env: ENV, send: async (m) => { sent.push(m); return { sent: true }; }, log: { warn() {}, error() {} } });
  assert.match(sent[0].text, /No automated report was started for this case\. A CyberTipline report is required/);
  assert.doesNotMatch(sent[0].text, /being filed/);
});

// ── iMac #2156 R2 (PS-SAFE-API-757): a strict XML reader, not a regular-expression search ──────────────────────
test("R2 (iMac #2156): malformed XML, conflicting codes and commented-out success never finish a production case", async () => {
  // The iMac's three bodies, through the complete reporter.
  const bodies = [
    "<reportDoneResponse><unclosed><responseCode>0</responseCode><reportId>4242</reportId></reportDoneResponse>",
    "<reportDoneResponse><responseCode>0</responseCode><responseCode>1300</responseCode><reportId>4242</reportId></reportDoneResponse>",
    "<reportDoneResponse><!--<responseCode>0</responseCode><reportId>4242</reportId>--><responseCode>1300</responseCode><reportId>different</reportId></reportDoneResponse>",
  ];
  for (const body of bodies) {
    const answer = { status: 200, text: async () => body };
    const { r, state, alerts } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, answers: { ...happy(), "/finish": [answer, answer] } });
    await r.file(record());
    assert.equal(state.rows[CASE].ncmec_report_state, "described", body.slice(0, 60));
    assert.equal(state.rows[CASE].external_report_status, "not_reported");
    assert.deepEqual(alerts, [], "ambiguous: kept recoverable, never handed over as unreported");
  }
});

test("R2: the strict reader refuses DTDs, entities, CDATA, PIs, trailing content, duplicates, nesting and mixed text; it accepts the documented shapes", () => {
  const refused = {
    doctype: '<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><reportResponse><responseCode>&x;</responseCode></reportResponse>',
    unknownEntity: "<reportResponse><responseCode>0</responseCode><reportId>&x;</reportId></reportResponse>",
    bareAmpersand: "<reportResponse><responseCode>0</responseCode><reportId>4 & 2</reportId></reportResponse>",
    cdata: "<reportResponse><responseCode><![CDATA[0]]></responseCode></reportResponse>",
    pi: "<reportResponse><?php x ?><responseCode>0</responseCode></reportResponse>",
    trailing: "<reportResponse><responseCode>0</responseCode></reportResponse><x/>",
    nested: "<reportResponse><responseCode><b>0</b></responseCode></reportResponse>",
    mixed: "<reportResponse>junk<responseCode>0</responseCode></reportResponse>",
    duplicateId: "<reportResponse><responseCode>0</responseCode><reportId>1</reportId><reportId>2</reportId></reportResponse>",
    duplicateAttr: '<reportResponse a="1" a="2"><responseCode>0</responseCode></reportResponse>',
    badComment: "<reportResponse><!-- a -- b --><responseCode>0</responseCode></reportResponse>",
    mismatched: "<reportResponse><responseCode>0</responsecode></reportResponse>",
    tooDeep: `<reportResponse>${"<a>".repeat(20)}x${"</a>".repeat(20)}<responseCode>0</responseCode></reportResponse>`,
    tooLarge: `<reportResponse><responseCode>0</responseCode><responseDescription>${"x".repeat(70_000)}</responseDescription></reportResponse>`,
    badDeclaration: '<?xml version="2.0" foo="bar"?><reportResponse><responseCode>0</responseCode></reportResponse>',
  };
  for (const [name, body] of Object.entries(refused)) assert.equal(n.parseNcmecResponse(body), null, name);
  assert.deepEqual(n.parseNcmecResponse('﻿<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<!-- answer -->\n<reportResponse xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n  <responseCode>0</responseCode>\n  <responseDescription>Success &amp; done &#x2713;</responseDescription>\n  <reportId>4564654</reportId>\n  <fileId>b0754af766b426f2928a02c651ed4b99</fileId>\n  <hash>fafa5efeaf3cbe3b23b2748d13e629a1</hash>\n</reportResponse>\n'),
    { root: "reportResponse", responseCode: 0, reportId: "4564654", fileId: "b0754af766b426f2928a02c651ed4b99", hash: "fafa5efeaf3cbe3b23b2748d13e629a1" });
  // /finish's documented answer nests fileId under <files>: it is not read as a direct field.
  assert.deepEqual(n.parseNcmecResponse("<reportDoneResponse><responseCode>0</responseCode><reportId>4564654</reportId><files><fileId>b07</fileId></files></reportDoneResponse>"),
    { root: "reportDoneResponse", responseCode: 0, reportId: "4564654", fileId: null, hash: null });
  // A comment never supplies a field: only the real (refusing) code is read.
  assert.equal(n.parseNcmecResponse("<reportDoneResponse><!--<responseCode>0</responseCode>--><responseCode>5102</responseCode><reportId>4242</reportId></reportDoneResponse>").responseCode, 5102);
});

test("R2: already-finished (5102) still completes only for the SAME report; another report's 5102 stays recoverable", async () => {
  const st = stateDb({ cases: { [CASE]: { ncmec_report_state: "described", ncmec_environment: "production", ncmec_report_id: "4242", token: "t", lease: -1 } } });
  const other = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, state: st, answers: { "/finish": [done(5102), done(5102)].map(() => ({ status: 200, text: async () => xml("reportDoneResponse", { responseCode: 5102, reportId: "9999" }) })) } });
  assert.deepEqual(await other.r.recover(), { finished: 0, manual: 0, pending: 1 });
  assert.equal(st.rows[CASE].ncmec_report_state, "described");
  st.expire();
  const same = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, state: st, answers: { "/finish": done(5102) } });
  assert.deepEqual(await same.r.recover(), { finished: 1, manual: 0, pending: 0 });
  assert.equal(st.rows[CASE].external_report_status, "reported");
});

test("R2 (iMac #2163): 5102 (or 0) WITHOUT the report id is not completion: the described case stays recoverable and never 'reported'", async () => {
  // The iMac's fixture: production-mode case in `described` (report 4242), a well-formed 5102 with no reportId.
  for (const body of ["<reportDoneResponse><responseCode>5102</responseCode><files/></reportDoneResponse>",
    "<reportDoneResponse><responseCode>0</responseCode><files><fileId>b07</fileId></files></reportDoneResponse>"]) {
    const st = stateDb({ cases: { [CASE]: { ncmec_report_state: "described", ncmec_environment: "production", ncmec_report_id: "4242", token: "t", lease: -1 } } });
    const answer = { status: 200, text: async () => body };
    const { r, alerts } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: "production" }, state: st, answers: { "/finish": [answer, answer] } });
    assert.deepEqual(await r.recover(), { finished: 0, manual: 0, pending: 1 }, body);
    assert.equal(st.rows[CASE].ncmec_report_state, "described"); assert.equal(st.rows[CASE].external_report_status, "not_reported");
    assert.deepEqual(alerts, []);
  }
  // A retract's 5101 (already retracted) without the id is not taken as retracted either.
  const client = n.createNcmecClient({ base: "https://fixture.invalid", authorization: "fixture", fetchImpl: async () => ({ status: 200, text: async () => "<reportResponse><responseCode>5101</responseCode></reportResponse>" }) });
  assert.equal((await client.retract("4242")).reason, "report_identity_missing");
  // A refusal (not a completion code) without an id stays a definite refusal.
  const refusal = n.createNcmecClient({ base: "https://fixture.invalid", authorization: "fixture", fetchImpl: async () => ({ status: 200, text: async () => "<reportResponse><responseCode>4100</responseCode></reportResponse>" }) });
  assert.deepEqual([(await refusal.fileinfo("<fileDetails/>", "4242")).ok, (await refusal.fileinfo("<fileDetails/>", "4242")).code], [false, 4100]);
});

// Owner, 9 Nov 2026 (NCMEC access granted): the client matched against the documentation before the first
// test-environment run (docs §6.4/6.5 multipart id, §7.1 /status, §7.5 Request-ID).
const withRid = (answer, id) => ({ ...answer, headers: new Headers({ "Request-ID": id }) });

test("Request-ID: every step's id is kept in the case's report detail and in the logs", async () => {
  const answers = { "/submit": withRid(ok({ reportId: "4242" }), "rq-submit-1"), "/upload": withRid(ok({ reportId: "4242", fileId: "f-77", hash: MD5 }), "rq-upload-2"),
    "/fileinfo": withRid(ok({ reportId: "4242" }), "rq-info-3"), "/finish": withRid(done(0), "rq-finish-4") };
  const { r, state, logs } = reporter({ answers });
  await r.file(record());
  const d = state.rows[CASE].ncmec_detail;
  assert.deepEqual([d.submitRequestId, d.uploadRequestId, d.fileinfoRequestId, d.finishRequestId], ["rq-submit-1", "rq-upload-2", "rq-info-3", "rq-finish-4"]);
  assert.ok(logs.some(([fields]) => fields?.requestId === "rq-finish-4"));
  const junk = reporter({ answers: { ...happy(), "/submit": withRid(code(4100), "bad id <script>") } });
  await junk.r.file(record());
  assert.equal(junk.state.rows[CASE].ncmec_detail.failureRequestId, undefined, "a malformed header is never stored");
});

test("a refused step keeps its Request-ID; the retract is multipart too and keeps its own", async () => {
  const answers = { ...happy(), "/fileinfo": withRid(code(4100), "rq-refused"), "/retract": withRid(ok({ reportId: "4242" }), "rq-retract") };
  const { r, calls, state } = reporter({ answers });
  await r.file(record());
  const d = state.rows[CASE].ncmec_detail;
  assert.equal(d.failure, "fileinfo_refused_4100"); assert.equal(d.failureRequestId, "rq-refused");
  assert.equal(d.retract, "retracted"); assert.equal(d.retractRequestId, "rq-retract");
  const retract = calls.find((c) => c.path === "/retract");
  assert.ok(retract.init.body instanceof FormData); assert.equal(retract.init.body.get("id"), "4242");
});

test("recovery from 'uploaded' sends the stored upload time, in the documented format", async () => {
  const st = stateDb();
  await reporter({ state: st }).r.file(record());
  assert.equal(st.rows[CASE].ncmec_detail.uploadedAt, "2026-11-07T11:58:59.000Z", "kept with the opened report");
  // A report stopped after its upload (a crash): recovery describes and finishes it with the same upload time.
  const stopped = stateDb({ cases: { [CASE]: { ncmec_report_state: "uploaded", ncmec_environment: "test", ncmec_report_id: "4242",
    ncmec_detail: { fileId: "f-77", md5: MD5, uploadedAt: "2026-11-07T11:58:59.000Z" }, lease: -1 } } });
  const later = reporter({ answers: { "/fileinfo": ok({ reportId: "4242" }), "/finish": done(0) }, state: stopped });
  assert.deepEqual(await later.r.recover(), { finished: 1, manual: 0, pending: 0 });
  assert.match(later.calls[0].init.body, /<uploadedToEspTimestamp>2026-11-07T11:58:59Z<\/uploadedToEspTimestamp>/);
});

test("GET /status: authenticated or not, and the description (username, IP address) is never returned", async () => {
  const description = "Remote User : fixture-ncmec-user, Remote Ip : 198.51.100.7";
  const f = npcFetch({ "/status": withRid({ status: 200, text: async () => xml("reportResponse", { responseCode: 0, responseDescription: description }) }, "rq-status") });
  const client = n.createNcmecClient({ base: "https://exttest.cybertip.org/ispws", authorization: BASIC, fetchImpl: f.fetchImpl });
  const s = await client.status();
  assert.deepEqual(s, { ok: true, code: 0, httpStatus: 200, requestId: "rq-status" });
  assert.equal(f.calls[0].init.method, "GET"); assert.equal(f.calls[0].init.headers.Authorization, BASIC);
  assert.doesNotMatch(JSON.stringify(s), /fixture-ncmec-user|198\.51/);
  const denied = n.createNcmecClient({ base: "https://exttest.cybertip.org/ispws", authorization: BASIC, fetchImpl: npcFetch({ "/status": { status: 401, text: async () => "" } }).fetchImpl });
  assert.deepEqual(await denied.status(), { ok: false, code: null, httpStatus: 401, requestId: null });
  const down = n.createNcmecClient({ base: "https://exttest.cybertip.org/ispws", authorization: BASIC, fetchImpl: npcFetch({ "/status": new TypeError("fetch failed") }).fetchImpl });
  assert.deepEqual(await down.status(), { ok: false, unknown: true, reason: "network_error", requestId: null });
});

// PS-MON-API-780 (iMac #2352): an uncertain finish keeps the report recoverable AND its Request-IDs; every step
// that answered is logged with its id.
test("uncertain finishes: both attempts' Request-IDs are logged; the report stays recoverable", async () => {
  const bad = (id) => withRid({ status: 502, text: async () => "<html>bad gateway</html>" }, id);
  const { r, state, logs, alerts } = reporter({ answers: { ...happy(), "/finish": [bad("rq-fin-a"), bad("rq-fin-b")] } });
  await r.file(record());
  assert.equal(state.rows[CASE].ncmec_report_state, "described", "never finished, never handed over as unreported");
  assert.deepEqual(alerts, []);
  const final = logs.find(([, msg]) => /finish outcome unknown/.test(msg));
  assert.deepEqual(final[0].attempts.map((a) => [a.attempt, a.reason, a.httpStatus, a.requestId]), [[1, "http_502", 502, "rq-fin-a"], [2, "http_502", 502, "rq-fin-b"]]);
  const steps = logs.filter(([, msg]) => msg === "NCMEC step answered").map(([f]) => [f.step, f.ok, f.requestId]);
  assert.deepEqual(steps.filter(([s]) => s === "finish"), [["finish", false, "rq-fin-a"], ["finish", false, "rq-fin-b"]]);
});

test("every successful step is logged with its Request-ID (submit, upload, fileinfo; finish in the finished line)", async () => {
  const answers = { "/submit": withRid(ok({ reportId: "4242" }), "rq-s"), "/upload": withRid(ok({ reportId: "4242", fileId: "f-77", hash: MD5 }), "rq-u"),
    "/fileinfo": withRid(ok({ reportId: "4242" }), "rq-i"), "/finish": withRid(done(0), "rq-f") };
  const { r, logs } = reporter({ answers });
  await r.file(record());
  assert.deepEqual(logs.filter(([, msg]) => msg === "NCMEC step answered").map(([f]) => [f.step, f.ok, f.requestId]), [["submit", true, "rq-s"], ["upload", true, "rq-u"], ["fileinfo", true, "rq-i"]]);
  assert.ok(logs.some(([f, msg]) => /report finished/.test(msg) && f.requestId === "rq-f"));
  assert.doesNotMatch(JSON.stringify(logs), /fixture-ncmec-PASSWORD|Basic /, "credentials never reach a log");
});
