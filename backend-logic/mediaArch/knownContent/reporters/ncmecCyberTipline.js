// AUTOMATED NCMEC CYBERTIPLINE REPORTER (round 2.2.6 S-03), OFF by default.
// ============================================================================
// Built from NCMEC's documentation of the CyberTipline Reporting API
// (https://report.cybertip.org/ispws/documentation/index.html, page dated 2026-10-07; read 7 and 9 Nov 2026).
// VERIFIED IN NCMEC's TEST ENVIRONMENT on 9 Nov 2026 with scripts/ncmecTestRun.mjs (Rora's own client and builders):
// status authenticated; a report without a file finished; a report with one benign generated file finished (upload
// MD5 matched, fileinfo accepted); a report retracted before finish. Every XML shape this file builds validates against
// NCMEC's XSD (GET /xsd, 150856 bytes, sha256 1464d613...). Not yet run against PRODUCTION.
//
//   production https://report.cybertip.org/ispws    test https://exttest.cybertip.org/ispws    HTTP Basic, HTTPS only
//   POST /submit   (text/xml <report>)          → <reportResponse> responseCode 0 + reportId
//   POST /upload   (multipart: id, file)        → <reportResponse> responseCode 0 + fileId + hash (MD5)
//   POST /fileinfo (text/xml <fileDetails>)     → <reportResponse> responseCode 0
//   POST /finish   (form: id)                   → <reportDoneResponse> responseCode 0 (5102 = already finished)
//   POST /retract  (form: id)                   → only before finish; NCMEC deletes an unfinished report anyway
//                                                  (24 h after opening or 1 h after the last change, whichever is later)
//
// ON only when NCMEC_CYBERTIP_USERNAME, NCMEC_CYBERTIP_PASSWORD and NCMEC_CYBERTIP_ENVIRONMENT (test|production) are
// all set. Otherwise the manual reporter runs exactly as before (reporters/index.js). Every failure falls back to
// it: the case goes to `manual`, the owner is told, and the owner files by hand.
//
// Exactly one report per case: migration 44's claim/advance functions fence every step with a lease, the NCMEC
// report id is stored before anything is attached, and a crash is recovered from the stored state:
//   claimed (submit outcome unknown) → manual        opened (no bytes after a crash) → retract, manual
//   uploaded → fileinfo → finish                      described → finish (5102 counts as finished)
// The file: the ORIGINAL upload bytes, from memory at match time, the same buffer that is sealed to the owner's
// offline key. The sealed copy cannot be read by the API (by design), so a report whose upload did not complete
// before a crash is finished by hand, never from storage.
// What a report contains: only what Rora already holds. Incident type, time, the platform contact address, the
// uploader's Rora account id and username, the upload IP address and time. fileViewedByEsp is false (nobody at Rora
// viewed it). publiclyAvailable is false for an upload blocked before storage and true only when the caller says the
// item was public (S-04 Cloudflare). Credentials are only ever in the Authorization header and are never logged.
import crypto from "node:crypto";
import { logger as defaultLogger } from "../../../shared/logger.js";
import { KNOWN_CONTENT_ENV } from "../contract.js";

