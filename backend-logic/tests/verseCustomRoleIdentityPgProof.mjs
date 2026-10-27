// VERSE-B6S2 CP-04 — custom role identity in one transaction (iMac SR-D55-01,
// SR-D55-02), on a disposable PostgreSQL 17 (docker, postgres:17).
//
// Schema: the minimal verses / verse_sub_accounts / verse_memberships columns
// the functions read, the LIVE mutate_self_verse_membership_v1 from
// 2026-08-06_self_verse_membership_identity_authority.sql, then
// B6S2_2026-10-26_verse_custom_role_identity.sql (twice). Interleavings run on
// two real connections; a waiting statement is detected through pg_locks.
//
//   R1  catalog: the new function's grants; the patched RPC tokens
//   R2  ROLE_IN_USE, confirmed removal (holders of any status cleared, they stay
//       members), REMOVE_ROLE_ID_NOT_REMOVED, ROLE_ID_HAS_HOLDERS, owner only
//   R3  1,001 holders (above a 1,000-row response cap): still counted and cleared
//   R4  a timeout committed while the removal waits: kept (SR-D55-01)
//   R5  an assignment of the removed id arriving during the removal: refused
//       RL001 once the removal commits; nobody carries the id
//   R6  a holder reassigned to another role during the removal: keeps it
//   R7  a timeout on a member carrying a removed (dangling) id still works
//   R8  rollback restores the RPC tokens and drops the function
//   R9  SR-ROLES-CAS-01: with p_expected_roles, a save from the current list
//       lands and one from a stale list is REVISION_CONFLICT (nothing written);
//       without it, the earlier behaviour (last writer wins) is unchanged
//   R10 two saves from the same read, on two connections: the second waits,
//       then gets REVISION_CONFLICT; without p_expected_roles the second
//       overwrites the first (the defect, as a negative control)
//   R1  also: a draft 4-argument overload is replaced, so a call is never ambiguous
//
// Run: node tests/verseCustomRoleIdentityPgProof.mjs
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-sr-d55-role-identity-pgproof.txt

import fs from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const AUTHORITY = read("../scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql");
const MIGRATION = read("../scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.sql");
const ROLLBACK = read("../scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.rollback.sql");
const mutateStart = AUTHORITY.indexOf("CREATE OR REPLACE FUNCTION public.mutate_self_verse_membership_v1(");
const MUTATE_FN = AUTHORITY.slice(mutateStart, AUTHORITY.indexOf("$function$;", mutateStart) + "$function$;".length);

const BASE_SQL = `
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
  CREATE TABLE public.verses (verse_id bigint PRIMARY KEY, owner_user_id bigint, is_predefined boolean DEFAULT false, governance jsonb);
  CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL, verse_id bigint NOT NULL,
    deactivated_at timestamptz, purge_after timestamptz, purged_at timestamptz, leave_reason text, last_active_at timestamptz);
  CREATE TABLE public.verse_memberships (id bigint PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text NOT NULL,
    subaccount_id bigint, status text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, joined_at timestamptz DEFAULT now());
  ${MUTATE_FN}
  REVOKE ALL ON FUNCTION public.mutate_self_verse_membership_v1(bigint,text,text,jsonb) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.mutate_self_verse_membership_v1(bigint,text,text,jsonb) TO service_role;
`;
const ROLES = [
  { id: "helper", label: "Helper", capabilities: ["verse.members.moderate"] },
  { id: "curator", label: "Curator", capabilities: ["verse.resources.manage"] },
];
const OWNER = 7;

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const APPLY = "SELECT public.apply_verse_custom_roles_v1($1,$2,$3::jsonb,$4::text[]) r";
const APPLY5 = "SELECT public.apply_verse_custom_roles_v1($1,$2,$3::jsonb,$4::text[],$5::jsonb) r";
const SIG = "apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)";
const MUTATE = "SELECT * FROM public.mutate_self_verse_membership_v1($1,$2,$3,$4::jsonb)";

