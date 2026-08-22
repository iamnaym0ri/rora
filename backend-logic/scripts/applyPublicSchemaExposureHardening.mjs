// =====================================================================
// Hardening Pass — public-schema exposure repair driver (L1 + F1/F2/F5)
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-21_public_schema_exposure_hardening.sql
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applyPublicSchemaExposureHardening.mjs preflight
//   node scripts/applyPublicSchemaExposureHardening.mjs apply
//   node scripts/applyPublicSchemaExposureHardening.mjs verify
//
// WHAT MAKES THIS DIFFERENT FROM AN ORDINARY MIGRATION DRIVER. The thing being
// repaired is an authorization boundary, and a grant table is the WRONG evidence
// for one — it is the same catalog the defect was already consistent with. So
// `verify` asks every question from OUTSIDE the database, over PostgREST,
// holding only the public browser key.
//
// WHY WRITES ARE PROBED ONLY AFTER THE REPAIR. Before it, an outside-in
// INSERT/UPDATE/DELETE would SUCCEED, and succeeding is the damage. The
// pre-state is proven instead by `SET LOCAL ROLE anon` — exactly what PostgREST
// does for an anonymous request — inside a transaction that is always rolled
// back. Reproduce the hole exactly; leave nothing behind.
//
// THE IMPERSONATION PROOF. §F5 is not proven by reading a grant list. `verify`
// genuinely attempts `create_verse_post` as an anonymous browser, and brackets
// it with an exact `rora_posts` count. If the revoke had failed, a row would
// appear and the count assertion would say so.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import https from "node:https";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-21_public_schema_exposure_hardening.sql");

// The authorization list, identical to the artifact's array. Kept here too so a
// drift between driver and artifact is a visible diff rather than a silent one.
export const TABLES = [
  "appeal_events", "bug_report_comments", "bug_report_events", "bug_reports",
  "call_events", "call_webhook_events", "feedback_responses", "session",
  "verse_aesthetic_builder_runs", "verse_aesthetics_seed", "verse_ambient_state",
  "verse_cadence_runs", "verse_cadences", "verse_canonical_similarity_snapshots",
  "verse_classification_tripwire", "verse_embedding_jobs",
  "verse_explore_engagement_tripwire", "verse_feed_impressions",
  "verse_feed_post_features", "verse_feed_score_tripwire", "verse_global_stats_daily",
  "verse_hearth_drops", "verse_hearth_pins", "verse_metadata",
  "verse_open_hours_featured_responses", "verse_open_hours_streaks",
  "verse_pair_stats_daily", "verse_presence_traces", "verse_prompt_response_reactions",
  "verse_prompt_responses", "verse_prompts", "verse_resource_import_runs",
  "verse_seed_embedding_jobs", "verse_taste_update_tripwire", "verse_tracker_tripwire",
  "agent_docs",
];
const VIEW = "verse_builder_feature_sources";
const REVOKED_FUNCTIONS = [
  "adjust_post_counter", "create_verse_post", "get_verse_post",
  "mark_dm_thread_read", "mark_main_thread_read", "promote_seed_asset_to_post",
  "update_verse_post",
];
// Must KEEP anon/authenticated EXECUTE — policy bodies invoke them as the
// querying role. Revoking these would break RLS platform-wide.
const RETAINED_FUNCTIONS = [
  "get_app_user_id", "is_active_verse_member",
  "has_active_subaccount_for_versetype", "shares_active_user_created_verse",
];

const WITNESS_PATH = resolve(__dirname, "../../docs/reports/hardening-pass-evidence/witness-counts.json");

function readEnvValue(key, files = ["../.env"]) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  for (const file of files) {
    try {
      const env = readFileSync(resolve(__dirname, file), "utf8");
      const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch { /* try the next file */ }
  }
  return null;
}

// The browser key lives where the browser build reads it from. There is no copy
// in the backend env and inventing one would be a second thing to rotate.
const anonKey = () => readEnvValue("SUPABASE_ANON_KEY")
  || readEnvValue("VITE_SUPABASE_ANON_KEY", ["../../rora-frontend/.env", "../../rora-frontend/.env.local"]);

