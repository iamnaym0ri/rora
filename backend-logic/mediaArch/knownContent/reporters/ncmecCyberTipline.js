// AUTOMATED NCMEC CYBERTIPLINE REPORTER (round 2.2.6 S-03), OFF by default. UNVERIFIED AGAINST NCMEC.
// ============================================================================
// Built from NCMEC's public documentation of the CyberTipline Reporting API
// (https://report.cybertip.org/ispws/documentation/index.html, read 7 Nov 2026). It has not been run against
// NCMEC: the owner's test credentials do not exist yet. Before production, run it against the test environment and
// validate the XML against GET /xsd.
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
const PHOTODNA_CLASSES = new Set(["A1", "A2", "B1", "B2"]);
const LEASE_SECONDS = 600;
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

/** ISO 8601 with an explicit zone (the docs require +/-hh:mm or Z) and in the past. */
export function ncmecDateTime(value, now = new Date()) {
  const at = new Date(value ?? now);
  if (!Number.isFinite(at.getTime())) return now.toISOString().replace(/\.\d{3}Z$/, "Z");
  return new Date(Math.min(at.getTime(), now.getTime())).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** The report, in the documented element order (incidentSummary, reporter, personOrUserReported). */
export function buildReportXml({ incidentDateTime, reporterEmail = NCMEC_REPORTER_EMAIL, reported = {} }) {
  const ip = reported.ipAddress ? `<ipCaptureEvent>${el("ipAddress", reported.ipAddress)}${el("eventName", "Upload")}${el("dateTime", reported.ipDateTime)}</ipCaptureEvent>` : "";
  const person = reported.espIdentifier || reported.screenName || ip
    ? `<personOrUserReported>${el("espIdentifier", reported.espIdentifier)}${el("screenName", reported.screenName)}${ip}</personOrUserReported>` : "";
  return `${HEADER}<report ${ROOT_ATTRS}><incidentSummary>${el("incidentType", NCMEC_INCIDENT_TYPE)}${el("incidentDateTime", incidentDateTime)}</incidentSummary>`
    + `<reporter><reportingPerson>${el("email", reporterEmail)}</reportingPerson></reporter>${person}</report>`;
}

/** fileDetails, in the documented element order. Nobody at Rora viewed the file. */
export function buildFileDetailsXml({ reportId, fileId, originalFileName = null, uploadedToEspTimestamp = null, publiclyAvailable = false, industryClassification = null }) {
  const cls = PHOTODNA_CLASSES.has(String(industryClassification || "")) ? industryClassification : null;
  return `${HEADER}<fileDetails ${ROOT_ATTRS}>${el("reportId", reportId)}${el("fileId", fileId)}${el("originalFileName", originalFileName ? String(originalFileName).slice(0, 200) : null)}`
    + `${el("uploadedToEspTimestamp", uploadedToEspTimestamp)}${el("fileViewedByEsp", "false")}${el("exifViewedByEsp", "false")}`
    + `${el("publiclyAvailable", publiclyAvailable === true ? "true" : "false")}${el("industryClassification", cls)}</fileDetails>`;
}

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = new RegExp(`<${name}>([^<]{0,300})</${name}>`).exec(xml); return m ? unescape(m[1]).trim() : null; };

/** <reportResponse> / <reportDoneResponse> → { responseCode, reportId, fileId, hash }; null when it is neither. */
export function parseNcmecResponse(text) {
  const xml = String(text || "");
  if (!/<(reportResponse|reportDoneResponse)[\s>]/.test(xml)) return null;
  const code = Number(tag(xml, "responseCode"));
  if (!Number.isInteger(code)) return null;
  return { responseCode: code, reportId: tag(xml, "reportId"), fileId: tag(xml, "fileId"), hash: tag(xml, "hash") };
}

