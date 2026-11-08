// Release 2.2.7 deploy verification (server-verify-deploy / server-mw8du9w7-rhwrp), derived from the 2.2.6 verifier
// (release-2-2-6-verification/catalog.mjs, sections A-D unchanged in substance) plus:
//   E. 46 and 47: the operator receipt's post-apply capture (verify-47.json at 6fccd605) re-read by the audit identity:
//      relations, indexes, triggers, table privileges, index validity, both new functions (definer, search_path, owner,
//      EXECUTE: service_role only for 47, nobody for 46's trigger function; md5 of the definition), policies.
//   F. The smoke window (receipt 21:51-21:53Z, post 3523): windowed counts only (sweep_audit), bracketed against an
//      equal quiet window before it, to show the two staged images were screened (stage-time L1 clearance, L2 prescreen,
//      and the post's moderation jobs and state) without reading a row.
// Original header (2.2.6): the live catalog, read by the
// dedicated audit identity only (rora_audit_ro; no privileged fallback, no role switching), in one
// REPEATABLE READ READ ONLY transaction with a savepoint per query, rolled back. Names, definitions, digests, flags
// and aggregate counts only; no row of any table is read.
//   A. 44 and 45: the operator receipt's post-apply catalog facts (verify-44/45.json at 64d4b3ea5), re-read here by
//      the independent audit identity with the receipt's exact queries; counts through sweep_audit.row_count.
//   B. 43: storage facts by OID (the audit role has no storage USAGE): the delete-protection triggers and
//      protect_delete() md5, API-role privileges, policies, the verify's SET-role closure = the 7 Nov 22:48Z capture.
//   C. 05-42 unchanged: every row of the 2.2.4 full-catalog baseline (tables, columns, constraints, indexes,
//      policies, triggers in public and storage) is still present; the only additions are the named 2.2.5 additions
//      (as the 2.2.5 verification's baseline.mjs derives them) and 2.2.6's own (44's columns and CHECKs, 45's table).
//   D. 31-42 exact: the 2.2.5 verification's exact checks against its numbered receipts (functions with 42's md5s).
// Usage: node catalog.mjs   (from this folder, inside the rora-main-b4 checkout: it reads receipts with git show)
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const root = 'docs/reports/platform-sweep-2026-10/server/evidence/';
const show = (ref, p) => JSON.parse(execFileSync('git', ['show', `${ref}:${root}${p}`], {maxBuffer: 64 * 1024 * 1024}));
const RECEIPT = '64d4b3ea57ef6f1bc65a9626140a5eaa1023e89f';
const RECEIPT227 = '6fccd605828d1888501095f04277d46cf25162cf';
const v47 = show(RECEIPT227, 'release-2-2-7-application/apply/verify-47.json').catalog;
const v44 = show(RECEIPT, 'release-2-2-6-application/apply/verify-44.json').catalog;
const v45 = show(RECEIPT, 'release-2-2-6-application/apply/verify-45.json').catalog;
const m43 = JSON.parse(fs.readFileSync(new URL('../round-226/m43-storage-catalog-results.json', import.meta.url))).result;
const base224 = show('ddfbe34e8a03efd6bb8284e139cfc19375f7c678', 'release-2-2-4-application/apply/catalog-after.json');
const after41 = show('c9f168872788876c62354c691bb503ab2969e988', 'release-2-2-5-application/apply/verify-41.json').catalog;
const last42 = show('c9f168872788876c62354c691bb503ab2969e988', 'release-2-2-5-canonical-erasure-application/catalog-after.json');
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const checks = [], queries = [], counts = {};
const same = (label, actual, wanted) => {
  const pass = JSON.stringify(actual) === JSON.stringify(wanted);
  const entry = {label, count: actual?.length, sha256: hash(actual), expectedSha256: hash(wanted), pass};
  if (!pass && Array.isArray(actual) && Array.isArray(wanted)) {
    const a = new Set(actual.map((x) => JSON.stringify(x))), w = new Set(wanted.map((x) => JSON.stringify(x)));
    entry.unexpected = actual.filter((x) => !w.has(JSON.stringify(x))).map((x) => [x.table_name, x.name].filter(Boolean).join('/') || JSON.stringify(x).slice(0, 160));
    entry.missing = wanted.filter((x) => !a.has(JSON.stringify(x))).map((x) => [x.table_name, x.name].filter(Boolean).join('/') || JSON.stringify(x).slice(0, 160));
    entry.orderOnly = entry.unexpected.length === 0 && entry.missing.length === 0;
  }
  checks.push(entry);
};
const fnq = (names) => `SELECT p.proname,p.oid::regprocedure::text sig,p.prosecdef definer,p.provolatile vol,array_to_string(p.proconfig,',') config,pg_get_userbyid(p.proowner) owner,
 has_function_privilege('service_role',p.oid,'EXECUTE') svc,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') public_exec
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=ANY(ARRAY[${names.map((x) => `'${x}'`).join(',')}]) ORDER BY 1`;
const tblq = (t) => ({
  cols: `SELECT a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) dflt FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='public.${t}'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`,
  cons: `SELECT conname name,contype type,pg_get_constraintdef(oid) definition,convalidated validated FROM pg_constraint WHERE conrelid='public.${t}'::regclass ORDER BY 1`,
  idx: `SELECT indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename='${t}' ORDER BY 1`,
  rel: `SELECT relrowsecurity rls,relforcerowsecurity force_rls,pg_get_userbyid(relowner) owner FROM pg_class WHERE oid='public.${t}'::regclass`,
  pol: `SELECT count(*)::int n FROM pg_policy WHERE polrelid='public.${t}'::regclass`,
  trg: `SELECT count(*)::int n FROM pg_trigger WHERE tgrelid='public.${t}'::regclass AND NOT tgisinternal`,
  priv: `SELECT r role,${['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'].map((p) => `has_table_privilege(r,'public.${t}','${p}') ${p.toLowerCase()}`).join(',')} FROM unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1`,
});
const F44 = ['claim_ncmec_report_v1', 'advance_ncmec_report_v1', 'list_stale_ncmec_reports_v1'];
const F45 = ['withhold_media_object_v1', 'begin_cloudflare_notice_v1', 'advance_cloudflare_notice_v1', 'known_content_attempt_recorded_v1'];
const rel = `SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname IN ('buckets','objects')`;

