// PLATFORM-SWEEP release 2.2.3 §3.1 prerequisite reads for migrations 28 and 29 (the 2.2.2 p0-prereq222.mjs pattern).
// Part A as rora_audit_ro (catalog: names, booleans, md5s, occurrence counts; never a definition's text), one REPEATABLE
// READ READ ONLY transaction, rolled back. Part B: the row counts the audit role cannot make (it counts whole tables
// only), as the database owner in a READ ONLY transaction, counts and ids only (proposal §3.1: "one privileged read-only
// count"). Part C: the re-check status as service_role, recorded only. Every query and result -> p0/prereq223.json.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release223/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const res = { at: new Date().toISOString(), queries: [], checks: [] };
async function tx(connectionString, role, fn) {
  const c = new pg.Client({ connectionString, application_name: "rora-release223-p0-prereq", statement_timeout: 30000 });
  await c.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    if ((await c.query("SHOW transaction_read_only")).rows[0].transaction_read_only !== "on") throw Error("not read-only");
    if (role) await c.query(`SET LOCAL ROLE ${role}`);
    const who = (await c.query("SELECT current_user u")).rows[0].u;
    const q = async (part, label, sql, params, pred) => {
      await c.query("SAVEPOINT q"); let rows, err;
      try { rows = (await c.query(sql, params)).rows; await c.query("RELEASE SAVEPOINT q"); } catch (e) { err = { code: e.code, message: String(e.message).slice(0, 160) }; await c.query("ROLLBACK TO SAVEPOINT q"); }
      const pass = !err && (pred ? pred(rows) : true);
      res.queries.push({ part, as: who, label, sql, params, rows: rows ?? null, error: err ?? null, pass });
      res.checks.push({ part, label, pass });
      return rows;
    };
    return await fn(q, who);
  } finally { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
}
const auditUrl = dotenv.parse(fs.readFileSync(`${process.env.HOME}/.config/rora-sweep/audit-db.env`)).AUDIT_DATABASE_URL;
const privUrl = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env")).DATABASE_URL;
const V4 = "'public.authorize_owned_media_v4(uuid,bigint)'::regprocedure";
const ANCHORS = [
  "LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=a.verse_id",
  "JOIN verse_memberships m ON m.subaccount_id=a.id AND m.user_id=a.user_id AND m.verse_id=a.verse_id AND m.status='active'",
  "AND a.user_id=p_viewer AND a.verse_id=r.verse_id AND a.deactivated_at IS NULL"];
const occ = (needle) => `(length(pg_get_functiondef(${V4})) - length(replace(pg_get_functiondef(${V4}), '${needle.replace(/'/g, "''")}', ''))) / ${needle.length}`;
const execGrantees = (sig) => `SELECT coalesce(array_agg(DISTINCT coalesce(g.rolname::text,'PUBLIC') ORDER BY coalesce(g.rolname::text,'PUBLIC')) FILTER (WHERE a.privilege_type='EXECUTE'), '{}'::text[]) AS r FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles g ON g.oid = a.grantee WHERE p.oid = to_regprocedure('${sig}')`;
const fnCount = (name) => [`SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = $1`, [name]];
const OPERATIONAL = "('screening_unavailable','required_capability_unavailable','coverage_incomplete','unsupported_media_class','external_media_unverified')";

await tx(auditUrl, null, async (q, who) => {
  if (who !== "rora_audit_ro") throw Error("not the audit role");
  res.audit = who;
  // 28
  await q("28", "md5(pg_get_functiondef(authorize_owned_media_v4(uuid,bigint))) = 1592aaed67aacbe012d5030725b3fbe1", `SELECT md5(pg_get_functiondef(${V4})) m`, [], (r) => r[0].m === "1592aaed67aacbe012d5030725b3fbe1");
  await q("28", "the 28 marker '/* PS-SWEEP 28 732 */' is absent", `SELECT position('/* PS-SWEEP 28 732 */' IN pg_get_functiondef(${V4})) p`, [], (r) => r[0].p === 0);
  for (const [i, a] of ANCHORS.entries()) await q("28", `anchor ${i + 1} occurs exactly once (the file's own guard)`, `SELECT ${occ(a)} AS n`, [], (r) => Number(r[0].n) === 1);
  await q("28", "media_resolve_verse_v1 present", ...fnCount("media_resolve_verse_v1"), (r) => r[0].n >= 1);
  await q("28", "authorize_owned_media calls v4 (and not v2/v3)",
    "SELECT bool_and(position('authorize_owned_media_v4(' IN prosrc) > 0) v4, bool_or(position('authorize_owned_media_v2(' IN prosrc) > 0 OR position('authorize_owned_media_v3(' IN prosrc) > 0) older, count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'authorize_owned_media'", [],
    (r) => r[0].n >= 1 && r[0].v4 === true && r[0].older === false);
  await q("28", "v4 now: owner, SECURITY DEFINER, proconfig (recorded; 28 keeps them)", `SELECT pg_get_userbyid(proowner) owner, prosecdef d, proconfig c FROM pg_proc WHERE oid = ${V4}`, [], (r) => r[0].d === true);
  await q("28", "v4 EXECUTE now (recorded)", execGrantees("public.authorize_owned_media_v4(uuid,bigint)"), [], () => true);
  // 29
  await q("29", "md5(pg_get_constraintdef(verse_resources_content_chk)) = e3cc54e42e29517b4b218b103459d1bf",
    "SELECT md5(pg_get_constraintdef(oid)) m, convalidated v FROM pg_constraint WHERE conrelid = 'public.verse_resources'::regclass AND conname = 'verse_resources_content_chk'", [],
    (r) => r.length === 1 && r[0].m === "e3cc54e42e29517b4b218b103459d1bf" && r[0].v === true);
  await q("29", "the constraint does not yet exempt deleted rows", "SELECT position('''deleted''::text' IN pg_get_constraintdef(oid)) p FROM pg_constraint WHERE conrelid = 'public.verse_resources'::regclass AND conname = 'verse_resources_content_chk'", [], (r) => r[0].p === 0);
  await q("29", "trigger settle_deleted_resource_admission absent", "SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'settle_deleted_resource_admission'", [], (r) => r[0].n === 0);
  await q("29", "function settle_deleted_resource_admission_v1 absent", ...fnCount("settle_deleted_resource_admission_v1"), (r) => r[0].n === 0);
  await q("29", "media_safety_admission_restricted_v1 present (the settle calls it)", ...fnCount("media_safety_admission_restricted_v1"), (r) => r[0].n >= 1);
  await q("29", "media_removal_steps present", "SELECT to_regclass('public.media_removal_steps') IS NOT NULL p", [], (r) => r[0].p);
});

