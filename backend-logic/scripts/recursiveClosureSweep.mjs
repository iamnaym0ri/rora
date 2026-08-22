// =====================================================================
// Recursive Security Closure — the sweep instrument
// =====================================================================
//
//   node scripts/recursiveClosureSweep.mjs [--json] [--only a,b] [--quiet]
//
// WHAT IT DOES. For every relation in `public` that any API role can still
// reach, it ATTEMPTS all four verbs as `anon` and as `authenticated`, and
// UNDOES every write. It is not a catalog read: the real planner evaluates the
// real policy against the real rows as the real role.
//
// ── WHY IT IS TRUSTWORTHY (§3.6 — this probe's ancestors were wrong twice) ──
//
//  1. VERIFIED ON EVERY RUN against a known-OPEN object and a known-CLOSED one.
//     If either verdict is wrong the run refuses to report. 7.1 §H2 reported
//     `EXPOSED: 0` against 35 exposed tables; hardening §H2 reported closed
//     tables as open. Both were the instrument, not the posture.
//
//  2. IT CLASSIFIES ON SQLSTATE, NEVER ON A COUNT ALONE. `42501` and `55000`
//     are refusals. `42703`, `428C9`, `42P01`, `0A000` and `42P17` mean the
//     privilege check NEVER RAN and must count as neither.
//
//  3. IT MEASURES EACH TABLE'S TRUE ROW COUNT FIRST, as `postgres`. A zero-row
//     read of an EMPTY table proves nothing and is reported UNKNOWN, never
//     REFUSED. An approximated fixture here would quietly produce a smaller,
//     wrong answer rather than throwing.
//
//  4. THE WRITE PROBES NAME NO ROW. An earlier version wrote
//     `where ctid = (select ctid from t limit 1)`, which tests whichever row the
//     planner happens to return first — so it measures "can I write the first
//     row I can SEE", not "can I write ANY row". That is the wrong question in
//     both directions: it reported `user_presence` UPDATE as refused in round 1
//     only because the first of 39 visible rows was not the actor's, and it
//     would miss a hole on any table whose first visible row is the one row the
//     policy protects. The probes are now unrestricted and the row count IS the
//     blast radius. Nothing survives them — see the rollback note below.
//
//  5. `SELECT*` IS A SEPARATE VERB FROM `SELECT`, because a COLUMN grant is
//     invisible to `count(*)`. `count(*)` needs privilege on any one column, so
//     a table whose sensitive column has been revoked still answers it in full
//     and reads as wide open. The two verbs together say which it is: both open
//     means the whole row; `SELECT` open with `SELECT*` refused means the rows
//     are readable and some column is not.
//
//  6. INSERT IS DECIDABLE because of a fact measured here on 2026-08-21:
//     PostgreSQL evaluates the RLS WITH CHECK policy BEFORE the NOT NULL and
//     CHECK constraints. On `rora_posts`, a FAILING policy gives `42501` while
//     a PASSING policy gives `23502` on the same statement. So
//     `INSERT ... DEFAULT VALUES` separates "refused" from "authorised, payload
//     merely invalid" — and a CONSTRAINT code is therefore positive evidence
//     that the write WAS authorised.
//
// ── HOW EVERY PROBE WRITE IS UNDONE ────────────────────────────────────────
//
// Each probe runs inside a PL/pgSQL sub-block, which is a real subtransaction.
// After the statement executes the block RAISES DELIBERATELY, carrying its own
// ROW_COUNT in the message. The raise rolls the subtransaction back, so the
// UPDATE or DELETE is undone, while the handler keeps the number. A probe that
// fails on its own merits reports its true SQLSTATE instead. Nothing depends on
// cleanup code running later — hardening §H3 left a production write behind
// exactly that way, and there is no path here on which a write survives.
//
// ── THE TWO AUTHENTICATED CLAIM SHAPES, and why both are real ──────────────
//
// `auth.users` is EMPTY in this deployment, so the only `authenticated` JWT
// that exists is the one `roraArch/services/realtimeTokenService.js` mints from
// a cookie session; it carries `app_user_id`. But Supabase Auth signup is
// ENABLED on the project (`disable_signup:false`, email provider on), so a
// stranger can also arrive holding a stock token with NO `app_user_id` claim.
// Both are swept, because `get_app_user_id()` returns NULL for the second and a
// policy can behave differently against NULL than against a number.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

