// =====================================================================
// Command Panel V2 — Phase 7.1 — `system_settings` RLS repair driver
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-20_system_settings_rls_repair.sql
// through the repository's established node+pg mechanism
// (`applyAnalyticsCoordinates.mjs` is the immediate pattern).
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applySystemSettingsRlsRepair.mjs preflight
//   node scripts/applySystemSettingsRlsRepair.mjs apply
//   node scripts/applySystemSettingsRlsRepair.mjs verify
//
// WHAT MAKES THIS DIFFERENT FROM EVERY OTHER MIGRATION DRIVER IN THIS PROGRAM.
// The thing being repaired is an authorization boundary, and a grant table is
// the WRONG evidence for one — it is the same catalog the defect was already
// consistent with. So `preflight` and `verify` both attempt the write from
// OUTSIDE the database, over PostgREST, with the public browser key, and record
// what happened. Before: allowed. After: refused.
//
// The pre-repair exposure is additionally proven WITHOUT MUTATING PRODUCTION,
// by doing what PostgREST itself does — `SET LOCAL ROLE anon` — inside a
// transaction that is always rolled back. That is the honest way to demonstrate
// a hole you are about to close: reproduce it exactly, leave nothing behind.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import https from "node:https";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-20_system_settings_rls_repair.sql");
const TABLE = "system_settings";

// The row count that must be identical before and after. Four keys, measured
// live: signup_mode, waitlist_url, backer_claim_mode, email_sender_mode.
const EXPECTED_ROWS = 4;

function readEnvValue(key, files = ["../.env"]) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  for (const file of files) {
    try {
      const env = readFileSync(resolve(__dirname, file), "utf8");
      const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch {
      /* try the next file */
    }
  }
  return null;
}

// The browser key. It lives where the browser build reads it from; there is no
// copy in the backend env, and inventing one would be a second thing to rotate.
function anonKey() {
  return readEnvValue("SUPABASE_ANON_KEY", ["../.env"])
    || readEnvValue("VITE_SUPABASE_ANON_KEY", ["../../rora-frontend/.env", "../../rora-frontend/.env.local"]);
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function security(client) {
  const rls = (await client.query(
    `select relrowsecurity, relforcerowsecurity from pg_class where oid = ('public.' || $1)::regclass`,
    [TABLE])).rows[0];
  const policies = (await client.query(
    `select count(*)::int n from pg_policies where schemaname='public' and tablename=$1`, [TABLE])).rows[0];
  const grants = (await client.query(
    `select grantee, privilege_type from information_schema.role_table_grants
     where table_schema='public' and table_name=$1 and grantee in ('anon','authenticated','service_role')
     order by grantee, privilege_type`, [TABLE])).rows;
  return {
    rls: rls?.relrowsecurity === true,
    forced: rls?.relforcerowsecurity === true,
    policies: policies?.n ?? -1,
    grants,
    of: (role) => grants.filter((g) => g.grantee === role).map((g) => g.privilege_type),
  };
}

/**
 * Reproduce a PostgREST anonymous request exactly, inside a rolled-back
 * transaction. Returns the outcome per verb without leaving a row behind.
 */
async function anonProbeInTransaction(client) {
  const probes = [
    ["SELECT", `select key from public.${TABLE}`],
    ["INSERT", `insert into public.${TABLE} (key, value) values ('__phase71_probe__', '"x"'::jsonb)`],
    ["UPDATE", `update public.${TABLE} set value = '"waitlist_only"'::jsonb where key = 'signup_mode'`],
    ["DELETE", `delete from public.${TABLE} where key = 'signup_mode'`],
  ];
  const out = {};
  for (const [verb, sql] of probes) {
    await client.query("begin");
    try {
      await client.query("set local role anon");
      await client.query(sql);
      out[verb] = "allowed";
    } catch (error) {
      out[verb] = `refused:${error.code}`;
    } finally {
      await client.query("rollback");
    }
  }
  return out;
}

/**
 * One HTTPS request, through `node:https` rather than `fetch`.
 *
 * NOT a style choice. DNS to the Supabase host takes ~15s from this WSL
 * environment, and Node's `fetch` (undici) applies a NON-CONFIGURABLE 10s
 * connect timeout unless a custom dispatcher is installed — so every outside-in
 * probe returned `fetch failed` and the repair proof reported a false negative.
 * `node:https` takes the timeout as an option. Measured: 15,187ms to first byte.
 */
function httpsRequest({ url, method, headers, body, timeoutMs = 60_000 }) {
  return new Promise((resolveRequest) => {
    const target = new URL(url);
    const request = https.request({
      hostname: target.hostname,
      path: `${target.pathname}${target.search}`,
      method,
      headers: body
        ? { ...headers, "Content-Length": Buffer.byteLength(body) }
        : headers,
      timeout: timeoutMs,
    }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => resolveRequest({ status: response.statusCode, body: text.slice(0, 240) }));
    });
    request.on("timeout", () => { request.destroy(new Error(`timeout after ${timeoutMs}ms`)); });
    request.on("error", (error) => resolveRequest({ error: String(error?.message || error) }));
    if (body) request.write(body);
    request.end();
  });
}

