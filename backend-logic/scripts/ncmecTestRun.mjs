#!/usr/bin/env node
// NCMEC CyberTipline Reporting API: TEST-ENVIRONMENT run (owner, 9 Nov 2026: NCMEC access granted).
// ============================================================================
// Proves Rora's own reporter client (mediaArch/knownContent/reporters/ncmecCyberTipline.js) against NCMEC's TEST
// environment, https://exttest.cybertip.org/ispws, before the production reporter is ever switched on. The target is
// fixed in code: this tool never talks to the production URL, whatever NCMEC_CYBERTIP_ENVIRONMENT says.
//
// The owner runs it on their own terminal, with the credentials NCMEC issued typed in (never written to a file):
//   $env:NCMEC_CYBERTIP_USERNAME = Read-Host "NCMEC username"
//   $env:NCMEC_CYBERTIP_PASSWORD = Read-Host "NCMEC password" -MaskInput
//   node scripts/ncmecTestRun.mjs status
//   node scripts/ncmecTestRun.mjs xsd --out <file>          (the schema; save it OUTSIDE the repo)
//   node scripts/ncmecTestRun.mjs submit --receipt <file>   (three test transactions, see below)
//   Remove-Item Env:NCMEC_CYBERTIP_USERNAME, Env:NCMEC_CYBERTIP_PASSWORD
//   node scripts/ncmecTestRun.mjs samples --out <dir>       (no network, no credentials: the XML Rora would send)
//
// submit runs, in the test environment only:
//   A  a report with no file:             /submit -> /finish
//   B  a report with one file:            /submit -> /upload (MD5 checked) -> /fileinfo -> /finish
//   C  a report cancelled before finish:  /submit -> /retract
// The file in B is a 16x16 plain grey PNG generated here. Real material is never used, fetched or produced. Every report
// says in <additionalInfo> that it is a Rora integration test. A transaction that stops part-way is retracted.
//
// Printed and saved: HTTP status, NCMEC response code, test report and file ids, the MD5 check, and NCMEC's Request-ID
// for each step (docs §7.5). Never printed or saved: the credentials, or the /status description (it names the
// username and the caller's IP address).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  NCMEC_BASE_URLS, NCMEC_ENV, buildFileDetailsXml, buildReportXml, createNcmecClient, ncmecConfig, ncmecDateTime,
} from "../mediaArch/knownContent/reporters/ncmecCyberTipline.js";

const TEST_BASE = NCMEC_BASE_URLS.test;
const TEST_NOTE = "Rora integration test in NCMEC's test environment. Not a real incident; no real person or material.";
const FIXTURE = Object.freeze({ espIdentifier: "rora-test-0001", screenName: "rora_integration_test", ipAddress: "192.0.2.10" });

const args = process.argv.slice(2);
const command = args[0];
const option = (name) => { const i = args.indexOf(name); return i > 0 && args[i + 1] ? args[i + 1] : null; };
const out = (line) => process.stdout.write(`${line}\n`);
const fail = (line) => { process.stderr.write(`${line}\n`); process.exit(1); };

function testConnection() {
  const config = ncmecConfig({
    [NCMEC_ENV.USERNAME]: process.env[NCMEC_ENV.USERNAME], [NCMEC_ENV.PASSWORD]: process.env[NCMEC_ENV.PASSWORD], [NCMEC_ENV.ENVIRONMENT]: "test",
  });
  if (config.state !== "configured") fail(`Set ${NCMEC_ENV.USERNAME} and ${NCMEC_ENV.PASSWORD} first (see the top of this file).`);
  if (config.base !== TEST_BASE || new URL(config.base).hostname !== "exttest.cybertip.org") fail("Refused: this tool only talks to NCMEC's test environment.");
  return { client: createNcmecClient({ base: config.base, authorization: config.authorization }), authorization: config.authorization };
}

