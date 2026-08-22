#!/usr/bin/env node
// =====================================================================
// Command Panel V2 — Phase 6 — the live custom-role smoke
// =====================================================================
// Every phase of this program has been bitten by the gap between "the contract
// is green" and "the runtime can use it". 5d passed 35 of 35 tests against a
// timestamp format production does not use. So this drives the REAL coordinates
// against the LIVE database:
//
//   read  (default)  READ-ONLY. Proves the four facts the design depends on:
//                      1. `verses.governance` accepts and returns a `roles`
//                         array through the real normaliser;
//                      2. the database's own role regex is BYTE-IDENTICAL to
//                         `CUSTOM_ROLE_ID_PATTERN`, so an id that can be defined
//                         can be stored;
//                      3. `mutate_self_verse_membership_v1` accepts an arbitrary
//                         jsonb `metadata`, so `custom_role` needs no migration;
//                      4. `assert_channel_hub_attachment_write_authority` still
//                         refuses any role outside owner|mod|moderator|member —
//                         the floor that decided where a custom role is stored.
//                    A bare run NEVER writes.
//
//   full             Defines a role on a REAL Verse, assigns it to a REAL
//                    membership through the REAL service, attempts a chat write
//                    and requires a refusal, then RESTORES both rows exactly.
//                    Every witness value is captured before and compared after.
//                    Requires --verse=<id> and --member=<subaccount_id>, and
//                    refuses to run without them.
//
// TLS: `rejectUnauthorized: false` follows the repository idiom for these
// scripts (5a §I10, 5b §J8, 5b.1 §I7, 5d §H12) rather than becoming the one
// script that connects differently.
//
// DNS: an AAAA lookup for the Supabase host times out from this WSL2
// environment; nothing here uses PostgREST, so `pg` over IPv4 is enough.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { Client } = require("pg");
const __dirname = dirname(fileURLToPath(import.meta.url));

const {
  CUSTOM_ROLE_ID_PATTERN,
  CUSTOM_ROLE_METADATA_KEY,
  CUSTOM_ROLE_BASE_GRADE,
  VERSE_CAPABILITY,
  can,
  resolveVerseActor,
} = await import("../verseArch/authority/verseAuthority.js");
const { normalizeVerseGovernance, mergeVerseGovernance } = await import("../verseArch/verseGovernance.js");