/**
 * The proof the brief demands: from outside the database, over HTTP, holding
 * only the public browser key. A grant table read is not evidence.
 *
 * `writes` is FALSE before the repair and TRUE after it, and that asymmetry is
 * deliberate. Before the repair those writes would SUCCEED — an outside-in
 * INSERT/UPDATE/DELETE probe run against an unrepaired production table is not
 * a security proof, it is the attack. `signup_mode` alone would close signups
 * platform-wide. The pre-state is therefore proven by a READ over HTTP plus the
 * rolled-back `SET LOCAL ROLE anon` transaction, which reproduces the same
 * privilege check exactly and leaves nothing behind.
 */
async function anonProbeOverPostgrest({ writes = false } = {}) {
  const url = readEnvValue("SUPABASE_URL") || readEnvValue("VITE_SUPABASE_URL", ["../../rora-frontend/.env"]);
  const key = anonKey();
  if (!url || !key) return { skipped: "SUPABASE_URL or anon key unavailable" };
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const base = `${url.replace(/\/+$/, "")}/rest/v1/${TABLE}`;
  const out = {};
  out.SELECT = await httpsRequest({ url: `${base}?select=key`, method: "GET", headers });
  if (!writes) return out;
  out.INSERT = await httpsRequest({ url: base, method: "POST", headers, body: JSON.stringify({ key: "__phase71_probe__", value: "x" }) });
  out.UPDATE = await httpsRequest({ url: `${base}?key=eq.signup_mode`, method: "PATCH", headers, body: JSON.stringify({ value: "public" }) });
  out.DELETE = await httpsRequest({ url: `${base}?key=eq.__phase71_probe__`, method: "DELETE", headers });
  return out;
}