/** A 16x16 plain mid-grey PNG (benign test file). */
function greyPng() {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(16, 0); ihdr.writeUInt32BE(16, 4); ihdr[8] = 8; ihdr[9] = 0; // 8-bit greyscale
  const rows = Buffer.concat(Array.from({ length: 16 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(16, 0x80)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

function reportXml(now) {
  return buildReportXml({
    incidentDateTime: ncmecDateTime(new Date(now.getTime() - 60_000), now),
    reported: { ...FIXTURE, ipDateTime: ncmecDateTime(new Date(now.getTime() - 120_000), now) },
    additionalInfo: TEST_NOTE,
  });
}

const step = (op, r, extra = {}) => ({ op, ok: r.ok === true, code: r.code ?? null, httpStatus: r.httpStatus ?? null,
  ...(r.unknown ? { unknown: r.reason } : {}), requestId: r.requestId ?? null, ...extra });
const show = (name, s) => out(`  ${name} ${s.op.padEnd(8)} ${s.ok ? "OK  " : "FAIL"} http ${s.httpStatus ?? "-"} code ${s.code ?? "-"}${s.unknown ? ` (${s.unknown})` : ""}`
  + `${s.reportId ? ` report ${s.reportId}` : ""}${s.fileId ? ` file ${s.fileId}` : ""}${s.md5Match != null ? ` md5 ${s.md5Match ? "match" : "MISMATCH"}` : ""}  request-id ${s.requestId ?? "-"}`);

async function transaction(client, name, plan) {
  const steps = [];
  const record = (s) => { steps.push(s); show(name, s); return s; };
  const opened = await client.submit(reportXml(new Date()));
  const s0 = record(step("submit", opened, { reportId: opened.reportId ?? null }));
  if (!s0.ok || !opened.reportId) return { name, outcome: "submit_failed", steps };
  const reportId = String(opened.reportId);
  const cleanup = async (outcome) => { record(step("retract", await client.retract(reportId))); return { name, reportId, outcome, steps }; };
  if (plan === "retract") {
    const s = record(step("retract", await client.retract(reportId)));
    return { name, reportId, outcome: s.ok ? "retracted" : "retract_failed", steps };
  }
  if (plan === "file") {
    const bytes = greyPng();
    const md5 = crypto.createHash("md5").update(bytes).digest("hex");
    const up = await client.upload(reportId, bytes, { fileName: "rora-test-grey.png", mime: "image/png" });
    const md5Match = up.ok ? String(up.hash || "").toLowerCase() === md5 : null;
    const s1 = record(step("upload", up, { fileId: up.fileId ?? null, md5Match }));
    if (!s1.ok || !md5Match) return cleanup("upload_failed");
    const now = new Date();
    const info = await client.fileinfo(buildFileDetailsXml({ reportId, fileId: String(up.fileId), originalFileName: "rora-test-grey.png",
      uploadedToEspTimestamp: ncmecDateTime(new Date(now.getTime() - 90_000), now), publiclyAvailable: false }), reportId);
    if (!record(step("fileinfo", info)).ok) return cleanup("fileinfo_failed");
  }
  const done = await client.finish(reportId);
  const s9 = record(step("finish", done));
  return s9.ok ? { name, reportId, outcome: "finished", steps } : cleanup("finish_failed");
}

async function main() {
  if (command === "samples") {
    const dir = option("--out") || fail("samples --out <dir>");
    fs.mkdirSync(dir, { recursive: true });
    const now = new Date();
    // The shape of a production report (fixture values; no additionalInfo) and of its file details.
    const report = buildReportXml({ incidentDateTime: ncmecDateTime(new Date(now.getTime() - 60_000), now),
      reported: { ...FIXTURE, ipDateTime: ncmecDateTime(new Date(now.getTime() - 120_000), now) } });
    const details = buildFileDetailsXml({ reportId: "4564654", fileId: "b0754af766b426f2928a02c651ed4b99", originalFileName: "upload.jpg",
      uploadedToEspTimestamp: ncmecDateTime(new Date(now.getTime() - 90_000), now), publiclyAvailable: false, industryClassification: "B1" });
    fs.writeFileSync(path.join(dir, "sample-report.xml"), report);
    fs.writeFileSync(path.join(dir, "sample-report-test-note.xml"), reportXml(now));
    fs.writeFileSync(path.join(dir, "sample-fileDetails.xml"), details);
    out(`Wrote sample-report.xml, sample-report-test-note.xml and sample-fileDetails.xml to ${dir}`);
    return;
  }
  if (!["status", "xsd", "submit"].includes(command)) fail("Usage: node scripts/ncmecTestRun.mjs status | xsd --out <file> | submit --receipt <file> | samples --out <dir>");
  const { client, authorization } = testConnection();
  out(`Target: NCMEC TEST environment (${TEST_BASE})`);
  if (command === "status") {
    const s = await client.status();
    out(`status: ${s.ok ? "CONNECTED and AUTHENTICATED" : s.httpStatus === 401 ? "NOT AUTHENTICATED (401): check the username and password" : "FAILED"}`
      + ` (http ${s.httpStatus ?? "-"}, code ${s.code ?? "-"}${s.unknown ? `, ${s.reason}` : ""}, request-id ${s.requestId ?? "-"})`);
    process.exitCode = s.ok ? 0 : 1;
    return;
  }
  if (command === "xsd") {
    const file = option("--out") || fail("xsd --out <file>");
    const response = await fetch(`${TEST_BASE}/xsd`, { headers: { Authorization: authorization }, redirect: "error" });
    const text = await response.text();
    if (!response.ok || !/<(xs|xsd):schema\b/.test(text)) fail(`xsd: FAILED (http ${response.status}); nothing saved`);
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, text);
    out(`xsd: saved ${Buffer.byteLength(text)} bytes, sha256 ${crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)}, to ${path.resolve(file)}`);
    return;
  }
  const receiptFile = option("--receipt") || fail("submit --receipt <file>");
  const results = [];
  for (const [name, plan] of [["A", "nofile"], ["B", "file"], ["C", "retract"]]) {
    out(`${name}: ${{ nofile: "report without a file", file: "report with one benign test file", retract: "report cancelled before finish" }[plan]}`);
    results.push(await transaction(client, name, plan));
  }
  const expected = { A: "finished", B: "finished", C: "retracted" };
  const passed = results.every((r) => r.outcome === expected[r.name]);
  const receipt = { tool: "backend-logic/scripts/ncmecTestRun.mjs", at: new Date().toISOString(), environment: "test", base: TEST_BASE, passed, transactions: results };
  fs.mkdirSync(path.dirname(path.resolve(receiptFile)), { recursive: true });
  fs.writeFileSync(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`);
  out(`submit: ${passed ? "PASS, all three transactions as expected" : "NOT PASSED, see the lines above"}. Receipt: ${path.resolve(receiptFile)}`);
  process.exitCode = passed ? 0 : 1;
}

main().catch((error) => fail(`Stopped: ${error?.name || "Error"} (${String(error?.message || "").slice(0, 120).replace(/Basic\s+\S+/g, "Basic [hidden]")})`));
