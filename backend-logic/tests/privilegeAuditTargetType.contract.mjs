// privilege_audit_log.target_type is a closed CHECK in production:
//   privileged_account | user | content | policy | platform | session | NULL
// Most audit writes are fire-and-forget, so a value outside that list is not an
// error anyone sees — the row is simply never written. Child-safety case actions
// and session revocation both lost their whole audit trail this way. This scans
// every privilege-audit call for a literal target type and fails on any other.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ALLOWED = new Set(["privileged_account", "user", "content", "policy", "platform", "session"]);
const root = path.resolve(import.meta.dirname, "..");
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", "tests", "priv-portal-dist", "uploads"].includes(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(m?js)$/.test(name)) files.push(full);
  }
})(root);

const violations = [];
let calls = 0;
for (const file of files) {
  const source = readFileSync(file, "utf8");
  if (!/privilegeAuditService|auditService\.recordAuditEvent/.test(source)) continue;
  for (const match of source.matchAll(/recordAuditEvent(?:Required)?\(\{([\s\S]{0,600}?)\}\)/g)) {
    calls += 1;
    const target = /targetType:\s*"([a-z_]+)"/.exec(match[1]);
    if (target && !ALLOWED.has(target[1])) {
      violations.push(`${path.relative(root, file)}:${source.slice(0, match.index).split("\n").length} ${target[1]}`);
    }
  }
}
assert.ok(calls > 20, `expected to find the privilege audit call sites, found ${calls}`);
assert.deepEqual(violations, [], "privilege audit target types outside the live CHECK");
console.log(`privilegeAuditTargetType.contract: ${calls} privilege audit calls, every literal target type allowed`);