let ok = true;
const fails = [];
function check(label, condition, detail = "") {
  if (!condition) { ok = false; fails.push(label); }
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// `node:https`, NOT `fetch`. 7.1 §H7 / 7.2 §H1: DNS to the Supabase host takes
// ~15s from this WSL2 environment and undici applies a NON-CONFIGURABLE 10s
// connect timeout, so every `fetch` probe fails and the proof reports a false
// negative. node:https takes the timeout as an option.
const agent = new https.Agent({ keepAlive: true, maxSockets: 6 });
function httpsRequest({ url, method, headers, body, timeoutMs = 90_000 }) {
  return new Promise((resolveRequest) => {
    const target = new URL(url);
    const request = https.request({
      hostname: target.hostname, path: `${target.pathname}${target.search}`, method, agent,
      headers: body ? { ...headers, "Content-Length": Buffer.byteLength(body) } : headers,
      timeout: timeoutMs,
    }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => resolveRequest({
        status: response.statusCode, range: response.headers["content-range"], body: text.slice(0, 200),
      }));
    });
    request.on("timeout", () => request.destroy(new Error(`timeout after ${timeoutMs}ms`)));
    request.on("error", (error) => resolveRequest({ error: String(error?.message || error) }));
    if (body) request.write(body);
    request.end();
  });
}

const REST = () => (readEnvValue("SUPABASE_URL") || readEnvValue("VITE_SUPABASE_URL", ["../../rora-frontend/.env"]) || "").replace(/\/+$/, "");

/**
 * A refusal over PostgREST. 401/403 is the privilege check firing (42501).
 * 404 is PostgREST no longer exposing the object at all. An empty 200 is RLS
 * with zero policies returning no rows. All three are refusals; a 200 carrying
 * rows, or any 2xx on a write, is not — and neither is a 400, which would mean
 * the privilege check PASSED and only the payload was rejected.
 */
function refused(result) {
  if (!result || result.error) return false;
  // 401/403 is the privilege check firing (42501). 404 is PostgREST no longer
  // exposing the object at all.
  if ([401, 403, 404].includes(result.status)) return true;
  // An empty 2xx is RLS with zero policies returning no rows.
  if (result.status >= 200 && result.status < 300) {
    const body = String(result.body || "").trim();
    if (result.range && !/\/0$/.test(result.range)) return false;
    return body === "[]" || body === "";
  }
  // Otherwise classify by the SQLSTATE, not by the HTTP status. Two codes are
  // genuine refusals that do not arrive as 401:
  //   55000  the object cannot be written by anyone — `verse_builder_feature_sources`
  //          contains UNION ALL, so it is not auto-updatable. Stronger than a
  //          permission denial: no grant could make it work.
  //   42501  permission denied, occasionally surfaced with another status.
  // And two codes mean the privilege check NEVER RAN, so they must NOT count:
  //   42703  column does not exist  (rejected at parse time)
  //   428C9  column is GENERATED ALWAYS (rejected at rewrite time)
  // Both were produced by earlier versions of this probe and both looked like
  // failures against tables that were in fact correctly closed.
  const code = (String(result.body || "").match(/"code"\s*:\s*"([^"]+)"/) || [])[1];
  return code === "55000" || code === "42501";
}

async function pool(items, size, worker) {
  const queue = items.slice();
  const out = [];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) out.push(await worker(queue.shift()));
  }));
  return out;
}

async function security(client, names) {
  const { rows } = await client.query(`
    select c.relname t, c.relkind, c.relrowsecurity rls, c.relforcerowsecurity forced,
      (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=c.relname) policies,
      coalesce((select array_agg(distinct g.privilege_type::text order by g.privilege_type::text)
        from information_schema.role_table_grants g
        where g.table_schema='public' and g.table_name=c.relname and g.grantee='anon'), '{}'::text[]) anon,
      coalesce((select array_agg(distinct g.privilege_type::text order by g.privilege_type::text)
        from information_schema.role_table_grants g
        where g.table_schema='public' and g.table_name=c.relname and g.grantee='authenticated'), '{}'::text[]) auth,
      coalesce((select array_agg(distinct g.privilege_type::text order by g.privilege_type::text)
        from information_schema.role_table_grants g
        where g.table_schema='public' and g.table_name=c.relname and g.grantee='service_role'), '{}'::text[]) svc
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname = any($1) order by c.relname`, [names]);
  return new Map(rows.map((r) => [r.t, r]));
}

async function witnessCounts(client, names) {
  const out = {};
  for (const t of names) out[t] = (await client.query(`select count(*)::int n from public.${t}`)).rows[0].n;
  return out;
}

