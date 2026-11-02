// PLATFORM-SWEEP release 2.2.3 deploy verification (server-verify-deploy exec server-mvzhspx0-mbyeh, 2 Nov 2026, read-only).
// Migrations 22-29 on the live catalog through ONE READ ONLY transaction as the audit role rora_audit_ro
// (../catalog/ro-client.mjs with RORA_SWEEP_REQUIRE_AUDIT_ROLE=1: the privileged fallback is refused).
// Derived from the 2.2.2 verifier (evidence/release-2-2-2-verify/catalog-verify.mjs on server/platform-sweep): the same
// statement parser and the same 22-27 checks (unchanged), plus the release-proposal-2-2-3 §3.3 catalog checks for 28 and 29
// (the grant verifier tools/verify-mig223.mjs, minus its privileged row reads and SET ROLE reads, which the audit role cannot do).
// The expected objects are parsed from the migration files exported from R2.2.3 758c6998 (22-27 byte-identical to R2.2.2;
// sha256 28 83414ca8, 29 6c0e95a3). Catalog facts only (pg_catalog, pg_get_functiondef/constraintdef md5s, has_*_privilege,
// ACLs), plus whole-table and time-window counts through sweep_audit.row_count / value_counts. No row is read; no value is printed.
// The audit role cannot SET ROLE service_role, so the D-066 runtime reads are the receipt's (b40b21fc §2, §3) plus the
// privilege inquiries and live counts here.
// Run: RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node catalog-verify.mjs <dir with the eight forward files>
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";

