// REFINEMENT #2692 dry run on a disposable stack (never production): privacy r18 and terms r11 take effect BY THEMSELVES
// at 00:00 UTC on 2 December 2026.
//
// The stack: PostgreSQL 17 + PostgREST (the same API the backend's supabase-js speaks), with the repo's own legal SQL
// (2026-09-06 assent authority + catalog seed, 2026-09-09 upcoming notice) brought to the live state: r11 + r18,
// /legal/upcoming, 31 days, the 31 Oct events, the date DERIVED by record_legal_notice_v1 (2026-12-02); and the
// essential scheduler's lease (repairRiskContracts essentialSql). The code under test is the real one: the backend's
// supabase client as service_role (its runtime identity), startAccountLifecycleScheduler with its durable lease, and
// runScheduledLegalActivation. Only the job's clock is shifted, so the boundary is crossed within a minute of real time.
//   node tests/legalScheduledActivation.pgproof.mjs      (docker images postgres:17, postgrest/postgrest:v14.12)
// Release 2.2.19z.3 (owner O7, 24 Nov): restated to the successor pair, privacy r19 + terms r12 (legalR19Correction.test.mjs;
// step L19 repoints the notice record). Release 2.2.19z.5 (#2780): restated again, to privacy r20 + terms r13
// (legalR20Correction.test.mjs; step L20). The "r13 + r20" labels below were "r13 + r20", before that "r11 + r18".
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { essentialSql } from "../scripts/repairRiskContracts.mjs";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const sqlFile = (name) => read(`backend-logic/scripts/sql/${name}`);
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const armed = { ...release, activationAllowed: true, requirements: Object.fromEntries(Object.keys(release.requirements).map((k) => [k, true])) };
const OLD = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const NEW = { terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
const jwt = (claims, secret) => { const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`; return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`; };
const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

const db = await startDisposablePostgres("legal-activation", { image: "postgres:17" });
const restName = `${db.name}-rest`;
let proxy, scheduler, passed = 0;
const evidence = { at: new Date().toISOString(), zone: "UTC", runs: [] };
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const selected = async () => (await db.query("SELECT terms_id, privacy_id FROM public.legal_current_documents WHERE singleton")).rows[0];
const worker = async () => (await db.query("SELECT runs, last_succeeded_at, first_failed_at, error_code, summary FROM public.essential_worker_state WHERE name='essential.legal_activation'")).rows[0];
const insertDoc = (id) => { const d = catalog.documents[id];
  return db.query("INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING", [d.id, d.kind, d.version, d.sha256, d.contentText]); };

try {
  // Roles as Supabase has them: PostgREST logs in as authenticator and switches to the JWT's role.
  await db.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE authenticator LOGIN NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
    INSERT INTO public.rora(id, created_at) VALUES (28, '2026-01-01T00:00:00Z');`);
  for (const f of ["2026-09-06_legal_assent_authority.sql", "2026-09-06_legal_catalog_seed.sql", "2026-09-09_legal_upcoming_notice.sql"]) await db.query(sqlFile(f));
  // The live notice state (steps L, L10-L18): r13 + r20, 31 days, the two 31 Oct events; the function derives the date.
  for (const id of [NEW.terms, NEW.privacy]) await insertDoc(id);
  await db.query("UPDATE public.legal_upcoming_notice SET terms_id=$1, privacy_id=$2, notice_interval_days=31 WHERE singleton", [NEW.terms, NEW.privacy]);
  await db.query("SELECT public.record_legal_notice_v1('2026-10-31T15:47:40Z', '2026-10-31T15:49:18Z')");
  await db.query(essentialSql);

  await check("the disposable notice record is the live one: r13 + r20, 31 days, derived effective date 2026-12-02; the old pair in force", async () => {
    const n = (await db.query("SELECT terms_id, privacy_id, notice_path, notice_interval_days, effective_date::text d FROM public.legal_upcoming_notice WHERE singleton")).rows[0];
    assert.deepEqual(n, { terms_id: NEW.terms, privacy_id: NEW.privacy, notice_path: "/legal/upcoming", notice_interval_days: 31, d: "2026-12-02" });
    assert.deepEqual(await selected(), { terms_id: OLD.terms, privacy_id: OLD.privacy });
  });

  const secret = randomBytes(48).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const serviceKey = jwt({ role: "service_role", iat: now, exp: now + 3600 }, secret), anonKey = jwt({ role: "anon", iat: now, exp: now + 3600 }, secret);
  docker(["run", "-d", "--name", restName, "--network", db.name, "--memory=256m", "--cpus=1",
    "-e", `PGRST_DB_URI=postgres://authenticator@${db.host}:5432/postgres`, "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon",
    "-e", `PGRST_JWT_SECRET=${secret}`, "postgrest/postgrest:v14.12"]);
  const restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[db.name].IPAddress}:3000`;
  for (const until = Date.now() + 60_000; ;) {
    try { if ((await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
    if (Date.now() > until) throw new Error("PostgREST did not become ready");
    await sleep(300);
  }
  // supabase-js calls /rest/v1/...; PostgREST serves /... .
  proxy = http.createServer((req, res) => {
    const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
    upstream.on("error", (e) => { res.writeHead(502); res.end(String(e)); });
    req.pipe(upstream);
  });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${proxy.address().port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
  process.env.RORA_ACCOUNT_LIFECYCLE_SCHEDULER = "true";
  const { supabase } = await import("../shared/db.js");
  const { startAccountLifecycleScheduler, essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");
  const { runScheduledLegalActivation } = await import("../roraArch/services/legalActivationService.js");
  const quiet = { info() {}, warn() {}, error() {} };
  const alerts = [];
  const attention = { succeeded() {}, failed: async (name, code) => { alerts.push({ name, code }); } };

  await check("the job is the real scheduler entry essential.legal_activation", async () => {
    assert.ok(essentialJobs().some((j) => j.name === "legal_activation"));
  });

  // Unattended crossing: the job's clock starts at 23:59:35 UTC on 1 December and runs at real speed. Nobody touches
  // the database between runs: the lease's own 60-second cadence decides when the job runs again.
  const offset = Date.parse("2026-12-01T23:59:35.000Z") - Date.now();
  const clock = () => new Date(Date.now() + offset);
  const job = { name: "legal_activation", run: async () => { const at = clock(); const result = await runScheduledLegalActivation({ now: at, release: armed, log: quiet });
    const s = await selected(); evidence.runs.push({ jobClock: at.toISOString(), result, selected: s }); return result; } };
  scheduler = startAccountLifecycleScheduler({ jobs: [job], intervalMs: 1000, log: quiet, attention });

  await check("run 1 at 23:59:35 UTC on 1 December (armed release): nothing switches, the job succeeds", async () => {
    for (const until = Date.now() + 15_000; !(await worker())?.last_succeeded_at;) { if (Date.now() > until) throw new Error("no first run"); await sleep(250); }
    assert.equal(evidence.runs.length, 1);
    assert.ok(evidence.runs[0].jobClock < "2026-12-02T00:00:00.000Z");
    assert.deepEqual(evidence.runs[0].result, { activated: 0 });
    assert.deepEqual(await selected(), { terms_id: OLD.terms, privacy_id: OLD.privacy });
  });
  await check("run 2, by itself one lease interval later (after 00:00 UTC on 2 December): r13 + r20 are in force", async () => {
    for (const until = Date.now() + 90_000; evidence.runs.length < 2;) { if (Date.now() > until) throw new Error("no second run"); await sleep(250); }
    const run2 = evidence.runs[1];
    assert.ok(run2.jobClock >= "2026-12-02T00:00:00.000Z" && run2.jobClock < "2026-12-02T00:01:30.000Z", run2.jobClock);
    assert.deepEqual(run2.result, { activated: 1 });
    assert.deepEqual(await selected(), { terms_id: NEW.terms, privacy_id: NEW.privacy });
    for (const until = Date.now() + 5_000; (await worker()).summary?.activated !== 1;) { if (Date.now() > until) throw new Error("lease summary"); await sleep(100); }
    const w = await worker();
    assert.equal(w.error_code, null); assert.deepEqual(w.summary, { activated: 1 });
    evidence.switchedAtJobClock = run2.jobClock;
  });
  scheduler.stop(); scheduler = null;

  await check("the runtime identity (service_role through PostgREST) reads the new selection; anon can neither read nor move it", async () => {
    const { data, error } = await supabase.from("legal_current_documents").select("terms_id,privacy_id").eq("singleton", true).single();
    assert.equal(error, null); assert.deepEqual(data, { terms_id: NEW.terms, privacy_id: NEW.privacy });
    const anonRead = await fetch(`${restUrl}/legal_current_documents?select=terms_id`, { headers: { authorization: `Bearer ${anonKey}` } });
    assert.equal(anonRead.status, 401);
    const anonWrite = await fetch(`${restUrl}/legal_current_documents?singleton=eq.true`, { method: "PATCH", headers: { authorization: `Bearer ${anonKey}`, "content-type": "application/json" }, body: JSON.stringify({ terms_id: OLD.terms }) });
    assert.equal(anonWrite.status, 401);
    assert.deepEqual(await selected(), { terms_id: NEW.terms, privacy_id: NEW.privacy });
  });
  await check("after the switch an acceptance of the old pair is refused (legal_version_stale); the new pair is recorded", async () => {
    const accept = (pair, key) => supabase.rpc("accept_legal_documents_v2", { p_user_id: 28, p_key: key,
      p_terms_id: pair.terms, p_terms_hash: catalog.documents[pair.terms].sha256, p_privacy_id: pair.privacy, p_privacy_hash: catalog.documents[pair.privacy].sha256,
      p_action: "existing_user", p_agree_terms: true, p_ack_privacy: true });
    const stale = await accept(OLD, "3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f601");
    assert.match(stale.error?.message || "", /legal_version_stale/);
    const ok = await accept(NEW, "3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f602");
    assert.equal(ok.error, null); assert.equal(ok.data[0].privacy_id, NEW.privacy);
  });
  await check("a further run does nothing (already in force)", async () => {
    assert.deepEqual(await runScheduledLegalActivation({ now: new Date("2026-12-02T00:05:00Z"), release: armed, log: quiet }), { activated: 0 });
  });
  await check("NOT armed (release.json before 2.2.19z.6): at 00:00 UTC the job fails legal_activation_blocked, alerts, and nothing switches", async () => {
    await db.query("UPDATE public.legal_current_documents SET terms_id=$1, privacy_id=$2 WHERE singleton", [OLD.terms, OLD.privacy]);
    await db.query("UPDATE public.essential_worker_state SET next_due_at=NULL WHERE name='essential.legal_activation'");
    const blocked = { name: "legal_activation", run: () => runScheduledLegalActivation({ now: new Date("2026-12-02T00:00:00Z"), release: { ...release, activationAllowed: false }, log: quiet }) };
    scheduler = startAccountLifecycleScheduler({ jobs: [blocked], intervalMs: 1000, log: quiet, attention });
    for (const until = Date.now() + 15_000; (await worker())?.error_code !== "legal_activation_blocked";) { if (Date.now() > until) throw new Error("no blocked run"); await sleep(250); }
    scheduler.stop(); scheduler = null;
    for (const until = Date.now() + 5_000; !alerts.length;) { if (Date.now() > until) throw new Error("no alert"); await sleep(100); }
    assert.deepEqual(alerts.at(-1), { name: "essential.legal_activation", code: "legal_activation_blocked" });
    assert.deepEqual(await selected(), { terms_id: OLD.terms, privacy_id: OLD.privacy });
  });
  process.stdout.write(`\nlegal scheduled activation pgproof: ${passed}/${passed} checks passed\n${JSON.stringify(evidence)}\n`);
} finally {
  scheduler?.stop();
  proxy?.close();
  try { docker(["rm", "-f", restName]); } catch { /* not started */ }
  db.stop();
}
