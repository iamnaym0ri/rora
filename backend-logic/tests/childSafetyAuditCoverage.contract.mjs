// Every state-changing child-safety case route must leave a privilege audit row.
// The case table records when things happened but not always who did them
// (there is no acknowledged_by or resolved_by), so the audit log is the record
// of the actor. Acknowledge and preserve once wrote nothing at all.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../moderationArch/privilege/privilegeRouter.js", import.meta.url), "utf8");
const routes = [...source.matchAll(/router\.post\("(\/safety\/cases[^"]*)"/g)].map((match) => ({ path: match[1], at: match.index }));
assert.ok(routes.length >= 6, `expected the child-safety case routes, found ${routes.length}`);

const missing = [];
for (const [index, route] of routes.entries()) {
  const end = index + 1 < routes.length ? routes[index + 1].at : source.indexOf("router.", route.at + 20 + source.slice(route.at + 20).search(/\n}\);/));
  const body = source.slice(route.at, end > route.at ? end : undefined).split(/\n\}\);\n/)[0];
  if (!/auditService\.recordAuditEvent(?:Required)?\(\{[\s\S]*?actionType:\s*"child_safety_[a-z_]+"/.test(body)) missing.push(route.path);
}
assert.deepEqual(missing, [], "child-safety case routes without an audit write");
console.log(`childSafetyAuditCoverage.contract: ${routes.length} case routes, each writes an audit event`);