const SQL_DIR = process.argv[2];
const SWITCH_AT = "2026-11-01T20:05:47Z"; // receipt d2132d35 §11: set_media_recheck_mode_v1('on', ...)
const APPLIED_26 = "2026-11-02T04:29:00Z"; // receipt c0ec4b4a §3: 26 applied 04:29:02Z, 27 04:29:40Z
const APPLIED_28 = "2026-11-02T15:47:53Z", APPLIED_29 = "2026-11-02T15:48:32Z", DEPLOY_223 = "2026-11-02T16:13:03Z"; // receipt b40b21fc §2-§4
// --- top-level statement split (strings, quoted identifiers, dollar quotes, comments) ---
function statements(text) {
  const out = []; let cur = ""; let i = 0;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (c === "-" && n === "-") { const j = text.indexOf("\n", i); i = j < 0 ? text.length : j; cur += " "; continue; }
    if (c === "/" && n === "*") { const j = text.indexOf("*/", i + 2); i = j < 0 ? text.length : j + 2; cur += " "; continue; }
    if (c === "'") { const j = text.indexOf("'", i + 1); cur += text.slice(i, j + 1); i = j + 1; continue; }
    if (c === '"') { const j = text.indexOf('"', i + 1); cur += text.slice(i, j + 1); i = j + 1; continue; }
    if (c === "$") { const m = /^\$[A-Za-z_]*\$/.exec(text.slice(i)); if (m) { const j = text.indexOf(m[0], i + m[0].length); cur += "$BODY$"; i = j + m[0].length; continue; } }
    if (c === ";") { if (cur.trim()) out.push(cur.replace(/\s+/g, " ").trim()); cur = ""; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.replace(/\s+/g, " ").trim());
  return out;
}
const splitTop = (s) => { const parts = []; let d = 0, cur = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { parts.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) parts.push(cur.trim()); return parts; };
const qual = (o) => (o.includes(".") ? o : `public.${o}`);
const PRIVS = { table: ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"], function: ["EXECUTE"], sequence: ["USAGE", "SELECT", "UPDATE"], schema: ["USAGE", "CREATE"] };
function parse(sql) {
const exp = { tables: [], rls: [], indexes: [], triggers: [], functions: [], dropped: [], columns: [], grants: new Map(), unparsed: [] };
for (const st of statements(sql)) {
  let m;
  if ((m = /^CREATE TABLE (?:IF NOT EXISTS )?([\w.]+)/i.exec(st))) exp.tables.push(qual(m[1]));
  else if ((m = /^ALTER TABLE (?:ONLY )?([\w.]+) ENABLE ROW LEVEL SECURITY$/i.exec(st))) exp.rls.push(qual(m[1]));
  else if ((m = /^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?(\w+) ON (?:ONLY )?([\w.]+)/i.exec(st))) exp.indexes.push({ name: m[1], table: qual(m[2]) });
  else if ((m = /^CREATE (?:OR REPLACE )?TRIGGER (\w+) (?:BEFORE|AFTER|INSTEAD OF) .*? ON ([\w.]+)/i.exec(st))) exp.triggers.push({ name: m[1], table: qual(m[2]) });
  else if ((m = /^CREATE (?:OR REPLACE )?FUNCTION ([\w.]+)\s*\(/i.exec(st))) { if (!/^pg_temp\./i.test(m[1])) exp.functions.push(qual(m[1])); }
  else if ((m = /^DROP FUNCTION (?:IF EXISTS )?([\w.]+\(.*\))$/i.exec(st))) { if (!/^pg_temp\./i.test(m[1])) exp.dropped.push(qual(m[1])); }
  else if ((m = /^ALTER TABLE (?:ONLY )?([\w.]+) (ADD COLUMN .*)$/i.exec(st))) { for (const a of splitTop(m[2])) { const c = /^ADD COLUMN (?:IF NOT EXISTS )?(\w+)/i.exec(a); if (c) exp.columns.push({ table: qual(m[1]), column: c[1] }); } }
  else if ((m = /^(GRANT|REVOKE) (.+?) ON (TABLE |FUNCTION |SEQUENCE |SCHEMA |ALL FUNCTIONS IN SCHEMA )?(.+) (TO|FROM) ([\w, ]+?)(?: CASCADE| RESTRICT| WITH GRANT OPTION)?$/i.exec(st))) {
    const grant = m[1].toUpperCase() === "GRANT";
    const kw = (m[3] || "").trim().toUpperCase();
    const kind = kw === "FUNCTION" ? "function" : kw === "SEQUENCE" ? "sequence" : kw === "SCHEMA" ? "schema" : kw === "ALL FUNCTIONS IN SCHEMA" ? "allfunctions" : "table";
    const privText = m[2].trim().toUpperCase();
    if (/\(/.test(privText)) { exp.unparsed.push(st.slice(0, 160)); continue; }
    const pk = kind === "allfunctions" ? "function" : kind;
    const privs = /^ALL( PRIVILEGES)?$/.test(privText) ? PRIVS[pk] : privText.split(",").map((p) => p.trim());
    const objs = splitTop(m[4]).map((o) => (kind === "schema" ? o : qual(o.replace(/\s*\(\s*/, "(").replace(/\s*,\s*/g, ","))));
    const roles = m[6].split(",").map((r) => r.trim().toLowerCase());
    for (const o of objs) for (const r of roles) for (const p of privs) exp.grants.set(`${kind}|${o}|${r}|${p}`, grant);
  } else if (/^(GRANT|REVOKE|ALTER|CREATE|DROP)\b/i.test(st) && !/^DROP TRIGGER IF EXISTS/i.test(st) && !/^ALTER TABLE .* VALIDATE CONSTRAINT/i.test(st)) exp.unparsed.push(st.slice(0, 160));
}
  return exp;
}

const tg = (name, table) => `SELECT tgtype::int t, tgenabled e, tgfoid::regproc::text f FROM pg_trigger WHERE tgname='${name}' AND tgrelid='${table}'::regclass AND NOT tgisinternal`;
const definer = (sig) => `SELECT prosecdef d, proconfig c FROM pg_proc WHERE oid = to_regprocedure('${sig}')`;
const execGrantees = (sig) => `SELECT coalesce(array_agg(DISTINCT coalesce(g.rolname::text,'PUBLIC') ORDER BY coalesce(g.rolname::text,'PUBLIC')) FILTER (WHERE a.privilege_type='EXECUTE'), '{}'::text[]) AS r FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles g ON g.oid = a.grantee WHERE p.oid = to_regprocedure('${sig}')`;
const tablePrivs = (role, table) => `SELECT array_agg(p ORDER BY p) FILTER (WHERE has_table_privilege('${role}', '${table}', p)) AS r FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p`;
const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b);
const count = (table, col, since) => col ? [`SELECT sweep_audit.row_count('${table}'::regclass, '${col}', '${since}'::timestamptz)::bigint AS n`] : [`SELECT sweep_audit.row_count('${table}'::regclass)::bigint AS n`];

const files = fs.readdirSync(SQL_DIR).filter((f) => /^PLATFORM_SWEEP_2026-11-0[12]_2[2-9]_.*(?<!rollback)\.sql$/.test(f)).sort();
const session = await withReadOnly(async (raw) => {
  const checks = []; const counts = {};
  const ok = (mig, name, pass, detail) => checks.push({ mig, name, pass: !!pass, ...(pass ? {} : { detail }) });
  const ro = async (mig, name, text, pred, params = []) => { const r = await raw(name, text, params); ok(mig, name, r.ok && pred(r), r.ok ? r.rows.slice(0, 3) : { code: r.code, message: r.message }); return r; };
  const n = async (label, table, col, since) => { const r = await raw(label, ...count(table, col, since)); counts[label] = r.ok ? Number(r.rows[0].n) : { code: r.code }; return counts[label]; };
  const whoami = (await raw("whoami", "SELECT current_user AS u, current_setting('transaction_read_only') AS ro, current_setting('server_version') AS v")).rows[0];
  const parsed = {};
  for (const file of files) {
    const mig = file.match(/_(2[2-9])_/)[1];
    const exp = parse(fs.readFileSync(`${SQL_DIR}/${file}`, "utf8"));
    parsed[mig] = { file, tables: exp.tables.length, rls: exp.rls.length, indexes: exp.indexes.length, triggers: exp.triggers.length, functions: new Set(exp.functions).size, columns: exp.columns.length, grants: exp.grants.size, unparsed: exp.unparsed };
    for (const x of exp.tables) await ro(mig, `table ${x} exists`, "SELECT to_regclass($1) IS NOT NULL AS e", (r) => r.rows[0].e === true, [x]);
    for (const x of exp.rls) await ro(mig, `table ${x}: RLS on`, "SELECT relrowsecurity v FROM pg_class WHERE oid=to_regclass($1)", (r) => r.rows[0]?.v === true, [x]);
    for (const x of exp.indexes) await ro(mig, `index ${x.name} on ${x.table}`, "SELECT (SELECT indrelid FROM pg_index WHERE indexrelid=to_regclass($1)) = to_regclass($2) AS e", (r) => r.rows[0].e === true, [x.table.split(".")[0] + "." + x.name, x.table]);
    for (const x of exp.triggers) await ro(mig, `trigger ${x.name} on ${x.table}, enabled`, "SELECT tgenabled FROM pg_trigger WHERE tgname=$1 AND tgrelid=to_regclass($2) AND NOT tgisinternal", (r) => r.rows.length === 1 && r.rows[0].tgenabled === "O", [x.name, x.table]);
    for (const x of exp.columns) await ro(mig, `column ${x.table}.${x.column} exists`, "SELECT count(*)::int n FROM pg_attribute WHERE attrelid=to_regclass($1) AND attname=$2 AND NOT attisdropped", (r) => r.rows[0].n === 1, [x.table, x.column]);
    for (const f of new Set(exp.functions)) await ro(mig, `function ${f} exists`, "SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname||'.'||p.proname=$1", (r) => r.rows[0].n >= 1, [f]);
    for (const [k, want] of exp.grants) {
      const [kind, obj, role, priv] = k.split("|");
      let targets = [obj];
      if (kind === "allfunctions") { const r = await raw("allfn", "SELECT p.oid::regprocedure::text s FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=$1", [obj]); targets = r.ok ? r.rows.map((x) => x.s) : []; }
      for (const t of targets) {
        if (role === "public") { // PUBLIC: read the ACL (has_*_privilege takes no PUBLIC role)
          const relkind = kind === "table" ? "r" : "f";
          const sqlAcl = kind === "table"
            ? "SELECT EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE c.oid=to_regclass($1) AND a.grantee=0 AND a.privilege_type=$2) AS v"
            : "SELECT EXISTS (SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid=to_regprocedure($1) AND a.grantee=0 AND a.privilege_type=$2) AS v";
          await ro(mig, `PUBLIC ${want ? "has" : "lacks"} ${priv} on ${kind} ${t} (ACL)`, sqlAcl, (r) => r.rows[0].v === want, [t, priv]); void relkind;
          continue;
        }
        const fn = kind === "table" ? "has_table_privilege" : kind === "sequence" ? "has_sequence_privilege" : kind === "schema" ? "has_schema_privilege" : "has_function_privilege";
        await ro(mig, `${role} ${want ? "has" : "lacks"} ${priv} on ${kind === "allfunctions" ? "function" : kind} ${t}`, `SELECT ${fn}($1, $2, $3) AS v`, (r) => r.rows[0].v === want, [role, t, priv]);
      }
    }
  }
  // --- the proposal's §3.3 extra checks that need no row read (as in the grant verifier, live-state version) ---
  for (const x of ["verse_chat_operation_receipts", "verse_chat_operation_tombstones"]) {
    await ro("22", `service_role holds exactly SELECT, DELETE on ${x}`, tablePrivs("service_role", `public.${x}`), (r) => same(r.rows[0].r, ["DELETE", "SELECT"]));
    for (const role of ["anon", "authenticated"]) await ro("22", `${role} holds nothing on ${x}`, tablePrivs(role, `public.${x}`), (r) => r.rows[0].r === null);
  }
  await ro("22", "verse_chat_messages: client_operation_id uuid, client_request_hash text, replaces_message_id uuid; nullable, no default",
    "SELECT array_agg(attname || ':' || format_type(atttypid, atttypmod) || ':' || (NOT attnotnull)::text || ':' || atthasdef::text ORDER BY attname) v FROM pg_attribute WHERE attrelid='public.verse_chat_messages'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','replaces_message_id')",
    (r) => same(r.rows[0].v, ["client_operation_id:uuid:true:false", "client_request_hash:text:true:false", "replaces_message_id:uuid:true:false"]));
  await ro("22", "a_verse_chat_operation_guard: BEFORE INSERT ROW, enabled", tg("a_verse_chat_operation_guard", "public.verse_chat_messages"), (r) => r.rows.length === 1 && r.rows[0].t === 7 && r.rows[0].e === "O" && r.rows[0].f === "verse_chat_operation_guard_v1");
  await ro("22", "record_verse_chat_operation: AFTER INSERT ROW, enabled", tg("record_verse_chat_operation", "public.verse_chat_messages"), (r) => r.rows.length === 1 && r.rows[0].t === 5 && r.rows[0].e === "O" && r.rows[0].f === "record_verse_chat_operation_v1");
  for (const s of ["public.verse_chat_operation_guard_v1()", "public.record_verse_chat_operation_v1()", "public.cancel_verse_chat_operation_v1(bigint,uuid,text)"])
    await ro("22", `${s}: SECURITY DEFINER, search_path pinned`, definer(s), (r) => r.rows[0]?.d === true && (r.rows[0].c || []).some((c) => c.startsWith("search_path=")));
  await ro("22", "cancel_verse_chat_operation_v1 EXECUTE: postgres and service_role only", execGrantees("public.cancel_verse_chat_operation_v1(bigint,uuid,text)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));

  await ro("23", "service_role holds exactly SELECT, DELETE on media_prescreen_jobs", tablePrivs("service_role", "public.media_prescreen_jobs"), (r) => same(r.rows[0].r, ["DELETE", "SELECT"]));
  for (const role of ["anon", "authenticated", "rora_media_worker"]) await ro("23", `${role} holds nothing on media_prescreen_jobs`, tablePrivs(role, "public.media_prescreen_jobs"), (r) => r.rows[0].r === null);
  await ro("23", "surface CHECK = message_stage, channel_hub only", "SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='public.media_prescreen_jobs'::regclass AND conname='media_prescreen_jobs_surface_check'",
    (r) => r.rows.length === 1 && /'message_stage'/.test(r.rows[0].d) && /'channel_hub'/.test(r.rows[0].d) && !/showcase/.test(r.rows[0].d) && (r.rows[0].d.match(/'::text/g) || []).length === 2);
  await ro("23", "enqueue_media_prescreen_v1 EXECUTE: postgres and service_role only", execGrantees("public.enqueue_media_prescreen_v1(bigint,text,text,text,text,text,text,timestamptz)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
  for (const s of ["public.claim_media_prescreen_v1(text,integer,text[])", "public.finish_media_prescreen_v1(bigint,text,text,text)"])
    await ro("23", `${s.split("(")[0]} EXECUTE: postgres, rora_media_worker, service_role only`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres", "rora_media_worker", "service_role"]));

  const T5 = ["media_recheck_control", "media_recheck_mode_log", "media_recheck_items", "media_object_withholds", "media_object_withhold_events"];
  for (const x of T5) for (const role of ["anon", "authenticated", "service_role", "rora_media_worker"]) await ro("24", `${role} holds nothing on ${x}`, tablePrivs(role, `public.${x}`), (r) => r.rows[0].r === null);
  for (const s of ["public.media_object_withholds_v1()", "public.media_recheck_tick_v1(text[],text)", "public.finish_media_recheck_v1(text,text,text,integer,text,text)", "public.request_media_recheck_v1(text,text)", "public.media_recheck_status_v1()"])
    await ro("24", `${s.split("(")[0]} EXECUTE: postgres and service_role only`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
  for (const s of ["public.set_media_recheck_mode_v1(text,text,integer,interval)", "public.release_media_withhold_v1(text,text,text)"])
    await ro("24", `${s.split("(")[0]} EXECUTE: postgres only (no API role)`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres"]));
  await ro("24", "media_object_withhold_events_append_only: BEFORE UPDATE OR DELETE ROW, enabled", tg("media_object_withhold_events_append_only", "public.media_object_withhold_events"), (r) => r.rows.length === 1 && r.rows[0].t === 27 && r.rows[0].e === "O");

  await ro("25", "service_role holds exactly SELECT on channel_hub_send_receipt_tombstones", tablePrivs("service_role", "public.channel_hub_send_receipt_tombstones"), (r) => same(r.rows[0].r, ["SELECT"]));
  for (const role of ["anon", "authenticated"]) await ro("25", `${role} holds nothing on channel_hub_send_receipt_tombstones`, tablePrivs(role, "public.channel_hub_send_receipt_tombstones"), (r) => r.rows[0].r === null);
  await ro("25", "channel_hub_send_receipt_tombstone: BEFORE DELETE ROW, enabled", tg("channel_hub_send_receipt_tombstone", "public.channel_hub_send_receipts"), (r) => r.rows.length === 1 && r.rows[0].t === 11 && r.rows[0].e === "O" && r.rows[0].f === "channel_hub_receipt_tombstone_v1");
  await ro("25", "channel_hub_send_receipt_tombstone_guard: BEFORE INSERT ROW, enabled", tg("channel_hub_send_receipt_tombstone_guard", "public.channel_hub_send_receipts"), (r) => r.rows.length === 1 && r.rows[0].t === 7 && r.rows[0].e === "O" && r.rows[0].f === "channel_hub_receipt_tombstone_guard_v1");
  for (const s of ["public.channel_hub_receipt_lock_v1(bigint,bigint,uuid)", "public.channel_hub_receipt_tombstone_v1()", "public.channel_hub_receipt_tombstone_guard_v1()"])
    await ro("25", `${s.split("(")[0]} EXECUTE: postgres only (no API role)`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres"]));


  // --- release 2.2.2: migration 26 (composer_stage_consumers) ---
  const tga = (name, table) => `SELECT t.tgtype::int t, t.tgenabled e, t.tgfoid::regproc::text f, (SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a WHERE a.attrelid=t.tgrelid AND a.attnum = ANY(t.tgattr)) cols FROM pg_trigger t WHERE t.tgname='${name}' AND t.tgrelid='${table}'::regclass AND NOT t.tgisinternal`;
  for (const role of ["anon", "authenticated", "service_role", "rora_media_worker"]) await ro("26", `${role} holds nothing on composer_stage_consumers`, tablePrivs(role, "public.composer_stage_consumers"), (r) => r.rows[0].r === null);
  await ro("26", "composer_stage_consumers: PK stage_id, FK stage_id -> media_upload_stages(id) ON DELETE CASCADE, the parent_table and parent_id CHECKs",
    "SELECT contype::text c, pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='public.composer_stage_consumers'::regclass ORDER BY contype, conname",
    (r) => r.rows.some((x) => x.c === "p" && /PRIMARY KEY \(stage_id\)/.test(x.d))
      && r.rows.some((x) => x.c === "f" && /FOREIGN KEY \(stage_id\) REFERENCES (public\.)?media_upload_stages\(id\) ON DELETE CASCADE/.test(x.d))
      && r.rows.some((x) => x.c === "c" && /parent_table/.test(x.d) && /rora_posts/.test(x.d) && /verse_chat_messages/.test(x.d))
      && r.rows.some((x) => x.c === "c" && /parent_id/.test(x.d) && /64/.test(x.d)));
  await ro("26", "composer_stage_single_parent_v1: SECURITY DEFINER, search_path=pg_catalog, public", definer("public.composer_stage_single_parent_v1()"), (r) => r.rows[0]?.d === true && (r.rows[0].c || []).includes("search_path=pg_catalog, public"));
  await ro("26", "composer_stage_single_parent_v1 EXECUTE: postgres only (no API role)", execGrantees("public.composer_stage_single_parent_v1()"), (r) => same(r.rows[0].r, ["postgres"]));
  for (const tbl of ["public.rora_posts", "public.verse_chat_messages"])
    await ro("26", `composer_stage_single_parent on ${tbl}: AFTER INSERT OR UPDATE ROW, enabled`, tg("composer_stage_single_parent", tbl), (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "composer_stage_single_parent_v1");
  // --- release 2.2.2: migration 27 (reader_work_file_stages) ---
  const F27 = ["reader_work_file_stage_consume_v1()", "reader_work_file_parent_v1(bigint)", "reader_work_file_settle_v1(bigint)", "reader_work_file_verdict_v1()", "reader_work_file_waiting_v1(bigint)", "reader_work_file_release_guard_v1()"];
  for (const s of F27) {
    await ro("27", `${s.split("(")[0]}: SECURITY DEFINER, search_path=pg_catalog, public`, definer(`public.${s}`), (r) => r.rows[0]?.d === true && (r.rows[0].c || []).includes("search_path=pg_catalog, public"));
    await ro("27", `${s.split("(")[0]} EXECUTE: postgres only (no PUBLIC/anon/authenticated/service_role)`, execGrantees(`public.${s}`), (r) => same(r.rows[0].r, ["postgres"]));
  }
  await ro("27", "rora_posts_reader_work_files: AFTER INSERT OR UPDATE OF metadata ROW, enabled", tga("rora_posts_reader_work_files", "public.rora_posts"), (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_stage_consume_v1" && same(r.rows[0].cols, ["metadata"]));
  await ro("27", "rora_posts_publication_hold present (AFTER INSERT ROW) and sorts before rora_posts_reader_work_files", "SELECT tgname::text n, tgtype::int t FROM pg_trigger WHERE tgrelid='public.rora_posts'::regclass AND NOT tgisinternal AND tgname IN ('rora_posts_publication_hold','rora_posts_reader_work_files') ORDER BY tgname",
    (r) => r.rows.length === 2 && r.rows[0].n === "rora_posts_publication_hold" && (r.rows[0].t & 5) === 5 && (r.rows[0].t & 2) === 0);
  await ro("27", "reader_work_file_verdict: AFTER INSERT OR UPDATE OF state ROW on media_admissions, enabled", tga("reader_work_file_verdict", "public.media_admissions"), (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_verdict_v1" && same(r.rows[0].cols, ["state"]));
  await ro("27", "reader_work_file_release_guard: BEFORE UPDATE ROW on moderation_subject_state, enabled", tg("reader_work_file_release_guard", "public.moderation_subject_state"), (r) => r.rows.length === 1 && r.rows[0].t === 19 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_release_guard_v1");
  await ro("27", "the rollback-only closing guard is absent (trigger reader_work_file_stage_closed, function reader_work_file_stage_closed_v1)", "SELECT (SELECT count(*) FROM pg_trigger WHERE tgname='reader_work_file_stage_closed')::int t, (SELECT count(*) FROM pg_proc WHERE proname='reader_work_file_stage_closed_v1')::int f", (r) => r.rows[0].t === 0 && r.rows[0].f === 0);

  // --- release 2.2.3: migration 28 (room_media_seat_binding, 732): the reviewed v4 body ---
  const V4 = "'public.authorize_owned_media_v4(uuid,bigint)'::regprocedure";
  const definerO = (sig) => `SELECT pg_get_userbyid(proowner) o, prosecdef d, proconfig c FROM pg_proc WHERE oid = to_regprocedure('${sig}')`;
  await ro("28", "md5(pg_get_functiondef(authorize_owned_media_v4)) = 24efe4ded642666129bc61c2e184ef2d (the reviewed, patched body)", `SELECT md5(pg_get_functiondef(${V4})) m`, (r) => r.rows[0].m === "24efe4ded642666129bc61c2e184ef2d");
  await ro("28", "the marker '/* PS-SWEEP 28 732 */' occurs 3 times", `SELECT (length(pg_get_functiondef(${V4})) - length(replace(pg_get_functiondef(${V4}), '/* PS-SWEEP 28 732 */', ''))) / length('/* PS-SWEEP 28 732 */') AS n`, (r) => Number(r.rows[0].n) === 3);
  await ro("28", "none of the three original anchors remains", `SELECT position('c.verse_id=a.verse_id' IN pg_get_functiondef(${V4})) a1, position('AND m.verse_id=a.verse_id AND m.status' IN pg_get_functiondef(${V4})) a2, position('AND a.verse_id=r.verse_id AND a.deactivated_at' IN pg_get_functiondef(${V4})) a3`, (r) => r.rows[0].a1 === 0 && r.rows[0].a2 === 0 && r.rows[0].a3 === 0);
  await ro("28", "v4 kept: owner postgres, SECURITY DEFINER, search_path=public", definerO("public.authorize_owned_media_v4(uuid,bigint)"), (r) => r.rows[0]?.o === "postgres" && r.rows[0].d === true && same(r.rows[0].c, ["search_path=public"]));
  await ro("28", "v4 EXECUTE: postgres and service_role only", execGrantees("public.authorize_owned_media_v4(uuid,bigint)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
  await ro("28", "authorize_owned_media EXECUTE: postgres and service_role only", execGrantees("public.authorize_owned_media(uuid,bigint)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
  await ro("28", "authorize_owned_media still calls v4 only", "SELECT bool_and(position('authorize_owned_media_v4(' IN prosrc) > 0) v4 FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'authorize_owned_media'", (r) => r.rows[0].v4 === true);
  await ro("28", "D-066 privilege inquiry: service_role may EXECUTE authorize_owned_media; anon and authenticated may not", "SELECT has_function_privilege('service_role','public.authorize_owned_media(uuid,bigint)','EXECUTE') s, has_function_privilege('anon','public.authorize_owned_media(uuid,bigint)','EXECUTE') a, has_function_privilege('authenticated','public.authorize_owned_media(uuid,bigint)','EXECUTE') u", (r) => r.rows[0].s === true && r.rows[0].a === false && r.rows[0].u === false);
  // --- release 2.2.3: migration 29 (resource_deletion_completes, 070/069) ---
  await ro("29", "verse_resources_content_chk: VALID; the three live branches kept, OR (status = 'deleted'::text) added; md5 ea9eee9a...", "SELECT pg_get_constraintdef(oid) d, convalidated v, md5(pg_get_constraintdef(oid)) m FROM pg_constraint WHERE conrelid = 'public.verse_resources'::regclass AND conname = 'verse_resources_content_chk'",
    (r) => { const d = r.rows[0]?.d || ""; return r.rows.length === 1 && r.rows[0].v === true && r.rows[0].m.startsWith("ea9eee9a") && d.includes("OR (status = 'deleted'::text)") && d.includes("(resource_type = 'link'::text) AND (url IS NOT NULL)") && d.includes("(resource_type = 'text'::text) AND (((description IS NOT NULL)") && d.includes("(resource_type = ANY (ARRAY['file'::text, 'image'::text, 'pdf'::text])) AND (storage_object_key IS NOT NULL)"); });
  await ro("29", "settle_deleted_resource_admission: AFTER UPDATE OF status, row, enabled, on verse_resources", tga("settle_deleted_resource_admission", "public.verse_resources"),
    (r) => r.rows.length === 1 && r.rows[0].t === 17 && r.rows[0].e === "O" && r.rows[0].f === "settle_deleted_resource_admission_v1" && same(r.rows[0].cols, ["status"]));
  await ro("29", "settle_deleted_resource_admission_v1: owner postgres, SECURITY DEFINER, search_path = pg_catalog, public", definerO("public.settle_deleted_resource_admission_v1()"), (r) => r.rows[0]?.o === "postgres" && r.rows[0].d === true && same(r.rows[0].c, ["search_path=pg_catalog, public"]));
  await ro("29", "settle_deleted_resource_admission_v1 EXECUTE: postgres only (no PUBLIC, anon, authenticated or service_role)", execGrantees("public.settle_deleted_resource_admission_v1()"), (r) => same(r.rows[0].r, ["postgres"]));
  await ro("29", "D-066 privilege inquiry: service_role may NOT execute the settle function (the receipt's 42501)", "SELECT has_function_privilege('service_role','public.settle_deleted_resource_admission_v1()','EXECUTE') v", (r) => r.rows[0].v === false);
  await ro("29", "070 cause unchanged (known open): verse_resources.storage_access_mode is NOT NULL", "SELECT attnotnull v FROM pg_attribute WHERE attrelid='public.verse_resources'::regclass AND attname='storage_access_mode' AND NOT attisdropped", (r) => r.rows[0]?.v === true);
  await ro("29", "verse_resources has exactly one verse_resources_content_chk", "SELECT count(*)::int n FROM pg_constraint WHERE conrelid='public.verse_resources'::regclass AND conname='verse_resources_content_chk'", (r) => r.rows[0].n === 1);
  // 070 (known open): removal steps by counts only (sweep_audit.row_count; whole table and time windows)
  await n("media_removal_steps total", "public.media_removal_steps");
  await n("media_removal_steps completed (completed_at >= 1970)", "public.media_removal_steps", "completed_at", "1970-01-01T00:00:00Z");
  await n("media_removal_steps requested since the 2.2.3 deploy", "public.media_removal_steps", "requested_at", DEPLOY_223);
  await n("media_removal_steps completed since the 2.2.3 deploy", "public.media_removal_steps", "completed_at", DEPLOY_223);
  await n("media_removal_steps requested since 29", "public.media_removal_steps", "requested_at", APPLIED_29);
  await n("media_removal_steps completed since 29", "public.media_removal_steps", "completed_at", APPLIED_29);
  await n("media_removal_steps next attempt within the last 10 minutes or later (retrying)", "public.media_removal_steps", "next_attempt_at", new Date(Date.now() - 10 * 60 * 1000).toISOString());
  await n("media_removal_steps requested since 2026-11-02T00:00Z", "public.media_removal_steps", "requested_at", "2026-11-02T00:00:00Z");
  const vc = async (label, table, col, since) => { const r = await raw(label, since ? "SELECT value, row_count::bigint n FROM sweep_audit.value_counts($1::regclass, $2, $3, $4::timestamptz)" : "SELECT value, row_count::bigint n FROM sweep_audit.value_counts($1::regclass, $2)", since ? [table, col, since.col, since.at] : [table, col]); counts[label] = r.ok ? Object.fromEntries(r.rows.map((x) => [x.value ?? "null", Number(x.n)])) : { code: r.code }; };
  await vc("media_admissions state, decided since 15:48:00Z (29's backfill bracket)", "public.media_admissions", "state", { col: "decided_at", at: "2026-11-02T15:48:00Z" });
  await vc("media_admissions state, decided since 15:49:00Z (29's backfill bracket)", "public.media_admissions", "state", { col: "decided_at", at: "2026-11-02T15:49:00Z" });
  await vc("media_admissions state, decided since the 2.2.3 deploy", "public.media_admissions", "state", { col: "decided_at", at: DEPLOY_223 });
  await vc("moderation_media_jobs status (whole table)", "public.moderation_media_jobs", "status");
  await n("media_recheck_items checked since the 2.2.3 deploy", "public.media_recheck_items", "checked_at", DEPLOY_223);
  await n("media_object_withholds since the 2.2.3 deploy", "public.media_object_withholds", "withheld_at", DEPLOY_223);
  // --- counts only (sweep_audit.row_count, SECURITY DEFINER; whole tables or a time window) ---
  for (const x of ["verse_chat_operation_receipts", "verse_chat_operation_tombstones", "media_prescreen_jobs", "channel_hub_send_receipt_tombstones", "channel_hub_send_receipts", ...T5]) await n(x, `public.${x}`);
  await n("media_recheck_mode_log changed since the switch", "public.media_recheck_mode_log", "changed_at", "2026-11-01T20:05:00Z");
  await n("media_recheck_control cycle started since the switch", "public.media_recheck_control", "cycle_started_at", SWITCH_AT);
  await n("media_recheck_control cycle completed since the switch", "public.media_recheck_control", "cycle_completed_at", SWITCH_AT);
  await n("media_recheck_items checked since the switch", "public.media_recheck_items", "checked_at", SWITCH_AT);
  await n("media_recheck_items checked in the last 15 minutes", "public.media_recheck_items", "checked_at", new Date(Date.now() - 15 * 60 * 1000).toISOString());
  await n("media_object_withholds since the switch", "public.media_object_withholds", "withheld_at", SWITCH_AT);
  await n("media_object_withhold_events since the switch", "public.media_object_withhold_events", "at", SWITCH_AT);
  await n("composer_stage_consumers", "public.composer_stage_consumers");
  await n("composer_stage_consumers since 26", "public.composer_stage_consumers", "consumed_at", APPLIED_26);
  await n("media_prescreen_jobs since 26", "public.media_prescreen_jobs", "created_at", APPLIED_26);
  await n("media_upload_stages since 26", "public.media_upload_stages", "created_at", APPLIED_26);
  await n("media_recheck_control cycle completed since the switch (now)", "public.media_recheck_control", "cycle_completed_at", SWITCH_AT);
  await n("media_recheck_items checked since cycle 1 completed (2026-11-02T00:24:23Z)", "public.media_recheck_items", "checked_at", "2026-11-02T00:24:23Z");
  await n("moderation_events since 26", "public.moderation_events", "created_at", APPLIED_26);
  return { whoami, parsed, checks, counts };
});

const out = { startedAt: session.startedAt, identity: session.identity, sessionRole: session.sessionRole, ...session.result };
out.passed = out.checks.filter((c) => c.pass).length; out.failed = out.checks.filter((c) => !c.pass).length;
out.pass = out.failed === 0 && out.whoami?.ro === "on" && out.whoami?.u === "rora_audit_ro";
fs.writeFileSync(new URL("./catalog-verify-results.json", import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
for (const c of out.checks) if (!c.pass) console.log("FAIL", c.mig, c.name, JSON.stringify(c.detail));
const byMig = {}; for (const c of out.checks) { byMig[c.mig] ??= [0, 0]; byMig[c.mig][c.pass ? 0 : 1]++; }
console.log(JSON.stringify({ pass: out.pass, who: out.whoami, passed: out.passed, failed: out.failed, byMig, parsed: Object.fromEntries(Object.entries(out.parsed).map(([k, v]) => [k, { ...v, file: undefined, unparsed: v.unparsed.length }])), counts: out.counts }, null, 1));
