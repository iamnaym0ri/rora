// =====================================================================
// Variant Layer — Phase 2 — Config Core EPHEMERAL-POSTGRES proof
// =====================================================================
//
// Proves the Phase 2 SQL against a REAL, ephemeral, NON-PRODUCTION PostgreSQL
// (embedded-postgres 18.4 — no docker/sudo). Production is NEVER touched.
// Covers brief §15 matrix A–K: migration/schema, mutation atomicity, CAS +
// concurrency, idempotency, hashes (Node↔DB cross-runtime), append-only,
// rollback, DB security (grants/RLS/no-leak/no-injection), DB rate backstop,
// init + isolation, and PINNED_LEGACY / PREDEFINED isolation.
//
// Requires the dev-dependency `embedded-postgres` (downloads a real postgres
// binary on first run). Run:  node backend-logic/tests/variantLayerConfigCorePgProof.mjs
//
// Route-level owner-only authorization (§15 H41–45), the Node rate-limit error
// (§15 I51), and the route-registry CI check (§15 J52–54) are proven in the
// sibling OFFLINE contract (variantLayerConfigCoreOfflineContract.mjs) because
// they are Node-boundary concerns; this file proves the database layer.

import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { canonicalize, configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeIdempotencyFingerprint } from "../verseArch/configCore/configCoreFingerprint.js";
import { readFileSync } from "node:fs";

const CORRECTIVE_SQL = readFileSync(
  new URL("../scripts/sql/2026-07-13_variant_layer_config_core_helper_privileges.sql", import.meta.url),
  "utf8"
);

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond) { if (cond) pass++; else { fail++; failures.push(name); } }
async function expectErr(name, promise, code) {
  try { await promise; ok(name, false); }
  catch (e) { ok(name + ` (${code})`, e.code === code); if (e.code !== code) failures.push(`${name}: got ${e.code} want ${code}`); }
}

const MUT_SQL = `SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10::jsonb,$11,$12,$13,$14,$15::jsonb)`;
const INIT_SQL = `SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7,$8,$9::jsonb)`;
const RB_SQL = `SELECT * FROM apply_verse_config_rollback($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10::jsonb)`;
const FUNCTION_PRIV_SQL = `
WITH fn AS (
  SELECT p.oid, p.proacl, p.proowner
    FROM pg_proc p
   WHERE p.oid = to_regprocedure($1)
)
SELECT EXISTS (SELECT 1 FROM fn) AS exists,
       COALESCE((
         SELECT bool_or(a.privilege_type = 'EXECUTE')
           FROM fn, aclexplode(COALESCE(fn.proacl, acldefault('f', fn.proowner))) a
          WHERE a.grantee = 0
       ), false) AS pub,
       CASE WHEN EXISTS (SELECT 1 FROM fn) THEN has_function_privilege('anon', (SELECT oid FROM fn), 'EXECUTE') ELSE false END AS anon,
       CASE WHEN EXISTS (SELECT 1 FROM fn) THEN has_function_privilege('authenticated', (SELECT oid FROM fn), 'EXECUTE') ELSE false END AS authd,
       CASE WHEN EXISTS (SELECT 1 FROM fn) THEN has_function_privilege('service_role', (SELECT oid FROM fn), 'EXECUTE') ELSE false END AS svc
`;

const WRAPPER_FUNCTIONS = [
  ["apply_verse_config_mutation", "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb"],
  ["apply_verse_config_rollback", "bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb"],
  ["apply_verse_config_init", "bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb"],
];
const HELPER_FUNCTIONS = [
  ["variant_config_escape_string", "text"],
  ["variant_config_canonical_json", "jsonb"],
  ["variant_config_hash", "jsonb"],
  ["variant_config_rate_backstop_per_minute", ""],
  ["variant_config_reject_mutation", ""],
];
const CORE_FUNCTION = ["variant_config_apply_core", "bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb"];

function baseConfig(over = {}) {
  return {
    schemaVersion: 1,
    identity: { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "1", recipeContractVersion: "1" },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "channel_hub.canonical", version: "1" },
    ...over,
  };
}