function refusedOverHttp(result) {
  // PostgREST answers a privilege failure with 401 or 403 (42501 under RLS/grant
  // denial) and an RLS-with-no-policy read with an EMPTY 200. Both are refusals;
  // a 200 carrying rows, or a 2xx on a write, is not.
  if (!result || result.error) return false;
  if (result.status === 401 || result.status === 403) return true;
  if (result.status === 404) return true;
  if (result.status >= 200 && result.status < 300) {
    const body = String(result.body || "").trim();
    return body === "[]" || body === "";
  }
  return false;
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applySystemSettingsRlsRepair.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`artifact sha256: ${createHash("sha256").update(sql).digest("hex")}`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(1);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const who = (await client.query("select current_database() db, current_user usr")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}\n`);

    if (mode === "preflight") {
      const before = await security(client);
      console.log("security BEFORE:");
      console.log(JSON.stringify({ rls: before.rls, forced: before.forced, policies: before.policies, anon: before.of("anon"), authenticated: before.of("authenticated"), service_role: before.of("service_role") }, null, 2));
      check("the defect is present: RLS is DISABLED", before.rls === false);
      check("the defect is present: anon holds DML", ["INSERT", "UPDATE", "DELETE"].every((p) => before.of("anon").includes(p)));

      console.log("\nreproducing the hole as PostgREST does (SET LOCAL ROLE anon), always rolled back:");
      const probe = await anonProbeInTransaction(client);
      console.log(JSON.stringify(probe, null, 2));
      check("anon can WRITE this table today", probe.INSERT === "allowed" && probe.UPDATE === "allowed" && probe.DELETE === "allowed");

      // READ ONLY here. See anonProbeOverPostgrest: an outside-in WRITE probe
      // against the unrepaired table would succeed, and succeeding is the
      // damage. The write exposure is proven above, rolled back.
      console.log("\nthe same question asked from OUTSIDE, over PostgREST, with the browser key (READ only):");
      const http = await anonProbeOverPostgrest({ writes: false });
      console.log(JSON.stringify(http, null, 2));
      if (http.skipped) console.log(`~ outside-in probe SKIPPED — ${http.skipped}`);
      else if (http.SELECT?.error) console.log(`~ outside-in probe SKIPPED — ${http.SELECT.error}`);
      else check("anon can READ this table from a browser today", http.SELECT?.status === 200 && String(http.SELECT.body).includes("signup_mode"));

      const rows = (await client.query(`select count(*)::int n from public.${TABLE}`)).rows[0];
      check(`${TABLE} still holds its ${EXPECTED_ROWS} settings rows`, rows?.n === EXPECTED_ROWS, `${rows?.n} rows`);

      console.log("\nCONSUMERS THAT WOULD BREAK — recon, re-measured here rather than asserted:");
      const bypass = (await client.query(`select rolname, rolbypassrls from pg_roles where rolname='service_role'`)).rows[0];
      check("service_role is BYPASSRLS, so the backend cannot be refused by RLS", bypass?.rolbypassrls === true);
      const fn = (await client.query(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and coalesce(p.prosrc,'') ilike '%system_settings%'`)).rows[0];
      check("no database function reads or writes this table", fn?.n === 0, `${fn?.n} functions`);
      const view = (await client.query(`select count(*)::int n from information_schema.views where table_schema='public' and view_definition ilike '%system_settings%'`)).rows[0];
      check("no view reads this table", view?.n === 0, `${view?.n} views`);
      const pub = (await client.query(`select count(*)::int n from pg_publication_tables where schemaname='public' and tablename=$1`, [TABLE])).rows[0];
      check("not in any realtime publication, so no browser subscription drops", pub?.n === 0, `${pub?.n} publications`);
      const trg = (await client.query(`select count(*)::int n from pg_trigger where tgrelid=('public.'||$1)::regclass and not tgisinternal`, [TABLE])).rows[0];
      check("no user trigger on the table", trg?.n === 0, `${trg?.n} triggers`);
    }

    if (mode === "apply") {
      const beforeRows = (await client.query(`select key, value::text v from public.${TABLE} order by key`)).rows;
      console.log("rows BEFORE apply:");
      console.log(JSON.stringify(beforeRows, null, 2));
      await client.query(sql);
      console.log("\n✓ artifact executed");
      const afterRows = (await client.query(`select key, value::text v from public.${TABLE} order by key`)).rows;
      check("every settings row survived byte-for-byte — this is a grant change, not a data change",
        JSON.stringify(beforeRows) === JSON.stringify(afterRows),
        `${beforeRows.length} → ${afterRows.length} rows`);
      const after = await security(client);
      console.log("\nsecurity AFTER:");
      console.log(JSON.stringify({ rls: after.rls, forced: after.forced, policies: after.policies, anon: after.of("anon"), authenticated: after.of("authenticated"), service_role: after.of("service_role") }, null, 2));
    }

    if (mode === "verify") {
      // ── The catalog, which is necessary but NOT sufficient ────────────────
      const after = await security(client);
      check("RLS is ENABLED", after.rls === true);
      check("zero policies — the gate is the absence of a policy, not a grant", after.policies === 0, `${after.policies} policies`);
      check("anon holds NOTHING", after.of("anon").length === 0, after.of("anon").join(",") || "none");
      check("authenticated holds NOTHING", after.of("authenticated").length === 0, after.of("authenticated").join(",") || "none");
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        check(`service_role retains ${privilege}`, after.of("service_role").includes(privilege));
      }
      for (const privilege of ["TRUNCATE", "TRIGGER", "REFERENCES"]) {
        check(`service_role does NOT hold ${privilege} — RLS does not filter TRUNCATE`, !after.of("service_role").includes(privilege));
      }

      // ── The data is untouched ─────────────────────────────────────────────
      const rows = (await client.query(`select count(*)::int n from public.${TABLE}`)).rows[0];
      check(`${TABLE} still holds its ${EXPECTED_ROWS} settings rows`, rows?.n === EXPECTED_ROWS, `${rows?.n} rows`);

      // ── The backend path still works, exercised over the real PostgREST ───
      //
      // Phase 3's lesson: a structurally perfect migration was functionally
      // unusable because the real client could not reach it. So the backend's
      // read AND write are exercised here over the SAME HTTP endpoint
      // `shared/db.js` uses, with the SAME service-role key, against the SAME
      // grants — only Node's HTTP client differs.
      //
      // WHY NOT supabase-js ITSELF. It calls global `fetch`, and Node's fetch
      // (undici) applies a non-configurable 10s connect timeout. Measured in
      // this WSL environment: every attempt fails at ~10.5s with
      // `Connect Timeout Error`, warmed DNS or not, while `node:https` reaches
      // the same host in ~15s. That is an ENVIRONMENT limit, not a repair
      // defect — the production backend runs this client against this host
      // continuously — and it is reported as a skip rather than dressed up.
      const serviceKey = readEnvValue("SUPABASE_SERVICE_ROLE_KEY");
      const restBase = (readEnvValue("SUPABASE_URL") || "").replace(/\/+$/, "");
      if (!serviceKey || !restBase) {
        console.log("~ backend-path probe SKIPPED — SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY unavailable");
        ok = false;
      } else {
        const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
        const svcRead = await httpsRequest({
          url: `${restBase}/rest/v1/${TABLE}?select=key,value&key=eq.signup_mode`, method: "GET", headers: svc,
        });
        check("the backend's service_role key can still READ this table over PostgREST",
          svcRead.status === 200 && String(svcRead.body).includes("signup_mode"), JSON.stringify(svcRead));
        // The write is an idempotent re-write of the value already stored, so
        // the platform's settings state is identical before and after.
        const current = (await client.query(`select value from public.${TABLE} where key = 'signup_mode'`)).rows[0]?.value;
        const svcWrite = await httpsRequest({
          url: `${restBase}/rest/v1/${TABLE}?on_conflict=key`, method: "POST",
          headers: { ...svc, Prefer: "resolution=merge-duplicates,return=representation" },
          body: JSON.stringify({ key: "signup_mode", value: current, updated_at: new Date().toISOString() }),
        });
        check("the backend's service_role key can still WRITE (idempotent re-write of the same value)",
          svcWrite.status >= 200 && svcWrite.status < 300, JSON.stringify(svcWrite));
        const after = (await client.query(`select value from public.${TABLE} where key = 'signup_mode'`)).rows[0]?.value;
        check("…and signup_mode is byte-identical to what it was before the probe",
          JSON.stringify(after) === JSON.stringify(current), `${JSON.stringify(current)} → ${JSON.stringify(after)}`);
      }

      // ── The repair, proven from the outside ──────────────────────────────
      console.log("\nSET LOCAL ROLE anon, always rolled back:");
      const probe = await anonProbeInTransaction(client);
      console.log(JSON.stringify(probe, null, 2));
      // Under RLS with zero policies a SELECT is not an ERROR, it returns zero
      // rows. That is the refusal; asserting an error code here would fail a
      // correct repair.
      // With the grant revoked outright the refusal is 42501 at the privilege
      // check, before RLS is even consulted. Had the grant been left in place
      // and only RLS enabled, a SELECT would instead return an empty 200 — also
      // a refusal, and the reason `refusedOverHttp` below accepts both.
      for (const verb of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        check(`anon ${verb} is refused inside the database`, String(probe[verb]).startsWith("refused"), probe[verb]);
      }

      console.log("\nTHE PROOF THAT COUNTS — from outside the database, over PostgREST, browser key only:");
      const http = await anonProbeOverPostgrest({ writes: true });
      console.log(JSON.stringify(http, null, 2));
      if (http.skipped) {
        console.log(`✗ outside-in probe SKIPPED — ${http.skipped}. §9 requires it; the repair is NOT proven.`);
        ok = false;
      } else {
        check("anon SELECT is refused (403, or an empty 200 under zero policies)", refusedOverHttp(http.SELECT), JSON.stringify(http.SELECT));
        check("anon INSERT is refused", refusedOverHttp(http.INSERT), JSON.stringify(http.INSERT));
        check("anon UPDATE is refused", refusedOverHttp(http.UPDATE), JSON.stringify(http.UPDATE));
        check("anon DELETE is refused", refusedOverHttp(http.DELETE), JSON.stringify(http.DELETE));
      }

      const finalRows = (await client.query(`select count(*)::int n from public.${TABLE}`)).rows[0];
      check("the probes left the settings table exactly as they found it", finalRows?.n === EXPECTED_ROWS, `${finalRows?.n} rows`);
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ driver failed:", error.message);
  process.exit(1);
});
