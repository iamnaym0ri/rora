// PLATFORM-SWEEP release 2.2.2 §3.1 prerequisite reads for migrations 26, 27 and D.1, plus the re-check status.
// Part A as rora_audit_ro (catalog: names, booleans, md5s and lengths of function bodies, never their text), one
// REPEATABLE READ READ ONLY transaction, rolled back. Part B: the row counts the audit role cannot make (it counts whole
// tables only), on the privileged connection in a READ ONLY transaction, counts and ids only (the proposal's "or by the
// database owner in a READ ONLY transaction"). Part C: the re-check status as service_role (READ ONLY). Every query
// and its result is recorded in p0/prereq222.json.
import fs from "node:fs";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release222/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const SQLD = "/home/iamnaym0ri/rora-ps-release222/src/backend-logic/scripts/sql";
const md5 = (s) => crypto.createHash("md5").update(s, "utf8").digest("hex");
// The body (between its dollar quotes) of one function as a repo file defines it.
function repoBody(file, name) {
  const t = fs.readFileSync(`${SQLD}/${file}`, "utf8").replace(/\r/g, "");
  const re = new RegExp(`CREATE (?:OR REPLACE )?FUNCTION\\s+"?public"?\\."?${name}"?\\s*\\(`, "g");
  const starts = [...t.matchAll(re)].map((m) => m.index);
  if (!starts.length) return { error: "not found" };
  const at = starts.at(-1); // the last definition in the file wins
  const rest = t.slice(at);
  const tag = /AS\s+(\$[A-Za-z_]*\$)/.exec(rest);
  if (!tag) return { error: "no dollar quote" };
  const open = rest.indexOf(tag[1], tag.index) + tag[1].length;
  const close = rest.indexOf(tag[1], open);
  const body = rest.slice(open, close);
  return { definitions: starts.length, md5: md5(body), length: body.length };
}
const BODIES = [
  ["mutate_reader_work_v1", "TRACK_B_2026-10-03_publication_gate_edits.sql"],
  ["post_review_version_v1", "TRACK_B_2026-10-05_reviewed_post_decisions.sql"],
  ["decide_reviewed_post_v1", "MEDIA_SAFETY_2026-10-06_09_human_decisions.sql"],
  ["rora_post_publication_hold_v1", "TRACK_B_2026-09-23_publication_gate.sql"],
];
const res = { at: new Date().toISOString(), queries: [], checks: [] };
async function tx(connectionString, role, fn) {
  const c = new pg.Client({ connectionString, application_name: "rora-release222-p0-prereq", statement_timeout: 30000 });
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
const fnCount = (names) => [`SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = ANY($1)`, [names]];
const trig = (names) => [`SELECT coalesce(array_agg(c.relname || '.' || t.tgname ORDER BY 1), '{}') AS t FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE NOT t.tgisinternal AND t.tgname = ANY($1)`, [names]];
const cols = (table, names) => [`SELECT coalesce(array_agg(attname::text || ':' || format_type(atttypid, atttypmod) ORDER BY attname), '{}') AS c FROM pg_attribute WHERE attrelid = to_regclass($1) AND NOT attisdropped AND attname = ANY($2)`, [table, names]];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

await tx(auditUrl, null, async (q, who) => {
  if (who !== "rora_audit_ro") throw Error("not the audit role");
  res.audit = who;
  // 26
  await q("26", "composer_stage_consumers absent", "SELECT to_regclass('public.composer_stage_consumers') IS NULL AS a", [], (r) => r[0].a);
  await q("26", "composer_stage_single_parent_v1 absent", ...fnCount(["composer_stage_single_parent_v1"]), (r) => r[0].n === 0);
  await q("26", "no trigger composer_stage_single_parent on rora_posts or verse_chat_messages", ...trig(["composer_stage_single_parent"]), (r) => r[0].t.length === 0);
  await q("26", "media_upload_stages present with id uuid, intended_use, status, bucket, object_key", ...cols("public.media_upload_stages", ["id", "intended_use", "status", "bucket", "object_key"]),
    (r) => same(r[0].c, ["bucket:text", "id:uuid", "intended_use:text", "object_key:text", "status:text"]));
  await q("26", "finalize_media_upload_reference_v1 present", ...fnCount(["finalize_media_upload_reference_v1"]), (r) => r[0].n >= 1);
  await q("26", "media_upload_finalize triggers on rora_posts and verse_chat_messages", ...trig(["media_upload_finalize"]),
    (r) => r[0].t.includes("rora_posts.media_upload_finalize") && r[0].t.includes("verse_chat_messages.media_upload_finalize"));
  await q("26", "the functions 26 calls are present: protected_representation_only_v1, media_reference_row_v1, media_reference_keys_v1",
    "SELECT array_agg(DISTINCT proname::text ORDER BY proname::text) n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND proname IN ('protected_representation_only_v1','media_reference_row_v1','media_reference_keys_v1')", [],
    (r) => same(r[0].n, ["media_reference_keys_v1", "media_reference_row_v1", "protected_representation_only_v1"]));
  // 27
  await q("27", "the six functions absent", ...fnCount(["reader_work_file_stage_consume_v1", "reader_work_file_parent_v1", "reader_work_file_settle_v1", "reader_work_file_verdict_v1", "reader_work_file_waiting_v1", "reader_work_file_release_guard_v1"]), (r) => r[0].n === 0);
  await q("27", "triggers rora_posts_reader_work_files, reader_work_file_verdict, reader_work_file_release_guard, reader_work_file_stage_closed absent",
    ...trig(["rora_posts_reader_work_files", "reader_work_file_verdict", "reader_work_file_release_guard", "reader_work_file_stage_closed"]), (r) => r[0].t.length === 0);
  await q("27", "reader_work_file_stage_closed_v1 absent", ...fnCount(["reader_work_file_stage_closed_v1"]), (r) => r[0].n === 0);
  await q("27", "rora_posts_publication_hold present on rora_posts", ...trig(["rora_posts_publication_hold"]), (r) => same(r[0].t, ["rora_posts.rora_posts_publication_hold"]));
  await q("27", "account_is_hidden present (the re-apply branch calls it)", ...fnCount(["account_is_hidden"]), (r) => r[0].n >= 1);
  await q("27", "rora_posts columns 27 reads: id, metadata, verse_id, user_id, visibility", ...cols("public.rora_posts", ["id", "metadata", "verse_id", "user_id", "visibility"]), (r) => r[0].c.length === 5);
  await q("27", "verse_resources columns 27 reads: id, verse_id, created_by_user_id, status, moderation_status, metadata, visibility, updated_at",
    ...cols("public.verse_resources", ["id", "verse_id", "created_by_user_id", "status", "moderation_status", "metadata", "visibility", "updated_at"]), (r) => r[0].c.length === 8);
  await q("27", "media_admissions columns the guard reads: subject_type, subject_id, state, admitted_at, updated_at",
    ...cols("public.media_admissions", ["subject_type", "subject_id", "state", "admitted_at", "updated_at"]), (r) => r[0].c.length === 5);
  await q("27", "moderation_subject_state columns the guard and the parent rule read: id, subject_type, subject_id, visibility_state, decision_state, actioned_by, reason_codes, metadata, updated_at",
    ...cols("public.moderation_subject_state", ["id", "subject_type", "subject_id", "visibility_state", "decision_state", "actioned_by", "reason_codes", "metadata", "updated_at"]), (r) => r[0].c.length === 9);
  await q("27", "moderation_events columns the parent rule writes", ...cols("public.moderation_events", ["subject_type", "subject_id", "event_type", "actor_type", "actor_id", "previous_state", "new_state", "reason_codes", "created_at"]), (r) => r[0].c.length === 9);
  // live bodies = the definitions the review and the pgproof used
  for (const [name, file] of BODIES) {
    const want = repoBody(file, name);
    await q("27", `${name}: live body (prosrc) = ${file} (md5 ${want.md5?.slice(0, 12)}…, ${want.length} chars)`,
      "SELECT count(*)::int n, min(md5(prosrc)) m, min(length(prosrc)) l FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = $1", [name],
      (r) => !want.error && r[0].n === 1 && r[0].m === want.md5 && r[0].l === want.length);
  }
});

await tx(privUrl, null, async (q, who) => {
  res.privileged = who;
  await q("26", "composer stages before 2.2.2 (intended_use starts verse_post-/main_post-/verse_room-media-v1:) = 0",
    "SELECT count(*)::int n FROM public.media_upload_stages WHERE intended_use ~ '^(verse_post|main_post|verse_room)-media-v1:'", [], (r) => r[0].n === 0);
  await q("27", "verse_resources with authority reader.work_file = 0", `SELECT count(*)::int n FROM public.verse_resources WHERE metadata @> '{"authority": "reader.work_file"}'::jsonb`, [], (r) => r[0].n === 0);
  await q("27", "fenced stages (negative verse_id) = 0", "SELECT count(*)::int n FROM public.verse_resources WHERE verse_id < 0", [], (r) => r[0].n === 0);
  await q("D.1", "Reader Verses (active reader recipe) owned by account 50 (ids only)",
    "SELECT coalesce(array_agg(v.id ORDER BY v.id), '{}') ids FROM public.verses v JOIN public.verse_recipe_instances i ON i.verse_id = v.id AND i.status = 'active' AND i.recipe_key = 'reader' WHERE v.owner_user_id = 50", [], () => true);
  await q("S7", "Look Into threads of account 50 (count only; none is created)",
    "SELECT to_regclass('public.look_into_threads') IS NOT NULL AS has_table", [], () => true);
});

await tx(privUrl, "service_role", async (q, who) => {
  await q("recheck", "media_recheck_status_v1() (recorded only)", "SELECT public.media_recheck_status_v1() v", [], () => true);
  await q("recheck", "withholds / events (recorded only)", "SELECT (SELECT public.media_object_withholds_v1()) w", [], () => true);
});

res.pass = res.checks.filter((c) => c.part !== "recheck" && c.part !== "D.1" && c.part !== "S7").every((c) => c.pass);
fs.writeFileSync("/home/iamnaym0ri/rora-ps-release222/p0/prereq222.json", JSON.stringify(res, null, 1) + "\n");
console.log(JSON.stringify({ at: res.at, audit: res.audit, privileged: res.privileged, pass: res.pass }));
for (const c of res.checks) console.log(c.pass ? "PASS" : "FAIL", `[${c.part}]`, c.label);
for (const x of res.queries.filter((x) => ["D.1", "S7", "recheck"].includes(x.part))) console.log(x.part, JSON.stringify(x.rows ?? x.error).slice(0, 400));