async function callInit(client, { verseId, actorType = "system", actorId = 7, config, idempotencyKey = null, events = [{ eventType: "config.initialized", privacyClass: "internal", payload: {} }] }) {
  const h = configHash(config);
  const fp = computeIdempotencyFingerprint({ verseId, actorType, actorId, mutationClass: "migration", patch: config, afterConfigHash: h, touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events });
  const r = await client.query(INIT_SQL, [verseId, actorType, actorId, JSON.stringify(config), h, JSON.stringify({ note: "init" }), idempotencyKey, fp, JSON.stringify(events)]);
  return r.rows[0];
}

async function callMutation(client, { verseId, expectedRevision, actorType = "owner", actorId = 7, mutationClass = "instant", patch, afterConfig, touchedPaths, sideEffectClass = "none", idempotencyKey = null, rollbackOf = null, events = [{ eventType: "config.applied", privacyClass: "internal", payload: {} }], fingerprintOverride }) {
  const h = configHash(afterConfig);
  const fp = fingerprintOverride || computeIdempotencyFingerprint({ verseId, actorType, actorId, mutationClass, patch, afterConfigHash: h, touchedPaths, sideEffectClass, rollbackOf, events });
  const r = await client.query(MUT_SQL, [verseId, expectedRevision, actorType, actorId, mutationClass, JSON.stringify(patch), JSON.stringify(afterConfig), h, touchedPaths, JSON.stringify({}), sideEffectClass, idempotencyKey, fp, rollbackOf, JSON.stringify(events)]);
  return r.rows[0];
}

async function callRollback(client, { verseId, expectedRevision, actorType = "owner", actorId = 7, targetRevision, sideEffectClass = "none", idempotencyKey = null, events = [{ eventType: "config.rolled_back", privacyClass: "internal", payload: {} }] }) {
  const fp = computeIdempotencyFingerprint({ verseId, actorType, actorId, mutationClass: "transactional", patch: { rollbackTo: targetRevision }, afterConfigHash: `rollback:${targetRevision}`, touchedPaths: [""], sideEffectClass, rollbackOf: targetRevision, events });
  const r = await client.query(RB_SQL, [verseId, expectedRevision, actorType, actorId, targetRevision, sideEffectClass, idempotencyKey, JSON.stringify({}), fp, JSON.stringify(events)]);
  return r.rows[0];
}

const count = async (h, sql, params) => Number((await h.admin.query(sql, params)).rows[0].n);
async function functionPriv(client, name, sig) {
  return (await client.query(FUNCTION_PRIV_SQL, [`public.${name}(${sig})`])).rows[0];
}
async function assertFunctionPrivileges(client, label, name, sig, expected) {
  const p = await functionPriv(client, name, sig);
  ok(`${label}: function exists`, p.exists === true);
  ok(`${label}: PUBLIC EXECUTE ${expected.pub}`, p.pub === expected.pub);
  ok(`${label}: anon EXECUTE ${expected.anon}`, p.anon === expected.anon);
  ok(`${label}: authenticated EXECUTE ${expected.authd}`, p.authd === expected.authd);
  ok(`${label}: service_role EXECUTE ${expected.svc}`, p.svc === expected.svc);
}