function envValue(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  for (const f of ["../.env", "../../rora-frontend/.env"]) {
    try {
      const t = readFileSync(resolve(__dirname, f), "utf8");
      const m = t.match(new RegExp("^" + key + "=(.+)$", "m"));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    } catch { /* next */ }
  }
  return null;
}

// A REAL account with no special standing. A fabricated id would flatter every
// policy that keys on membership, because no row could ever match it.
const OUTSIDER = process.env.RC_OUTSIDER_USER_ID || "217";

// `anon` carries REAL claims. PostgREST sets `request.jwt.claims` from whatever
// JWT the request presented, and the public browser key IS a JWT — so an
// anonymous request arrives with `{"role":"anon", ...}`, not with the GUC unset.
// The first version of this probe left the GUC as the empty string between
// actors, and `''::json` raises 22P02 BEFORE the policy runs — the probe was
// reporting `privilege check never ran` against tables that were simply being
// asked the wrong question. Third instrument defect in this codebase in three
// sessions, and the same shape every time.
export const ACTORS = [
  { key: "anon",       role: "anon",          claims: { role: "anon", iss: "supabase" } },
  { key: "auth:app",   role: "authenticated", claims: { role: "authenticated", app_user_id: OUTSIDER } },
  { key: "auth:noapp", role: "authenticated", claims: { role: "authenticated", sub: "00000000-0000-0000-0000-000000000000" } },
];

const REFUSAL = new Set(["42501", "55000"]);
const PRE_CHECK = new Set(["42703", "428C9", "42P01", "0A000", "42P17", "0A000"]);

/** Pure. Exported so a contract test can drive it with no database. */
export function classify({ verb, code, affected, trueRows }) {
  if (code && code !== "RCOK") {
    if (REFUSAL.has(code)) return { outcome: "REFUSED", why: code, code };
    if (PRE_CHECK.has(code)) return { outcome: "UNKNOWN", why: `${code} — privilege check never ran`, code };
    if (verb === "INSERT") return { outcome: "OPEN", why: `${code} — RLS admitted the row, payload invalid`, code };
    return { outcome: "UNKNOWN", why: code, code };
  }
  if (trueRows === 0 && verb !== "INSERT") return { outcome: "UNKNOWN", why: "table is empty — proves nothing" };
  if (verb === "SELECT" || verb === "SELECT*") {
    return affected > 0
      ? { outcome: "OPEN", why: `${affected}/${trueRows} rows visible` }
      : { outcome: "REFUSED", why: `0/${trueRows} rows visible` };
  }
  return affected > 0
    ? { outcome: "OPEN", why: `${affected} row(s) affected` }
    : { outcome: "REFUSED", why: "0 rows affected" };
}

// The whole sweep, server-side. One round trip.
const SWEEP_SQL = `
create temporary table if not exists rc_results(
  relname text, actor text, verb text, code text, affected bigint
) on commit preserve rows;
truncate rc_results;

do $rc$
declare
  r record; a record; probe text; n bigint; st text; msg text;
begin
  for r in select * from rc_targets loop
    for a in select * from rc_actors loop
      execute format('set local role %I', a.dbrole);
      perform set_config('request.jwt.claims', a.claims, true);

      foreach probe in array array['SELECT','SELECT*','INSERT','UPDATE','DELETE'] loop
        st := 'RCOK'; n := 0;
        begin
          begin
            if probe = 'SELECT' then
              execute format('select count(*) from %I', r.relname) into n;
            elsif probe = 'INSERT' then
              execute format('insert into %I default values', r.relname);
              get diagnostics n = row_count;
            elsif probe = 'UPDATE' then
              if r.updatable is null then raise exception 'RCSKIP' using errcode = '42703'; end if;
              execute format('update %I set %I = %I', r.relname, r.updatable, r.updatable);
              get diagnostics n = row_count;
            elsif probe = 'SELECT*' then
              execute format('select count(*) from (select * from %I) z', r.relname) into n;
            else
              execute format('delete from %I', r.relname);
              get diagnostics n = row_count;
            end if;
            -- DELIBERATE. This rolls the sub-transaction back, undoing any write,
            -- and carries the row count out in the message.
            raise exception 'RCDONE:%', n;
          exception when others then
            st := sqlstate; msg := sqlerrm;
            if msg like 'RCDONE:%' then
              st := 'RCOK'; n := substr(msg, 8)::bigint;
            end if;
          end;
        end;
        reset role;
        insert into rc_results values (r.relname, a.key, probe, st, n);
        execute format('set local role %I', a.dbrole);
        perform set_config('request.jwt.claims', a.claims, true);
      end loop;
      reset role;
    end loop;
  end loop;
  reset role;
end
$rc$;
`;

