// PLATFORM-SWEEP release 2.1: read-only Railway deployment logs for one deployment since a time. Prints counts by severity,
// the ERROR/WARN lines (message truncated) and hits for the given patterns. Never a variable.
//   node api-logs.mjs <deploymentId> <sinceISO> [pattern...]
import fs from "node:fs";
const t = fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env", "utf8").match(/^BUILD_RAILWAY_TOKEN=(.*)$/m)[1].trim().replace(/^['"]|['"]$/g, "");
const [id, since, ...patterns] = process.argv.slice(2);
const r = await (await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", headers: { "project-access-token": t, "content-type": "application/json", "user-agent": "Rora-owner-granted-release/2.1" },
  body: JSON.stringify({ query: "query($d:String!,$l:Int){deploymentLogs(deploymentId:$d,limit:$l){timestamp message severity}}", variables: { d: id, l: 5000 } }) })).json();
if (r.errors) { console.log(JSON.stringify({ error: r.errors[0].message })); process.exit(1); }
const all = r.data.deploymentLogs || []; const logs = all.filter((l) => l.timestamp >= since);
const sev = (l) => String(l.severity || "").toLowerCase();
const bySeverity = {}; for (const l of logs) bySeverity[sev(l)] = (bySeverity[sev(l)] || 0) + 1;
const flagged = logs.filter((l) => /^(error|warn|warning|fatal)$/.test(sev(l)) || /"level":(40|50|60)\b|\b(ERROR|WARN|FATAL):/.test(String(l.message)));
console.log(JSON.stringify({ deploymentId: id, since, totalFetched: all.length, firstFetched: all[0]?.timestamp ?? null, lastFetched: all.at(-1)?.timestamp ?? null, linesSince: logs.length, bySeverity,
  errorOrWarn: flagged.length, flagged: flagged.slice(0, 20).map((l) => ({ at: l.timestamp, severity: l.severity, message: String(l.message).slice(0, 240) })),
  patterns: Object.fromEntries(patterns.map((p) => [p, logs.filter((l) => String(l.message).includes(p)).length])) }, null, 1));