async function seed(client, verseId, extra = []) {
  await client.query("INSERT INTO verses VALUES ($1,$2,false,$3::jsonb)", [verseId, OWNER, JSON.stringify({ roles: ROLES, moderation: { roraAssist: "off" } })]);
  const members = [
    [1, OWNER, "owner", "active", {}],
    [2, 8, "member", "active", { custom_role: "helper", mute_note: "keep" }],
    [3, 9, "member", "active", { custom_role: "curator" }],
    [4, 10, "member", "left", { custom_role: "helper" }],
    [5, 11, "member", "active", {}],
    [6, 12, "member", "active", { custom_role: "ghost" }],
    ...extra,
  ];
  for (const [n, user, role, status, metadata] of members) {
    const id = verseId * 100000 + n;
    await client.query("INSERT INTO verse_sub_accounts (id, user_id, verse_id) VALUES ($1,$2,$3)", [id, user, verseId]);
    await client.query("INSERT INTO verse_memberships (id, verse_id, user_id, role, subaccount_id, status, metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)",
      [id, verseId, user, role, id, status, JSON.stringify(metadata)]);
  }
}
const mid = (verseId, n) => verseId * 100000 + n;
const meta = async (client, id) => (await client.query("SELECT metadata FROM verse_memberships WHERE id=$1", [id])).rows[0]?.metadata;
async function waitUntilBlocked(observer) {
  for (let i = 0; i < 100; i += 1) {
    const { rows } = await observer.query("SELECT count(*)::int n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()");
    if (rows[0].n > 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

const pgdb = await startDisposablePostgres("b6s2-roles", { image: "postgres:17" });
const connect = async () => { const c = new pg.Client({ connectionString: pgdb.connectionString }); await c.connect(); return c; };
const a = await connect();
const b = await connect();
const o = await connect();
try {
  await a.query(BASE_SQL);
  // A draft of this file's function (4 arguments), as a database that applied the draft would hold.
  await a.query(`CREATE FUNCTION public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[] DEFAULT '{}'::text[])
    RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"draft":true}'::jsonb $$`);
  await a.query(MIGRATION);
  let second = "ok";
  try { await a.query(MIGRATION); } catch (err) { second = err.message; }
  check("R1 the migration is idempotent", second === "ok", second);
  const overloads = (await a.query("SELECT pronargs FROM pg_proc WHERE proname = 'apply_verse_custom_roles_v1'")).rows.map((r) => r.pronargs);
  const fourArgCall = (await a.query(APPLY, [999, OWNER, "[]", []]).then(() => "resolved", (err) => err.code));
  check("R1 the draft 4-argument overload is replaced: one function (5 arguments), and a 4-argument call resolves to it",
    JSON.stringify(overloads) === "[5]" && fourArgCall === "P0002", `${JSON.stringify(overloads)} ${fourArgCall}`);
  const g = (await a.query(`SELECT has_function_privilege('service_role','${SIG}','EXECUTE') s,
    has_function_privilege('anon','${SIG}','EXECUTE') an,
    has_function_privilege('authenticated','${SIG}','EXECUTE') au,
    pg_get_functiondef('mutate_self_verse_membership_v1(bigint,text,text,jsonb)'::regprocedure) d`)).rows[0];
  check("R1 apply_verse_custom_roles_v1: service_role only; the RPC reads the Verse FOR SHARE and refuses an undefined role",
    g.s && !g.an && !g.au && g.d.includes("v_membership.verse_id FOR SHARE") && g.d.includes("custom_role_undefined"));

  // R2 on Verse 1.
  await seed(a, 1);
  const inUse = (await a.query(APPLY, [1, OWNER, JSON.stringify([ROLES[1]]), []])).rows[0].r;
  check("R2 removing a held role unconfirmed → ROLE_IN_USE with the ACTIVE holder count; nothing written",
    inUse.ok === false && inUse.code === "ROLE_IN_USE" && JSON.stringify(inUse.roles) === JSON.stringify([{ id: "helper", label: "Helper", holderCount: 1 }])
    && (await meta(a, mid(1, 2))).custom_role === "helper", JSON.stringify(inUse));
  const notRemoved = (await a.query(APPLY, [1, OWNER, JSON.stringify(ROLES), ["helper"]])).rows[0].r;
  check("R2 removeRoleIds naming a kept role → REMOVE_ROLE_ID_NOT_REMOVED", notRemoved.code === "REMOVE_ROLE_ID_NOT_REMOVED");
  const retired = (await a.query(APPLY, [1, OWNER, JSON.stringify([...ROLES, { id: "ghost", label: "G", capabilities: [] }]), []])).rows[0].r;
  check("R2 a new role taking an id a member still carries → ROLE_ID_HAS_HOLDERS", retired.code === "ROLE_ID_HAS_HOLDERS"
    && JSON.stringify(retired.roles) === JSON.stringify([{ id: "ghost", holderCount: 1 }]), JSON.stringify(retired));
  let ownerOnly = null;
  try { await a.query(APPLY, [1, 8, JSON.stringify([ROLES[1]]), ["helper"]]); } catch (err) { ownerOnly = err.code; }
  check("R2 a non-owner → 42501", ownerOnly === "42501", String(ownerOnly));
  const removed = (await a.query(APPLY, [1, OWNER, JSON.stringify([ROLES[1]]), ["helper"]])).rows[0].r;
  const m2 = await meta(a, mid(1, 2));
  const m4 = await meta(a, mid(1, 4));
  const gov = (await a.query("SELECT governance FROM verses WHERE verse_id=1")).rows[0].governance;
  check("R2 confirmed removal: governance keeps its other keys; both holders (active and left) cleared, notes kept",
    removed.ok && JSON.stringify(removed.clearedHolders) === JSON.stringify({ helper: 2 })
    && !("custom_role" in m2) && m2.custom_role_previous === "helper" && m2.mute_note === "keep" && !("custom_role" in m4)
    && gov.moderation?.roraAssist === "off" && gov.roles.length === 1, JSON.stringify({ removed, m2 }));

  // R3 on Verse 2: 1,001 curator holders, then one helper holder last.
  const extra = [];
  for (let n = 10; n < 1011; n += 1) extra.push([n, 1000 + n, "member", "active", { custom_role: "curator" }]);
  extra.push([1011, 5000, "member", "active", { custom_role: "helper" }]);
  await seed(a, 2, extra);
  await a.query("UPDATE verse_memberships SET metadata = '{}' WHERE verse_id = 2 AND id IN ($1,$2)", [mid(2, 2), mid(2, 4)]); // only the last row holds helper
  const capped = (await a.query(APPLY, [2, OWNER, JSON.stringify([ROLES[1]]), []])).rows[0].r;
  check("R3 the only helper holder sits after 1,001 others: still ROLE_IN_USE (holderCount 1)", capped.code === "ROLE_IN_USE"
    && capped.roles[0].holderCount === 1, JSON.stringify(capped));
  const bulk = (await a.query(APPLY, [2, OWNER, JSON.stringify([ROLES[0]]), ["curator"]])).rows[0].r;
  const stillCurator = Number((await a.query("SELECT count(*)::int n FROM verse_memberships WHERE verse_id=2 AND metadata ? 'custom_role' AND metadata->>'custom_role'='curator'")).rows[0].n);
  check("R3 removing curator clears all 1,002 holders (1,001 + the seed holder)", bulk.ok && bulk.clearedHolders.curator === 1002 && stillCurator === 0, JSON.stringify(bulk.clearedHolders));
  const reuse = (await a.query(APPLY, [2, OWNER, JSON.stringify([ROLES[0], ROLES[1]]), []])).rows[0].r;
  check("R3 re-creating curator afterwards is allowed (nobody carries it any more)", reuse.ok === true);

  // R4 on Verse 3: a timeout commits while the removal waits on its row.
  await seed(a, 3);
  await a.query("BEGIN");
  await a.query(MUTATE, [mid(3, 2), "member", "active", JSON.stringify({ custom_role: "helper", mute_note: "keep", muted_until: "2999-01-01T00:00:00.000Z" })]);
  const pendingRemoval = b.query(APPLY, [3, OWNER, JSON.stringify([ROLES[1]]), ["helper"]]);
  const blockedR4 = await waitUntilBlocked(o);
  await a.query("COMMIT");
  const r4 = (await pendingRemoval).rows[0].r;
  const m34 = await meta(a, mid(3, 2));
  check("R4 the removal waited for the timeout's row, then kept the timeout and cleared only the role",
    blockedR4 && r4.ok && m34.muted_until === "2999-01-01T00:00:00.000Z" && m34.mute_note === "keep" && !("custom_role" in m34), JSON.stringify(m34));

  // R5 on Verse 4: an assignment of helper arrives while its removal is in flight.
  await seed(a, 4);
  await a.query("BEGIN");
  await a.query(APPLY, [4, OWNER, JSON.stringify([ROLES[1]]), ["helper"]]);
  const pendingAssign = b.query(MUTATE, [mid(4, 5), "member", "active", JSON.stringify({ custom_role: "helper" })]).then(() => "written", (err) => err.code);
  const blockedR5 = await waitUntilBlocked(o);
  await a.query("COMMIT");
  const r5 = await pendingAssign;
  const holders4 = Number((await a.query("SELECT count(*)::int n FROM verse_memberships WHERE verse_id=4 AND metadata->>'custom_role'='helper'")).rows[0].n);
  check("R5 the stale assignment waited, then was refused RL001; nobody carries helper", blockedR5 && r5 === "RL001" && holders4 === 0, `${r5}, holders ${holders4}`);

  // R6 on Verse 5: a holder is moved to curator while helper's removal waits.
  await seed(a, 5);
  await a.query("BEGIN");
  await a.query(MUTATE, [mid(5, 2), "member", "active", JSON.stringify({ custom_role: "curator", mute_note: "keep" })]);
  const pendingR6 = b.query(APPLY, [5, OWNER, JSON.stringify([ROLES[1]]), ["helper"]]);
  const blockedR6 = await waitUntilBlocked(o);
  await a.query("COMMIT");
  const r6 = (await pendingR6).rows[0].r;
  const m52 = await meta(a, mid(5, 2));
  check("R6 the reassigned holder keeps curator; only the left helper holder was cleared",
    blockedR6 && r6.ok && m52.custom_role === "curator" && JSON.stringify(r6.clearedHolders) === JSON.stringify({ helper: 1 }), JSON.stringify({ m52, cleared: r6.clearedHolders }));

  // R7: a member carrying a removed id can still be timed out (the id is unchanged).
  const r7 = await a.query(MUTATE, [mid(1, 6), "member", "active", JSON.stringify({ custom_role: "ghost", muted_until: "2999-01-01T00:00:00.000Z" })]).then(() => "ok", (err) => err.code);
  const r7b = await a.query(MUTATE, [mid(1, 5), "member", "active", JSON.stringify({ custom_role: "ghost" })]).then(() => "ok", (err) => err.code);
  check("R7 keeping a dangling id is allowed; setting one is refused RL001", r7 === "ok" && r7b === "RL001", `${r7} / ${r7b}`);

  // R9 on Verse 6: compare-and-set against the list the caller read.
  await seed(a, 6);
  const stored6 = async () => (await a.query("SELECT governance->'roles' r FROM verses WHERE verse_id=6")).rows[0].r;
  const GREETER = { id: "greeter", label: "Greeter", capabilities: ["verse.members.view"] };
  const fromCurrent = (await a.query(APPLY5, [6, OWNER, JSON.stringify([...ROLES, GREETER]), [], JSON.stringify(await stored6())])).rows[0].r;
  check("R9 a save from the current list lands", fromCurrent.ok === true && (await stored6()).length === 3, JSON.stringify(fromCurrent));
  const before9 = JSON.stringify(await stored6());
  const stale = (await a.query(APPLY5, [6, OWNER, JSON.stringify(ROLES), [], JSON.stringify(ROLES)])).rows[0].r;
  check("R9 a save from a stale list (it never saw greeter) → REVISION_CONFLICT with the stored list; nothing written",
    stale.ok === false && stale.code === "REVISION_CONFLICT" && JSON.stringify(stale.roles) === before9
    && JSON.stringify(await stored6()) === before9, JSON.stringify(stale));
  let ownerFirst = null;
  try { await a.query(APPLY5, [6, 8, JSON.stringify(ROLES), [], JSON.stringify(ROLES)]); } catch (err) { ownerFirst = err.code; }
  check("R9 a non-owner is still refused 42501 before any comparison", ownerFirst === "42501", String(ownerFirst));
  const legacy = (await a.query(APPLY, [6, OWNER, JSON.stringify(ROLES), []])).rows[0].r;
  check("R9 without p_expected_roles the earlier behaviour is unchanged (the unheld greeter is removed)", legacy.ok === true
    && (await stored6()).length === 2 && JSON.stringify(legacy.removedRoleIds) === JSON.stringify(["greeter"]), JSON.stringify(legacy));

  // R10 on Verses 7 and 8: two saves made from the same read, on two connections.
  const race = async (verseId, withExpected) => {
    await seed(a, verseId);
    const read = (await a.query("SELECT governance->'roles' r FROM verses WHERE verse_id=$1", [verseId])).rows[0].r;
    const sql = withExpected ? APPLY5 : APPLY;
    const args = (role) => [verseId, OWNER, JSON.stringify([...ROLES, role]), [], ...(withExpected ? [JSON.stringify(read)] : [])];
    await a.query("BEGIN");
    const first = (await a.query(sql, args({ id: "first", label: "First", capabilities: ["verse.members.view"] }))).rows[0].r;
    const pending = b.query(sql, args({ id: "second", label: "Second", capabilities: ["verse.members.view"] }));
    const blocked = await waitUntilBlocked(o);
    await a.query("COMMIT");
    const secondAnswer = (await pending).rows[0].r;
    const ids = (await a.query("SELECT governance->'roles' r FROM verses WHERE verse_id=$1", [verseId])).rows[0].r.map((r) => r.id);
    return { first, secondAnswer, blocked, ids };
  };
  const cas = await race(7, true);
  check("R10 with p_expected_roles: the second save waited, then got REVISION_CONFLICT; the first's role is kept",
    cas.blocked && cas.first.ok && cas.secondAnswer.code === "REVISION_CONFLICT"
    && JSON.stringify(cas.ids) === JSON.stringify(["helper", "curator", "first"]), JSON.stringify(cas));
  const lww = await race(8, false);
  check("R10 negative control, without p_expected_roles: the second save overwrites the first (the lost update SR-ROLES-CAS-01 names)",
    lww.blocked && lww.first.ok && lww.secondAnswer.ok && JSON.stringify(lww.ids) === JSON.stringify(["helper", "curator", "second"]), JSON.stringify(lww));

  // R8: rollback.
  await a.query(ROLLBACK);
  const after = (await a.query(`SELECT (SELECT count(*) FROM pg_proc WHERE proname='apply_verse_custom_roles_v1')::int fn,
    pg_get_functiondef('mutate_self_verse_membership_v1(bigint,text,text,jsonb)'::regprocedure) d`)).rows[0];
  const original = MUTATE_FN.replace(/\s+/g, " ").trim();
  check("R8 rollback: the function is gone and the RPC body is the original again", after.fn === 0 && !after.d.includes("custom_role_undefined")
    && !after.d.includes("FOR SHARE") && after.d.replace(/\s+/g, " ").includes(original.slice(original.indexOf("DECLARE"), original.indexOf("END;") + 4)));
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  for (const c of [a, b, o]) await c.end().catch(() => {});
  pgdb.stop();
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail && !r.ok ? `  [${r.detail}]` : ""}`);
console.log(`\nVERSE-B6S2 SR-D55 custom role identity pgproof: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