const H = await startConfigCorePg();
try {
  const db = H.admin;

  // ── A. Migration & schema ─────────────────────────────────────────
  const tbls = (await db.query(`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename = ANY($1)`, [["verse_configs", "verse_config_revisions", "verse_events", "event_consumer_cursors"]])).rows.map(r => r.tablename).sort();
  ok("A2 all four tables exist", tbls.length === 4);
  const trigs = (await db.query(`SELECT tgname FROM pg_trigger WHERE tgname IN ('verse_config_revisions_append_only','verse_events_append_only')`)).rows.length;
  ok("A2 append-only triggers exist", trigs === 2);
  const idemIdx = (await db.query(`SELECT indexname FROM pg_indexes WHERE indexname='verse_config_revisions_idem_uidx'`)).rows.length;
  ok("A2 idempotency partial unique index exists", idemIdx === 1);
  const rls = (await db.query(`SELECT relname FROM pg_class WHERE relrowsecurity=true AND relname = ANY($1)`, [["verse_configs", "verse_config_revisions", "verse_events", "event_consumer_cursors"]])).rows.length;
  ok("A2 RLS enabled on all four tables", rls === 4);
  ok("A5 no config rows auto-populated", await count(H, "SELECT count(*)::int n FROM verse_configs") === 0);
  ok("A4 verses table not populated by migration", await count(H, "SELECT count(*)::int n FROM verses") === 0);
  await db.query(CORRECTIVE_SQL);
  ok("A6 corrective helper-privilege migration applies after corrected base", true);
  await db.query(CORRECTIVE_SQL);
  ok("A7 corrective helper-privilege migration is repeat-idempotent", true);

  // ── K/init happy path (also A: reproducible clean apply) ──────────
  const V = 900100;
  await H.seedVerse({ verseId: V, ownerUserId: 7 });
  const cfg1 = baseConfig();
  const init = await callInit(db, { verseId: V, config: cfg1 });
  ok("K55 init returns revision 1 atomically", Number(init.revision) === 1 && init.replayed === false);
  const cfgRow = (await db.query("SELECT * FROM verse_configs WHERE verse_id=$1", [V])).rows[0];
  ok("init authority canonical", cfgRow.config_authority === "canonical");
  ok("E25 effective_hash NULL after init", cfgRow.effective_hash === null);
  ok("init emitted exactly 1 event", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [V]) === 1);

  // ── B. Mutation atomicity ─────────────────────────────────────────
  const cfg2 = baseConfig({ designProfile: { key: "d", version: "1", instanceTokens: { accent: "#0a0a0a" } } });
  const m2 = await callMutation(db, { verseId: V, expectedRevision: 1, patch: { designProfile: cfg2.designProfile }, afterConfig: cfg2, touchedPaths: ["/designProfile"] });
  ok("B7 mutation -> revision 2", Number(m2.revision) === 2);
  ok("B7 exactly one revision per mutation", await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [V]) === 2);
  ok("B7 mutation emitted one more event", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [V]) === 2);
  ok("E25 effective_hash still NULL after mutation", (await db.query("SELECT effective_hash FROM verse_configs WHERE verse_id=$1", [V])).rows[0].effective_hash === null);

  // B8/9/10: forced failure (bad event privacy_class) after config update + revision insert rolls back EVERYTHING.
  const revBefore = await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [V]);
  const evBefore = await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [V]);
  const cfgRevBefore = (await db.query("SELECT config_revision FROM verse_configs WHERE verse_id=$1", [V])).rows[0].config_revision;
  await expectErr("B8/9/10 forced mid-txn failure", callMutation(db, { verseId: V, expectedRevision: 2, patch: { x: 1 }, afterConfig: baseConfig({ overrides: { x: 1 } }), touchedPaths: ["/overrides"], events: [{ eventType: "config.applied", privacyClass: "BOGUS", payload: {} }] }), "23514");
  ok("B8 config_revision unchanged after rollback", (await db.query("SELECT config_revision FROM verse_configs WHERE verse_id=$1", [V])).rows[0].config_revision === cfgRevBefore);
  ok("B9 no revision persisted after rollback", await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [V]) === revBefore);
  ok("B10 no event persisted after rollback", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [V]) === evBefore);

  // B11: authority violation leaves zero writes (legacy-authority verse).
  const VL = 900101;
  await H.seedVerse({ verseId: VL, ownerUserId: 7 });
  await db.query("INSERT INTO verse_configs(verse_id,schema_version,config,config_revision,config_hash,config_authority) VALUES ($1,1,$2::jsonb,1,$3,'legacy')", [VL, JSON.stringify(cfg1), configHash(cfg1)]);
  await expectErr("B11 authority violation", callMutation(db, { verseId: VL, expectedRevision: 1, patch: { x: 1 }, afterConfig: baseConfig({ overrides: { x: 1 } }), touchedPaths: ["/overrides"] }), "VL002");
  ok("B11 authority violation zero revisions", await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [VL]) === 0);

  // ── C. CAS + concurrency ──────────────────────────────────────────
  await expectErr("C stale revision rejected", callMutation(db, { verseId: V, expectedRevision: 1, patch: { x: 2 }, afterConfig: baseConfig({ overrides: { x: 2 } }), touchedPaths: ["/overrides"], idempotencyKey: "stale-k" }), "VL001");
  // C12: two concurrent mutations, same expected revision -> exactly one wins.
  const cA = await H.newClient(), cB = await H.newClient();
  const curRev = Number((await db.query("SELECT config_revision FROM verse_configs WHERE verse_id=$1", [V])).rows[0].config_revision);
  const results = await Promise.allSettled([
    callMutation(cA, { verseId: V, expectedRevision: curRev, patch: { c: 1 }, afterConfig: baseConfig({ overrides: { c: 1 } }), touchedPaths: ["/overrides"], idempotencyKey: "concA" }),
    callMutation(cB, { verseId: V, expectedRevision: curRev, patch: { c: 2 }, afterConfig: baseConfig({ overrides: { c: 2 } }), touchedPaths: ["/overrides"], idempotencyKey: "concB" }),
  ]);
  const fulfilled = results.filter(r => r.status === "fulfilled");
  const staled = results.filter(r => r.status === "rejected" && r.reason.code === "VL001");
  ok("C12 one wins, one stale (no lost update)", fulfilled.length === 1 && staled.length === 1);
  ok("C12 revision advanced by exactly one", Number((await db.query("SELECT config_revision FROM verse_configs WHERE verse_id=$1", [V])).rows[0].config_revision) === curRev + 1);
  // C13/C14: monotonic + parent_revision correct.
  const revs = (await db.query("SELECT revision, parent_revision FROM verse_config_revisions WHERE verse_id=$1 ORDER BY revision", [V])).rows;
  ok("C13 revisions monotonic 1..n", revs.every((r, i) => Number(r.revision) === i + 1));
  ok("C14 parent_revision correct", revs.slice(1).every((r) => Number(r.parent_revision) === Number(r.revision) - 1) && revs[0].parent_revision === null);
  await cA.end(); await cB.end();

  // ── D. Idempotency ────────────────────────────────────────────────
  const VI = 900102;
  await H.seedVerse({ verseId: VI, ownerUserId: 7 });
  await callInit(db, { verseId: VI, config: cfg1 });
  const dCfg = baseConfig({ overrides: { d: 1 } });
  const first = await callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 1 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" });
  const evAfterFirst = await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [VI]);
  const replay = await callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 1 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" });
  ok("D15 identical retry returns original revision replayed=true", Number(replay.revision) === Number(first.revision) && replay.replayed === true);
  ok("D16 identical retry emits no additional event", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [VI]) === evAfterFirst);
  // D17: retry with the ORIGINAL (now stale) expected revision still replays (verse advanced).
  await callMutation(db, { verseId: VI, expectedRevision: 2, patch: { e: 1 }, afterConfig: baseConfig({ overrides: { d: 1, e: 1 } }), touchedPaths: ["/overrides"], idempotencyKey: "idem-adv" });
  const replayStale = await callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 1 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" });
  ok("D17 replay with stale expected revision still replays", Number(replayStale.revision) === Number(first.revision) && replayStale.replayed === true);
  // D18/19/20: same key, changed patch / after_config / actor -> conflict.
  await expectErr("D18 same key changed patch -> conflict", callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 2 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" }), "VL003");
  await expectErr("D19 same key changed after_config -> conflict", callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 1 }, afterConfig: baseConfig({ overrides: { d: 99 } }), touchedPaths: ["/overrides"], idempotencyKey: "idem-D" }), "VL003");
  await expectErr("D20 same key changed actor -> conflict", callMutation(db, { verseId: VI, expectedRevision: 1, actorId: 8, patch: { d: 1 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" }), "VL003");
  // D21: concurrent duplicate requests create only one revision.
  const VD = 900103;
  await H.seedVerse({ verseId: VD, ownerUserId: 7 });
  await callInit(db, { verseId: VD, config: cfg1 });
  const c1 = await H.newClient(), c2 = await H.newClient();
  const dupCfg = baseConfig({ overrides: { z: 1 } });
  const dup = await Promise.allSettled([
    callMutation(c1, { verseId: VD, expectedRevision: 1, patch: { z: 1 }, afterConfig: dupCfg, touchedPaths: ["/overrides"], idempotencyKey: "dup-1" }),
    callMutation(c2, { verseId: VD, expectedRevision: 1, patch: { z: 1 }, afterConfig: dupCfg, touchedPaths: ["/overrides"], idempotencyKey: "dup-1" }),
  ]);
  await c1.end(); await c2.end();
  const dupRevisions = await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1 AND idempotency_key='dup-1'", [VD]);
  ok("D21 concurrent duplicates create exactly one revision", dupRevisions === 1);

  // ── E. Hashes (Node ↔ DB cross-runtime) ──────────────────────────
  const hashFixtures = [
    { a: 1, b: { z: [3, 2, 1], y: "héllo 中 😀" } },
    { arr: [true, false, null, 0, -5], s: "tab\tnl\nq\"b\\s" },
    { k: { "a.b": 1, "$x": 2 }, nested: [[1], [2, [3]]] },
    { reordered: { m: 1, a: 2, z: 3 } },
  ];
  for (const [i, fx] of hashFixtures.entries()) {
    const dbCanon = (await db.query("SELECT variant_config_canonical_json($1::jsonb) c", [JSON.stringify(fx)])).rows[0].c;
    const dbHash = (await db.query("SELECT variant_config_hash($1::jsonb) h", [JSON.stringify(fx)])).rows[0].h;
    ok(`E24 canonical string Node==DB #${i}`, canonicalize(fx) === dbCanon);
    ok(`E24 hash Node==DB #${i}`, configHash(fx) === dbHash);
  }
  ok("E22 reordered keys same config_hash", (await db.query("SELECT variant_config_hash($1::jsonb)=variant_config_hash($2::jsonb) eq", [JSON.stringify({ a: 1, b: 2 }), JSON.stringify({ b: 2, a: 1 })])).rows[0].eq === true);
  ok("E23 meaningful change different hash", (await db.query("SELECT variant_config_hash($1::jsonb)<>variant_config_hash($2::jsonb) ne", [JSON.stringify({ a: 1 }), JSON.stringify({ a: 2 })])).rows[0].ne === true);
  // E27: every stored after_config_hash matches its after_config.
  const mismatched = await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE after_config_hash <> variant_config_hash(after_config)");
  ok("E27 stored after_config_hash matches after_config", mismatched === 0);
  // E26: nothing ever set effective_hash.
  ok("E26 no config substitutes config_hash for effective_hash", await count(H, "SELECT count(*)::int n FROM verse_configs WHERE effective_hash IS NOT NULL") === 0);

  // ── F. Append-only ────────────────────────────────────────────────
  await expectErr("F28 UPDATE revisions rejected", db.query("UPDATE verse_config_revisions SET mutation_class='instant' WHERE verse_id=$1", [V]), "VL099");
  await expectErr("F29 DELETE revisions rejected", db.query("DELETE FROM verse_config_revisions WHERE verse_id=$1", [V]), "VL099");
  await expectErr("F30 UPDATE events rejected", db.query("UPDATE verse_events SET event_type='x' WHERE verse_id=$1", [V]), "VL099");
  await expectErr("F31 DELETE events rejected", db.query("DELETE FROM verse_events WHERE verse_id=$1", [V]), "VL099");

  // ── G. Rollback ───────────────────────────────────────────────────
  const VR = 900104;
  await H.seedVerse({ verseId: VR, ownerUserId: 7 });
  await callInit(db, { verseId: VR, config: cfg1 }); // rev1
  const cfgR2 = baseConfig({ overrides: { r: 2 } });
  await callMutation(db, { verseId: VR, expectedRevision: 1, patch: { r: 2 }, afterConfig: cfgR2, touchedPaths: ["/overrides"] }); // rev2
  const rb = await callRollback(db, { verseId: VR, expectedRevision: 2, targetRevision: 1, idempotencyKey: "rb-1" }); // rev3 restores rev1
  ok("G33 rollback is a new forward revision", Number(rb.revision) === 3);
  const rbRow = (await db.query("SELECT rollback_of, after_config_hash, after_config FROM verse_config_revisions WHERE verse_id=$1 AND revision=3", [VR])).rows[0];
  ok("G34 rollback_of correct", Number(rbRow.rollback_of) === 1);
  ok("G33 rollback restored target config (hash)", rbRow.after_config_hash === configHash(cfg1));
  ok("F32 rollback created new revision, history intact", await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [VR]) === 3);
  await expectErr("G35 cross-verse rollback target rejected", callRollback(db, { verseId: VR, expectedRevision: 3, targetRevision: 999, idempotencyKey: "rb-x" }), "VL014");
  await expectErr("G36 missing target rejected", callRollback(db, { verseId: VR, expectedRevision: 3, targetRevision: 12345, idempotencyKey: "rb-m" }), "VL014");
  await expectErr("G37 stale rollback rejected", callRollback(db, { verseId: VR, expectedRevision: 1, targetRevision: 1, idempotencyKey: "rb-s" }), "VL001");
  const rbEvBefore = await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [VR]);
  const rbReplay = await callRollback(db, { verseId: VR, expectedRevision: 2, targetRevision: 1, idempotencyKey: "rb-1" });
  ok("G38 duplicate rollback replays", rbReplay.replayed === true && Number(rbReplay.revision) === 3);
  ok("G38 duplicate rollback no new event", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [VR]) === rbEvBefore);

  // ── H. Database security ──────────────────────────────────────────
  const sec = await H.newClient();
  await H.asRole(sec, "anon", async () => {
    await expectErr("H39 anon cannot execute mutation RPC", sec.query(MUT_SQL, [V, 1, "owner", 7, "instant", "{}", JSON.stringify(cfg1), configHash(cfg1), [""], "{}", "none", null, "fp", null, "[]"]), "42501");
    await expectErr("H46 anon cannot SELECT verse_configs", sec.query("SELECT * FROM verse_configs"), "42501");
    await expectErr("H46 anon cannot INSERT verse_configs", sec.query("INSERT INTO verse_configs(verse_id,schema_version,config,config_revision,config_hash,config_authority) VALUES (1,1,'{}',1,'x','canonical')"), "42501");
    await expectErr("H46 anon cannot INSERT verse_config_revisions", sec.query("INSERT INTO verse_config_revisions(verse_id,revision,actor_type,mutation_class,after_config,after_config_hash,side_effect_class) VALUES (1,1,'owner','instant','{}','x','none')"), "42501");
  });
  await H.asRole(sec, "authenticated", async () => {
    await expectErr("H40 authenticated cannot execute mutation RPC", sec.query(MUT_SQL, [V, 1, "owner", 7, "instant", "{}", JSON.stringify(cfg1), configHash(cfg1), [""], "{}", "none", null, "fp", null, "[]"]), "42501");
    await expectErr("H46 authenticated cannot write verse_events", sec.query("INSERT INTO verse_events(verse_id,event_type,privacy_class) VALUES (1,'x','internal')"), "42501");
  });
  for (const [name, sig] of HELPER_FUNCTIONS) {
    await assertFunctionPrivileges(db, `H46a helper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: false });
  }
  for (const [name, sig] of WRAPPER_FUNCTIONS) {
    await assertFunctionPrivileges(db, `H46a wrapper ${name}`, name, sig, { pub: false, anon: false, authd: false, svc: true });
  }
  await assertFunctionPrivileges(db, `H46a internal ${CORE_FUNCTION[0]}`, CORE_FUNCTION[0], CORE_FUNCTION[1], { pub: false, anon: false, authd: false, svc: false });
  await expectErr("H46b core function not callable by service_role", H.asRole(sec, "service_role", () => sec.query("SELECT * FROM variant_config_apply_core(1,1,'owner',7,'instant','{}','{}','x',ARRAY[''],'{}','none',null,'fp',null,'[]')")), "42501");
  await expectErr("H46b service_role cannot execute hash helper directly", H.asRole(sec, "service_role", () => sec.query("SELECT variant_config_hash('{}'::jsonb)")), "42501");
  // service_role grant model: SELECT allowed (backend reads via service-role
  // client), but every WRITE DML denied so the RPCs are the ONLY writers. This
  // only bites when the harness models Supabase's default per-role grants.
  let svcSelectOk = false;
  await H.asRole(sec, "service_role", async () => {
    await sec.query("SELECT * FROM verse_configs LIMIT 1");
    svcSelectOk = true;
  });
  ok("H46c service_role CAN SELECT verse_configs (reads preserved)", svcSelectOk === true);
  await H.asRole(sec, "service_role", async () => {
    await expectErr("H46d service_role cannot INSERT verse_configs", sec.query("INSERT INTO verse_configs(verse_id,schema_version,config,config_revision,config_hash,config_authority) VALUES (1,1,'{}',1,'x','canonical')"), "42501");
    await expectErr("H46e service_role cannot INSERT verse_config_revisions", sec.query("INSERT INTO verse_config_revisions(verse_id,revision,actor_type,mutation_class,after_config,after_config_hash,side_effect_class) VALUES (1,1,'owner','instant','{}','x','none')"), "42501");
    await expectErr("H46f service_role cannot INSERT verse_events", sec.query("INSERT INTO verse_events(verse_id,event_type,privacy_class) VALUES (1,'x','internal')"), "42501");
    await expectErr("H46g service_role cannot UPDATE verse_configs", sec.query("UPDATE verse_configs SET config_revision=99"), "42501");
  });
  const VWRAP = 900109;
  await H.seedVerse({ verseId: VWRAP, ownerUserId: 7 });
  let wrapperContinuity = false;
  await H.asRole(sec, "service_role", async () => {
    const svcInit = await callInit(sec, { verseId: VWRAP, config: cfg1, idempotencyKey: "svc-init" });
    const svcCfg2 = baseConfig({ overrides: { svc: 1 } });
    const svcMut = await callMutation(sec, { verseId: VWRAP, expectedRevision: 1, patch: { svc: 1 }, afterConfig: svcCfg2, touchedPaths: ["/overrides"], idempotencyKey: "svc-mut" });
    const svcRb = await callRollback(sec, { verseId: VWRAP, expectedRevision: 2, targetRevision: 1, idempotencyKey: "svc-rb" });
    wrapperContinuity = Number(svcInit.revision) === 1 && Number(svcMut.revision) === 2 && Number(svcRb.revision) === 3;
  });
  ok("H46h service_role wrappers still reach internal core/helpers", wrapperContinuity === true);
  await sec.end();
  // H47: event payload cannot inject a different verse id / revision (transaction-owned).
  const VE = 900105;
  await H.seedVerse({ verseId: VE, ownerUserId: 7 });
  await callInit(db, { verseId: VE, config: cfg1 });
  await callMutation(db, { verseId: VE, expectedRevision: 1, patch: { p: 1 }, afterConfig: baseConfig({ overrides: { p: 1 } }), touchedPaths: ["/overrides"], events: [{ eventType: "config.applied", privacyClass: "internal", payload: { verse_id: 999999, config_revision: 777 } }] });
  const injected = (await db.query("SELECT verse_id, config_revision FROM verse_events WHERE verse_id=$1 ORDER BY id DESC LIMIT 1", [VE])).rows[0];
  ok("H47 event verse_id is transaction-owned (not caller payload)", Number(injected.verse_id) === VE && Number(injected.config_revision) === 2);
  // H48: errors do not leak private config.
  let leak = null;
  try { await callMutation(db, { verseId: VE, expectedRevision: 1, patch: { p: 1 }, afterConfig: baseConfig({ overrides: { secretToken: "TOPSECRET" } }), touchedPaths: ["/overrides"], idempotencyKey: "leak-k" }); }
  catch (e) { leak = e.message; }
  ok("H48 error message does not leak config", leak !== null && !/TOPSECRET|secretToken|schemaVersion/.test(leak));

  // ── I. DB rate backstop ───────────────────────────────────────────
  const VB = 900106;
  await H.seedVerse({ verseId: VB, ownerUserId: 7 });
  await callInit(db, { verseId: VB, config: cfg1 });
  await db.query("CREATE OR REPLACE FUNCTION variant_config_rate_backstop_per_minute() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $f$ SELECT 3 $f$");
  // revisions so far for VB in the last minute = 1 (init). backstop=3 -> 2 more allowed, 3rd rejected.
  let rev = 1;
  await callMutation(db, { verseId: VB, expectedRevision: rev++, patch: { i: 1 }, afterConfig: baseConfig({ overrides: { i: 1 } }), touchedPaths: ["/overrides"] });
  await callMutation(db, { verseId: VB, expectedRevision: rev++, patch: { i: 2 }, afterConfig: baseConfig({ overrides: { i: 2 } }), touchedPaths: ["/overrides"] });
  await expectErr("I49 DB backstop rejects excess revisions", callMutation(db, { verseId: VB, expectedRevision: rev, patch: { i: 3 }, afterConfig: baseConfig({ overrides: { i: 3 } }), touchedPaths: ["/overrides"], idempotencyKey: "bp-3" }), "VL009");
  // I50: idempotent replay remains replayable at the limit (existing key from before the cap).
  await db.query("CREATE OR REPLACE FUNCTION variant_config_rate_backstop_per_minute() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $f$ SELECT 1 $f$");
  const preReplay = await callMutation(db, { verseId: VI, expectedRevision: 1, patch: { d: 1 }, afterConfig: dCfg, touchedPaths: ["/overrides"], idempotencyKey: "idem-D" });
  ok("I50 idempotent replay still replayable at limit", preReplay.replayed === true);
  await db.query("CREATE OR REPLACE FUNCTION variant_config_rate_backstop_per_minute() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $f$ SELECT 60 $f$");

  // ── K. Init + isolation ───────────────────────────────────────────
  // K56: init failure leaves zero rows.
  const VF = 900107;
  await H.seedVerse({ verseId: VF, ownerUserId: 7 });
  await expectErr("K56 init failure (bad event) rejected", callInit(db, { verseId: VF, config: cfg1, events: [{ eventType: "config.initialized", privacyClass: "NOPE", payload: {} }] }), "23514");
  ok("K56 init failure leaves zero config rows", await count(H, "SELECT count(*)::int n FROM verse_configs WHERE verse_id=$1", [VF]) === 0);
  ok("K56 init failure leaves zero revisions", await count(H, "SELECT count(*)::int n FROM verse_config_revisions WHERE verse_id=$1", [VF]) === 0);
  ok("K56 init failure leaves zero events", await count(H, "SELECT count(*)::int n FROM verse_events WHERE verse_id=$1", [VF]) === 0);
  // K57: duplicate init -> already_initialized (different key) or replay (same key).
  await callInit(db, { verseId: VF, config: cfg1, idempotencyKey: "init-F" });
  const initReplayF = await callInit(db, { verseId: VF, config: cfg1, idempotencyKey: "init-F" });
  ok("K57 duplicate init same key replays", initReplayF.replayed === true && Number(initReplayF.revision) === 1);
  await expectErr("K57 duplicate init new key -> already_initialized", callInit(db, { verseId: VF, config: cfg1, idempotencyKey: "init-F2" }), "VL011");
  // K59: missing recipe identity rejected.
  const VN = 900108;
  await H.seedVerse({ verseId: VN, ownerUserId: 7 });
  await expectErr("K59 missing recipe identity rejected", callInit(db, { verseId: VN, config: { schemaVersion: 1, identity: {} } }), "VL013");

  // ── §14 PINNED_LEGACY + PREDEFINED isolation ──────────────────────
  // PINNED_LEGACY analogue: an owned verse with NO config row (never canonicalized).
  const VPIN = 900200;
  await H.seedVerse({ verseId: VPIN, ownerUserId: 7 });
  ok("PINNED has no canonical config row", await count(H, "SELECT count(*)::int n FROM verse_configs WHERE verse_id=$1", [VPIN]) === 0);
  await expectErr("PINNED cannot be mutated (no canonical config)", callMutation(db, { verseId: VPIN, expectedRevision: 1, patch: { x: 1 }, afterConfig: baseConfig({ overrides: { x: 1 } }), touchedPaths: ["/overrides"] }), "VL010");
  // PREDEFINED isolation: init + mutation rejected; no config row.
  const VPRE = 900201;
  await H.seedVerse({ verseId: VPRE, isPredefined: true });
  await expectErr("K58/PREDEFINED init rejected", callInit(db, { verseId: VPRE, config: cfg1 }), "VL012");
  ok("PREDEFINED has no canonical config row", await count(H, "SELECT count(*)::int n FROM verse_configs WHERE verse_id=$1", [VPRE]) === 0);
  // K60: the suite only ever used synthetic verse ids (>=900000).
  ok("K60 no live verse initialized (all synthetic >=900000)", await count(H, "SELECT count(*)::int n FROM verse_configs WHERE verse_id < 900000") === 0);

  console.log(`\nCONFIG CORE PG PROOF: ${pass} passed, ${fail} failed`);
  if (fail) console.log("FAILURES:\n - " + failures.join("\n - "));
} finally {
  await H.stop();
}
process.exit(fail === 0 ? 0 : 1);