export const NCMEC_REPORTER_ID = "ncmec-cybertipline";
export const NCMEC_ENV = Object.freeze({
  USERNAME: "NCMEC_CYBERTIP_USERNAME",
  PASSWORD: "NCMEC_CYBERTIP_PASSWORD",
  ENVIRONMENT: "NCMEC_CYBERTIP_ENVIRONMENT",
});
export const NCMEC_BASE_URLS = Object.freeze({
  production: "https://report.cybertip.org/ispws",
  test: "https://exttest.cybertip.org/ispws",
});
export const NCMEC_DOCS = "https://report.cybertip.org/ispws/documentation/index.html";
export const NCMEC_INCIDENT_TYPE = "Child Pornography (possession, manufacture, and distribution)";
export const NCMEC_REPORTER_EMAIL = "rora-contact@rorasocial.com";
export const NCMEC_CODES = Object.freeze({ SUCCESS: 0, ALREADY_FINISHED: 5102, ALREADY_RETRACTED: 5101 });
// The application name NCMEC files the report under (B.1 <platform>, B.5 <espService>; both voluntary).
export const NCMEC_PLATFORM = "Rora";
// Every time sent must be in the past by NCMEC's clock (docs §7.3, A-B "must be in the past"). A time taken a moment
// before the request could read as the future to a server whose clock is slightly behind, so times are kept at least
// this far behind Rora's own clock.
export const NCMEC_PAST_MARGIN_MS = 5_000;
const PHOTODNA_CLASSES = new Set(["A1", "A2", "B1", "B2"]);
const LEASE_SECONDS = 600;
// PS-SAFE-API-758 (iMac #2152): a claim the database could not answer is retried (the bytes are still in memory),
// then handed to the owner to file by hand; an owner hand-off alert is retried before it is given up.
const CLAIM_BACKOFF_MS = Object.freeze([250, 1000]);
const ALERT_BACKOFF_MS = Object.freeze([1000, 2000]);
// PS-SAFE-API-757: each operation's documented answer (documentation §6.1-6.5): /finish answers <reportDoneResponse>,
// every other call <reportResponse>; each echoes the report id.
export const NCMEC_RESPONSE_ROOTS = Object.freeze({ submit: "reportResponse", upload: "reportResponse", fileinfo: "reportResponse", finish: "reportDoneResponse", retract: "reportResponse" });
const NCMEC_ID = /^[A-Za-z0-9-]{1,100}$/;
const set = (v) => typeof v === "string" && v.trim().length > 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** off | partial | configured, from the three variable NAMES (values never returned). */
export function ncmecConfig(env = process.env) {
  const names = Object.values(NCMEC_ENV);
  const present = names.filter((name) => set(env?.[name]));
  if (!present.length) return { state: "off" };
  if (present.length < names.length) return { state: "partial", reason: "ncmec_partial_configuration" };
  const environment = String(env[NCMEC_ENV.ENVIRONMENT]).trim().toLowerCase();
  if (!Object.hasOwn(NCMEC_BASE_URLS, environment)) return { state: "partial", reason: "ncmec_environment_invalid" };
  const authorization = `Basic ${Buffer.from(`${String(env[NCMEC_ENV.USERNAME]).trim()}:${String(env[NCMEC_ENV.PASSWORD]).trim()}`, "utf8").toString("base64")}`;
  return { state: "configured", environment, base: NCMEC_BASE_URLS[environment], authorization };
}

export function xmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")
    // XML 1.0 forbids most control characters.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}
const el = (name, value) => (value == null || value === "" ? "" : `<${name}>${xmlEscape(value)}</${name}>`);
const HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const ROOT_ATTRS = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://report.cybertip.org/ispws/xsd"';