await tx(privUrl, null, async (q, who) => {
  res.privileged = who;
  const steps = await q("29", "open media_removal_steps for resources (kind resource, completed_at NULL) = 3",
    "SELECT entity_id, attempts, last_error_code, requested_at FROM public.media_removal_steps WHERE kind = 'resource' AND completed_at IS NULL ORDER BY requested_at", [], (r) => r.length === 3);
  const ids = (steps || []).map((s) => s.entity_id);
  await q("29", "the 3 open steps' resources: status deleted, storage key still present (the scrub never ran)",
    "SELECT id, status, resource_type, (storage_object_key IS NOT NULL) has_key FROM public.verse_resources WHERE id::text = ANY($1) ORDER BY id", [ids], (r) => r.length === 3 && r.every((x) => x.status === "deleted"));
  await q("29", "storage objects present for the 3 open steps' keys = 0 (the bytes are already gone)",
    "SELECT count(*)::int n FROM storage.objects o JOIN public.verse_resources r ON r.storage_bucket = o.bucket_id AND r.storage_object_key = o.name WHERE r.id::text = ANY($1)", [ids], (r) => r[0].n === 0);
  await q("29", "fence states of the 3 open steps' keys (expect removed)",
    "SELECT coalesce(f.state, '(no fence)') state, count(*)::int n FROM public.verse_resources r LEFT JOIN public.media_storage_fences f ON f.bucket = r.storage_bucket AND f.object_key = r.storage_object_key WHERE r.id::text = ANY($1) GROUP BY 1", [ids],
    (r) => r.length === 1 && r[0].state === "removed" && r[0].n === 3);
  await q("29", "operational awaiting_review (or checking) verse_resource admissions on deleted resources, not restricted = 1 (the backfill's expected count)",
    `SELECT ma.id, ma.state, ma.hold_reason FROM public.media_admissions ma JOIN public.verse_resources r ON r.id::text = ma.subject_id
      WHERE ma.subject_type = 'verse_resource' AND r.status = 'deleted'
        AND (ma.state = 'checking' OR (ma.state = 'awaiting_review' AND ma.human_decision IS NULL AND ma.hold_reason IN ${OPERATIONAL}))
        AND NOT coalesce(public.media_safety_admission_restricted_v1(ma.id), true)`, [], (r) => r.length === 1);
  await q("29", "pending media jobs of that admission (recorded)",
    `SELECT count(*)::int n FROM public.moderation_media_jobs j WHERE j.status = 'pending' AND j.admission_id IN (SELECT ma.id FROM public.media_admissions ma JOIN public.verse_resources r ON r.id::text = ma.subject_id
      WHERE ma.subject_type = 'verse_resource' AND r.status = 'deleted' AND ma.state = 'awaiting_review' AND ma.human_decision IS NULL AND ma.hold_reason IN ${OPERATIONAL})`, [], () => true);
});

await tx(privUrl, "service_role", async (q) => {
  await q("recheck", "media_recheck_status_v1() (recorded only)", "SELECT public.media_recheck_status_v1() v", [], () => true);
  await q("recheck", "withholds (recorded only)", "SELECT public.media_object_withholds_v1() w", [], () => true);
});

res.pass = res.checks.filter((c) => c.part !== "recheck").every((c) => c.pass);
fs.writeFileSync("/home/iamnaym0ri/rora-ps-release223/p0/prereq223.json", JSON.stringify(res, null, 1) + "\n");
console.log(JSON.stringify({ at: res.at, audit: res.audit, privileged: res.privileged, pass: res.pass }));
for (const c of res.checks) console.log(c.pass ? "PASS" : "FAIL", `[${c.part}]`, c.label);
for (const x of res.queries.filter((x) => x.part === "29" && /open media_removal_steps|3 open steps' resources|fence states|backfill|pending media jobs/.test(x.label) || x.part === "recheck" || /now/.test(x.label))) console.log("  ", x.part, x.label.slice(0, 60), JSON.stringify(x.rows ?? x.error).slice(0, 420));
