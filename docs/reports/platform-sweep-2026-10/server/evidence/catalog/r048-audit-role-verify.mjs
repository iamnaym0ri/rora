// PS-OPS-INFRA-048 live verification, for the release 2 grant session AFTER migration 14 and after the owner has set the
// role's password and written ~/.config/rora-sweep/audit-db.env (mode 600). Runs ONLY as rora_audit_ro (the privileged
// fallback is refused). Read-only; prints names, booleans and counts, never a row value.
//   RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node r048-audit-role-verify.mjs
import { withReadOnly } from "./ro-client.mjs";
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = "1";
const out = await withReadOnly(async (q) => [
  await q("who", "SELECT current_user AS who, r.rolsuper, r.rolbypassrls, r.rolcreaterole, r.rolconnlimit FROM pg_roles r WHERE r.rolname = current_user"),
  await q("read_only_default", "SHOW default_transaction_read_only"),
  // D-066: the table the migration created, read through the identity that uses it.
  await q("d066_countable_columns", "SELECT count(*) AS listed FROM sweep_audit.countable_columns"),
  await q("row_count_reports", "SELECT sweep_audit.row_count('public.content_reports') AS n"),
  await q("value_counts_deletion", "SELECT value, row_count FROM sweep_audit.value_counts('public.account_deletion_requests', 'status')"),
  await q("denied_row_read", "SELECT count(*) FROM public.content_reports"),
  await q("denied_write", "CREATE TEMP TABLE t (x int)"),
  await q("catalog_read", "SELECT count(*) AS policies FROM pg_policies"),
  await q("net_schema_usage", "SELECT has_schema_privilege(current_user, 'net', 'USAGE') AS net_usage"),
  await q("runtime_identities_denied", `SELECT r.rolname, has_schema_privilege(r.rolname, 'sweep_audit', 'USAGE') AS usage,
      has_function_privilege(r.rolname, 'sweep_audit.row_count(regclass, name, timestamptz)', 'EXECUTE') AS rc
    FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') ORDER BY 1`),
]);
const ok = (label) => out.result.find((r) => r.label === label);
const expect = {
  identity: out.identity === "audit" && out.sessionRole === "rora_audit_ro",
  readOnly: out.readOnly === "on",
  deniedRowRead: ok("denied_row_read").ok === false && ok("denied_row_read").code === "42501",
  deniedWrite: ok("denied_write").ok === false && ok("denied_write").code === "25006",
  countsWork: ok("row_count_reports").ok && ok("value_counts_deletion").ok && ok("d066_countable_columns").ok,
  runtimeDenied: ok("runtime_identities_denied").ok && ok("runtime_identities_denied").rows.every((r) => !r.usage && !r.rc),
};
console.log(JSON.stringify({ ...out, expect, pass: Object.values(expect).every(Boolean) }, null, 1));