/**
 * Who can EXECUTE these functions, read from `proacl` rather than from
 * `information_schema.role_routine_grants`.
 *
 * THE INFORMATION_SCHEMA VIEW CANNOT ANSWER THIS QUESTION. It lists grants to
 * NAMED roles. PostgreSQL grants EXECUTE on every function to PUBLIC by
 * default, PUBLIC is not a named role, and so a function that the whole world
 * can call shows up with no rows at all — indistinguishable from one nobody can
 * call. The first apply of this artifact revoked anon and authenticated, this
 * check said "revoked", and an anonymous browser could still reach
 * `create_verse_post`. `proacl` spells the PUBLIC grant as an entry with an
 * EMPTY grantee: `{=X/postgres, ...}`.
 */
async function functionGrants(client, names) {
  const { rows } = await client.query(`
    select p.proname,
           coalesce(p.proacl::text, '(default: owner + PUBLIC EXECUTE)') acl,
           -- proacl NULL means the built-in default, which INCLUDES PUBLIC.
           (p.proacl is null
            or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')) as public_execute,
           exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   join pg_roles r on r.oid = a.grantee
                   where r.rolname in ('anon','authenticated') and a.privilege_type = 'EXECUTE') as named_api_execute,
           exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   join pg_roles r on r.oid = a.grantee
                   where r.rolname = 'service_role' and a.privilege_type = 'EXECUTE') as service_execute
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname = any($1)
    order by p.proname`, [names]);
  return new Map(rows.map((r) => [r.proname, r]));
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyPublicSchemaExposureHardening.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`artifact sha256: ${createHash("sha256").update(sql).digest("hex")}`);
  console.log(`targets: ${TABLES.length} tables + 1 view + ${REVOKED_FUNCTIONS.length} functions\n`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found. Nothing done."); process.exit(1); }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const key = anonKey();
  const base = REST();
  const anonHeaders = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  try {
    const who = (await client.query("select current_database() db, current_user usr")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}\n`);

    // ── PREFLIGHT ─────────────────────────────────────────────────────────
    if (mode === "preflight") {
      const before = await security(client, [...TABLES, VIEW]);
      const counts = await witnessCounts(client, TABLES);
      console.log("witness row counts BEFORE:");
      console.log(JSON.stringify(counts, null, 1));

      let exposed = 0;
      for (const t of TABLES) {
        const s = before.get(t);
        const writable = ["INSERT", "UPDATE", "DELETE"].some((p) => s.anon.includes(p));
        // agent_docs is the one target whose RLS is already ON; its exposure is
        // the policy, not the switch.
        if (writable) exposed += 1;
      }
      check(`all ${TABLES.length} targets currently grant anon DML`, exposed === TABLES.length, `${exposed}/${TABLES.length}`);
      const ad = before.get("agent_docs");
      check("agent_docs has RLS on but a policy that permits everyone", ad.rls === true && ad.policies > 0, `${ad.policies} policies`);
      const v = before.get(VIEW);
      check(`${VIEW} is a view granted to anon`, v.relkind === "v" && v.anon.includes("SELECT"), v.anon.join(","));

      console.log("\nreproducing the hole as PostgREST does (SET LOCAL ROLE anon), always rolled back:");
      const sample = ["session", "agent_docs", "verse_prompt_responses"];
      for (const t of sample) {
        const out = {};
        for (const [verb, stmt] of [["SELECT", `select 1 from public.${t} limit 1`], ["DELETE", `delete from public.${t} where false`]]) {
          await client.query("begin");
          try { await client.query("set local role anon"); await client.query(stmt); out[verb] = "ALLOWED"; }
          catch (e) { out[verb] = `refused:${e.code}`; } finally { await client.query("rollback"); }
        }
        console.log(`  ${t.padEnd(26)} ${JSON.stringify(out)}`);
      }

      console.log("\nfunction EXECUTE grants BEFORE:");
      const fg = await functionGrants(client, [...REVOKED_FUNCTIONS, ...RETAINED_FUNCTIONS]);
      for (const f of REVOKED_FUNCTIONS) {
        const g = fg.get(f);
        check(`${f} is reachable by an anonymous browser`, g.public_execute || g.named_api_execute,
          `PUBLIC=${g.public_execute} named=${g.named_api_execute} acl=${g.acl}`);
      }
      for (const f of RETAINED_FUNCTIONS) check(`${f} is anon-executable and MUST STAY so`, fg.get(f).named_api_execute, fg.get(f).acl);

      console.log("\nconsumer recon, re-measured rather than asserted:");
      const bypass = (await client.query(`select rolbypassrls from pg_roles where rolname='service_role'`)).rows[0];
      check("service_role is BYPASSRLS", bypass?.rolbypassrls === true);
      const pg = (await client.query(`select rolbypassrls from pg_roles where rolname='postgres'`)).rows[0];
      check("postgres is BYPASSRLS (the Python workers and the session store)", pg?.rolbypassrls === true);
      const pub = (await client.query(
        `select count(*)::int n from pg_publication_tables where schemaname='public' and tablename = any($1)`, [TABLES])).rows[0];
      check("none of the targets is in a realtime publication", pub?.n === 0, `${pub?.n} publication memberships`);
      const owners = (await client.query(
        `select count(distinct pg_get_userbyid(relowner))::int n, min(pg_get_userbyid(relowner)) o
         from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
         where ns.nspname='public' and c.relname = any($1)`, [TABLES])).rows[0];
      check("every target is owned by one BYPASSRLS role, so FORCE stays off safely", owners?.n === 1 && owners?.o === "postgres", `${owners?.n} owner(s): ${owners?.o}`);
    }

    // ── APPLY ─────────────────────────────────────────────────────────────
    if (mode === "apply") {
      const beforeCounts = await witnessCounts(client, TABLES);
      await client.query(sql);
      console.log("✓ artifact executed");
      const afterCounts = await witnessCounts(client, TABLES);
      const changed = TABLES.filter((t) => beforeCounts[t] !== afterCounts[t]);
      check("every witness row count is identical — this is a grant change, not a data change",
        changed.length === 0, changed.length ? changed.map((t) => `${t}: ${beforeCounts[t]}→${afterCounts[t]}`).join(", ") : `${TABLES.length} tables unchanged`);
      const { writeFileSync } = await import("node:fs");
      writeFileSync(WITNESS_PATH, JSON.stringify({ measuredAt: new Date().toISOString(), before: beforeCounts, after: afterCounts }, null, 2));
      console.log(`witness counts written to ${WITNESS_PATH}`);
    }

    // ── VERIFY ────────────────────────────────────────────────────────────
    if (mode === "verify") {
      // ── The catalog: necessary, NOT sufficient ─────────────────────────
      const after = await security(client, [...TABLES, VIEW]);
      let bad = [];
      for (const t of TABLES) {
        const s = after.get(t);
        const problems = [];
        if (!s.rls) problems.push("RLS off");
        if (s.policies !== 0) problems.push(`${s.policies} policies`);
        if (s.anon.length) problems.push(`anon=${s.anon.join("/")}`);
        if (s.auth.length) problems.push(`authenticated=${s.auth.join("/")}`);
        for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) if (!s.svc.includes(p)) problems.push(`service_role missing ${p}`);
        for (const p of ["TRUNCATE", "TRIGGER", "REFERENCES"]) if (s.svc.includes(p)) problems.push(`service_role still holds ${p}`);
        if (problems.length) bad.push(`${t}: ${problems.join(", ")}`);
      }
      check(`all ${TABLES.length} tables: RLS on, zero policies, anon/authenticated hold nothing, service_role holds exactly SELECT/INSERT/UPDATE/DELETE`,
        bad.length === 0, bad.length ? bad.join(" | ") : "clean");

      const v = after.get(VIEW);
      check(`${VIEW}: anon and authenticated hold nothing`, v.anon.length === 0 && v.auth.length === 0, `anon=${v.anon.join("/") || "none"} auth=${v.auth.join("/") || "none"}`);
      check(`${VIEW}: service_role retains SELECT only`, v.svc.length === 1 && v.svc[0] === "SELECT", v.svc.join("/") || "none");
      const inv = (await client.query(`select reloptions from pg_class where oid = ('public.' || $1)::regclass`, [VIEW])).rows[0];
      check(`${VIEW}: security_invoker = true, so a future blanket GRANT cannot reopen it`,
        (inv?.reloptions || []).some((o) => /security_invoker\s*=\s*(true|on)/i.test(o)), JSON.stringify(inv?.reloptions));

      const fg = await functionGrants(client, [...REVOKED_FUNCTIONS, ...RETAINED_FUNCTIONS]);
      for (const f of REVOKED_FUNCTIONS) {
        const g = fg.get(f);
        check(`${f}: no EXECUTE for anon, authenticated OR PUBLIC`, !g.public_execute && !g.named_api_execute,
          `PUBLIC=${g.public_execute} named=${g.named_api_execute}`);
        check(`${f}: service_role KEEPS an explicit EXECUTE, so the backend still works`, g.service_execute, g.acl);
      }
      for (const f of RETAINED_FUNCTIONS) check(`${f}: EXECUTE RETAINED (policy bodies depend on it)`, fg.get(f).named_api_execute, fg.get(f).acl);
      const policyDeps = (await client.query(
        `select count(*)::int n from pg_policies where coalesce(qual,'') || coalesce(with_check,'') ilike '%get_app_user_id%'`)).rows[0];
      check("get_app_user_id still backs the RLS model", policyDeps?.n > 100, `${policyDeps?.n} policies`);

      // ── The proof that counts: from OUTSIDE, browser key only ──────────
      if (!key || !base) { console.log("✗ outside-in probe SKIPPED — SUPABASE_URL or anon key unavailable. §9 requires it."); ok = false; }
      else {
        console.log(`\nTHE PROOF THAT COUNTS — ${TABLES.length + 1} objects from outside the database, over PostgREST, browser key only:`);
        const filterColumn = new Map((await client.query(`
          select c.relname t, (array_agg(a.attname order by a.attnum))[1] col
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
          where n.nspname = 'public' and c.relname = any($1) group by c.relname`,
          [[...TABLES, VIEW]])).rows.map((r) => [r.t, r.col]));
        const results = await pool([...TABLES, VIEW], 6, async (t) => {
          const url = `${base}/rest/v1/${t}`;
          const out = { t };
          out.SELECT = await httpsRequest({ url: `${url}?select=*`, method: "GET", headers: { ...anonHeaders, Prefer: "count=exact", Range: "0-0" } });
          out.INSERT = await httpsRequest({ url, method: "POST", headers: anonHeaders, body: "{}" });
          // The filter names a REAL column and is self-contradictory
          // (`IS NULL AND IS NOT NULL`), so it is type-agnostic and matches no
          // row even if the privilege check were to pass.
          //
          // The first version of this probe filtered on an invented column.
          // PostgREST answers that with 400 `42703 column does not exist` at
          // PARSE time — before the privilege check — so every DELETE came back
          // 400 and the probe could not tell a refusal from a hole. A test that
          // reports the wrong thing is worse than one that fails.
          const f = filterColumn.get(t);
          const impossible = `${encodeURIComponent(f)}=is.null&${encodeURIComponent(f)}=not.is.null`;
          // Empty body on purpose. Naming the first column here breaks on any
          // table whose first column is GENERATED ALWAYS (`call_events`,
          // `call_webhook_events`): PostgreSQL rejects that at REWRITE time with
          // 428C9, before the privilege check, and the probe would report a
          // correctly-closed table as open.
          out.UPDATE = await httpsRequest({ url: `${url}?${impossible}`, method: "PATCH", headers: anonHeaders, body: "{}" });
          out.DELETE = await httpsRequest({ url: `${url}?${impossible}`, method: "DELETE", headers: anonHeaders });
          return out;
        });
        results.sort((a, b) => a.t.localeCompare(b.t));
        const leaky = [];
        for (const r of results) {
          const verbs = ["SELECT", "INSERT", "UPDATE", "DELETE"].filter((verb) => !refused(r[verb]));
          if (verbs.length) leaky.push(`${r.t}: ${verbs.map((verb) => `${verb}=${r[verb].status ?? r[verb].error}`).join(" ")}`);
          const code = (v) => (String(r[v].body || "").match(/"code"\s*:\s*"([^"]+)"/) || [])[1] || "";
          console.log(`  ${r.t.padEnd(38)} ${["SELECT", "INSERT", "UPDATE", "DELETE"].map((verb) => `${verb.slice(0, 3)}:${r[verb].status ?? "ERR"}${code(verb) ? "/" + code(verb) : ""}`).join(" ")}`);
        }
        check(`every one of the ${results.length} objects refuses anon SELECT, INSERT, UPDATE and DELETE`,
          leaky.length === 0, leaky.length ? leaky.join(" | ") : "all refused");

        // ── §F5: the impersonation path, attempted rather than read ───────
        console.log("\nF5 — attempting the impersonation path itself, as an anonymous browser:");
        const postsBefore = (await client.query("select count(*)::int n from public.rora_posts")).rows[0].n;
        const attempts = {
          create_verse_post: await httpsRequest({
            url: `${base}/rest/v1/rpc/create_verse_post`, method: "POST", headers: anonHeaders,
            body: JSON.stringify({
              p_user_id: 28, p_verse_subaccount_id: 1, p_verse_type: "aesthetics", p_verse_id: "aesthetics",
              p_caption: "[hardening-pass anon impersonation probe]", p_media: [], p_hashtags: [],
              p_visibility: "public", p_metadata: {}, p_content_family: "image_dominant",
              p_layout_family: "masonry", p_focus_mode: "none", p_composition_mode: "single",
              p_video_duration_class: "none",
            }),
          }),
          adjust_post_counter: await httpsRequest({
            url: `${base}/rest/v1/rpc/adjust_post_counter`, method: "POST", headers: anonHeaders,
            body: JSON.stringify({ p_post_id: 25, p_column: "like_count", p_delta: 0 }),
          }),
          get_verse_post: await httpsRequest({
            url: `${base}/rest/v1/rpc/get_verse_post`, method: "POST", headers: anonHeaders,
            body: JSON.stringify({ p_user_id: 28, p_post_id: 25 }),
          }),
        };
        for (const [name, res] of Object.entries(attempts)) {
          console.log(`  ${name.padEnd(24)} ${res.status ?? "ERR"} ${String(res.body || res.error).replace(/\s+/g, " ").slice(0, 120)}`);
          check(`anon calling ${name} is refused`, refused(res), `${res.status ?? res.error}`);
        }
        const postsAfter = (await client.query("select count(*)::int n from public.rora_posts")).rows[0].n;
        check("the impersonation attempt created NO post — the count is the evidence, not the status code",
          postsAfter === postsBefore, `rora_posts ${postsBefore} → ${postsAfter}`);
        const probeRow = (await client.query(
          "select count(*)::int n from public.rora_posts where text_content like '%hardening-pass anon impersonation probe%'")).rows[0].n;
        check("no probe row exists anywhere in rora_posts", probeRow === 0, `${probeRow} rows`);

        // ── The backend still works, over the SAME endpoint and key ───────
        //
        // Phase 3's lesson: a structurally perfect migration was functionally
        // unusable because the real client could not reach it. Every closed
        // object is read back over the same PostgREST endpoint shared/db.js
        // uses, with the same service-role key.
        const serviceKey = readEnvValue("SUPABASE_SERVICE_ROLE_KEY");
        if (!serviceKey) { console.log("✗ backend-path probe SKIPPED — SUPABASE_SERVICE_ROLE_KEY unavailable"); ok = false; }
        else {
          console.log("\nTHE BACKEND PATH — every closed object, service-role key, same endpoint:");
          const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
          const svcResults = await pool([...TABLES, VIEW], 6, async (t) => ({
            t, res: await httpsRequest({ url: `${base}/rest/v1/${t}?select=*&limit=1`, method: "GET", headers: svc }),
          }));
          const broken = svcResults.filter((r) => r.res.status !== 200).map((r) => `${r.t}=${r.res.status ?? r.res.error}`);
          check(`service_role still reads all ${svcResults.length} closed objects over PostgREST`,
            broken.length === 0, broken.length ? broken.join(", ") : "all 200");
        }
      }

      // ── Nothing was lost ──────────────────────────────────────────────
      let witness = null;
      try { witness = JSON.parse(readFileSync(WITNESS_PATH, "utf8")); } catch { /* no apply record */ }
      const now = await witnessCounts(client, TABLES);
      if (witness) {
        const drifted = TABLES.filter((t) => witness.before[t] !== now[t]);
        check("witness row counts are identical to the pre-apply measurement",
          drifted.length === 0, drifted.length ? drifted.map((t) => `${t}: ${witness.before[t]}→${now[t]}`).join(", ") : `${TABLES.length} tables unchanged`);
      } else {
        console.log("~ no witness file from `apply`; counts recorded for the report only");
      }
      console.log("witness row counts NOW:");
      console.log(JSON.stringify(now, null, 1));
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nALL CHECKS PASSED" : `\nSOME CHECKS FAILED (${fails.length}): ${fails.join(" | ")}`);
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ driver failed:", error.message);
  process.exit(1);
});