/** The HTTP client. Every call answers { ok, code, ... } (a definite answer) or { unknown: true, reason }. */
export function createNcmecClient({ base, authorization, fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
  async function call(path, { body, contentType = null }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = { Authorization: authorization, Accept: "text/xml, application/xml" };
      if (contentType) headers["Content-Type"] = contentType;
      const response = await fetchImpl(`${base}${path}`, { method: "POST", headers, body, signal: controller.signal, redirect: "error" });
      let parsed = null;
      try { parsed = parseNcmecResponse(await response.text()); } catch { parsed = null; }
      if (parsed) return { ok: parsed.responseCode === NCMEC_CODES.SUCCESS, code: parsed.responseCode, ...parsed, httpStatus: response.status };
      // No parseable answer: a 4xx is a definite refusal; a 5xx or anything else might have been processed.
      if (response.status >= 400 && response.status < 500) return { ok: false, code: null, httpStatus: response.status };
      return { unknown: true, reason: `http_${response.status}` };
    } catch (error) {
      return { unknown: true, reason: error?.name === "AbortError" ? "timeout" : "network_error" };
    } finally {
      clearTimeout(timer);
    }
  }
  const form = (fields) => new URLSearchParams(fields).toString();
  return Object.freeze({
    submit: (xml) => call("/submit", { body: xml, contentType: "text/xml; charset=utf-8" }),
    upload(reportId, bytes, { fileName = "evidence.bin", mime = "application/octet-stream" } = {}) {
      const data = new FormData();
      data.append("id", String(reportId));
      data.append("file", new Blob([bytes], { type: mime }), fileName);
      return call("/upload", { body: data });
    },
    fileinfo: (xml) => call("/fileinfo", { body: xml, contentType: "text/xml; charset=utf-8" }),
    finish: (reportId) => call("/finish", { body: form({ id: String(reportId) }), contentType: "application/x-www-form-urlencoded" }),
    retract: (reportId) => call("/retract", { body: form({ id: String(reportId) }), contentType: "application/x-www-form-urlencoded" }),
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
  await deliver({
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

  async function toManual(caseReference, token, reason, reportId = null) {
    let retracted = null;
    if (reportId) {
      const r = await api.retract(reportId);
      retracted = r.ok || r.code === NCMEC_CODES.ALREADY_RETRACTED ? "retracted" : r.unknown ? "unknown" : `refused_${r.code ?? r.httpStatus}`;
    }
    try {
      await advance(caseReference, token, "manual", { detail: { failure: reason, ...(retracted ? { retract: retracted } : {}), manualAt: now().toISOString() } });
    } catch {
      log.error({ context: "knownContent.ncmec", caseReference, failure: "manual_state_unrecorded" }, "Automated report fell back to manual; state write failed");
    }
    log.warn({ context: "knownContent.ncmec", caseReference, reason }, "Automated CyberTipline report fell back to manual");
    await Promise.resolve(manualAlert({ to: alertTo, caseReference, reason, send })).catch(() => {});
    return "manual";
  }

  async function finish(caseReference, token, reportId) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const r = await api.finish(reportId);
      if (r.ok || r.code === NCMEC_CODES.ALREADY_FINISHED) {
        await advance(caseReference, token, "finished", { reportId, detail: { finishedAt: now().toISOString() } });
        log.warn({ context: "knownContent.ncmec", caseReference, environment: config.environment }, "Automated CyberTipline report finished");
        return "finished";
      }
      if (!r.unknown) return toManual(caseReference, token, `finish_refused_${r.code ?? r.httpStatus}`, reportId);
      await sleepImpl(1000);
    }
    // The report may have finished: never hand it to the owner as unreported. The lease expires and recovery
    // finishes it again (5102 then counts as finished).
    log.error({ context: "knownContent.ncmec", caseReference }, "Automated report finish outcome unknown; recovery retries it");
    return "described";
  }

  async function describe(caseReference, token, reportId, fileId, facts) {
    const r = await api.fileinfo(buildFileDetailsXml({ reportId, fileId, originalFileName: facts.originalName || null,
      uploadedToEspTimestamp: facts.uploadedAt || null, publiclyAvailable: facts.publiclyAvailable === true, industryClassification: facts.industryClassification || null }));
    if (!r.ok) return toManual(caseReference, token, r.unknown ? "fileinfo_unknown" : `fileinfo_refused_${r.code ?? r.httpStatus}`, reportId);
    await advance(caseReference, token, "described", { reportId });
    return finish(caseReference, token, reportId);
  }

  async function run(caseReference, token, facts) {
    try {
      const xml = buildReportXml({ incidentDateTime: ncmecDateTime(facts.occurredAt, now()), reported: facts.reported });
      const opened = await api.submit(xml);
      if (!opened.ok || !opened.reportId) return toManual(caseReference, token, opened.unknown ? "submit_unknown" : `submit_refused_${opened.code ?? opened.httpStatus}`);
      const reportId = String(opened.reportId);
      await advance(caseReference, token, "opened", { reportId, detail: { openedAt: now().toISOString(), publiclyAvailable: facts.publiclyAvailable === true,
        ...(facts.industryClassification ? { industryClassification: facts.industryClassification } : {}) } });
      const md5 = crypto.createHash("md5").update(facts.bytes).digest("hex");
      const up = await api.upload(reportId, facts.bytes, { fileName: facts.fileName, mime: facts.mime });
      if (!up.ok || !up.fileId) return toManual(caseReference, token, up.unknown ? "upload_unknown" : `upload_refused_${up.code ?? up.httpStatus}`, reportId);
      if (String(up.hash || "").toLowerCase() !== md5) return toManual(caseReference, token, "upload_hash_mismatch", reportId);
      await advance(caseReference, token, "uploaded", { reportId, detail: { fileId: String(up.fileId), md5 } });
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
      let claim;
      try { claim = await rpc("claim_ncmec_report_v1", { p_case: caseReference, p_environment: config.environment, p_lease_seconds: LEASE_SECONDS }); } catch { claim = null; }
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
          else if (state === "uploaded") result = await describe(row.case_reference, token, reportId, detail.fileId, { publiclyAvailable: detail.publiclyAvailable === true, industryClassification: detail.industryClassification || null });
          else if (state === "described") result = await finish(row.case_reference, token, reportId);
        } catch { result = null; }
        if (result === "finished") out.finished += 1; else if (result === "manual") out.manual += 1; else out.pending += 1;
      }
      return out;
    },
  });
}