/** ISO 8601 with an explicit zone (the docs require +/-hh:mm or Z), whole seconds, and safely in the past. */
export function ncmecDateTime(value, now = new Date()) {
  const latest = now.getTime() - NCMEC_PAST_MARGIN_MS;
  const at = new Date(value ?? latest);
  const ms = Number.isFinite(at.getTime()) ? Math.min(at.getTime(), latest) : latest;
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * The report, in the documented element order: incidentSummary (incidentType, platform, incidentDateTime),
 * reporter, personOrUserReported (espIdentifier, espService, screenName, ipCaptureEvent), additionalInfo.
 * `additionalInfo` is for the test-environment tool only; production reports never set it.
 */
export function buildReportXml({ incidentDateTime, reporterEmail = NCMEC_REPORTER_EMAIL, reported = {}, additionalInfo = null }) {
  const ip = reported.ipAddress ? `<ipCaptureEvent>${el("ipAddress", reported.ipAddress)}${el("eventName", "Upload")}${el("dateTime", reported.ipDateTime)}</ipCaptureEvent>` : "";
  const person = reported.espIdentifier || reported.screenName || ip
    ? `<personOrUserReported>${el("espIdentifier", reported.espIdentifier)}${el("espService", NCMEC_PLATFORM)}${el("screenName", reported.screenName)}${ip}</personOrUserReported>` : "";
  return `${HEADER}<report ${ROOT_ATTRS}><incidentSummary>${el("incidentType", NCMEC_INCIDENT_TYPE)}${el("platform", NCMEC_PLATFORM)}${el("incidentDateTime", incidentDateTime)}</incidentSummary>`
    + `<reporter><reportingPerson>${el("email", reporterEmail)}</reportingPerson></reporter>${person}${el("additionalInfo", additionalInfo)}</report>`;
}

/** fileDetails, in the documented element order. Nobody at Rora viewed the file. */
export function buildFileDetailsXml({ reportId, fileId, originalFileName = null, uploadedToEspTimestamp = null, publiclyAvailable = false, industryClassification = null }) {
  const cls = PHOTODNA_CLASSES.has(String(industryClassification || "")) ? industryClassification : null;
  return `${HEADER}<fileDetails ${ROOT_ATTRS}>${el("reportId", reportId)}${el("fileId", fileId)}${el("originalFileName", originalFileName ? String(originalFileName).slice(0, 200) : null)}`
    + `${el("uploadedToEspTimestamp", uploadedToEspTimestamp)}${el("fileViewedByEsp", "false")}${el("exifViewedByEsp", "false")}`
    + `${el("publiclyAvailable", publiclyAvailable === true ? "true" : "false")}${el("industryClassification", cls)}</fileDetails>`;
}

// PS-SAFE-API-757 (iMac #2156 R2): NCMEC answers are read with a bounded, strict XML reader, never a regular
// expression search. Well-formedness is required (one root, matched tags, quoted unique attributes, only the five
// predefined and numeric character references, nothing after the root but whitespace or comments). A DTD, an entity
// declaration, CDATA or a processing instruction other than the XML declaration refuses the document, so no external
// entity is ever resolved. Comments are skipped (text inside one is never read as a field).
const XML_LIMITS = Object.freeze({ maxBytes: 64 * 1024, maxDepth: 16, maxNodes: 512 });
const XML_ENTITIES = Object.freeze({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" });
const XML_REF = /&([^;&<\s]{0,12});/g;
function xmlText(raw) {
  if (raw.includes("]]>")) return null;
  let ok = true;
  const out = raw.replace(XML_REF, (_, ref) => {
    if (Object.hasOwn(XML_ENTITIES, ref)) return XML_ENTITIES[ref];
    const m = /^#(?:x([0-9a-fA-F]{1,6})|([0-9]{1,7}))$/.exec(ref);
    const code = m ? parseInt(m[1] ?? m[2], m[1] ? 16 : 10) : NaN;
    if (!Number.isInteger(code) || (code < 0x20 && ![0x9, 0xa, 0xd].includes(code)) || code > 0x10ffff) { ok = false; return ""; }
    return String.fromCodePoint(code);
  });
  // An "&" that is not part of a valid reference is malformed XML.
  if (!ok || raw.replace(XML_REF, "").includes("&")) return null;
  return out;
}
/** A strict, bounded XML reader → { name, attrs, children: [element | { text }] } for the one root, or null. */
export function parseStrictXml(input, limits = XML_LIMITS) {
  let xml = String(input ?? "");
  if (Buffer.byteLength(xml, "utf8") > limits.maxBytes) return null;
  if (xml.charCodeAt(0) === 0xfeff) xml = xml.slice(1);
  let i = 0, nodes = 0;
  const fail = () => { throw new Error("xml_invalid"); };
  const skipComment = () => {
    const end = xml.indexOf("-->", i + 4);
    if (end < 0 || xml.slice(i + 4, end).includes("--")) fail();
    i = end + 3;
  };
  const skipMisc = () => {
    for (;;) {
      while (i < xml.length && /[ \t\r\n]/.test(xml[i])) i += 1;
      if (xml.startsWith("<!--", i)) skipComment(); else return;
    }
  };
  const readAttrs = (raw) => {
    const attrs = {};
    const re = /\s+([A-Za-z_][A-Za-z0-9._:-]{0,99})\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
    let at = 0;
    while (at < raw.length && !/^\s*$/.test(raw.slice(at))) {
      re.lastIndex = at;
      const m = re.exec(raw);
      if (!m || Object.hasOwn(attrs, m[1])) fail();
      const value = xmlText(m[2] ?? m[3]);
      if (value === null) fail();
      attrs[m[1]] = value; at = re.lastIndex;
    }
    return attrs;
  };
  const readElement = (depth) => {
    if (depth > limits.maxDepth || ++nodes > limits.maxNodes) fail();
    const open = /^<([A-Za-z_][A-Za-z0-9._:-]{0,99})((?:\s+[^<>]*?)?)\s*(\/?)>/.exec(xml.slice(i, i + 4096));
    if (!open) fail();
    const el = { name: open[1], attrs: readAttrs(open[2] || ""), children: [] };
    i += open[0].length;
    if (open[3] === "/") return el;
    for (;;) {
      if (i >= xml.length) fail();
      if (xml.startsWith("</", i)) {
        const close = /^<\/([A-Za-z_][A-Za-z0-9._:-]{0,99})\s*>/.exec(xml.slice(i, i + 256));
        if (!close || close[1] !== el.name) fail();
        i += close[0].length;
        return el;
      }
      if (xml.startsWith("<!--", i)) { skipComment(); continue; }
      if (xml.startsWith("<!", i) || xml.startsWith("<?", i)) fail(); // DTD, CDATA, entity declarations, PIs
      if (xml[i] === "<") { el.children.push(readElement(depth + 1)); continue; }
      const next = xml.indexOf("<", i);
      if (next < 0) fail();
      const text = xmlText(xml.slice(i, next));
      if (text === null || ++nodes > limits.maxNodes) fail();
      el.children.push({ text });
      i = next;
    }
  };
  try {
    if (xml.startsWith("<?xml")) {
      const end = xml.indexOf("?>");
      if (end < 0 || !/^<\?xml\s+version\s*=\s*(["'])1\.[0-9]\1(\s+encoding\s*=\s*(["'])[A-Za-z][A-Za-z0-9._-]*\3)?(\s+standalone\s*=\s*(["'])(yes|no)\5)?\s*$/.test(xml.slice(0, end))) fail();
      i = end + 2;
    }
    skipMisc();
    if (xml[i] !== "<" || xml.startsWith("<!", i) || xml.startsWith("<?", i)) fail();
    const root = readElement(1);
    skipMisc();
    if (i !== xml.length) fail();
    return root;
  } catch {
    return null;
  }
}

const NCMEC_FIELDS = new Set(["responseCode", "responseDescription", "reportId", "fileId", "hash"]);
/**
 * A strictly well-formed <reportResponse> or <reportDoneResponse> whose response fields are UNIQUE DIRECT CHILDREN
 * holding text only, with an explicit numeric responseCode → { root, responseCode, reportId, fileId, hash }.
 * Null otherwise: malformed or truncated XML, another root, a duplicate or nested field, mixed text in the root, a
 * missing or empty code (PS-SAFE-API-757: Number('') used to read as 0).
 */
export function parseNcmecResponse(text) {
  const root = parseStrictXml(String(text || "").trim());
  if (!root || !["reportResponse", "reportDoneResponse"].includes(root.name)) return null;
  const fields = {};
  for (const child of root.children) {
    if (!child.name) { if (child.text.trim()) return null; continue; }
    if (!NCMEC_FIELDS.has(child.name)) continue;
    if (Object.hasOwn(fields, child.name) || child.children.some((c) => c.name)) return null;
    fields[child.name] = child.children.map((c) => c.text).join("").trim();
  }
  if (!/^\d{1,6}$/.test(fields.responseCode ?? "")) return null;
  return { root: root.name, responseCode: Number(fields.responseCode), reportId: fields.reportId ?? null, fileId: fields.fileId ?? null, hash: fields.hash ?? null };
}

/**
 * One HTTP answer for one operation → { ok, code, ... } (a definite answer) or { unknown, reason } (it may have been
 * processed). Success needs ALL of: HTTP 2xx, the operation's own root element, responseCode 0, the report id it was
 * asked about (submit: a well-formed new id) and, for /upload, a file id and an MD5. A definite refusal is a non-zero
 * code in a 2xx or 4xx answer, or a 4xx without a body; everything else (5xx, malformed, wrong root, another report's
 * id) is unknown, so the caller keeps the report recoverable instead of recording it.
 */
export function interpretNcmecAnswer({ operation, httpStatus, parsed, reportId = null }) {
  const twoXX = httpStatus >= 200 && httpStatus < 300, fourXX = httpStatus >= 400 && httpStatus < 500;
  const expected = NCMEC_RESPONSE_ROOTS[operation];
  if (!parsed) return fourXX ? { ok: false, code: null, httpStatus } : { unknown: true, reason: twoXX ? "response_malformed" : `http_${httpStatus}`, httpStatus };
  if (parsed.root !== expected) return { unknown: true, reason: "response_root_mismatch", httpStatus };
  const otherReport = reportId != null && parsed.reportId != null && parsed.reportId !== String(reportId);
  if (otherReport) return { unknown: true, reason: "report_identity_mismatch", httpStatus };
  // iMac #2163: every answer a caller may treat as COMPLETION (0 success, 5102 already finished, 5101 already
  // retracted) must name the report it was asked about (docs D.1/D.2: reportId occurs exactly once). Without it the
  // outcome stays unknown and recoverable, never finished. Other codes are refusals: they never complete anything.
  const completes = [NCMEC_CODES.SUCCESS, NCMEC_CODES.ALREADY_FINISHED, NCMEC_CODES.ALREADY_RETRACTED].includes(parsed.responseCode);
  if (completes && (reportId != null ? parsed.reportId !== String(reportId) : !NCMEC_ID.test(String(parsed.reportId || "")))) {
    return { unknown: true, reason: "report_identity_missing", httpStatus };
  }
  if (parsed.responseCode !== NCMEC_CODES.SUCCESS) {
    return twoXX || fourXX ? { ok: false, code: parsed.responseCode, ...parsed, httpStatus } : { unknown: true, reason: `http_${httpStatus}`, httpStatus };
  }
  if (!twoXX) return { unknown: true, reason: `http_${httpStatus}`, httpStatus };
  if (operation === "upload" && (!NCMEC_ID.test(String(parsed.fileId || "")) || !/^[a-f0-9]{32}$/i.test(String(parsed.hash || "")))) {
    return { unknown: true, reason: "upload_answer_incomplete", httpStatus };
  }
  return { ok: true, code: NCMEC_CODES.SUCCESS, ...parsed, httpStatus };
}

// NCMEC asks for the Request-ID response header when a reporter needs help with a request (docs §7.5). It is kept on
// every answer, in the case's report detail and in the logs; it identifies the request, not a person.
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;
function requestIdOf(response) {
  const value = String(response?.headers?.get?.("request-id") || "").trim();
  return REQUEST_ID.test(value) ? value : null;
}

/** The HTTP client. Every call answers { ok, code, requestId, ... } (a definite answer) or { unknown: true, reason }. */
export function createNcmecClient({ base, authorization, fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
  async function request(path, { method = "POST", body = undefined, contentType = null }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = { Authorization: authorization, Accept: "text/xml, application/xml" };
      if (contentType) headers["Content-Type"] = contentType;
      const response = await fetchImpl(`${base}${path}`, { method, headers, body, signal: controller.signal, redirect: "error" });
      let parsed = null;
      try { parsed = parseNcmecResponse(await response.text()); } catch { parsed = null; }
      return { httpStatus: Number(response.status), parsed, requestId: requestIdOf(response) };
    } catch (error) {
      return { failed: error?.name === "AbortError" ? "timeout" : "network_error" };
    } finally {
      clearTimeout(timer);
    }
  }
  async function call(path, { body, contentType = null, operation, reportId = null }) {
    const r = await request(path, { body, contentType });
    if (r.failed) return { unknown: true, reason: r.failed, requestId: null };
    return { ...interpretNcmecAnswer({ operation, httpStatus: r.httpStatus, parsed: r.parsed, reportId }), requestId: r.requestId };
  }
  // /finish and /retract take the report id as a multipart form field, exactly as documented (§6.4, §6.5:
  // curl --form id=...), the same encoding as /upload.
  const idForm = (reportId) => { const data = new FormData(); data.append("id", String(reportId)); return data; };
  return Object.freeze({
    /**
     * GET /status (§7.1): whether Rora reaches NCMEC and the credentials are accepted. The answer's description names
     * the username and the caller's IP address, so it is never returned or logged; only the code is.
     */
    async status() {
      const r = await request("/status", { method: "GET" });
      if (r.failed) return { ok: false, unknown: true, reason: r.failed, requestId: null };
      const known = r.parsed?.root === "reportResponse";
      return { ok: known && r.httpStatus >= 200 && r.httpStatus < 300 && r.parsed.responseCode === NCMEC_CODES.SUCCESS,
        code: known ? r.parsed.responseCode : null, httpStatus: r.httpStatus, requestId: r.requestId };
    },
    submit: (xml) => call("/submit", { body: xml, contentType: "text/xml; charset=utf-8", operation: "submit" }),
    upload(reportId, bytes, { fileName = "evidence.bin", mime = "application/octet-stream" } = {}) {
      const data = new FormData();
      data.append("id", String(reportId));
      data.append("file", new Blob([bytes], { type: mime }), fileName);
      return call("/upload", { body: data, operation: "upload", reportId });
    },
    fileinfo: (xml, reportId) => call("/fileinfo", { body: xml, contentType: "text/xml; charset=utf-8", operation: "fileinfo", reportId }),
    finish: (reportId) => call("/finish", { body: idForm(reportId), operation: "finish", reportId }),
    retract: (reportId) => call("/retract", { body: idForm(reportId), operation: "retract", reportId }),
  });
}

function industryClassificationOf(matches) {
  for (const m of Array.isArray(matches) ? matches : []) {
    for (const flag of Array.isArray(m?.matchRef?.matches) ? m.matchRef.matches : []) {
      const v = (flag?.violations || []).find((x) => PHOTODNA_CLASSES.has(String(x)));
      if (v) return v;
    }
  }
  return null;
}

async function defaultManualAlert({ to, caseReference, reason, send }) {
  if (!to) return;
  const deliver = send || (await import("../../../roraArch/services/emailSender.js")).sendTransactionalEmail;
  return deliver({
    to,
    purpose: "child_safety_known_content_match",
    subject: "Child-safety match — the automated report did not complete; file it by hand",
    text: [
      "The automated CyberTipline report for a child-safety case could not be completed, so no automated report was finished.",
      "File the report by hand, then record the NCMEC report ID on the case in the portal.",
      "",
      `Case: ${caseReference}`,
      `Reason: ${reason}`,
      "",
      "Do not download, forward or open the material outside the evidence runbook. Do not reply with user data.",
    ].join("\n"),
  });
}

/**
 * The automated reporter. `file()` claims the case and returns at once (the upload refusal never waits for NCMEC);
 * the report runs in the background from the in-memory bytes. `recover()` finishes or hands over stopped reports.
 */
export function createNcmecReporter({
  env = process.env,
  db,
  fetchImpl = globalThis.fetch,
  log = defaultLogger,
  now = () => new Date(),
  sleepImpl = sleep,
  manualAlert = defaultManualAlert,
  send = null,
  client = null,
  background = true,
} = {}) {
  const config = ncmecConfig(env);
  if (config.state !== "configured") throw Object.assign(new Error("NCMEC reporter not configured"), { code: config.reason || "ncmec_off" });
  const api = client || createNcmecClient({ base: config.base, authorization: config.authorization, fetchImpl });
  const alertTo = String(env?.[KNOWN_CONTENT_ENV.ALERT_EMAIL] || env?.RORA_MEDIA_ALERT_EMAIL || "").trim();
  const getDb = async () => db || (await import("../../../shared/supabaseAdmin.js")).supabaseAdmin;

  async function rpc(name, args) {
    const { data, error } = await (await getDb()).rpc(name, args);
    if (error) throw Object.assign(new Error("NCMEC report state unavailable"), { code: "ncmec_state_unavailable" });
    return data;
  }
  const advance = (caseReference, token, state, { reportId = null, detail = {} } = {}) =>
    rpc("advance_ncmec_report_v1", { p_case: caseReference, p_token: token, p_state: state, p_report_id: reportId, p_detail: detail, p_lease_seconds: LEASE_SECONDS });

  // The owner hand-off alert, retried; a missing route or a final failure is logged (the case's outbox alert, which
  // reads the case's report state, still tells the owner to file by hand).
  async function deliverManual(caseReference, reason) {
    for (let attempt = 0; attempt <= ALERT_BACKOFF_MS.length; attempt += 1) {
      try {
        const result = await manualAlert({ to: alertTo, caseReference, reason, send });
        if (alertTo && result?.sent !== false) return true;
        if (!alertTo) break;
      } catch { /* retried below */ }
      if (attempt < ALERT_BACKOFF_MS.length) await sleepImpl(ALERT_BACKOFF_MS[attempt]);
    }
    log.error({ context: "knownContent.ncmec", caseReference, failure: alertTo ? "manual_alert_undelivered" : "alert_route_absent" }, "Manual CyberTipline hand-off alert not delivered");
    return false;
  }

  // NCMEC's Request-ID for a step, as a detail field (docs §7.5); absent when NCMEC sent none.
  const rid = (step, answer) => (answer?.requestId ? { [`${step}RequestId`]: answer.requestId } : {});

  async function toManual(caseReference, token, reason, reportId = null, failed = null) {
    let retracted = null, retract = null;
    if (reportId) {
      retract = await api.retract(reportId);
      retracted = retract.ok || retract.code === NCMEC_CODES.ALREADY_RETRACTED ? "retracted" : retract.unknown ? "unknown" : `refused_${retract.code ?? retract.httpStatus}`;
    }
    try {
      await advance(caseReference, token, "manual", { detail: { failure: reason, ...rid("failure", failed), ...(retracted ? { retract: retracted, ...rid("retract", retract) } : {}), manualAt: now().toISOString() } });
    } catch {
      log.error({ context: "knownContent.ncmec", caseReference, failure: "manual_state_unrecorded" }, "Automated report fell back to manual; state write failed");
    }
    log.warn({ context: "knownContent.ncmec", caseReference, reason, requestId: failed?.requestId || null }, "Automated CyberTipline report fell back to manual");
    await deliverManual(caseReference, reason);
    return "manual";
  }

  // Every NCMEC step that answered is logged with its Request-ID (docs §7.5), success or not, so a report can be
  // traced with NCMEC even when its state could not record the id (PS-MON-API-780, iMac #2352).
  const stepLog = (caseReference, step, answer, extra = {}) => log.info({ context: "knownContent.ncmec", caseReference, step,
    ok: answer?.ok === true, ...(answer?.unknown ? { reason: answer.reason } : {}), requestId: answer?.requestId || null, ...extra }, "NCMEC step answered");

  async function finish(caseReference, token, reportId) {
    const uncertain = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const r = await api.finish(reportId);
      if (r.ok || r.code === NCMEC_CODES.ALREADY_FINISHED) {
        await advance(caseReference, token, "finished", { reportId, detail: { finishedAt: now().toISOString(), ...rid("finish", r) } });
        log.warn({ context: "knownContent.ncmec", caseReference, environment: config.environment, requestId: r.requestId || null }, "Automated CyberTipline report finished");
        return "finished";
      }
      if (!r.unknown) return toManual(caseReference, token, `finish_refused_${r.code ?? r.httpStatus}`, reportId, r);
      // An uncertain answer keeps the report recoverable; its Request-ID is what NCMEC needs to say what happened.
      uncertain.push({ attempt: attempt + 1, reason: r.reason, httpStatus: r.httpStatus ?? null, requestId: r.requestId || null });
      stepLog(caseReference, "finish", r, { attempt: attempt + 1 });
      await sleepImpl(1000);
    }
    // The report may have finished: never hand it to the owner as unreported. The lease expires and recovery
    // finishes it again (5102 then counts as finished). The state stays `described` (migration 44 has no same-state
    // write), so the attempts' Request-IDs live in this log line.
    log.error({ context: "knownContent.ncmec", caseReference, attempts: uncertain }, "Automated report finish outcome unknown; recovery retries it");
    return "described";
  }

  async function describe(caseReference, token, reportId, fileId, facts) {
    const r = await api.fileinfo(buildFileDetailsXml({ reportId, fileId, originalFileName: facts.originalName || null,
      uploadedToEspTimestamp: facts.uploadedAt ? ncmecDateTime(facts.uploadedAt, now()) : null,
      publiclyAvailable: facts.publiclyAvailable === true, industryClassification: facts.industryClassification || null }), reportId);
    if (!r.ok) return toManual(caseReference, token, r.unknown ? "fileinfo_unknown" : `fileinfo_refused_${r.code ?? r.httpStatus}`, reportId, r);
    stepLog(caseReference, "fileinfo", r);
    await advance(caseReference, token, "described", { reportId, detail: rid("fileinfo", r) });
    return finish(caseReference, token, reportId);
  }

  async function run(caseReference, token, facts) {
    try {
      const xml = buildReportXml({ incidentDateTime: ncmecDateTime(facts.occurredAt, now()), reported: facts.reported });
      const opened = await api.submit(xml);
      if (!opened.ok || !opened.reportId) return toManual(caseReference, token, opened.unknown ? "submit_unknown" : `submit_refused_${opened.code ?? opened.httpStatus}`, null, opened);
      const reportId = String(opened.reportId);
      stepLog(caseReference, "submit", opened, { reportId });
      await advance(caseReference, token, "opened", { reportId, detail: { openedAt: now().toISOString(), publiclyAvailable: facts.publiclyAvailable === true,
        ...(facts.industryClassification ? { industryClassification: facts.industryClassification } : {}), ...(facts.uploadedAt ? { uploadedAt: facts.uploadedAt } : {}), ...rid("submit", opened) } });
      const md5 = crypto.createHash("md5").update(facts.bytes).digest("hex");
      const up = await api.upload(reportId, facts.bytes, { fileName: facts.fileName, mime: facts.mime });
      if (!up.ok || !up.fileId) return toManual(caseReference, token, up.unknown ? "upload_unknown" : `upload_refused_${up.code ?? up.httpStatus}`, reportId, up);
      if (String(up.hash || "").toLowerCase() !== md5) return toManual(caseReference, token, "upload_hash_mismatch", reportId, up);
      stepLog(caseReference, "upload", up);
      await advance(caseReference, token, "uploaded", { reportId, detail: { fileId: String(up.fileId), md5, ...rid("upload", up) } });
      return describe(caseReference, token, reportId, String(up.fileId), facts);
    } catch (error) {
      // A state write failed (database): the lease expires and recovery continues from the stored state.
      log.error({ context: "knownContent.ncmec", caseReference, failure: String(error?.code || "ncmec_step_failed") }, "Automated report step interrupted; recovery continues it");
      return null;
    }
  }

  async function reportedFacts(uploaderUserId) {
    if (!Number.isSafeInteger(Number(uploaderUserId)) || Number(uploaderUserId) <= 0) return { screenName: null };
    try {
      const { data } = await (await getDb()).from("rora").select("username").eq("id", Number(uploaderUserId)).maybeSingle();
      return { screenName: data?.username || null };
    } catch { return { screenName: null }; }
  }

  return Object.freeze({
    id: NCMEC_REPORTER_ID,
    mode: "automated",
    environment: config.environment,
    /** Claim the case's one report and start it from the in-memory bytes. Never throws. */
    async file(caseRecord = {}) {
      const { caseReference, bytes } = caseRecord;
      if (!caseReference || !Buffer.isBuffer(bytes) || !bytes.length) return { state: "report_pending", provider: NCMEC_REPORTER_ID, automated: "not_started" };
      // PS-SAFE-API-758: an ineligible case (already reported, closed, owned by another claim) answers NULL; a
      // database that cannot answer is retried, then the case is handed to the owner. Its report state then stays
      // NULL, which every owner-facing text reads as "file it by hand", and nothing ever claims it later (recovery
      // lists only started reports), so the owner's report is never duplicated.
      let claim = null, answered = false;
      for (let attempt = 0; attempt <= CLAIM_BACKOFF_MS.length && !answered; attempt += 1) {
        try { claim = await rpc("claim_ncmec_report_v1", { p_case: caseReference, p_environment: config.environment, p_lease_seconds: LEASE_SECONDS }); answered = true; }
        catch { if (attempt < CLAIM_BACKOFF_MS.length) await sleepImpl(CLAIM_BACKOFF_MS[attempt]); }
      }
      if (!answered) {
        log.error({ context: "knownContent.ncmec", caseReference, failure: "claim_unavailable" }, "Automated CyberTipline report not started; handed to the owner to file by hand");
        await deliverManual(caseReference, "claim_unavailable");
        return { state: "report_pending", provider: NCMEC_REPORTER_ID, automated: "claim_unavailable", handedOff: true };
      }
      if (!claim?.token || claim.state !== "claimed" || claim.reclaimed) return { state: "report_pending", provider: NCMEC_REPORTER_ID, automated: "not_claimed" };
      const { screenName } = await reportedFacts(caseRecord.uploaderUserId);
      const facts = {
        bytes, mime: caseRecord.mime || "application/octet-stream", fileName: "evidence", occurredAt: caseRecord.occurredAt,
        originalName: caseRecord.originalName || null, uploadedAt: caseRecord.uploadContext?.receivedAt || caseRecord.occurredAt || null,
        publiclyAvailable: caseRecord.publiclyAvailable === true, industryClassification: industryClassificationOf(caseRecord.matches),
        reported: { espIdentifier: caseRecord.uploaderUserId != null ? String(caseRecord.uploaderUserId) : null, screenName,
          ipAddress: caseRecord.uploadContext?.ip || null, ipDateTime: caseRecord.uploadContext?.receivedAt ? ncmecDateTime(caseRecord.uploadContext.receivedAt, now()) : null },
      };
      const job = run(caseReference, claim.token, facts);
      if (!background) await job;
      else job.catch(() => {});
      return { state: "reporting", provider: NCMEC_REPORTER_ID, environment: config.environment };
    },
    /** Finish or hand over every stopped report (the essential known-content recovery job). Never throws. */
    async recover({ limit = 20 } = {}) {
      const out = { finished: 0, manual: 0, pending: 0 };
      let rows = [];
      try { rows = await rpc("list_stale_ncmec_reports_v1", { p_limit: limit }); } catch { return { ...out, unavailable: true }; }
      for (const row of Array.isArray(rows) ? rows : []) {
        if (row.ncmec_environment !== config.environment) continue;
        let claim;
        try { claim = await rpc("claim_ncmec_report_v1", { p_case: row.case_reference, p_environment: config.environment, p_lease_seconds: LEASE_SECONDS }); } catch { claim = null; }
        if (!claim?.token) continue;
        const { token, state, reportId, detail = {} } = claim;
        let result;
        try {
          if (state === "claimed") result = await toManual(row.case_reference, token, "recovered_submit_unknown");
          else if (state === "opened") result = await toManual(row.case_reference, token, "recovered_without_bytes", reportId);
          else if (state === "uploaded") result = await describe(row.case_reference, token, reportId, detail.fileId, { publiclyAvailable: detail.publiclyAvailable === true,
            industryClassification: detail.industryClassification || null, uploadedAt: detail.uploadedAt || null });
          else if (state === "described") result = await finish(row.case_reference, token, reportId);
        } catch { result = null; }
        if (result === "finished") out.finished += 1; else if (result === "manual") out.manual += 1; else out.pending += 1;
      }
      return out;
    },
  });
}