export async function runSweep({ only = null, verbose = true } = {}) {
  const client = new Client({ connectionString: envValue("DATABASE_URL"), ssl: { rejectUnauthorized: false } });
  await client.connect();
  await client.query("set statement_timeout = 0");

  const inv = (await client.query(`
    select c.relname as name, c.relkind as kind, c.relrowsecurity as rls,
      (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as policies,
      (has_table_privilege('anon', c.oid,'SELECT') or has_table_privilege('anon',c.oid,'INSERT')
       or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE')) as anon_grant,
      (has_table_privilege('authenticated', c.oid,'SELECT') or has_table_privilege('authenticated',c.oid,'INSERT')
       or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('authenticated',c.oid,'DELETE')) as auth_grant,
      (select a.attname from pg_attribute a
        where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
          and a.attgenerated='' and a.attidentity='' order by a.attnum limit 1) as updatable
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p','v','m')
    order by c.relname`)).rows;

  // EVERY relation, not only the ones that still carry a grant. A grant can be
  // re-added by a blanket GRANT and the 76 zero-policy tables are exactly the
  // ones a survey would take on trust — §3.5 says every table, every role,
  // every verb, so the sweep attempts all of them.
  const targets = inv.filter((r) => !only || only.includes(r.name));
  const byName = new Map(targets.map((t) => [t.name, t]));

  // TRUE row counts, as postgres, so an empty table is never read as a refusal.
  for (const r of targets) {
    try { r.rows = (await client.query(`select count(*)::int n from "${r.name.replace(/"/g, '""')}"`)).rows[0].n; }
    catch { r.rows = null; }
  }

  await client.query(`create temporary table if not exists rc_targets(relname text, updatable text) on commit preserve rows`);
  await client.query(`create temporary table if not exists rc_actors(key text, dbrole text, claims text) on commit preserve rows`);
  await client.query("truncate rc_targets, rc_actors");
  for (const t of targets) await client.query("insert into rc_targets values ($1,$2)", [t.name, t.updatable]);
  for (const a of ACTORS) await client.query("insert into rc_actors values ($1,$2,$3)", [a.key, a.role, JSON.stringify(a.claims)]);

  await client.query(SWEEP_SQL);
  const raw = (await client.query("select * from rc_results")).rows;

  // SELECT first, because its SQLSTATE decides how the other three read.
  const order = { SELECT: 0, "SELECT*": 1, INSERT: 2, UPDATE: 3, DELETE: 4 };
  raw.sort((a, b) => (a.relname < b.relname ? -1 : a.relname > b.relname ? 1 : 0)
    || (a.actor < b.actor ? -1 : a.actor > b.actor ? 1 : 0) || order[a.verb] - order[b.verb]);

  const table = new Map();
  const brokenFor = new Set();
  for (const row of raw) {
    const rel = byName.get(row.relname);
    if (!table.has(row.relname)) table.set(row.relname, { name: row.relname, rls: rel.rls, policies: rel.policies, rows: rel.rows, by: {} });
    const e = table.get(row.relname);
    e.by[row.actor] ||= {};
    const pair = `${row.relname}|${row.actor}`;

    // A POLICY THAT THROWS IS NOT AN OPEN DOOR, and telling them apart is the
    // difference between a report and a wrong report. `verse_setup_tasks` and
    // `verse_chat_channel_reads` compare `user_id` against the JWT's `sub` cast
    // to bigint; a real product `sub` is a UUID, so the POLICY raises 22P02
    // before it can admit or refuse anything. Read verb-by-verb that looks like
    // "INSERT succeeded past RLS" — the same misreading hardening §H2 made in
    // the other direction. So: if SELECT for this (relation, actor) failed with
    // a code that is neither a refusal nor a known pre-check error, the policy
    // chain itself is broken and EVERY verb is reported BROKEN.
    if (row.verb === "SELECT" && row.code !== "RCOK" && !REFUSAL.has(row.code) && !PRE_CHECK.has(row.code)) brokenFor.add(pair);

    e.by[row.actor][row.verb] = brokenFor.has(pair)
      ? { outcome: "BROKEN", why: `policy expression raises ${row.code}`, code: row.code }
      : classify({ verb: row.verb, code: row.code, affected: Number(row.affected), trueRows: rel.rows });
  }

  // ── §3.6 tool verification, from the sweep's own output ───────────────────
  const verify = [];
  const known = (t, a, v) => table.get(t)?.by?.[a]?.[v];
  //
  // THE OPEN ANCHOR HAD TO MOVE, and that is worth recording rather than
  // quietly editing. Round 1 anchored on `verse_chat_channels` / anon, which
  // was the L21 leak. The closure shut it, and round 2 REFUSED TO REPORT —
  // the instrument said its known-open object had stopped being open, which is
  // exactly what it is supposed to do when it can no longer tell a working
  // probe from a broken one. The anchor now sits on something OPEN BY DESIGN
  // and expected to stay so: the 2928 public posts, which the product means to
  // be readable by any signed-in account. The old anchor is kept as a second
  // CLOSED case, so the repair itself is re-proven on every future run.
  const openCase = known("rora_posts", "auth:app", "SELECT");
  const closedCase = known("system_settings", "anon", "SELECT");
  const repaired = known("verse_chat_channels", "anon", "SELECT");
  verify.push({ label: "sees a KNOWN-OPEN object — rora_posts / authenticated / SELECT (public posts)", pass: openCase?.outcome === "OPEN", detail: openCase?.why });
  verify.push({ label: "sees a KNOWN-CLOSED object — system_settings / anon / SELECT", pass: closedCase?.outcome === "REFUSED" && closedCase?.code === "42501", detail: `${closedCase?.why} ${closedCase?.code || ""}` });
  verify.push({ label: "the L21 repair still holds — verse_chat_channels / anon / SELECT", pass: repaired?.outcome === "REFUSED", detail: repaired?.why });
  const toolOk = verify.every((v) => v.pass);

  const findings = [];
  for (const e of table.values()) {
    for (const [actor, verbs] of Object.entries(e.by)) {
      for (const [verb, res] of Object.entries(verbs)) {
        if (res.outcome === "OPEN") findings.push({ table: e.name, actor, verb, why: res.why, rows: e.rows });
      }
    }
  }
  const unknowns = [];
  const broken = [];
  for (const e of table.values()) {
    for (const [actor, verbs] of Object.entries(e.by)) {
      for (const [verb, res] of Object.entries(verbs)) {
        if (res.outcome === "UNKNOWN" && !/table is empty|no settable/.test(res.why)) unknowns.push({ table: e.name, actor, verb, why: res.why });
        if (res.outcome === "BROKEN" && verb === "SELECT") broken.push({ table: e.name, actor, why: res.why });
      }
    }
  }

  await client.end();
  return { toolOk, verify, inventory: inv.length, swept: targets.length, table: [...table.values()], findings, unknowns, broken };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
  const out = await runSweep({ only });
  if (process.argv.includes("--json")) { console.log(JSON.stringify(out, null, 1)); process.exit(out.toolOk ? 0 : 3); }
  console.log("── tool verification ────────────────────────────────────────────");
  for (const v of out.verify) console.log(`  ${v.pass ? "✓" : "✗"} ${v.label} — ${v.detail}`);
  if (!out.toolOk) { console.log("\nTOOL FAILED VERIFICATION — results withheld."); process.exit(3); }
  console.log(`\nswept ${out.swept} of ${out.inventory} relations · ${ACTORS.length} actors · 4 verbs (outsider=${OUTSIDER})\n`);
  const byTable = new Map();
  for (const f of out.findings) { if (!byTable.has(f.table)) byTable.set(f.table, []); byTable.get(f.table).push(f); }
  if (!byTable.size) console.log("  NOTHING OPEN. A full sweep found nothing.\n");
  for (const [t, fs] of [...byTable].sort((a, b) => (b[1][0].rows || 0) - (a[1][0].rows || 0))) {
    console.log(`  ${t}  (${fs[0].rows} rows)`);
    for (const f of fs) console.log(`      ${f.actor.padEnd(11)} ${f.verb.padEnd(7)} OPEN — ${f.why}`);
  }
  console.log(`\n  TOTAL OPEN: ${out.findings.length} across ${byTable.size} relations`);
  if (out.broken?.length) {
    console.log(`\n  BROKEN POLICY (${out.broken.length}) — the policy expression itself raises, so it can neither admit nor refuse:`);
    for (const b of out.broken) console.log(`      ${b.table} ${b.actor} — ${b.why}`);
  }
  if (out.unknowns.length) {
    console.log(`\n  UNDECIDED (${out.unknowns.length}) — the privilege check never ran, so these are neither open nor closed:`);
    for (const u of out.unknowns) console.log(`      ${u.table} ${u.actor} ${u.verb} — ${u.why}`);
  }
}