const raw = await withReadOnly(async (q) => {
  const query = async (label, sql, params = []) => {
    queries.push({label, sql, params});
    const r = await q(label, sql, params);
    if (!r.ok) { checks.push({label, pass: false, code: r.code, message: r.message}); return null; }
    return r.rows;
  };
  // A. 44 and 45 against the receipt's post-apply facts.
  for (const [mig, table, facts, fns] of [['44', 'child_safety_cases', v44, F44], ['45', 'cloudflare_notice_intakes', v45, F45]]) {
    for (const [k, sql] of Object.entries(tblq(table))) {
      const rows = await query(`${mig} ${table} ${k}`, sql);
      if (rows) same(`${mig} ${table} ${k} = operator post-apply receipt`, rows, facts[k]);
    }
    const f = await query(`${mig} functions`, fnq(fns));
    if (f) same(`${mig} functions (definer, search_path, owner, EXECUTE) = receipt`, f, facts.fns);
  }
  const all7 = await query('44+45 all 7 functions', fnq([...F44, ...F45]));
  if (all7) {
    same('all 7 new functions = receipt', all7, v45.all7);
    checks.push({label: 'all 7: SECURITY DEFINER, search_path pg_catalog, public, EXECUTE service_role only', pass: all7.length === 7 && all7.every((f) => f.definer && f.config === 'search_path=pg_catalog, public' && f.svc && !f.anon && !f.auth && !f.public_exec)});
  }
  const existing = await query('45 existing withhold/known-content constraints', `SELECT c.relname table_name,k.conname name,pg_get_constraintdef(k.oid) definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE c.relnamespace='public'::regnamespace AND c.relname IN ('media_object_withholds','media_object_withhold_events','child_safety_known_content_evidence','child_safety_known_content_pending') ORDER BY 1,2`);
  if (existing) same('existing withhold/known-content constraints = receipt', existing, v45.existing);
  const aggregates = {
    child_safety_cases: `SELECT sweep_audit.row_count('public.child_safety_cases') AS n`,
    cloudflare_notice_intakes: `SELECT sweep_audit.row_count('public.cloudflare_notice_intakes') AS n`,
    withholds_total: `SELECT sweep_audit.row_count('public.media_object_withholds') AS n`,
    withholds_released: `SELECT sweep_audit.row_count('public.media_object_withholds','released_at','-infinity') AS n`,
    withhold_events: `SELECT sweep_audit.row_count('public.media_object_withhold_events') AS n`,
    recheck_mode: `SELECT mode FROM public.media_recheck_control`,
    essential_errors: `SELECT value,row_count FROM sweep_audit.value_counts('public.essential_worker_state','error_code')`,
    deletion_statuses: `SELECT value,row_count FROM sweep_audit.value_counts('public.account_deletion_requests','status')`,
  };
  for (const [label, sql] of Object.entries(aggregates)) {
    queries.push({label, sql, params: []});
    const r = await q(label, sql);
    counts[label] = r.ok ? {ok: true, rows: r.rows} : {ok: false, code: r.code};
  }
  // B. 43: storage facts by OID.
  const b = {
    triggers: `SELECT c.relname tbl, t.tgname, t.tgenabled::text enabled, (t.tgtype & 1) = 0 AS statement_level,
            (t.tgtype & 2) <> 0 AS before, (t.tgtype & 8) <> 0 AS on_delete, p.proname fn, md5(pg_get_triggerdef(t.oid)) def_md5
       FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid IN (${rel}) AND NOT t.tgisinternal ORDER BY 1,2`,
    protectDelete: `SELECT p.proname, l.lanname, p.prosecdef, pg_get_userbyid(p.proowner) owner, md5(p.prosrc) src_md5
       FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname='storage' AND p.proname='protect_delete'`,
    privileges: `SELECT c.relname tbl, r.rolname,
            has_table_privilege(r.oid, c.oid, 'SELECT') sel, has_table_privilege(r.oid, c.oid, 'INSERT') ins,
            has_table_privilege(r.oid, c.oid, 'UPDATE') upd, has_table_privilege(r.oid, c.oid, 'DELETE') del
       FROM pg_class c CROSS JOIN pg_roles r
      WHERE c.oid IN (${rel}) AND r.rolname IN ('postgres','anon','authenticated','service_role') ORDER BY 1,2`,
    policies: `SELECT c.relname tbl, count(p.oid)::int n FROM pg_class c LEFT JOIN pg_policy p ON p.polrelid=c.oid WHERE c.oid IN (${rel}) GROUP BY 1 ORDER BY 1`,
    authenticatorRoles: `WITH RECURSIVE reach(oid) AS (
       SELECT m.roleid FROM pg_auth_members m JOIN pg_roles s ON s.oid = m.member
        WHERE s.rolname IN ('authenticator', 'supabase_storage_admin') AND m.set_option
       UNION
       SELECT m.roleid FROM pg_auth_members m JOIN reach x ON m.member = x.oid JOIN pg_roles p ON p.oid = x.oid
        WHERE m.set_option AND p.rolname <> 'service_role')
     SELECT g.rolname, g.rolbypassrls, pg_has_role('postgres', g.oid, 'SET') postgres_can_set,
            has_schema_privilege(g.oid, 'storage'::regnamespace, 'USAGE') storage_usage
       FROM reach x JOIN pg_roles g ON g.oid = x.oid ORDER BY 1`,
    rls: `SELECT c.relname tbl, c.relrowsecurity rls, c.relforcerowsecurity force_rls FROM pg_class c WHERE c.oid IN (${rel}) ORDER BY 1`,
  };
  for (const [k, sql] of Object.entries(b)) {
    const rows = await query(`43 storage ${k}`, sql);
    if (rows && m43[k]) same(`43 storage ${k} = 7 Nov 22:48Z capture (unchanged by the apply)`, rows, m43[k].rows);
    else if (rows && k === 'rls') checks.push({label: '43 storage RLS on for buckets and objects', pass: rows.length === 2 && rows.every((x) => x.rls), rows});
  }
  // C. 2.2.4 full-catalog baseline preserved; only named additions.
  const keys = {tables: (x) => x.schema + '.' + x.name, columns: (x) => x.name + '/' + x.column_name, constraints: (x) => x.table_name + '/' + x.name, indexes: (x) => x.tablename + '/' + x.indexname, triggers: (x) => x.table_name + '/' + x.name, policies: (x) => x.table_name + '/' + x.name};
  const allowed = {
    tables: new Set(['public.provider_gif_clearances', 'public.verse_text_post_operations', 'public.account_deletion_verifications', 'public.canonical_erasure_context', 'public.cloudflare_notice_intakes']),
    columns: new Set([...after41.columns.map((x) => x.table_name + '/' + x.name), ...last42.columns.map((x) => 'canonical_erasure_context/' + x.name),
      ...v44.cols.filter((x) => x.name.startsWith('ncmec_')).map((x) => 'child_safety_cases/' + x.name), ...v45.cols.map((x) => 'cloudflare_notice_intakes/' + x.name)]),
    constraints: new Set([...after41.constraints.map((x) => x.table_name + '/' + x.name), ...last42.constraints.map((x) => 'canonical_erasure_context/' + x.name),
      ...v44.cons.filter((x) => x.name.includes('ncmec')).map((x) => 'child_safety_cases/' + x.name), ...v45.cons.map((x) => 'cloudflare_notice_intakes/' + x.name)]),
    indexes: new Set([...after41.indexes.map((x) => x.table_name + '/' + x.name), ...last42.indexes.map((x) => 'canonical_erasure_context/' + x.name), ...v45.idx.map((x) => 'cloudflare_notice_intakes/' + x.name),
      'verse_owner_audit_events/verse_owner_audit_post_removed_once', 'verse_owner_audit_events/verse_owner_audit_post_operation_once']),
    triggers: new Set(['verse_configs/verse_configs_erasure_actor_only', 'moderation_subject_state/verse_post_outcome_removed']),
    policies: new Set(),
  };
  for (const name of Object.keys(keys)) {
    const sql = base224.queries[name];
    const rows = await query('baseline ' + name, sql);
    if (!rows) continue;
    const was = new Set(base224.facts[name].map(hash)), now = new Set(rows.map(hash));
    const missing = base224.facts[name].filter((x) => !now.has(hash(x))), added = rows.filter((x) => !was.has(hash(x)));
    const unexpected = added.filter((x) => !allowed[name].has(keys[name](x)));
    checks.push({label: `05-42 unchanged: 2.2.4 baseline ${name} preserved, additions named`, baselineRows: was.size, currentRows: now.size, missingNames: missing.map(keys[name]), addedNames: added.map(keys[name]), unexpectedNames: unexpected.map(keys[name]), pass: missing.length === 0 && unexpected.length === 0});
  }
  // D. 31-42 exact (the 2.2.5 verification's checks, with 42's function md5s).
  const expected = structuredClone(after41);
  for (const f of expected.functions) { delete f.body; const changed = last42.functions.find((x) => x.signature === f.signature); if (changed) f.md5 = changed.md5; }
  const Q = {
    relations: `SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1`,
    columns: `SELECT c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname=ANY($1) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,
    constraints: `SELECT c.relname table_name,k.conname name,k.contype type,pg_get_constraintdef(k.oid) definition,k.convalidated validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1,2`,
    indexes: `SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
    policies: `SELECT tablename table_name,policyname name,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
    triggers: `SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,
    functions: `SELECT p.oid::regprocedure::text signature,p.proname name,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,p.provolatile volatility,p.proconfig config,p.proacl::text acl,md5(pg_get_functiondef(p.oid)) md5,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,has_function_privilege('service_role',p.oid,'EXECUTE') service_role,has_function_privilege('rora_media_worker',p.oid,'EXECUTE') rora_media_worker FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1) ORDER BY 1`,
  };
  const tables = expected.relations.map((x) => x.name), names = [...new Set(expected.functions.map((x) => x.name))];
  // 46 adds two indexes on verse_owner_audit_events and one trigger on moderation_subject_state: where D covers those
  // tables, its expectation gains exactly those rows (from the operator's post-apply capture), nothing else.
  const by = (a, b) => (a.table_name + '/' + a.name).localeCompare(b.table_name + '/' + b.name);
  for (const row of v47.indexes.filter((x) => x.name.startsWith('verse_owner_audit_post_') && tables.includes(x.table_name))) expected.indexes.push(row);
  for (const row of v47.triggers.filter((x) => x.name === 'verse_post_outcome_removed' && tables.includes(x.table_name))) expected.triggers.push({table_name: row.table_name, name: row.name, enabled: row.enabled, definition: row.definition});
  expected.indexes.sort(by); expected.triggers.sort(by);
  for (const [label, sql] of Object.entries(Q)) {
    const rows = await query('31-41 ' + label, sql, [label === 'functions' ? names : tables]);
    // indexes and triggers gained 46's rows: compared as sets (PostgreSQL's collation orders them, not JS).
    if (rows && (label === 'indexes' || label === 'triggers')) {
      const key = (xs) => xs.map((x) => JSON.stringify(x)).sort();
      checks.push({label: '31-41 ' + label + ' (42 md5 overrides, plus 46\'s named rows) = 2.2.5 receipts, as a set', count: rows.length, pass: JSON.stringify(key(rows)) === JSON.stringify(key(expected[label]))});
    } else if (rows) same('31-41 ' + label + ' (42 md5 overrides) = 2.2.5 receipts', rows, expected[label]);
  }
  const f42 = await query('42 functions', 'SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_userbyid(p.proowner) owner,p.prosecdef,p.proconfig,p.proacl::text acl FROM pg_proc p WHERE p.oid=ANY($1::regprocedure[]) ORDER BY p.proname', [last42.functions.map((x) => x.signature)]);
  if (f42) same('42 functions = 2.2.5 receipt', f42, last42.functions);

  // E. 46 and 47 against the operator's post-apply capture.
  const names7 = v47.relations.map((x) => x.name);
  const sortJ = (rows) => [...rows].map((x) => JSON.stringify(x)).sort();
  const sameSet = (label, actual, wanted) => checks.push({label, count: actual?.length, pass: JSON.stringify(sortJ(actual)) === JSON.stringify(sortJ(wanted))});
  const E = {
    relations: `SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,
    indexes: `SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
    triggers: `SELECT c.relname table_name,t.tgname name,t.tgenabled::text enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,
    tablePrivileges: `SELECT c.relname tbl,r role,has_table_privilege(r,c.oid,'SELECT') sel,has_table_privilege(r,c.oid,'INSERT') ins,has_table_privilege(r,c.oid,'UPDATE') upd,has_table_privilege(r,c.oid,'DELETE') del FROM pg_class c CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1,2`,
    indexValid: `SELECT ic.relname name,c.relname tbl,i.indisunique uniq,i.indisvalid valid,i.indisready ready FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid JOIN pg_class c ON c.oid=i.indrelid WHERE ic.relnamespace='public'::regnamespace AND ic.relname LIKE 'verse_owner_audit_post_%' ORDER BY 1`,
  };
  for (const [k, sql] of Object.entries(E)) {
    const rows = await query('46/47 ' + k, sql, k === 'indexValid' ? [] : [names7]);
    if (!rows) continue;
    const wanted = k === 'triggers' ? v47.triggers.map(({table_name, name, enabled, definition}) => ({table_name, name, enabled, definition})) : v47[k];
    sameSet(`46/47 ${k} = operator post-apply capture (verify-47.json)`, k === 'triggers' ? rows.map((x) => ({...x, enabled: x.enabled})) : rows, wanted);
  }
  const fnE = `SELECT p.oid::regprocedure::text sig,p.prosecdef definer,p.provolatile::text vol,p.proretset retset,array_to_string(p.proconfig,',') config,cardinality(p.proconfig) nconfig,pg_get_userbyid(p.proowner) owner,
     has_function_privilege('service_role',p.oid,'EXECUTE') svc,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
     EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') public_exec,p.proacl::text acl,obj_description(p.oid,'pg_proc') comment,
     md5(pg_get_functiondef(p.oid)) def_md5,pg_get_function_result(p.oid) result FROM pg_proc p WHERE p.oid=$1::regprocedure`;
  for (const [key, sig] of [['fn46', 'public.verse_post_outcome_note_removed_v1()'], ['fn47', 'public.composer_stage_consumer_v1(bigint,text[])']]) {
    const rows = await query('46/47 ' + key, fnE, [sig]);
    if (rows) sameSet(`${key} (definer, search_path, owner, EXECUTE, md5) = operator post-apply capture`, rows, v47[key]);
  }
  const pol = await query('46/47 policies', `SELECT tablename table_name,policyname name,roles::text roles,cmd FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`, [names7]);
  if (pol) sameSet('46/47 policies (table, name, roles, command) = operator post-apply capture; expressions are covered by C', pol, v47.policies.map(({table_name, name, roles, cmd}) => ({table_name, name, roles, cmd})));
  const exec46 = await query('46/47 EXECUTE for PUBLIC/anon/authenticated on both', `SELECT p.oid::regprocedure::text sig FROM pg_proc p WHERE p.oid IN ('public.verse_post_outcome_note_removed_v1()'::regprocedure,'public.composer_stage_consumer_v1(bigint,text[])'::regprocedure)
     AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE'))`);
  if (exec46) checks.push({label: '46/47 functions: no EXECUTE for PUBLIC, anon or authenticated', pass: exec46.length === 0, rows: exec46});
  const d066 = await query('46/47 D-066 grants the runtime reads use', `SELECT has_table_privilege('service_role','public.verse_owner_audit_events','SELECT') audit_select, has_function_privilege('service_role','public.composer_stage_consumer_v1(bigint,text[])','EXECUTE') consumer_exec`);
  if (d066) checks.push({label: '46/47 D-066: service_role can SELECT the owner log and EXECUTE composer_stage_consumer_v1 (the runtime reads themselves are the receipt\'s)', pass: d066[0]?.audit_select === true && d066[0]?.consumer_exec === true, rows: d066});

  // F. The smoke window (receipt: 21:51-21:53Z), bracketed against the quiet window before it. Counts only.
  const W = {quietFrom: '2026-11-08T21:47:00Z', from: '2026-11-08T21:50:30Z', to: '2026-11-08T21:54:00Z'};
  const rc = async (label, t, col, since) => { const r = await query(label, `SELECT sweep_audit.row_count($1::regclass,$2::name,$3::timestamptz) AS n`, [t, col, since]); return r ? Number(r[0].n) : null; };
  const vc = async (label, t, col, sinceCol, since) => { const r = await query(label, `SELECT value,row_count FROM sweep_audit.value_counts($1::regclass,$2::name,$3::name,$4::timestamptz)`, [t, col, sinceCol, since]); return r ? Object.fromEntries(r.map((x) => [x.value, Number(x.row_count)])) : null; };
  const minus = (a, b) => Object.fromEntries(Object.keys({...a, ...b}).map((k) => [k, (a?.[k] || 0) - (b?.[k] || 0)]).filter(([, n]) => n));
  const windowed = {};
  for (const [label, t, col] of [['L1 known-content clearances (cleared_at)', 'public.known_content_clearances', 'cleared_at'],
    ['L2 prescreen jobs created', 'public.media_prescreen_jobs', 'created_at'], ['L2 prescreen jobs finished', 'public.media_prescreen_jobs', 'finished_at'],
    ['L2 screening results created', 'public.media_screening_results', 'created_at'], ['L2 screening results completed', 'public.media_screening_results', 'completed_at'],
    ['moderation media jobs created', 'public.moderation_media_jobs', 'created_at'], ['moderation media jobs updated', 'public.moderation_media_jobs', 'updated_at'],
    ['moderation subject states created', 'public.moderation_subject_state', 'created_at'], ['media admissions updated', 'public.media_admissions', 'updated_at']]) {
    const [q0, a, b] = [await rc(label + ' since quiet', t, col, W.quietFrom), await rc(label + ' since from', t, col, W.from), await rc(label + ' since to', t, col, W.to)];
    windowed[label] = {quiet: q0 === null || a === null ? null : q0 - a, smoke: a === null || b === null ? null : a - b};
  }
  for (const [label, t, col, sinceCol] of [['moderation media jobs status (created in window)', 'public.moderation_media_jobs', 'status', 'created_at'],
    ['moderation subject states visibility (created in window)', 'public.moderation_subject_state', 'visibility_state', 'created_at'],
    ['moderation subject states decision (created in window)', 'public.moderation_subject_state', 'decision_state', 'created_at'],
    ['media admissions state (updated in window)', 'public.media_admissions', 'state', 'updated_at']]) {
    const [q0, a, b] = [await vc(label + ' since quiet', t, col, sinceCol, W.quietFrom), await vc(label + ' since from', t, col, sinceCol, W.from), await vc(label + ' since to', t, col, sinceCol, W.to)];
    windowed[label] = {quiet: q0 && a ? minus(q0, a) : null, smoke: a && b ? minus(a, b) : null};
  }
  counts.smokeWindow = {window: W, windowed};
  return {};
});
const out = {at: new Date().toISOString(), release: '1813399ec330a78223034c69073ac228effcea32', receipt: RECEIPT227, receipt226: RECEIPT, identity: raw.identity, sessionRole: raw.sessionRole, readOnly: raw.readOnly,
  transaction: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout=30s; per-query savepoints; ROLLBACK', queries, checks, counts,
  pass: raw.sessionRole === 'rora_audit_ro' && raw.readOnly === 'on' && checks.every((x) => x.pass),
  runtime: 'D-066 for 46 and 47 (service_role READ ONLY reads: the owner-log count 0, composer_stage_consumer_v1 0 rows) carried from the operator receipt 6fccd605; 43-45 from 64d4b3ea5. The audit role cannot switch roles; E checks the service_role grants those reads use.'};
fs.writeFileSync(new URL('catalog.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({pass: out.pass, identity: out.sessionRole, readOnly: out.readOnly, queries: queries.length, checks: checks.length, failed: checks.filter((x) => !x.pass), counts}, null, 1) + '\n');
if (!out.pass) process.exitCode = 1;