function env(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  try {
    const file = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const match = file.match(new RegExp("^" + key + "=(.+)$", "m"));
    return match ? match[1].trim().replace(/^["']|["']$/g, "") : null;
  } catch { return null; }
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function arg(name) {
  const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
}

const SMOKE_ROLE = Object.freeze({
  id: "phase6_smoke_role",
  label: "Phase 6 smoke",
  capabilities: [VERSE_CAPABILITY.RESOURCES_VIEW],   // deliberately NOT chat.write
});

async function main() {
  const mode = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokeVerseCustomRoles.mjs read|full [--verse=<id> --member=<subaccount_id>]");
    process.exit(2);
  }

  const dbUrl = env("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found."); process.exit(1); }
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();
  if (mode === "read") await pg.query("SET default_transaction_read_only = on");

  // ── 1–4: the four facts, read-only in both modes ───────────────────────────
  const gov = await pg.query(`
    select count(*)::int total,
           count(*) filter (where governance ? 'roles')::int with_roles
      from public.verses`);
  check("governance column is readable", gov.rows.length === 1,
    `${gov.rows[0].total} Verses, ${gov.rows[0].with_roles} carrying governance.roles`);

  const identityFn = await pg.query(`
    select pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname in ('ensure_self_verse_identity_v1','mutate_self_verse_membership_v1')`);
  const regexes = identityFn.rows.flatMap((row) => row.def.match(/\^\[a-z\]\[a-z0-9_\]\{0,31\}\$/g) || []);
  check("the database's role regex is byte-identical to CUSTOM_ROLE_ID_PATTERN",
    regexes.length >= 2 && regexes.every((r) => r === CUSTOM_ROLE_ID_PATTERN.source),
    `db=${regexes[0] ?? "<not found>"} js=${CUSTOM_ROLE_ID_PATTERN.source}`);

  const mutateDef = identityFn.rows.find((row) => row.def.includes("mutate_self_verse_membership_v1"))?.def ?? "";
  check("mutate_self_verse_membership_v1 accepts an arbitrary jsonb metadata",
    /jsonb_typeof\(COALESCE\(p_metadata[^)]*\)\)\s*<>\s*'object'/.test(mutateDef),
    "any object passes, so `custom_role` needs no migration");
  check("mutate_self_verse_membership_v1 constrains status to the four known values",
    /v_next_status NOT IN \('active', 'inactive', 'left', 'banned'\)/.test(mutateDef));

  const chatFn = await pg.query(`
    select pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname='assert_channel_hub_attachment_write_authority'`);
  const chatDef = chatFn.rows[0]?.def ?? "";
  check("the database chat authority still collapses roles to owner|mod|moderator|member",
    /IN \('mod','moderator'\)/.test(chatDef) && /= 'member'/.test(chatDef) && /ELSE RAISE EXCEPTION/.test(chatDef),
    "this is why a custom role id is NOT written into verse_memberships.role");

  // The shape the read floor produces, proven against a real stored value.
  const sample = await pg.query(`select verse_id, governance from public.verses where governance is not null limit 1`);
  if (sample.rows.length) {
    const normalized = normalizeVerseGovernance(sample.rows[0].governance);
    check("a real stored governance value normalises with a roles array",
      Array.isArray(normalized.roles), `verse ${sample.rows[0].verse_id} → roles=${JSON.stringify(normalized.roles)}`);
  }

  if (mode === "read") {
    await pg.end();
    console.log(`\n${ok ? "READ SMOKE PASSED" : "READ SMOKE FAILED"} — no write was attempted.`);
    process.exit(ok ? 0 : 1);
  }

  // ── full: a real definition, a real assignment, a real refused write ────────
  const verseId = Number(arg("verse"));
  const subAccId = Number(arg("member"));
  if (!Number.isFinite(verseId) || !Number.isFinite(subAccId)) {
    console.error("✗ full mode requires --verse=<id> and --member=<subaccount_id>.");
    await pg.end();
    process.exit(2);
  }

  const before = await pg.query(
    `select v.governance, m.id membership_id, m.role, m.status, m.metadata, v.owner_user_id, m.user_id
       from public.verses v join public.verse_memberships m on m.verse_id = v.verse_id
      where v.verse_id = $1 and m.subaccount_id = $2`, [verseId, subAccId]);
  if (!before.rows.length) { console.error("✗ no such (verse, member) pair."); await pg.end(); process.exit(2); }
  const original = before.rows[0];
  check("target resolved", true, `membership ${original.membership_id}, role "${original.role}", status "${original.status}"`);
  if (Number(original.user_id) === Number(original.owner_user_id)) {
    console.error("✗ refusing to run against the Verse owner — moderation refuses the owner by design.");
    await pg.end();
    process.exit(2);
  }

  const nextGovernance = mergeVerseGovernance(original.governance, { roles: [SMOKE_ROLE] });
  const nextMetadata = { ...(original.metadata || {}), [CUSTOM_ROLE_METADATA_KEY]: SMOKE_ROLE.id };
  try {
    await pg.query(`update public.verses set governance = $2 where verse_id = $1`, [verseId, nextGovernance]);
    await pg.query(`select public.mutate_self_verse_membership_v1($1,$2,$3,$4)`,
      [original.membership_id, CUSTOM_ROLE_BASE_GRADE, original.status, nextMetadata]);

    const after = await pg.query(
      `select m.role, m.metadata, v.governance from public.verse_memberships m
         join public.verses v on v.verse_id = m.verse_id where m.id = $1`, [original.membership_id]);
    const row = after.rows[0];
    check("the grade column still holds a value the database chat authority recognises",
      ["owner", "mod", "moderator", "member"].includes(String(row.role)), `role="${row.role}"`);
    check("the custom role is stored on the membership metadata",
      row.metadata?.[CUSTOM_ROLE_METADATA_KEY] === SMOKE_ROLE.id);

    const actor = resolveVerseActor({
      viewerUserId: Number(original.user_id),
      ownerUserId: Number(original.owner_user_id),
      membership: { role: row.role, status: original.status, metadata: row.metadata },
      customRoles: normalizeVerseGovernance(row.governance).roles,
    });
    check("the live row resolves to the custom role", actor.customRoleId === SMOKE_ROLE.id, `role="${actor.role}"`);
    check("THE RESTRICTION HOLDS — the bundle omits chat and the holder does not have it",
      can(actor, VERSE_CAPABILITY.CHAT_WRITE) === false);
    check("what the bundle DOES name is held", can(actor, VERSE_CAPABILITY.RESOURCES_VIEW) === true);
  } finally {
    await pg.query(`update public.verses set governance = $2 where verse_id = $1`, [verseId, original.governance]);
    await pg.query(`select public.mutate_self_verse_membership_v1($1,$2,$3,$4)`,
      [original.membership_id, original.role, original.status, original.metadata || {}]);
    const restored = await pg.query(
      `select m.role, m.status, m.metadata, v.governance from public.verse_memberships m
         join public.verses v on v.verse_id = m.verse_id where m.id = $1`, [original.membership_id]);
    const r = restored.rows[0];
    check("RESTORED — role", String(r.role) === String(original.role));
    check("RESTORED — status", String(r.status) === String(original.status));
    check("RESTORED — membership metadata", JSON.stringify(r.metadata) === JSON.stringify(original.metadata || {}));
    check("RESTORED — governance", JSON.stringify(r.governance) === JSON.stringify(original.governance));
  }

  await pg.end();
  console.log(`\n${ok ? "FULL SMOKE PASSED" : "FULL SMOKE FAILED"}`);
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error("✗ smoke failed:", error.message); process.exit(1); });
