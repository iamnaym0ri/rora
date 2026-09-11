// =====================================================================
// Recursive Security Closure — apply driver
// =====================================================================
//
//   node scripts/applyAuthenticatedSideClosure.mjs preflight|apply|verify
//   npm --prefix backend-logic run closure:preflight|closure:apply|closure:verify
//
// The hardening pass's driver is the model, and so are its two failures:
// §H1 (a revoke the catalog agreed with, against a door that was still open)
// and §H2 (a proof that reported closed objects as open). So this driver never
// concludes from a catalog alone. Every verdict below is an ATTEMPT as the role
// in question, and the catalog reads are corroboration printed beside them.
//
// WITNESS COUNTS bracket the apply, per table. This is a policy and grant
// change; if any count moves, something wrote data and the run says so.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const ARTIFACT = resolve(__dirname, "sql/2026-08-21_authenticated_side_closure.sql");

function envValue(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  const t = readFileSync(resolve(__dirname, "../.env"), "utf8");
  const m = t.match(new RegExp("^" + key + "=(.+)$", "m"));
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

// Tables the artifact touches. Counted before and after, every run.
const WITNESS = [
  "verse_invites", "verse_chat_channels", "rora_posts", "rora_comments",
  "rora_post_likes", "rora_post_shares", "user_presence", "verse_chat_presence",
  "user_profiles", "verse_chat_rooms", "verse_chat_room_members",
];

// The actors, and the standing each must end with. `expect` is a function of the
// visible count so a positive case is asserted as loudly as a refusal — a policy
// that refuses everyone is the OTHER way to fail, and it is how L20 happened.
//
// EVERY EXPECTED NUMBER IS MEASURED AT RUN TIME, NOT FROZEN INTO THIS FILE.
// The first draft asserted "still reads every public post (2928)". Posts are
// created continuously: within one session the true figure moved 2928 -> 2950,
// and the check would have gone red on ordinary use while the repair was
// perfectly intact. That is exactly the defect this pass reported in
// `harden:verify`, whose witness baseline pins `session` — a live store — to a
// count taken during a quiet moment. A verifier that cries wolf gets ignored,
// so `live` below reads the truth first and the proof compares against it.
const PROOFS = [
  { label: "outsider cannot enumerate a single invite token", uid: 217,
    sql: "select count(*)::int n from verse_invites", expect: (n) => n === 0 },
  { label: "outsider sees no channel at all (125 before)", uid: 217,
    sql: "select count(*)::int n from verse_chat_channels", expect: (n) => n === 0 },
  { label: "OWNER still sees every channel of a Verse it owns (verse 233)", uid: 50,
    sql: "select count(*)::int n from verse_chat_channels where verse_id=233",
    live: "select count(*)::int n from verse_chat_channels where verse_id=233" },
  { label: "MEMBER still sees every channel of a Verse it joined (verse 151)", uid: 50,
    sql: "select count(*)::int n from verse_chat_channels where verse_id=151",
    live: "select count(*)::int n from verse_chat_channels where verse_id=151" },
  { label: "outsider cannot read a post marked private", uid: 217,
    sql: "select count(*)::int n from rora_posts where visibility='private'", expect: (n) => n === 0 },
  { label: "outsider still reads every public post", uid: 217,
    sql: "select count(*)::int n from rora_posts",
    live: "select count(*)::int n from rora_posts where visibility='public'" },
  { label: "outsider reads nobody's presence but its own", uid: 217,
    sql: "select count(*)::int n from user_presence", expect: (n) => n <= 1 },
  { label: "a user with friends still sees their friends' presence", uid: 28,
    sql: "select count(*)::int n from user_presence where user_id=31", expect: (n) => n === 1 },
  { label: "…and NOT a stranger's presence", uid: 28,
    sql: "select count(*)::int n from user_presence where user_id=217", expect: (n) => n === 0 },
  { label: "verse_chat_presence is refused to everyone but service_role", uid: 217,
    sql: "select count(*)::int n from verse_chat_presence", expect: (n) => n === 0 },
  { label: "privacy_settings is refused at the column", uid: 217,
    sql: "select count(privacy_settings)::int n from user_profiles", expectError: "42501" },
  { label: "…while the profile itself still loads", uid: 217,
    sql: "select count(*)::int n from user_profiles",
    live: "select count(*)::int n from user_profiles" },
  { label: "verse_chat_rooms no longer recurses, and refuses an outsider", uid: 217,
    sql: "select count(*)::int n from verse_chat_rooms where id=37", expect: (n) => n === 0 },
  { label: "…and ADMITS the room's active member (L20 fixed, not merely silenced)", uid: 28,
    sql: "select count(*)::int n from verse_chat_rooms where id=37", expect: (n) => n === 1 },
  { label: "verse_chat_room_members no longer recurses", uid: 28,
    sql: "select count(*)::int n from verse_chat_room_members",
    live: "select count(*)::int n from verse_chat_room_members where user_id=28 or owns_verse_of_chat_room(room_id, 28)" },
];

let ok = true;
function check(label, pass, detail = "") {
  if (!pass) ok = false;
  console.log(`${pass ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function witness(client) {
  const out = {};
  for (const t of WITNESS) out[t] = (await client.query(`select count(*)::int n from public."${t}"`)).rows[0].n;
  return out;
}

async function attemptAs(client, uid, sql) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE authenticated");
    await client.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ role: "authenticated", app_user_id: String(uid) })]);
    const r = await client.query(sql);
    return { n: r.rows[0].n };
  } catch (e) {
    return { code: e.code, message: String(e.message).slice(0, 90) };
  } finally {
    await client.query("ROLLBACK");
  }
}

async function runProofs(client) {
  console.log("\n── the proof is an ATTEMPT as `authenticated`, never a catalog read ──");
  for (const p of PROOFS) {
    const r = await attemptAs(client, p.uid, p.sql);
    if (p.expectError) { check(p.label, r.code === p.expectError, r.code ? `${r.code}` : `returned ${r.n}`); continue; }
    // Measure the truth as `postgres` FIRST, then compare the attempt to it.
    const want = p.live ? (await client.query(p.live)).rows[0].n : null;
    const pass = r.code === undefined && (p.live ? r.n === want : p.expect(r.n));
    check(p.label, pass, r.code ? `ERR ${r.code} ${r.message}` : (p.live ? `${r.n} of ${want} live` : `${r.n}`));
  }
}

const mode = process.argv[2] || "preflight";
const client = new Client({ connectionString: envValue("DATABASE_URL"), ssl: { rejectUnauthorized: false } });
await client.connect();
const body = readFileSync(ARTIFACT, "utf8");
console.log(`artifact  ${ARTIFACT.split("/").pop()}`);
console.log(`sha256    ${createHash("sha256").update(body).digest("hex")}\n`);

if (mode === "preflight") {
  console.log("witness counts BEFORE:", JSON.stringify(await witness(client)));
  console.log("\nThis run changes nothing. `apply` is the next step.");
} else if (mode === "apply") {
  const before = await witness(client);
  console.log("witness BEFORE:", JSON.stringify(before));
  await client.query(body);
  const after = await witness(client);
  console.log("witness AFTER :", JSON.stringify(after));
  for (const t of WITNESS) check(`witness ${t} unchanged`, before[t] === after[t], `${before[t]} → ${after[t]}`);
  await runProofs(client);
} else if (mode === "verify") {
  console.log("witness:", JSON.stringify(await witness(client)));
  // Catalog corroboration — printed, never relied on alone.
  // ONE `USING (true)` SURVIVES ON PURPOSE, and the exception is named here
  // rather than the check being loosened to hide it. `user_profiles` rows ARE
  // public by the product's own stored preference — `banner_visibility` and
  // `background_visibility` read 'public' for 40 of 40 profiles, and pfp/banner/
  // bio/background render on every profile page. The leak was never the row; it
  // was `privacy_settings`, one column, which RLS cannot filter. So the row
  // policy stays permissive and the column is revoked — and the two assertions
  // below are what make that safe, which is why they sit right next to it.
  const ALLOWED_TRUE = new Map([["user_profiles.authenticated_select",
    "rows are public by design; privacy_settings is closed at the column instead"]]);
  const open = (await client.query(
    `select tablename, policyname from pg_policies
      where schemaname='public' and cmd='SELECT' and coalesce(qual,'') = 'true'
        and roles::text like '%authenticated%' order by 1`)).rows;
  const unexpected = open.filter((r) => !ALLOWED_TRUE.has(`${r.tablename}.${r.policyname}`));
  check("no UNEXPECTED SELECT policy is still `USING (true)` for authenticated",
    unexpected.length === 0, unexpected.map((r) => `${r.tablename}.${r.policyname}`).join(", ") || "none");
  for (const r of open) {
    const key = `${r.tablename}.${r.policyname}`;
    if (ALLOWED_TRUE.has(key)) console.log(`  · ${key} is USING (true) BY DESIGN — ${ALLOWED_TRUE.get(key)}`);
  }
  const colgrant = (await client.query(
    `select has_column_privilege('authenticated','public.user_profiles','privacy_settings','SELECT') p,
            has_column_privilege('authenticated','public.user_profiles','bio','SELECT') b`)).rows[0];
  check("authenticated holds NO column privilege on privacy_settings", colgrant.p === false);
  check("authenticated still holds the display columns", colgrant.b === true);
  await runProofs(client);
}

await client.end();
console.log(ok ? "\nALL CHECKS PASSED" : "\nFAILURES ABOVE");
process.exit(ok ? 0 : 1);
